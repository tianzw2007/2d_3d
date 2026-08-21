// 电子画板：SVG 网格 + 画线/画圆/矩形/选择/橡皮擦/撤销/重做/清空 + 判题颜色 + 标准答案叠加
import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { Highlighter, Maximize2, Ruler, ZoomIn, ZoomOut } from 'lucide-react';
import type { DrawingCircle, DrawingEntity, DrawingLine, GradeResult, LineType, Question, ToolName, ViewName } from '../types/drawing';
import { snapPoint, dist } from '../geometry/lineUtils';
import { buildEntityHighlightMap, buildStudentHighlightMap } from '../geometry/featureLinks';
import { svgToWorld, worldToSvg } from '../geometry/canvasCoordinates';
import { type CanvasViewport } from '../geometry/canvasViewport';
import { LineToolbar } from './LineToolbar';
import { buildProjectionLayout } from '../geometry/projectionLayout';

interface Props {
  question: Question;
  entities: DrawingEntity[];
  tool: ToolName;
  onToolChange: (t: ToolName) => void;
  onChange: (entities: DrawingEntity[]) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  gradeResult: GradeResult | null;
  submitted: boolean;
  showOverlay: boolean;
  overlayOpacity: number;
  highlightEnabled: boolean;
  onHighlightEnabledChange: (enabled: boolean) => void;
  highlightStudentId: string | null;
  hoverHighlightId: string | null;
  onHoverHighlight: (highlightId: string | null) => void;
  onSelectHighlight: (highlightId: string) => void;
}

interface Pt {
  x: number;
  y: number;
}

const MARGIN = 15;
const SCALE = 4; // px per mm
const SNAP_TOL = 3; // 端点吸附容差（世界单位 mm）
const GRID_SNAP_TOL = 5.5; // 约 22px 的近点吸附范围，仍保留大部分区域自由落笔
const DISPLAY_GRID_MULTIPLIER = 2; // 例题以 5 mm 为底层单位，工作台采用 10 mm 粗格
const LINK_HIGHLIGHT = '#0284c7';
const MIN_BOARD_ZOOM = 0.5;
const MAX_BOARD_ZOOM = 8;
const DEFAULT_BOARD_ZOOM = 2.2;

interface PanSession {
  clientX: number;
  clientY: number;
  viewport: CanvasViewport;
}

interface MeasurementSelection {
  entity: DrawingEntity;
  view: ViewName;
}

function makeId(): string {
  return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function w2p(p: [number, number]): { x: number; y: number } {
  return { x: p[0], y: p[1] };
}

function distToSegment(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len2 = abx * abx + aby * aby;
  if (len2 === 0) return dist([p.x, p.y], [a.x, a.y]);
  let t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2;
  t = Math.max(0, Math.min(1, t));
  const px = a.x + t * abx;
  const py = a.y + t * aby;
  return dist([p.x, p.y], [px, py]);
}

/** 点到图元的距离：线段用垂距，圆用 |到圆心距离 - 半径| */
function distToEntity(p: Pt, e: DrawingEntity): number {
  if (e.type === 'line') {
    return distToSegment(p, w2p(e.start), w2p(e.end));
  }
  return Math.abs(dist([p.x, p.y], e.center) - e.radius);
}

/** 端点吸附：网格吸附后，再就近捕捉已画图元的端点/圆心，便于线段拼接 */
function snapToEndpoint(p: Pt, ents: DrawingEntity[]): Pt {
  let best = p;
  let bestD = SNAP_TOL;
  for (const e of ents) {
    const pts: Pt[] = e.type === 'line' ? [w2p(e.start), w2p(e.end)] : [w2p(e.center)];
    for (const q of pts) {
      const d = dist([p.x, p.y], [q.x, q.y]);
      if (d < bestD) {
        bestD = d;
        best = q;
      }
    }
  }
  return best;
}

function isLineTool(t: ToolName): boolean {
  return t === 'visible' || t === 'hidden' || t === 'center';
}

function initialViewport(size: { width: number; height: number }, zoom = DEFAULT_BOARD_ZOOM): CanvasViewport {
  const width = size.width / zoom;
  const height = size.height / zoom;
  return { x: (size.width - width) / 2, y: (size.height - height) / 2, width, height };
}

export function DrawingCanvas(props: Props) {
  const {
    question: Q,
    entities,
    tool,
    onToolChange,
    onChange,
    selectedId,
    onSelect,
    gradeResult,
    submitted,
    showOverlay,
    overlayOpacity,
    highlightEnabled,
    onHighlightEnabledChange,
    highlightStudentId,
    hoverHighlightId,
    onHoverHighlight,
    onSelectHighlight,
  } = props;

  const layout = useMemo(() => buildProjectionLayout(Q), [Q]);
  const gridStep = Q.snapGrid * DISPLAY_GRID_MULTIPLIER;
  const targetPlacement = layout.placements[Q.targetView];
  const boardBounds = layout.boardBounds;
  const width = (boardBounds.maxX - boardBounds.minX + MARGIN * 2) * SCALE;
  const height = (boardBounds.maxY - boardBounds.minY + MARGIN * 2) * SCALE;
  const canvasSize = useMemo(() => ({ width, height }), [width, height]);
  const svgRef = useRef<SVGSVGElement>(null);
  const spacePressedRef = useRef(false);
  const suppressNextClickRef = useRef(false);
  const [draft, setDraft] = useState<Pt | null>(null);
  const [preview, setPreview] = useState<Pt | null>(null);
  const [mouseWorld, setMouseWorld] = useState<Pt | null>(null);
  const [snapPreview, setSnapPreview] = useState<Pt | null>(null);
  const [measureMode, setMeasureMode] = useState(false);
  const [measurement, setMeasurement] = useState<MeasurementSelection | null>(null);
  const [viewport, setViewport] = useState<CanvasViewport>(() => initialViewport(canvasSize));
  const [panSession, setPanSession] = useState<PanSession | null>(null);
  const zoom = canvasSize.width / viewport.width;

  useEffect(() => {
    setViewport(initialViewport(canvasSize));
  }, [Q.id, Q.targetView, canvasSize]);

  const boardToScreen = useCallback((wx: number, wy: number): Pt => {
    return worldToSvg(
      { x: wx, y: wy },
      { bounds: boardBounds, height, margin: MARGIN, scale: SCALE },
    );
  }, [boardBounds, height]);

  const toScreen = useCallback((wx: number, wy: number): Pt => {
    return boardToScreen(wx + targetPlacement.x, wy + targetPlacement.y);
  }, [boardToScreen, targetPlacement]);

  const toScreenForView = useCallback((view: ViewName, wx: number, wy: number): Pt => {
    const placement = layout.placements[view];
    return boardToScreen(wx + placement.x, wy + placement.y);
  }, [boardToScreen, layout.placements]);

  const clientToSvg = useCallback((clientX: number, clientY: number): Pt => {
    const svg = svgRef.current!;
    const screenMatrix = svg.getScreenCTM();
    if (!screenMatrix) return { x: 0, y: 0 };

    // 使用浏览器提供的 SVG 坐标逆变换，正确处理响应式缩放和留白。
    const screenPoint = svg.createSVGPoint();
    screenPoint.x = clientX;
    screenPoint.y = clientY;
    const localPoint = screenPoint.matrixTransform(screenMatrix.inverse());
    return { x: localPoint.x, y: localPoint.y };
  }, []);

  const eventToBoard = useCallback((e: React.MouseEvent): Pt => {
    const localPoint = clientToSvg(e.clientX, e.clientY);
    return svgToWorld(
      localPoint,
      { bounds: boardBounds, height, margin: MARGIN, scale: SCALE },
    );
  }, [boardBounds, clientToSvg, height]);

  const eventToWorld = useCallback((e: React.MouseEvent): Pt => {
    const boardPoint = eventToBoard(e);
    return { x: boardPoint.x - targetPlacement.x, y: boardPoint.y - targetPlacement.y };
  }, [eventToBoard, targetPlacement]);

  const snapWorldPoint = useCallback((point: Pt): Pt => {
    // 网格画在统一工作台坐标中；学生作图区有自己的偏移量。
    // 必须先换到工作台再取整，否则会吸到视觉格点之间的位置。
    const boardPoint = { x: point.x + targetPlacement.x, y: point.y + targetPlacement.y };
    const [boardX, boardY] = snapPoint([boardPoint.x, boardPoint.y], gridStep);
    const candidate = { x: boardX - targetPlacement.x, y: boardY - targetPlacement.y };
    // 缩放越大，世界单位容差越小，从而保持“光标附近”这一手感近似恒定。
    return dist([point.x, point.y], [candidate.x, candidate.y]) <= GRID_SNAP_TOL / zoom
      ? candidate
      : point;
  }, [gridStep, targetPlacement, zoom]);

  // Esc 取消草稿；按住空格拖动画板。
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDraft(null);
        setPreview(null);
      }
      if (e.code === 'Space' && !isTextInput(e.target)) {
        spacePressedRef.current = true;
        e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spacePressedRef.current = false;
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const gridLines = useMemo(() => {
    const lines: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    const points: Pt[] = [];
    const visibleA = svgToWorld({ x: viewport.x, y: viewport.y + viewport.height }, { bounds: boardBounds, height, margin: MARGIN, scale: SCALE });
    const visibleB = svgToWorld({ x: viewport.x + viewport.width, y: viewport.y }, { bounds: boardBounds, height, margin: MARGIN, scale: SCALE });
    const minX = Math.floor(Math.min(visibleA.x, visibleB.x) / gridStep) * gridStep;
    const maxX = Math.ceil(Math.max(visibleA.x, visibleB.x) / gridStep) * gridStep;
    const minY = Math.floor(Math.min(visibleA.y, visibleB.y) / gridStep) * gridStep;
    const maxY = Math.ceil(Math.max(visibleA.y, visibleB.y) / gridStep) * gridStep;
    for (let gx = minX; gx <= maxX; gx += gridStep) {
      const a = boardToScreen(gx, minY);
      const b = boardToScreen(gx, maxY);
      lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
    for (let gy = minY; gy <= maxY; gy += gridStep) {
      const a = boardToScreen(minX, gy);
      const b = boardToScreen(maxX, gy);
      lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
    if (zoom >= 0.75) {
      for (let gx = minX; gx <= maxX; gx += gridStep) {
        for (let gy = minY; gy <= maxY; gy += gridStep) {
          points.push(boardToScreen(gx, gy));
        }
      }
    }
    return { lines, points };
  }, [boardBounds, boardToScreen, gridStep, height, viewport, zoom]);

  // 判题后每条学生图元的状态颜色（圆不计分，保持默认色）
  const colorMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (!gradeResult) return map;
    for (const c of gradeResult.correct) map[c.studentId] = Q.colors.correct;
    for (const d of gradeResult.diagnostics) {
      if (d.studentEntityId) {
        map[d.studentEntityId] =
          d.code === 'extra_line' ? Q.colors.extra : Q.colors.wrong;
      }
    }
    return map;
  }, [Q.colors.correct, Q.colors.extra, Q.colors.wrong, gradeResult]);

  const answerHighlightMap = useMemo(
    () => buildEntityHighlightMap(Q.highlightGroups, Q.targetView),
    [Q.highlightGroups, Q.targetView],
  );

  // 判题后先关联标准答案图元，再使用精确高亮组；不再按粗粒度 featureId 猜面。
  const studentHighlightMap = useMemo(() => {
    return buildStudentHighlightMap(
      Q.answerEntities,
      gradeResult,
      Q.highlightGroups,
      Q.targetView,
    );
  }, [Q.answerEntities, Q.highlightGroups, Q.targetView, gradeResult]);

  const changeZoom = useCallback((nextZoom: number, anchor?: Pt) => {
    setViewport((current) => {
      const next = Math.min(MAX_BOARD_ZOOM, Math.max(MIN_BOARD_ZOOM, nextZoom));
      const target = anchor ?? { x: current.x + current.width / 2, y: current.y + current.height / 2 };
      const nextWidth = canvasSize.width / next;
      const nextHeight = canvasSize.height / next;
      const ratioX = nextWidth / current.width;
      const ratioY = nextHeight / current.height;
      return {
        x: target.x - (target.x - current.x) * ratioX,
        y: target.y - (target.y - current.y) * ratioY,
        width: nextWidth,
        height: nextHeight,
      };
    });
  }, [canvasSize]);

  const handleWheel = useCallback((event: React.WheelEvent<SVGSVGElement>) => {
    event.preventDefault();
    const anchor = clientToSvg(event.clientX, event.clientY);
    const factor = event.deltaY < 0 ? 1.18 : 1 / 1.18;
    changeZoom(zoom * factor, anchor);
  }, [changeZoom, clientToSvg, zoom]);

  const handleMouseDown = useCallback((event: React.MouseEvent<SVGSVGElement>) => {
    if (event.button !== 1 && !(event.button === 0 && spacePressedRef.current)) return;
    event.preventDefault();
    setPanSession({ clientX: event.clientX, clientY: event.clientY, viewport });
  }, [viewport]);

  const finishPan = useCallback(() => {
    if (panSession) suppressNextClickRef.current = true;
    setPanSession(null);
  }, [panSession]);

  // 漏画的标准图元（提交后以蓝色半透明显示）
  const missingEntities = useMemo(() => {
    if (!submitted || !gradeResult) return [];
    const matched = new Set(gradeResult.correct.map((c) => c.answerId));
    for (const d of gradeResult.diagnostics) {
      if (d.answerEntityId) matched.add(d.answerEntityId);
    }
    return Q.answerEntities.filter((entity) => !matched.has(entity.id));
  }, [Q.answerEntities, gradeResult, submitted]);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (panSession) {
        const svg = svgRef.current;
        if (!svg) return;
        const rect = svg.getBoundingClientRect();
        const deltaX = -((e.clientX - panSession.clientX) * panSession.viewport.width) / rect.width;
        const deltaY = -((e.clientY - panSession.clientY) * panSession.viewport.height) / rect.height;
        // 工作台没有边界：用户可以平移到任意位置，再通过“适合三视图”回到题面。
        setViewport({
          ...panSession.viewport,
          x: panSession.viewport.x + deltaX,
          y: panSession.viewport.y + deltaY,
        });
        return;
      }
      const rawPoint = eventToWorld(e);
      const snappedPoint = snapWorldPoint(rawPoint);
      setMouseWorld(rawPoint);
      const endpointPoint = snapToEndpoint(snappedPoint, entities);
      setSnapPreview(
        endpointPoint.x !== rawPoint.x || endpointPoint.y !== rawPoint.y
          ? endpointPoint
          : null,
      );
      if (draft) {
        // 绘制过程中对预览点做端点吸附，便于线段拼接
        setPreview(
          isLineTool(tool) || tool === 'circle' || tool === 'rect'
            ? snapToEndpoint(snappedPoint, entities)
            : snappedPoint,
        );
      }
    },
    [draft, entities, eventToWorld, panSession, snapWorldPoint, tool],
  );

  const finishDraft = useCallback(
    (p: Pt) => {
      if (isLineTool(tool)) {
        if (p.x !== draft!.x || p.y !== draft!.y) {
          const lineType: LineType = tool === 'hidden' ? 'hidden' : tool === 'center' ? 'center' : 'visible';
          const nl: DrawingLine = {
            id: makeId(),
            type: 'line',
            start: [draft!.x, draft!.y],
            end: [p.x, p.y],
            lineType,
            featureId: '',
            label: '',
            scoreWeight: 0,
          };
          onChange([...entities, nl]);
        }
      } else if (tool === 'circle') {
        const radius = dist([draft!.x, draft!.y], [p.x, p.y]);
        if (radius > 0.1) {
          const nc: DrawingCircle = {
            id: makeId(),
            type: 'circle',
            center: [draft!.x, draft!.y],
            radius,
            lineType: 'visible',
            featureId: '',
            label: '',
            scoreWeight: 0,
          };
          onChange([...entities, nc]);
        }
      } else if (tool === 'rect') {
        const x1 = draft!.x;
        const y1 = draft!.y;
        const x2 = p.x;
        const y2 = p.y;
        if (Math.abs(x2 - x1) > 0.1 && Math.abs(y2 - y1) > 0.1) {
          const mk = (a: [number, number], b: [number, number]): DrawingLine => ({
            id: makeId(),
            type: 'line',
            start: a,
            end: b,
            lineType: 'visible',
            featureId: '',
            label: '',
            scoreWeight: 0,
          });
          const rectLines: DrawingLine[] = [
            mk([x1, y1], [x2, y1]),
            mk([x2, y1], [x2, y2]),
            mk([x2, y2], [x1, y2]),
            mk([x1, y2], [x1, y1]),
          ];
          onChange([...entities, ...rectLines]);
        }
      }
      setDraft(null);
      setPreview(null);
    },
    [tool, draft, entities, onChange],
  );

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      const rawPoint = eventToWorld(e);
      const p = tool === 'select' || tool === 'eraser' ? rawPoint : snapWorldPoint(rawPoint);
      // 测量模式只读取图元，不改变学生作图。
      if (measureMode) return;
      if (tool === 'select') {
        // 就近选择图元
        let bestId: string | null = null;
        let bestD = 8 / (SCALE * zoom); // 保持屏幕选择容差稳定
        for (const ent of entities) {
          const d = distToEntity(p, ent);
          if (d < bestD) {
            bestD = d;
            bestId = ent.id;
          }
        }
        onSelect(bestId);
        return;
      }
      if (tool === 'eraser') {
        // 橡皮擦：点选最近线段/圆删除
        let bestId: string | null = null;
        let bestD = 8 / (SCALE * zoom);
        for (const ent of entities) {
          const d = distToEntity(p, ent);
          if (d < bestD) {
            bestD = d;
            bestId = ent.id;
          }
        }
        if (bestId) onChange(entities.filter((x) => x.id !== bestId));
        return;
      }
      // 绘制类工具：第一次点击定锚点，第二次点击成形
      const sp = isLineTool(tool) || tool === 'circle' || tool === 'rect'
        ? snapToEndpoint(p, entities)
        : p;
      if (!draft) {
        setDraft(sp);
        setPreview(sp);
      } else {
        finishDraft(sp);
      }
    },
    [tool, draft, entities, measureMode, onChange, onSelect, eventToWorld, finishDraft, snapWorldPoint, zoom],
  );

  const renderLine = (
    line: DrawingLine,
    color: string,
    strokeWidth: number,
    dash: string,
    opacity = 1,
    emphasized = false,
    onEnter?: () => void,
    onLeave?: () => void,
    onMeasure?: () => void,
  ) => {
    const a = toScreen(line.start[0], line.start[1]);
    const b = toScreen(line.end[0], line.end[1]);
    return (
      <g key={line.id}>
        {(onEnter || onMeasure) && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={14} pointerEvents="stroke" onMouseEnter={onEnter} onMouseLeave={onLeave} onClick={(event) => { if (onMeasure) { event.stopPropagation(); onMeasure(); } }} />}
        <line
          x1={a.x}
          y1={a.y}
          x2={b.x}
          y2={b.y}
          stroke={emphasized ? LINK_HIGHLIGHT : color}
          strokeWidth={emphasized ? strokeWidth + 2 : strokeWidth}
          strokeDasharray={dash}
          opacity={opacity}
          className={emphasized ? 'draw-line draw-line--hl' : 'draw-line'}
          pointerEvents="none"
        />
      </g>
    );
  };

  const renderCircle = (
    circle: DrawingCircle,
    color: string,
    strokeWidth: number,
    emphasized = false,
    onEnter?: () => void,
    onLeave?: () => void,
    onMeasure?: () => void,
  ) => {
    const c = toScreen(circle.center[0], circle.center[1]);
    return (
      <g key={circle.id}>
        {(onEnter || onMeasure) && <circle cx={c.x} cy={c.y} r={circle.radius * SCALE} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" onMouseEnter={onEnter} onMouseLeave={onLeave} onClick={(event) => { if (onMeasure) { event.stopPropagation(); onMeasure(); } }} />}
        <circle
          cx={c.x}
          cy={c.y}
          r={circle.radius * SCALE}
          stroke={emphasized ? LINK_HIGHLIGHT : color}
          strokeWidth={emphasized ? strokeWidth + 2 : strokeWidth}
          strokeDasharray={dashFor(circle.lineType)}
          fill="none"
          className={emphasized ? 'draw-line draw-line--hl' : 'draw-line'}
          pointerEvents="none"
        />
      </g>
    );
  };

  const dashFor = (t: LineType) => (t === 'hidden' ? '8 5' : t === 'center' ? '16 4 4 4' : '');

  const selectMeasurement = (entity: DrawingEntity, view: ViewName) => {
    setMeasurement({ entity, view });
  };

  // 已知视图由结构化线段放入同一工作台，保留图元 ID，悬停/点击可继续联动三维模型。
  const renderGivenEntity = (entity: DrawingEntity, view: ViewName) => {
    const highlightId = Q.highlightGroups.find((group) => group.view === view && group.entityIds.includes(entity.id))?.id;
    const highlighted = highlightEnabled && highlightId !== undefined && hoverHighlightId === highlightId;
    const events = ((highlightEnabled && highlightId) || measureMode) ? {
      onMouseEnter: highlightEnabled && highlightId ? () => onHoverHighlight(highlightId) : undefined,
      onMouseLeave: highlightEnabled && highlightId ? () => onHoverHighlight(null) : undefined,
      onClick: (event: React.MouseEvent) => {
        event.stopPropagation();
        if (measureMode) {
          selectMeasurement(entity, view);
        } else if (highlightEnabled && highlightId) {
          onSelectHighlight(highlightId);
        }
      },
    } : undefined;
    if (entity.type === 'circle') {
      const center = toScreenForView(view, entity.center[0], entity.center[1]);
      return (
        <g key={`given-${view}-${entity.id}`}>
          <circle cx={center.x} cy={center.y} r={entity.radius * SCALE} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" {...events} />
          <circle cx={center.x} cy={center.y} r={entity.radius * SCALE} fill="none" stroke={highlighted ? LINK_HIGHLIGHT : '#1e293b'} strokeWidth={highlighted ? 3.2 : 1.8} strokeDasharray={dashFor(entity.lineType)} className="given-entity" pointerEvents="none" />
        </g>
      );
    }
    const start = toScreenForView(view, entity.start[0], entity.start[1]);
    const end = toScreenForView(view, entity.end[0], entity.end[1]);
    return (
      <g key={`given-${view}-${entity.id}`}>
        <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke="transparent" strokeWidth={14} pointerEvents="stroke" {...events} />
        <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke={highlighted ? LINK_HIGHLIGHT : '#1e293b'} strokeWidth={highlighted ? 3.2 : entity.lineType === 'visible' ? 1.8 : 1.4} strokeDasharray={dashFor(entity.lineType)} className="given-entity" pointerEvents="none" />
      </g>
    );
  };

  const formatGrids = (value: number) => {
    const rounded = Math.round(value * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  };

  const renderMeasurement = () => {
    if (!measurement) return null;
    const { entity, view } = measurement;
    const project = (x: number, y: number) => view === Q.targetView
      ? toScreen(x, y)
      : toScreenForView(view, x, y);
    if (entity.type === 'line') {
      const start = project(entity.start[0], entity.start[1]);
      const end = project(entity.end[0], entity.end[1]);
      const length = dist(entity.start, entity.end) / gridStep;
      const label = `长度 ${formatGrids(length)} 格`;
      const x = (start.x + end.x) / 2;
      const y = (start.y + end.y) / 2 - 18;
      return (
        <g className="measurement" pointerEvents="none">
          <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} className="measurement__line" />
          <rect x={x - 48} y={y - 15} width={96} height={22} rx={4} className="measurement__label-bg" />
          <text x={x} y={y} className="measurement__label" textAnchor="middle">{label}</text>
        </g>
      );
    }
    const center = project(entity.center[0], entity.center[1]);
    const radius = entity.radius * SCALE;
    const angle = -Math.PI / 4;
    const edge = { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius };
    const labelPoint = { x: center.x + Math.cos(angle) * (radius + 34), y: center.y + Math.sin(angle) * (radius + 34) };
    const label = `半径 ${formatGrids(entity.radius / gridStep)} 格`;
    return (
      <g className="measurement" pointerEvents="none">
        <circle cx={center.x} cy={center.y} r={radius} className="measurement__circle" />
        <line x1={center.x} y1={center.y} x2={edge.x} y2={edge.y} className="measurement__radius" />
        <line x1={edge.x} y1={edge.y} x2={labelPoint.x} y2={labelPoint.y} className="measurement__line" />
        <rect x={labelPoint.x - 48} y={labelPoint.y - 20} width={96} height={22} rx={4} className="measurement__label-bg" />
        <text x={labelPoint.x} y={labelPoint.y - 5} className="measurement__label" textAnchor="middle">{label}</text>
      </g>
    );
  };

  const renderFirstAngleLocator = () => {
    if (Q.projectionMethod !== 'first_angle') return null;
    const topPlacement = layout.placements.top;
    const leftPlacement = layout.placements.left;
    // 第一角投影中，俯视图和左视图靠近主视图的一侧都表示“后方”。
    // 因此前后坐标转移时方向相反：俯视图 d → 左视图 -d。
    // 这使屏幕上的 45° 线为“\\”，从俯视图水平引出、折到该线后向左视图
    // 竖直引出，便会落在同一前后位置，而不是落到镜像位置。
    const minDepth = Math.max(Q.bounds.top.minY, -Q.bounds.left.maxX);
    const maxDepth = Math.min(Q.bounds.top.maxY, -Q.bounds.left.minX);
    const start = boardToScreen(leftPlacement.x - minDepth, topPlacement.y + minDepth);
    const end = boardToScreen(leftPlacement.x - maxDepth, topPlacement.y + maxDepth);
    return <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} className="first-angle-locator" pointerEvents="none" />;
  };

  const activeLineType: LineType = tool === 'hidden' ? 'hidden' : tool === 'center' ? 'center' : 'visible';

  // 矩形预览的四条边
  const rectPreviewEdges = useMemo(() => {
    if (tool !== 'rect' || !draft || !preview) return null;
    const a = toScreen(draft.x, draft.y);
    const b = toScreen(preview.x, preview.y);
    return [
      { x1: a.x, y1: a.y, x2: b.x, y2: a.y },
      { x1: b.x, y1: a.y, x2: b.x, y2: b.y },
      { x1: b.x, y1: b.y, x2: a.x, y2: b.y },
      { x1: a.x, y1: b.y, x2: a.x, y2: a.y },
    ];
  }, [tool, draft, preview, toScreen]);

  const givenSheets = (Object.keys(Q.givenViews) as ViewName[])
    .filter((view) => Q.givenViews[view] !== undefined)
    .map((view) => ({ view }));

  return (
    <div className="canvas-wrap">
      <div className="canvas-toolbar">
        <LineToolbar tool={tool} onToolChange={onToolChange} />
        <button
          className={`tool-btn${highlightEnabled ? ' tool-btn--active' : ''}`}
          type="button"
          onClick={() => onHighlightEnabledChange(!highlightEnabled)}
          aria-pressed={highlightEnabled}
          title="开启或关闭二维—三维高亮联动"
        >
          <Highlighter size={15} />
          <span>高亮</span>
        </button>
        <button
          className={`tool-btn${measureMode ? ' tool-btn--active' : ''}`}
          type="button"
          onClick={() => setMeasureMode((active) => {
            if (active) setMeasurement(null);
            return !active;
          })}
          aria-pressed={measureMode}
          title="测量直线长度或圆的半径"
        >
          <Ruler size={15} />
          <span>测量</span>
        </button>
        <div className="canvas-view-controls" role="toolbar" aria-label="画板缩放">
          <button className="tool-btn" type="button" onClick={() => changeZoom(zoom / 1.25)} disabled={zoom <= MIN_BOARD_ZOOM} title="缩小画板">
            <ZoomOut size={15} />
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button className="tool-btn" type="button" onClick={() => changeZoom(zoom * 1.25)} disabled={zoom >= MAX_BOARD_ZOOM} title="放大画板">
            <ZoomIn size={15} />
          </button>
          <button className="tool-btn" type="button" onClick={() => setViewport(initialViewport(canvasSize))} disabled={Math.abs(zoom - DEFAULT_BOARD_ZOOM) < 0.01} title="回到默认视图">
            <Maximize2 size={15} />
          </button>
        </div>
      </div>
      <svg
        ref={svgRef}
        className={`drawing-svg${tool === 'eraser' ? ' drawing-svg--eraser' : ''}${panSession ? ' drawing-svg--panning' : ''}`}
        width="100%"
        style={{ aspectRatio: `${width} / ${height}` }}
        viewBox={`${viewport.x} ${viewport.y} ${viewport.width} ${viewport.height}`}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={finishPan}
        onClick={handleClick}
        onMouseLeave={() => { setMouseWorld(null); setSnapPreview(null); finishPan(); }}
      >
        <defs>
          <marker id="dimension-arrow" viewBox="0 0 8 8" refX="6.5" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 0 L 8 4 L 0 8 z" className="dimension__arrow" />
          </marker>
        </defs>
        <rect x={viewport.x} y={viewport.y} width={viewport.width} height={viewport.height} className="canvas-viewport-bg" />
        {gridLines.lines.map((g, i) => (
          <line
            key={i}
            x1={g.x1}
            y1={g.y1}
            x2={g.x2}
            y2={g.y2}
            className="grid-line"
          />
        ))}
        {gridLines.points.map((point, index) => (
          <circle key={`grid-point-${index}`} cx={point.x} cy={point.y} r={1.35} className="grid-point" pointerEvents="none" />
        ))}
        {renderFirstAngleLocator()}
        {snapPreview && (
          <circle cx={toScreen(snapPreview.x, snapPreview.y).x} cy={toScreen(snapPreview.x, snapPreview.y).y} r={3.4} className="grid-snap-indicator" pointerEvents="none" />
        )}
        {givenSheets.map(({ view }) => (
          <g key={`given-${view}`}>
            {(Q.givenViews[view] ?? []).map((entity) => renderGivenEntity(entity, view))}
          </g>
        ))}
        <g>
        {/* 标准答案叠加（可悬停联动，pointerEvents 需开启才能接收鼠标） */}
        {showOverlay &&
          Q.answerEntities.map((entity) => {
            const highlightId = answerHighlightMap[entity.id];
            const canHighlight = highlightEnabled && Boolean(highlightId);
            const hovered = canHighlight && hoverHighlightId === highlightId;
            const commonEvents = {
              pointerEvents: canHighlight ? 'auto' as const : 'none' as const,
              onMouseEnter: canHighlight ? () => onHoverHighlight(highlightId) : undefined,
              onMouseLeave: canHighlight ? () => onHoverHighlight(null) : undefined,
              onClick: canHighlight ? (event: React.MouseEvent) => {
                event.stopPropagation();
                onSelectHighlight(highlightId);
              } : undefined,
            };
            if (entity.type === 'circle') {
              const center = toScreen(entity.center[0], entity.center[1]);
              return (
                <circle
                  key={`ov-${entity.id}`}
                  cx={center.x}
                  cy={center.y}
                  r={entity.radius * SCALE}
                  fill="none"
                  stroke={hovered ? LINK_HIGHLIGHT : Q.colors.overlay}
                  strokeWidth={hovered ? 4 : 2.5}
                  strokeDasharray={dashFor(entity.lineType)}
                  opacity={overlayOpacity}
                  {...commonEvents}
                />
              );
            }
            const a = toScreen(entity.start[0], entity.start[1]);
            const b = toScreen(entity.end[0], entity.end[1]);
            return (
              <line
                key={`ov-${entity.id}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={hovered ? LINK_HIGHLIGHT : Q.colors.overlay}
                strokeWidth={hovered ? 4 : 2.5}
                strokeDasharray={dashFor(entity.lineType)}
                opacity={overlayOpacity}
                {...commonEvents}
              />
            );
          })}
        {/* 漏画标准图元 */}
        {missingEntities.map((entity) => {
          const highlightId = answerHighlightMap[entity.id];
          const canHighlight = highlightEnabled && Boolean(highlightId);
          const hovered = canHighlight && hoverHighlightId === highlightId;
          const onEnter = canHighlight ? () => onHoverHighlight(highlightId) : undefined;
          const onLeave = canHighlight ? () => onHoverHighlight(null) : undefined;
          return entity.type === 'line'
            ? renderLine(
                entity,
                hovered ? LINK_HIGHLIGHT : Q.colors.missing,
                2.5,
                dashFor(entity.lineType),
                0.55,
                hovered,
                onEnter,
                onLeave,
              )
            : renderCircle(
                entity,
                hovered ? LINK_HIGHLIGHT : Q.colors.missing,
                2.5,
                hovered,
                onEnter,
                onLeave,
              );
        })}
        {/* 学生图元 */}
        {entities.map((ent) => {
          const linkedHighlightId = studentHighlightMap[ent.id] || '';
          const emphasized =
            selectedId === ent.id ||
            (highlightEnabled && highlightStudentId === ent.id) ||
            (highlightEnabled && hoverHighlightId !== null && linkedHighlightId === hoverHighlightId);
          const onEnter = highlightEnabled && linkedHighlightId ? () => onHoverHighlight(linkedHighlightId) : undefined;
          const onLeave = highlightEnabled && linkedHighlightId ? () => onHoverHighlight(null) : undefined;
          return ent.type === 'line'
            ? renderLine(
                ent,
                colorMap[ent.id] ?? '#1e293b',
                ent.lineType === 'visible' ? 1.8 : 1.4,
                dashFor(ent.lineType),
                1,
                emphasized,
                onEnter,
                onLeave,
                measureMode ? () => selectMeasurement(ent, Q.targetView) : undefined,
              )
            : renderCircle(
                ent,
                colorMap[ent.id] ?? '#1e293b',
                ent.lineType === 'visible' ? 1.8 : 1.4,
                emphasized,
                onEnter,
                onLeave,
                measureMode ? () => selectMeasurement(ent, Q.targetView) : undefined,
              );
        })}
        {/* 正在绘制的预览 */}
        {draft && preview && tool === 'circle' && (
          <circle
            cx={toScreen(draft.x, draft.y).x}
            cy={toScreen(draft.x, draft.y).y}
            r={Math.max(0.5, dist([draft.x, draft.y], [preview.x, preview.y]) * SCALE)}
            className="preview-line"
            fill="none"
            pointerEvents="none"
          />
        )}
        {rectPreviewEdges && (
          <g className="preview-line" pointerEvents="none">
            {rectPreviewEdges.map((e, i) => (
              <line key={i} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} />
            ))}
          </g>
        )}
        {draft && preview && isLineTool(tool) && draft !== preview && (
          <line
            x1={toScreen(draft.x, draft.y).x}
            y1={toScreen(draft.x, draft.y).y}
            x2={toScreen(preview.x, preview.y).x}
            y2={toScreen(preview.x, preview.y).y}
            className="preview-line"
            strokeDasharray={dashFor(activeLineType)}
            pointerEvents="none"
          />
        )}
        </g>
        {renderMeasurement()}
        {mouseWorld && !panSession && (
          <circle
            cx={toScreen(mouseWorld.x, mouseWorld.y).x}
            cy={toScreen(mouseWorld.x, mouseWorld.y).y}
            r={1.2}
            className="canvas-pointer"
            pointerEvents="none"
          />
        )}
      </svg>
      <div className="canvas-status">
        <span>工具：{toolName(tool)}</span>
        <span>线型：{lineTypeName(tool)}</span>
        <span>缩放：{Math.round(zoom * 100)}%</span>
        <span>测量单位：格</span>
        <span>
          坐标：{mouseWorld ? `(${mouseWorld.x.toFixed(1)}, ${mouseWorld.y.toFixed(1)}) mm` : '—'}
        </span>
        <span>测量：打开后点线看长度、点圆看半径；读数单位为格</span>
        <span>无限工作台：滚轮缩放 · 空格/中键拖动 · 靠近格点自动吸附 · Delete 删除 · Ctrl+Z 撤销</span>
      </div>
    </div>
  );
}

function isTextInput(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
}

function toolName(t: ToolName): string {
  if (t === 'visible') return '可见轮廓线';
  if (t === 'hidden') return '虚线';
  if (t === 'center') return '中心线';
  if (t === 'circle') return '圆';
  if (t === 'rect') return '矩形';
  if (t === 'eraser') return '橡皮擦';
  return '选择';
}

function lineTypeName(t: ToolName): string {
  if (t === 'hidden') return '虚线';
  if (t === 'center') return '中心线';
  if (t === 'visible' || t === 'circle' || t === 'rect') return '可见轮廓线';
  return '—';
}
