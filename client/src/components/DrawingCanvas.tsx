// 电子画板：SVG 网格 + 画线/画圆/矩形/选择/橡皮擦/撤销/重做/清空 + 判题颜色 + 标准答案叠加
import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { Highlighter, Maximize2, Ruler, ZoomIn, ZoomOut } from 'lucide-react';
import type { DrawingArc, DrawingCircle, DrawingCurve, DrawingEllipse, DrawingEntity, DrawingLabel, DrawingLine, DrawingPath, DrawingPoint, GradeResult, LineType, Question, ToolName, ViewName } from '../types/drawing';
import { snapPoint, dist } from '../geometry/lineUtils';
import { buildEntityHighlightMap, buildStudentHighlightMap } from '../geometry/featureLinks';
import { svgToWorld, worldToSvg } from '../geometry/canvasCoordinates';
import { type CanvasViewport } from '../geometry/canvasViewport';
import { LineToolbar } from './LineToolbar';
import { buildProjectionLayout } from '../geometry/projectionLayout';
import { collectProjectionPoints, nearestProjectionPoint, projectSelectedPoints, type ProjectionPoint } from '../geometry/projectionPoints';
import { sampleSmoothCurve, smoothCurvePath } from '../geometry/smoothCurve';
import { sampleCurve } from '../geometry/sampleCurve';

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
const PROJECTION_POINT_SNAP_PX = 14;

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

/** 点到图元的距离：线段用垂距，圆用 |到圆心距离 - 半径|，标注/点用点距 */
function distToEntity(p: Pt, e: DrawingEntity): number {
  if (e.type === 'line') {
    return distToSegment(p, w2p(e.start), w2p(e.end));
  }
  if (e.type === 'label' || e.type === 'point') return dist([p.x, p.y], e.position);
  if (e.type === 'circle') return Math.abs(dist([p.x, p.y], e.center) - e.radius);
  if (e.type === 'curve') {
    const samples = sampleSmoothCurve(e.points.map(w2p));
    let nearest = Infinity;
    for (let index = 0; index < samples.length - 1; index += 1) {
      nearest = Math.min(nearest, distToSegment(p, samples[index], samples[index + 1]));
    }
    return nearest;
  }
  const points = sampleCurve(e);
  let best = Infinity;
  for (let index = 1; index < points.length; index += 1) {
    best = Math.min(best, distToSegment(p, w2p(points[index - 1]), w2p(points[index])));
  }
  return best;
}

/** 端点吸附：网格吸附后，再就近捕捉已画图元的端点/圆心，便于线段拼接 */
function snapToEndpoint(p: Pt, ents: DrawingEntity[]): Pt {
  let best = p;
  let bestD = SNAP_TOL;
  for (const e of ents) {
    const pts: Pt[] = e.type === 'line'
      ? [w2p(e.start), w2p(e.end)]
      : e.type === 'circle'
        ? [w2p(e.center)]
        : e.type === 'label' || e.type === 'point'
          ? [w2p(e.position)]
          : e.type === 'arc' || e.type === 'ellipse'
            ? [w2p(e.center)]
            : e.points.map(w2p);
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

function lineTypeForTool(tool: ToolName): LineType {
  return tool === 'hidden' ? 'hidden' : tool === 'center' ? 'center' : 'visible';
}

function initialViewport(size: { width: number; height: number }, zoom = DEFAULT_BOARD_ZOOM): CanvasViewport {
  const width = size.width / zoom;
  const height = size.height / zoom;
  return { x: (size.width - width) / 2, y: (size.height - height) / 2, width, height };
}

function formatGridLength(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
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
  const givenViews = useMemo(
    () => (Object.keys(Q.givenViews) as ViewName[]).filter((view) => Q.givenViews[view] !== undefined),
    [Q.givenViews],
  );
  const projectionPointsByView = useMemo(() => {
    const result: Partial<Record<ViewName, ProjectionPoint[]>> = {};
    for (const view of givenViews) result[view] = collectProjectionPoints(Q.givenViews[view] ?? []);
    return result;
  }, [Q.givenViews, givenViews]);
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
  const [curveDraft, setCurveDraft] = useState<Pt[]>([]);
  const [pathDraft, setPathDraft] = useState<Pt[]>([]);
  const [drawingLineType, setDrawingLineType] = useState<LineType>(() => lineTypeForTool(tool));
  const [mouseWorld, setMouseWorld] = useState<Pt | null>(null);
  const [snapPreview, setSnapPreview] = useState<Pt | null>(null);
  const [hoveredProjectionPoint, setHoveredProjectionPoint] = useState<{ view: ViewName; point: ProjectionPoint } | null>(null);
  const [projectionSelections, setProjectionSelections] = useState<Partial<Record<ViewName, ProjectionPoint>>>({});
  const [measureMode, setMeasureMode] = useState(false);
  const [measurement, setMeasurement] = useState<MeasurementSelection | null>(null);
  const [viewport, setViewport] = useState<CanvasViewport>(() => initialViewport(canvasSize));
  const [panSession, setPanSession] = useState<PanSession | null>(null);
  const zoom = canvasSize.width / viewport.width;
  const projectedTargetPoint = useMemo(
    () => projectSelectedPoints(Q.targetView, projectionSelections),
    [Q.targetView, projectionSelections],
  );
  const selectedLine = useMemo(() => {
    const entity = entities.find((item) => item.id === selectedId);
    return entity?.type === 'line' ? entity : null;
  }, [entities, selectedId]);
  const selectedCircle = useMemo(() => {
    const entity = entities.find((item) => item.id === selectedId);
    return entity?.type === 'circle' ? entity : null;
  }, [entities, selectedId]);
  const [lineLengthInput, setLineLengthInput] = useState('');
  const [circleRadiusInput, setCircleRadiusInput] = useState('');

  useEffect(() => {
    setViewport(initialViewport(canvasSize));
  }, [Q.id, Q.targetView, canvasSize]);

  useEffect(() => {
    setProjectionSelections({});
    setHoveredProjectionPoint(null);
    setCurveDraft([]);
  }, [Q.id, Q.targetView, Q.givenViews]);

  useEffect(() => {
    if (tool !== 'curve') {
      setCurveDraft([]);
    }
    if (tool !== 'polyline' && tool !== 'spline') {
      setPathDraft([]);
    }
  }, [tool]);

  useEffect(() => {
    if (isLineTool(tool)) setDrawingLineType(lineTypeForTool(tool));
  }, [tool]);

  useEffect(() => {
    if (!selectedLine) {
      setLineLengthInput('');
      return;
    }
    setLineLengthInput(formatGridLength(dist(selectedLine.start, selectedLine.end) / gridStep));
  }, [gridStep, selectedLine]);

  useEffect(() => {
    if (!selectedCircle) {
      setCircleRadiusInput('');
      return;
    }
    setCircleRadiusInput(formatGridLength(selectedCircle.radius / gridStep));
  }, [gridStep, selectedCircle]);

  const applyLineLength = useCallback(() => {
    if (!selectedLine) return;
    const requestedGrids = Number(lineLengthInput);
    if (!Number.isFinite(requestedGrids) || requestedGrids <= 0) return;
    const dx = selectedLine.end[0] - selectedLine.start[0];
    const dy = selectedLine.end[1] - selectedLine.start[1];
    const currentLength = Math.hypot(dx, dy);
    if (currentLength < 1e-8) return;
    const requestedLength = requestedGrids * gridStep;
    const updated: DrawingLine = {
      ...selectedLine,
      // 保持第一次落笔的起点；仅沿原方向移动终点。
      end: [
        selectedLine.start[0] + (dx / currentLength) * requestedLength,
        selectedLine.start[1] + (dy / currentLength) * requestedLength,
      ],
    };
    onChange(entities.map((entity) => entity.id === selectedLine.id ? updated : entity));
  }, [entities, gridStep, lineLengthInput, onChange, selectedLine]);

  const applyCircleRadius = useCallback(() => {
    if (!selectedCircle) return;
    const requestedGrids = Number(circleRadiusInput);
    if (!Number.isFinite(requestedGrids) || requestedGrids <= 0) return;
    const updated: DrawingCircle = {
      ...selectedCircle,
      radius: requestedGrids * gridStep,
    };
    onChange(entities.map((entity) => entity.id === selectedCircle.id ? updated : entity));
  }, [circleRadiusInput, entities, gridStep, onChange, selectedCircle]);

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

  /** 在任一已知视图中查找光标附近的端点、圆心或交点。 */
  const specialPointAtEvent = useCallback((e: React.MouseEvent) => {
    const boardPoint = eventToBoard(e);
    const tolerance = PROJECTION_POINT_SNAP_PX / (SCALE * zoom);
    let best: { view: ViewName; point: ProjectionPoint; distance: number } | null = null;
    for (const view of givenViews) {
      const placement = layout.placements[view];
      const localPoint = { x: boardPoint.x - placement.x, y: boardPoint.y - placement.y };
      const point = nearestProjectionPoint(localPoint, projectionPointsByView[view] ?? [], tolerance);
      if (!point) continue;
      const distance = Math.hypot(localPoint.x - point.x, localPoint.y - point.y);
      if (!best || distance < best.distance) best = { view, point, distance };
    }
    return best ? { view: best.view, point: best.point } : null;
  }, [eventToBoard, givenViews, layout.placements, projectionPointsByView, zoom]);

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
      const specialPoint = specialPointAtEvent(e);
      const snappedPoint = snapWorldPoint(rawPoint);
      setMouseWorld(rawPoint);
      setHoveredProjectionPoint(specialPoint);
      const endpointPoint = snapToEndpoint(snappedPoint, entities);
      setSnapPreview(
        !specialPoint && (endpointPoint.x !== rawPoint.x || endpointPoint.y !== rawPoint.y)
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
      if (tool === 'curve' && curveDraft.length > 0) {
        setPreview(snapToEndpoint(snappedPoint, entities));
      }
      if ((tool === 'polyline' || tool === 'spline') && pathDraft.length > 0) {
        setPreview(snapWorldPoint(rawPoint));
      }
    },
    [curveDraft.length, draft, entities, eventToWorld, panSession, pathDraft.length, snapWorldPoint, specialPointAtEvent, tool],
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
          onSelect(nl.id);
        }
      } else if (tool === 'circle') {
        const radius = dist([draft!.x, draft!.y], [p.x, p.y]);
        if (radius > 0.1) {
          const nc: DrawingCircle = {
            id: makeId(),
            type: 'circle',
            center: [draft!.x, draft!.y],
            radius,
            lineType: drawingLineType,
            featureId: '',
            label: '',
            scoreWeight: 0,
          };
          onChange([...entities, nc]);
          onSelect(nc.id);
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
            lineType: drawingLineType,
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
      } else if (tool === 'ellipse') {
        const radiusX = Math.abs(p.x - draft!.x);
        const radiusY = Math.abs(p.y - draft!.y);
        if (radiusX > 0.1 && radiusY > 0.1) {
          const ellipse: DrawingEllipse = { id: makeId(), type: 'ellipse', center: [draft!.x, draft!.y], radiusX, radiusY, rotationDeg: 0, lineType: drawingLineType, featureId: '', label: '', scoreWeight: 0 };
          onChange([...entities, ellipse]);
          onSelect(ellipse.id);
        }
      } else if (tool === 'arc') {
        const radius = dist([draft!.x, draft!.y], [p.x, p.y]);
        if (radius > 0.1) {
          const startAngleDeg = Number(window.prompt('圆弧起始角（度）：', '0'));
          const endAngleDeg = Number(window.prompt('圆弧终止角（度）：', '180'));
          if (Number.isFinite(startAngleDeg) && Number.isFinite(endAngleDeg)) {
            const arc: DrawingArc = { id: makeId(), type: 'arc', center: [draft!.x, draft!.y], radius, startAngleDeg, endAngleDeg, lineType: drawingLineType, featureId: '', label: '', scoreWeight: 0 };
            onChange([...entities, arc]);
            onSelect(arc.id);
          }
        }
      } else if (tool === 'label') {
        // 标注工具：单次点击放置字母标注（默认 p'，可改写）。
        const text = window.prompt('标注字母（如 p\'、p\'\'、A、B）：', 'p\'');
        if (text && text.trim()) {
          const nl: DrawingLabel = {
            id: makeId(),
            type: 'label',
            position: [p.x, p.y],
            text: text.trim(),
            featureId: '',
            label: text.trim(),
            scoreWeight: 0,
          };
          onChange([...entities, nl]);
          onSelect(nl.id);
        }
      }
      setDraft(null);
      setPreview(null);
    },
    [tool, draft, drawingLineType, entities, onChange, onSelect],
  );

  const finishCurve = useCallback(() => {
    if (curveDraft.length < 3) return;
    const curve: DrawingCurve = {
      id: makeId(),
      type: 'curve',
      points: curveDraft.map((point) => [point.x, point.y]),
      lineType: drawingLineType,
      featureId: '',
      label: '',
      scoreWeight: 0,
    };
    onChange([...entities, curve]);
    onSelect(curve.id);
    setCurveDraft([]);
    setPreview(null);
  }, [curveDraft, drawingLineType, entities, onChange, onSelect]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && tool === 'curve' && curveDraft.length >= 3 && !isTextInput(event.target)) {
        event.preventDefault();
        finishCurve();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [curveDraft.length, finishCurve, tool]);

  /** 双击结束折线/样条（至少两个点）。 */
  const handleDoubleClick = useCallback((event: React.MouseEvent) => {
    if (tool !== 'polyline' && tool !== 'spline') return;
    event.preventDefault();
    event.stopPropagation();
    const raw = snapWorldPoint(eventToWorld(event));
    const points = [...pathDraft];
    const last = points[points.length - 1];
    if (!last || last.x !== raw.x || last.y !== raw.y) points.push(raw);
    if (points.length >= 2) {
      const path: DrawingPath = { id: makeId(), type: tool, points: points.map((point) => [point.x, point.y]), lineType: drawingLineType, featureId: '', label: '', scoreWeight: 0 };
      onChange([...entities, path]);
      onSelect(path.id);
    }
    setPathDraft([]);
  }, [drawingLineType, entities, eventToWorld, onChange, onSelect, pathDraft, snapWorldPoint, tool]);

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      const specialPoint = specialPointAtEvent(e);
      if (specialPoint && !measureMode) {
        // 已知视图上的关键点优先作为投影取点，不会误写到待补视图。
        setProjectionSelections((current) => ({ ...current, [specialPoint.view]: specialPoint.point }));
        setDraft(null);
        setPreview(null);
        return;
      }
      const rawPoint = eventToWorld(e);
      const snappedCurvePoint = snapToEndpoint(snapWorldPoint(rawPoint), entities);
      if (tool === 'curve') {
        setCurveDraft((points) => [...points, snappedCurvePoint]);
        setPreview(null);
        return;
      }
      if (tool === 'polyline' || tool === 'spline') {
        setPathDraft((current) => [...current, snapWorldPoint(rawPoint)]);
        return;
      }
      // 标注工具：单次点击直接放置，不需要两点。
      if (tool === 'label') {
        finishDraft(snapWorldPoint(rawPoint));
        return;
      }
      if (tool === 'point') {
        const position = snapWorldPoint(rawPoint);
        const visibility = window.confirm('该点在当前视图中是否不可见？\n确定=不可见，取消=可见') ? 'hidden' : 'visible';
        const point: DrawingPoint = { id: makeId(), type: 'point', position: [position.x, position.y], visibility, featureId: '', label: '', scoreWeight: 0 };
        onChange([...entities, point]);
        onSelect(point.id);
        return;
      }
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
      const sp = isLineTool(tool) || tool === 'circle' || tool === 'arc' || tool === 'ellipse' || tool === 'rect'
        ? snapToEndpoint(p, entities)
        : p;
      if (!draft) {
        setDraft(sp);
        setPreview(sp);
      } else {
        finishDraft(sp);
      }
    },
    [tool, draft, entities, measureMode, onChange, onSelect, eventToWorld, finishDraft, snapWorldPoint, specialPointAtEvent, zoom],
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
    if (entity.type === 'label') {
      const p = toScreenForView(view, entity.position[0], entity.position[1]);
      return (
        <g key={`given-${view}-${entity.id}`}>
          <circle cx={p.x} cy={p.y} r={12} fill="transparent" pointerEvents="stroke" {...events} />
          <text x={p.x} y={p.y} fontSize={13} fontWeight={700} textAnchor="middle" dominantBaseline="central" className="given-entity" fill={highlighted ? LINK_HIGHLIGHT : '#334155'} pointerEvents="none">{entity.text}</text>
        </g>
      );
    }
    if (entity.type === 'point') {
      const p = toScreenForView(view, entity.position[0], entity.position[1]);
      return (
        <g key={`given-${view}-${entity.id}`}>
          <circle cx={p.x} cy={p.y} r={9} fill="transparent" pointerEvents="stroke" {...events} />
          <circle cx={p.x} cy={p.y} r={3.5} fill={highlighted ? LINK_HIGHLIGHT : '#1e293b'} className="given-entity" pointerEvents="none" />
        </g>
      );
    }
    if (entity.type === 'circle') {
      const center = toScreenForView(view, entity.center[0], entity.center[1]);
      return (
        <g key={`given-${view}-${entity.id}`}>
          <circle cx={center.x} cy={center.y} r={entity.radius * SCALE} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" {...events} />
          <circle cx={center.x} cy={center.y} r={entity.radius * SCALE} fill="none" stroke={highlighted ? LINK_HIGHLIGHT : '#1e293b'} strokeWidth={highlighted ? 3.2 : 1.8} strokeDasharray={dashFor(entity.lineType)} className="given-entity" pointerEvents="none" />
        </g>
      );
    }
    if (entity.type === 'curve') {
      const points = entity.points.map(([x, y]) => toScreenForView(view, x, y));
      return <path key={`given-${view}-${entity.id}`} d={smoothCurvePath(points)} fill="none" stroke={highlighted ? LINK_HIGHLIGHT : '#1e293b'} strokeWidth={highlighted ? 3.2 : 1.8} strokeDasharray={dashFor(entity.lineType)} className="given-entity" pointerEvents="none" />;
    }
    if (entity.type !== 'line') {
      const points = sampleCurve(entity).map(([x, y]) => toScreenForView(view, x, y));
      return <polyline key={`given-${view}-${entity.id}`} points={points.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={highlighted ? LINK_HIGHLIGHT : '#1e293b'} strokeWidth={highlighted ? 3.2 : 1.8} strokeDasharray={dashFor(entity.lineType)} className="given-entity" pointerEvents="none" />;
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

  const renderCurve = (
    curve: DrawingCurve,
    color: string,
    strokeWidth: number,
    opacity = 1,
    emphasized = false,
  ) => {
    const screenPoints = curve.points.map(([x, y]) => toScreen(x, y));
    return (
      <g key={curve.id}>
        <path
          d={smoothCurvePath(screenPoints)}
          fill="none"
          stroke={emphasized ? LINK_HIGHLIGHT : color}
          strokeWidth={emphasized ? strokeWidth + 2 : strokeWidth}
          strokeDasharray={dashFor(curve.lineType)}
          opacity={opacity}
          className={emphasized ? 'draw-line draw-line--hl' : 'draw-line'}
          pointerEvents="none"
        />
      </g>
    );
  };

  /** 圆弧/椭圆/折线/样条：按采样点渲染为 polyline。 */
  const renderSampledPath = (
    entity: DrawingArc | DrawingEllipse | DrawingPath,
    color: string,
    strokeWidth: number,
    opacity = 1,
    emphasized = false,
  ) => {
    const points = sampleCurve(entity).map(([x, y]) => toScreen(x, y));
    return (
      <polyline
        key={entity.id}
        points={points.map((p) => `${p.x},${p.y}`).join(' ')}
        fill="none"
        stroke={emphasized ? LINK_HIGHLIGHT : color}
        strokeWidth={emphasized ? strokeWidth + 2 : strokeWidth}
        strokeDasharray={dashFor(entity.lineType)}
        opacity={opacity}
        className={emphasized ? 'draw-line draw-line--hl' : 'draw-line'}
        pointerEvents="none"
      />
    );
  };

  const renderLabel = (
    label: DrawingLabel,
    color: string,
    emphasized = false,
  ) => {
    const p = toScreen(label.position[0], label.position[1]);
    return (
      <text
        key={label.id}
        x={p.x}
        y={p.y}
        fontSize={14}
        fontWeight={emphasized ? 700 : 600}
        fill={emphasized ? LINK_HIGHLIGHT : color}
        textAnchor="middle"
        dominantBaseline="central"
        pointerEvents="none"
        className="draw-label"
      >
        {label.text}
      </text>
    );
  };

  const renderPoint = (point: DrawingPoint, color: string, emphasized = false) => {
    const p = toScreen(point.position[0], point.position[1]);
    return <circle key={point.id} cx={p.x} cy={p.y} r={emphasized ? 5 : 3.5} fill={emphasized ? LINK_HIGHLIGHT : color} pointerEvents="none" />;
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
        <rect x={x - 132} y={y - 45} width={264} height={66} rx={7} className="measurement__label-bg" />
        <text x={x} y={y + 10} className="measurement__label" textAnchor="middle">{label}</text>
        </g>
      );
    }
    if (entity.type !== 'circle') return null;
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
        <rect x={labelPoint.x - 132} y={labelPoint.y - 48} width={264} height={66} rx={7} className="measurement__label-bg" />
        <text x={labelPoint.x} y={labelPoint.y + 9} className="measurement__label" textAnchor="middle">{label}</text>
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

  const renderProjectionGuides = () => {
    if (Q.projectionMethod !== 'first_angle' || Q.targetView !== 'left' || !projectedTargetPoint) return null;
    const frontPoint = projectionSelections.front;
    const topPoint = projectionSelections.top;
    if (!frontPoint || !topPoint) return null;
    const fromFront = toScreenForView('front', frontPoint.x, frontPoint.y);
    const fromTop = toScreenForView('top', topPoint.x, topPoint.y);
    const target = toScreen(projectedTargetPoint.x, projectedTargetPoint.y);
    const turn = boardToScreen(
      layout.placements.left.x - topPoint.y,
      layout.placements.top.y + topPoint.y,
    );
    return (
      <g className="projection-guide" pointerEvents="none">
        <line x1={fromFront.x} y1={fromFront.y} x2={target.x} y2={target.y} />
        <path d={`M ${fromTop.x} ${fromTop.y} L ${turn.x} ${turn.y} L ${target.x} ${target.y}`} />
      </g>
    );
  };

  const renderProjectionPoints = () => {
    const samePoint = (a: ProjectionPoint | undefined, b: ProjectionPoint) =>
      Boolean(a && Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01);
    return (
      <g className="projection-points" pointerEvents="none">
        {givenViews.flatMap((view) => (projectionPointsByView[view] ?? []).map((point, index) => {
          const screenPoint = toScreenForView(view, point.x, point.y);
          const selected = samePoint(projectionSelections[view], point);
          const hovered = hoveredProjectionPoint?.view === view && samePoint(hoveredProjectionPoint.point, point);
          return (
            <circle
              key={`projection-source-${view}-${index}`}
              cx={screenPoint.x}
              cy={screenPoint.y}
              r={selected ? 5.5 : hovered ? 4.4 : 2.1}
              className={selected ? 'projection-point projection-point--selected' : hovered ? 'projection-point projection-point--hovered' : 'projection-point'}
            />
          );
        }))}
        {projectedTargetPoint && (() => {
          const target = toScreen(projectedTargetPoint.x, projectedTargetPoint.y);
          return (
            <g className="projection-target-point">
              <circle cx={target.x} cy={target.y} r={9} />
              <circle cx={target.x} cy={target.y} r={4.7} />
              <text x={target.x + 12} y={target.y - 10}>投影点</text>
            </g>
          );
        })()}
      </g>
    );
  };

  const activeLineType = drawingLineType;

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

  const givenSheets = givenViews.map((view) => ({ view }));

  return (
    <div className="canvas-wrap">
      <div className="canvas-toolbar">
        <div className="canvas-toolbar__primary">
          <div className="canvas-toolbar__tools">
            <LineToolbar tool={tool} activeLineType={drawingLineType} onToolChange={onToolChange} />
          </div>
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
        <div className="canvas-toolbar__secondary">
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
          <button
            className="tool-btn"
            type="button"
            onClick={() => setProjectionSelections({})}
            disabled={Object.keys(projectionSelections).length === 0}
            title="清除已选的投影点"
          >
            清除投影点
          </button>
          {tool === 'curve' && (
            <>
              <button className="tool-btn" type="button" onClick={finishCurve} disabled={curveDraft.length < 3} title="至少三个控制点后完成曲线">
                完成曲线
              </button>
            </>
          )}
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
        onDoubleClick={handleDoubleClick}
        onMouseLeave={() => { setMouseWorld(null); setSnapPreview(null); setHoveredProjectionPoint(null); finishPan(); }}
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
        {givenSheets.map(({ view }) => {
          const b = Q.bounds[view];
          const topCenter = toScreenForView(view, (b.minX + b.maxX) / 2, b.maxY);
          return (
            <g key={`given-${view}`}>
              {(Q.givenViews[view] ?? []).map((entity) => renderGivenEntity(entity, view))}
              <text
                x={topCenter.x}
                y={topCenter.y - 12}
                className="given-view-label"
                textAnchor="middle"
                pointerEvents="none"
              >{projectionViewName(view)}</text>
            </g>
          );
        })}
        {renderProjectionPoints()}
        {renderProjectionGuides()}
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
    if (entity.type === 'curve') {
              const points = entity.points.map(([x, y]) => toScreen(x, y));
              return <path key={`ov-${entity.id}`} d={smoothCurvePath(points)} fill="none" stroke={hovered ? LINK_HIGHLIGHT : Q.colors.overlay} strokeWidth={hovered ? 4 : 2.5} strokeDasharray={dashFor(entity.lineType)} opacity={overlayOpacity} {...commonEvents} />;
            }
            if (entity.type === 'label') {
              const p = toScreen(entity.position[0], entity.position[1]);
              return (
                <text
                  key={`ov-${entity.id}`}
                  x={p.x}
                  y={p.y}
                  fontSize={15}
                  fontWeight={700}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={hovered ? LINK_HIGHLIGHT : Q.colors.overlay}
                  opacity={overlayOpacity}
                  {...commonEvents}
                >
                  {entity.text}
                </text>
              );
            }
            if (entity.type === 'point') {
              const p = toScreen(entity.position[0], entity.position[1]);
              return <circle key={`ov-${entity.id}`} cx={p.x} cy={p.y} r={hovered ? 5 : 3.5} fill={hovered ? LINK_HIGHLIGHT : Q.colors.overlay} opacity={overlayOpacity} {...commonEvents} />;
            }
            if (entity.type !== 'line') {
              const points = sampleCurve(entity).map(([x, y]) => {
                const p = toScreen(x, y);
                return `${p.x},${p.y}`;
              }).join(' ');
              return <polyline key={`ov-${entity.id}`} points={points} fill="none" stroke={hovered ? LINK_HIGHLIGHT : Q.colors.overlay} strokeWidth={hovered ? 4 : 2.5} strokeDasharray={dashFor(entity.lineType)} opacity={overlayOpacity} {...commonEvents} />;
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
          if (entity.type === 'line') return renderLine(
                entity,
                hovered ? LINK_HIGHLIGHT : Q.colors.missing,
                2.5,
                dashFor(entity.lineType),
                0.55,
                hovered,
                onEnter,
                onLeave,
              );
          if (entity.type === 'circle') return renderCircle(
                entity,
                hovered ? LINK_HIGHLIGHT : Q.colors.missing,
                2.5,
                hovered,
                onEnter,
                onLeave,
              );
          if (entity.type === 'label') {
            return (
              <text
                key={`miss-${entity.id}`}
                x={toScreen(entity.position[0], entity.position[1]).x}
                y={toScreen(entity.position[0], entity.position[1]).y}
                fontSize={14}
                fontWeight={hovered ? 700 : 600}
                textAnchor="middle"
                dominantBaseline="central"
                fill={hovered ? LINK_HIGHLIGHT : Q.colors.missing}
                opacity={0.55}
              >
                {entity.text}
              </text>
            );
          }
          if (entity.type === 'point') {
            const p = toScreen(entity.position[0], entity.position[1]);
            return <circle key={`miss-${entity.id}`} cx={p.x} cy={p.y} r={hovered ? 5 : 3.5} fill={hovered ? LINK_HIGHLIGHT : Q.colors.missing} opacity={0.55} />;
          }
          if (entity.type === 'curve') return renderCurve(entity, hovered ? LINK_HIGHLIGHT : Q.colors.missing, 2.5, 0.55, hovered);
          return renderSampledPath(entity, hovered ? LINK_HIGHLIGHT : Q.colors.missing, 2.5, 0.55, hovered);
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
          if (ent.type === 'line') return renderLine(
                ent,
                colorMap[ent.id] ?? '#1e293b',
                ent.lineType === 'visible' ? 1.8 : 1.4,
                dashFor(ent.lineType),
                1,
                emphasized,
                onEnter,
                onLeave,
                measureMode ? () => selectMeasurement(ent, Q.targetView) : undefined,
              );
          if (ent.type === 'circle') return renderCircle(
                ent,
                colorMap[ent.id] ?? '#1e293b',
                ent.lineType === 'visible' ? 1.8 : 1.4,
                emphasized,
                onEnter,
                onLeave,
                measureMode ? () => selectMeasurement(ent, Q.targetView) : undefined,
              );
          if (ent.type === 'label') return renderLabel(ent, colorMap[ent.id] ?? '#1e293b', emphasized);
          if (ent.type === 'point') return renderPoint(ent, colorMap[ent.id] ?? '#1e293b', emphasized);
          if (ent.type === 'curve') return renderCurve(ent, colorMap[ent.id] ?? '#1e293b', ent.lineType === 'visible' ? 1.8 : 1.4, 1, emphasized);
          return renderSampledPath(ent, colorMap[ent.id] ?? '#1e293b', ent.lineType === 'visible' ? 1.8 : 1.4, 1, emphasized);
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
        {curveDraft.length > 0 && tool === 'curve' && (
          <g className="curve-preview" pointerEvents="none">
            <path d={smoothCurvePath([...curveDraft, ...(preview ? [preview] : [])].map((point) => toScreen(point.x, point.y)))} fill="none" strokeDasharray={dashFor(activeLineType)} />
            {curveDraft.map((point, index) => {
              const screenPoint = toScreen(point.x, point.y);
              return <circle key={`curve-draft-${index}`} cx={screenPoint.x} cy={screenPoint.y} r={4.4} />;
            })}
          </g>
        )}
        {pathDraft.length > 0 && (tool === 'polyline' || tool === 'spline') && (
          <polyline
            points={[...pathDraft, ...(preview ? [preview] : [])].map((point) => {
              const p = toScreen(point.x, point.y);
              return `${p.x},${p.y}`;
            }).join(' ')}
            className="preview-line"
            fill="none"
            pointerEvents="none"
          />
        )}
        </g>
        {renderMeasurement()}
      </svg>
      {selectedLine && (
        <div className="line-length-editor" aria-label="调整选中线段长度">
          <span>已选线段</span>
          <label htmlFor="line-length-input">长度</label>
          <input
            id="line-length-input"
            type="number"
            min="0.1"
            step="0.1"
            inputMode="decimal"
            value={lineLengthInput}
            onChange={(event) => setLineLengthInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') applyLineLength();
            }}
            aria-label="线段长度，单位为格"
          />
          <span>格</span>
          <button className="tool-btn" type="button" onClick={applyLineLength} title="固定起点，将终点调整到指定长度">
            应用
          </button>
          <span className="line-length-editor__hint">起点固定，终点沿原方向调整</span>
        </div>
      )}
      {selectedCircle && (
        <div className="line-length-editor" aria-label="调整选中圆的半径">
          <span>已选圆</span>
          <label htmlFor="circle-radius-input">半径</label>
          <input
            id="circle-radius-input"
            type="number"
            min="0.1"
            step="0.1"
            inputMode="decimal"
            value={circleRadiusInput}
            onChange={(event) => setCircleRadiusInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') applyCircleRadius();
            }}
            aria-label="圆半径，单位为格"
          />
          <span>格</span>
          <button className="tool-btn" type="button" onClick={applyCircleRadius} title="固定圆心，将半径调整到指定数值">
            应用
          </button>
          <span className="line-length-editor__hint">圆心固定，单位为格</span>
        </div>
      )}
      <div className="canvas-status">
        <span>工具：{toolName(tool)}</span>
        <span>线型：{lineTypeName(tool)}</span>
        <span>缩放：{Math.round(zoom * 100)}%</span>
        <span>测量单位：格</span>
        <span>
          坐标：{mouseWorld ? `(${mouseWorld.x.toFixed(1)}, ${mouseWorld.y.toFixed(1)}) mm` : '—'}
        </span>
        <span>测量：打开后点线看长度、点圆看半径；读数单位为格</span>
        <span>
          投影取点：{Object.keys(projectionSelections).length === 0
            ? '在两张已知图中各点一个对应的拐点、端点或交点'
            : `${Object.keys(projectionSelections).map((view) => projectionViewName(view as ViewName)).join(' + ')}${projectedTargetPoint ? ' → 已在待补视图标出' : ' → 请在另一张已知图点击对应点'}`}
        </span>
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
  if (t === 'curve') return '曲线';
  if (t === 'arc') return '圆弧';
  if (t === 'ellipse') return '椭圆';
  if (t === 'polyline') return '折线';
  if (t === 'spline') return '样条曲线';
  if (t === 'point') return '点';
  if (t === 'rect') return '矩形';
  if (t === 'label') return '字母标注';
  if (t === 'eraser') return '橡皮擦';
  return '选择';
}

function lineTypeName(t: ToolName): string {
  if (t === 'hidden') return '虚线';
  if (t === 'center') return '中心线';
  if (t === 'visible' || t === 'circle' || t === 'arc' || t === 'ellipse' || t === 'polyline' || t === 'spline' || t === 'rect') return '可见轮廓线';
  if (t === 'point') return '可见性点';
  if (t === 'label') return '标注字母';
  return '—';
}

function projectionViewName(view: ViewName): string {
  if (view === 'front') return '主视图';
  if (view === 'top') return '俯视图';
  return '左视图';
}
