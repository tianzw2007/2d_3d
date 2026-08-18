// 电子画板：SVG 网格 + 画线/画圆/矩形/选择/橡皮擦/撤销/重做/清空 + 判题颜色 + 标准答案叠加
import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import type { DrawingCircle, DrawingEntity, DrawingLine, GradeResult, LineType, Question, ToolName } from '../types/drawing';
import { snapPoint, dist } from '../geometry/lineUtils';
import { buildEntityHighlightMap, buildStudentHighlightMap } from '../geometry/featureLinks';
import { svgToWorld, worldToSvg } from '../geometry/canvasCoordinates';
import {
  clampWorldPoint,
  fitViewport,
  isInsideWorldBounds,
  MAX_CANVAS_ZOOM,
  maxCircleRadius,
  MIN_CANVAS_ZOOM,
  panViewport,
  viewportZoom,
  zoomViewport,
  type CanvasViewport,
} from '../geometry/canvasViewport';
import { LineToolbar } from './LineToolbar';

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
const LINK_HIGHLIGHT = '#0284c7';

interface PanSession {
  clientX: number;
  clientY: number;
  viewport: CanvasViewport;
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
    highlightStudentId,
    hoverHighlightId,
    onHoverHighlight,
    onSelectHighlight,
  } = props;

  const bounds = Q.bounds[Q.targetView];
  const width = (bounds.maxX - bounds.minX + MARGIN * 2) * SCALE;
  const height = (bounds.maxY - bounds.minY + MARGIN * 2) * SCALE;
  const canvasSize = useMemo(() => ({ width, height }), [width, height]);

  const svgRef = useRef<SVGSVGElement>(null);
  const spacePressedRef = useRef(false);
  const suppressNextClickRef = useRef(false);
  const [draft, setDraft] = useState<Pt | null>(null);
  const [preview, setPreview] = useState<Pt | null>(null);
  const [mouseWorld, setMouseWorld] = useState<Pt | null>(null);
  const [viewport, setViewport] = useState<CanvasViewport>(() => fitViewport(canvasSize));
  const [panSession, setPanSession] = useState<PanSession | null>(null);
  const zoom = viewportZoom(viewport, canvasSize);

  useEffect(() => {
    setViewport(fitViewport(canvasSize));
  }, [Q.id, Q.targetView, canvasSize]);

  const toScreen = useCallback((wx: number, wy: number): Pt => {
    return worldToSvg(
      { x: wx, y: wy },
      { bounds, height, margin: MARGIN, scale: SCALE },
    );
  }, [bounds.minX, bounds.minY, height]);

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

  const eventToWorld = useCallback((e: React.MouseEvent): Pt => {
    const localPoint = clientToSvg(e.clientX, e.clientY);
    return svgToWorld(
      localPoint,
      { bounds, height, margin: MARGIN, scale: SCALE },
    );
  }, [bounds, clientToSvg, height]);

  const snapWorldPoint = useCallback((point: Pt): Pt => {
    const bounded = clampWorldPoint(point, bounds);
    const [x, y] = snapPoint([bounded.x, bounded.y], Q.snapGrid);
    return clampWorldPoint({ x, y }, bounds);
  }, [Q.snapGrid, bounds]);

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
    const minX = Math.floor(bounds.minX / Q.snapGrid) * Q.snapGrid;
    const maxX = Math.ceil(bounds.maxX / Q.snapGrid) * Q.snapGrid;
    for (let gx = minX; gx <= maxX; gx += Q.snapGrid) {
      const a = toScreen(gx, bounds.minY);
      const b = toScreen(gx, bounds.maxY);
      lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
    const minY = Math.floor(bounds.minY / Q.snapGrid) * Q.snapGrid;
    const maxY = Math.ceil(bounds.maxY / Q.snapGrid) * Q.snapGrid;
    for (let gy = minY; gy <= maxY; gy += Q.snapGrid) {
      const a = toScreen(bounds.minX, gy);
      const b = toScreen(bounds.maxX, gy);
      lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
    return lines;
  }, [bounds.maxX, bounds.maxY, bounds.minX, bounds.minY, Q.snapGrid, toScreen]);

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
    setViewport((current) => zoomViewport(
      current,
      canvasSize,
      nextZoom,
      anchor ?? { x: current.x + current.width / 2, y: current.y + current.height / 2 },
    ));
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
        setViewport(panViewport(panSession.viewport, canvasSize, deltaX, deltaY));
        return;
      }
      const rawPoint = eventToWorld(e);
      const boundedPoint = clampWorldPoint(rawPoint, bounds);
      const snappedPoint = snapWorldPoint(boundedPoint);
      setMouseWorld(isInsideWorldBounds(rawPoint, bounds) ? rawPoint : null);
      if (draft) {
        // 绘制过程中对预览点做端点吸附，便于线段拼接
        setPreview(
          isLineTool(tool) || tool === 'circle' || tool === 'rect'
            ? clampWorldPoint(snapToEndpoint(snappedPoint, entities), bounds)
            : snappedPoint,
        );
      }
    },
    [bounds, canvasSize, draft, entities, eventToWorld, panSession, snapWorldPoint, tool],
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
        const radius = Math.min(
          dist([draft!.x, draft!.y], [p.x, p.y]),
          maxCircleRadius(draft!, bounds),
        );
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
    [tool, draft, entities, onChange, bounds],
  );

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      const rawPoint = eventToWorld(e);
      if (!isInsideWorldBounds(rawPoint, bounds)) return;
      const p = tool === 'select' || tool === 'eraser' ? rawPoint : snapWorldPoint(rawPoint);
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
        ? clampWorldPoint(snapToEndpoint(p, entities), bounds)
        : p;
      if (!draft) {
        setDraft(sp);
        setPreview(sp);
      } else {
        finishDraft(sp);
      }
    },
    [bounds, tool, draft, entities, onChange, onSelect, eventToWorld, finishDraft, snapWorldPoint, zoom],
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
  ) => {
    const a = toScreen(line.start[0], line.start[1]);
    const b = toScreen(line.end[0], line.end[1]);
    return (
      <line
        key={line.id}
        x1={a.x}
        y1={a.y}
        x2={b.x}
        y2={b.y}
        stroke={emphasized ? LINK_HIGHLIGHT : color}
        strokeWidth={emphasized ? strokeWidth + 2 : strokeWidth}
        strokeDasharray={dash}
        opacity={opacity}
        onMouseEnter={onEnter}
        onMouseLeave={onLeave}
        className={emphasized ? 'draw-line draw-line--hl' : 'draw-line'}
      />
    );
  };

  const renderCircle = (
    circle: DrawingCircle,
    color: string,
    strokeWidth: number,
    emphasized = false,
    onEnter?: () => void,
    onLeave?: () => void,
  ) => {
    const c = toScreen(circle.center[0], circle.center[1]);
    return (
      <circle
        key={circle.id}
        cx={c.x}
        cy={c.y}
        r={circle.radius * SCALE}
        stroke={emphasized ? LINK_HIGHLIGHT : color}
        strokeWidth={emphasized ? strokeWidth + 2 : strokeWidth}
        strokeDasharray={dashFor(circle.lineType)}
        fill="none"
        onMouseEnter={onEnter}
        onMouseLeave={onLeave}
        className={emphasized ? 'draw-line draw-line--hl' : 'draw-line'}
      />
    );
  };

  const dashFor = (t: LineType) => (t === 'hidden' ? '8 5' : t === 'center' ? '16 4 4 4' : '');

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

  const sheetTopLeft = toScreen(bounds.minX, bounds.maxY);
  const sheetWidth = (bounds.maxX - bounds.minX) * SCALE;
  const sheetHeight = (bounds.maxY - bounds.minY) * SCALE;
  const clipId = `drawing-area-${Q.id}`;

  return (
    <div className="canvas-wrap">
      <div className="canvas-toolbar">
        <LineToolbar tool={tool} onToolChange={onToolChange} />
        <div className="canvas-view-controls" role="toolbar" aria-label="画板缩放">
          <button className="tool-btn" type="button" onClick={() => changeZoom(zoom / 1.25)} disabled={zoom <= MIN_CANVAS_ZOOM} title="缩小画板">
            <ZoomOut size={15} />
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button className="tool-btn" type="button" onClick={() => changeZoom(zoom * 1.25)} disabled={zoom >= MAX_CANVAS_ZOOM} title="放大画板">
            <ZoomIn size={15} />
          </button>
          <button className="tool-btn" type="button" onClick={() => setViewport(fitViewport(canvasSize))} disabled={zoom === 1} title="适合画板">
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
        onMouseLeave={() => { setMouseWorld(null); finishPan(); }}
      >
        <defs>
          <clipPath id={clipId}>
            <rect x={sheetTopLeft.x} y={sheetTopLeft.y} width={sheetWidth} height={sheetHeight} />
          </clipPath>
        </defs>
        <rect x={0} y={0} width={width} height={height} className="canvas-viewport-bg" />
        <rect x={sheetTopLeft.x} y={sheetTopLeft.y} width={sheetWidth} height={sheetHeight} className="canvas-sheet" />
        <g clipPath={`url(#${clipId})`}>
        {gridLines.map((g, i) => (
          <line
            key={i}
            x1={g.x1}
            y1={g.y1}
            x2={g.x2}
            y2={g.y2}
            className="grid-line"
          />
        ))}
        {/* 标准答案叠加（可悬停联动，pointerEvents 需开启才能接收鼠标） */}
        {showOverlay &&
          Q.answerEntities.map((entity) => {
            const highlightId = answerHighlightMap[entity.id];
            const hovered = Boolean(highlightId) && hoverHighlightId === highlightId;
            const commonEvents = {
              pointerEvents: highlightId ? 'auto' as const : 'none' as const,
              onMouseEnter: highlightId ? () => onHoverHighlight(highlightId) : undefined,
              onMouseLeave: highlightId ? () => onHoverHighlight(null) : undefined,
              onClick: highlightId ? (event: React.MouseEvent) => {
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
          const hovered = Boolean(highlightId) && hoverHighlightId === highlightId;
          const onEnter = highlightId ? () => onHoverHighlight(highlightId) : undefined;
          const onLeave = highlightId ? () => onHoverHighlight(null) : undefined;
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
            highlightStudentId === ent.id ||
            (hoverHighlightId !== null && linkedHighlightId === hoverHighlightId);
          const onEnter = linkedHighlightId ? () => onHoverHighlight(linkedHighlightId) : undefined;
          const onLeave = linkedHighlightId ? () => onHoverHighlight(null) : undefined;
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
              )
            : renderCircle(
                ent,
                colorMap[ent.id] ?? '#1e293b',
                ent.lineType === 'visible' ? 1.8 : 1.4,
                emphasized,
                onEnter,
                onLeave,
              );
        })}
        {/* 正在绘制的预览 */}
        {draft && preview && tool === 'circle' && (
          <circle
            cx={toScreen(draft.x, draft.y).x}
            cy={toScreen(draft.x, draft.y).y}
            r={Math.max(0.5, Math.min(
              dist([draft.x, draft.y], [preview.x, preview.y]),
              maxCircleRadius(draft, bounds),
            ) * SCALE)}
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
      </svg>
      <div className="canvas-status">
        <span>工具：{toolName(tool)}</span>
        <span>线型：{lineTypeName(tool)}</span>
        <span>缩放：{Math.round(zoom * 100)}%</span>
        <span>
          坐标：{mouseWorld ? `(${mouseWorld.x.toFixed(1)}, ${mouseWorld.y.toFixed(1)}) mm` : '—'}
        </span>
        <span>操作：滚轮缩放 · 空格/中键拖动 · Delete 删除 · Ctrl+Z 撤销 · Esc 取消</span>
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
