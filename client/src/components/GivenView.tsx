// 已知视图：按题目数据渲染，支持悬停跨视图联动高亮 + 点击 3D 联动
import { useMemo, useRef } from 'react';
import type { DrawingEntity, LineType, Question, ViewName } from '../types/drawing';
import { buildEntityHighlightMap } from '../geometry/featureLinks';
import { sampleSmoothCurve, smoothCurvePath } from '../geometry/smoothCurve';
import { sampleCurve } from '../geometry/sampleCurve';

interface Props {
  question: Question;
  view: ViewName;
  activeHighlightId: string | null;
  hoverHighlightId: string | null;
  onSelectHighlight: (highlightId: string) => void;
  onHoverHighlight: (highlightId: string | null) => void;
  title: string;
}

interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const MARGIN = 12;
const HIT_TOLERANCE_PX = 12;

export function GivenView({
  question,
  view,
  activeHighlightId,
  hoverHighlightId,
  onSelectHighlight,
  onHoverHighlight,
  title,
}: Props) {
  const entities = question.givenViews[view] ?? [];
  const bounds = question.bounds[view] as Bounds;
  const svgRef = useRef<SVGSVGElement>(null);
  const pointerHighlightRef = useRef<string | null>(null);
  const highlightByEntity = useMemo(
    () => buildEntityHighlightMap(question.highlightGroups, view),
    [question.highlightGroups, view],
  );

  const width = (bounds.maxX - bounds.minX + MARGIN * 2) * 2.2;
  const height = (bounds.maxY - bounds.minY + MARGIN * 2) * 2.2;

  const toScreen = (x: number, y: number) => ({
    x: (x - bounds.minX + MARGIN) * 2.2,
    y: height - (y - bounds.minY + MARGIN) * 2.2,
  });

  const gridLines = useMemo(() => {
    const lines: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    const g = question.snapGrid;
    for (let gx = Math.floor(bounds.minX / g) * g; gx <= bounds.maxX; gx += g) {
      const a = toScreen(gx, bounds.minY);
      const b = toScreen(gx, bounds.maxY);
      lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
    for (let gy = Math.floor(bounds.minY / g) * g; gy <= bounds.maxY; gy += g) {
      const a = toScreen(bounds.minX, gy);
      const b = toScreen(bounds.maxX, gy);
      lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
    return lines;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question.id, view]);

  const dashFor = (t: LineType) =>
    t === 'hidden' ? '6 4' : t === 'center' ? '14 3 3 3' : '';

  const setPointerHighlight = (next: string | null) => {
    if (pointerHighlightRef.current === next) return;
    pointerHighlightRef.current = next;
    onHoverHighlight(next);
    if (svgRef.current) svgRef.current.style.cursor = next ? 'pointer' : 'default';
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return;

    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const local = point.matrixTransform(matrix.inverse());
    const scaleX = Math.hypot(matrix.a, matrix.b);
    const scaleY = Math.hypot(matrix.c, matrix.d);
    const tolerance = HIT_TOLERANCE_PX / Math.max(0.001, Math.min(scaleX, scaleY));

    let nearestId: string | null = null;
    let nearestDistance = tolerance;
    for (const entity of entities) {
      const highlightId = highlightByEntity[entity.id];
      if (!highlightId) continue;
      const distance = entityDistance(local.x, local.y, entity, toScreen);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestId = highlightId;
      }
    }
    setPointerHighlight(nearestId);
  };

  const handlePointerLeave = () => setPointerHighlight(null);

  const handleClick = () => {
    if (pointerHighlightRef.current) onSelectHighlight(pointerHighlightRef.current);
  };

  const renderEntity = (e: DrawingEntity) => {
    const highlightId = highlightByEntity[e.id];
    // 同一高亮组可以由一条重要线或多条线组成的线框触发。
    const active = Boolean(highlightId) && (
      activeHighlightId === highlightId || hoverHighlightId === highlightId
    );
    const lineType = 'lineType' in e ? e.lineType : 'visible';
    const stroke = active ? '#0284c7' : e.featureId.includes('bore') ? '#334155' : '#1e293b';
    const sw = active ? 3 : lineType === 'center' ? 1 : lineType === 'hidden' ? 1.4 : 1.8;
    const common = {
      stroke,
      strokeWidth: sw,
      strokeDasharray: dashFor(lineType),
      className: 'given-entity',
      pointerEvents: 'none',
      'data-feature': e.featureId,
      'data-highlight': highlightId,
    } as const;
    if (e.type === 'circle') {
      const c = toScreen(e.center[0], e.center[1]);
      return <circle key={e.id} cx={c.x} cy={c.y} r={e.radius * 2.2} fill="none" {...common} />;
    }
    if (e.type === 'curve') {
      return <path key={e.id} d={smoothCurvePath(e.points.map(([x, y]) => toScreen(x, y)))} fill="none" {...common} />;
    }
    if (e.type !== 'line' && e.type !== 'label' && e.type !== 'point') {
      const sampled = sampleCurve(e).map(([x, y]) => toScreen(x, y));
      return <polyline key={e.id} points={sampled.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" {...common} />;
    }
    if (e.type !== 'line') return null;
    const a = toScreen(e.start[0], e.start[1]);
    const b = toScreen(e.end[0], e.end[1]);
    return <line key={e.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} {...common} />;
  };

  return (
    <div className="given-view">
      <div className="given-view__title">{title}</div>
      <svg
        ref={svgRef}
        className="given-view__svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${title}已知图元，可点击查看三维结构`}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onClick={handleClick}
      >
        <rect x={0} y={0} width={width} height={height} className="canvas-bg" />
        {gridLines.map((g, i) => (
          <line key={i} x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} className="grid-line" />
        ))}
        {entities.map(renderEntity)}
      </svg>
    </div>
  );
}

function entityDistance(
  x: number,
  y: number,
  entity: DrawingEntity,
  toScreen: (x: number, y: number) => { x: number; y: number },
): number {
  if (entity.type === 'circle') {
    const center = toScreen(entity.center[0], entity.center[1]);
    return Math.abs(Math.hypot(x - center.x, y - center.y) - entity.radius * 2.2);
  }
  if (entity.type === 'curve') {
    const points = sampleSmoothCurve(entity.points.map(([x, y]) => ({ x, y }))).map((point) => toScreen(point.x, point.y));
    let nearest = Infinity;
    for (let index = 0; index < points.length - 1; index += 1) {
      nearest = Math.min(nearest, pointToSegmentDistance(x, y, points[index].x, points[index].y, points[index + 1].x, points[index + 1].y));
    }
    return nearest;
  }
  if (entity.type !== 'line' && entity.type !== 'label' && entity.type !== 'point') {
    const sampled = sampleCurve(entity).map(([px, py]) => toScreen(px, py));
    let best = Infinity;
    for (let index = 0; index < sampled.length - 1; index += 1) {
      best = Math.min(best, pointToSegmentDistance(x, y, sampled[index].x, sampled[index].y, sampled[index + 1].x, sampled[index + 1].y));
    }
    return best;
  }
  if (entity.type !== 'line') {
    const p = toScreen(entity.position[0], entity.position[1]);
    return Math.hypot(x - p.x, y - p.y);
  }
  const start = toScreen(entity.start[0], entity.start[1]);
  const end = toScreen(entity.end[0], entity.end[1]);
  return pointToSegmentDistance(x, y, start.x, start.y, end.x, end.y);
}

function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lengthSquared));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
