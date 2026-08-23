import type { DrawingEntity, ViewName } from '../types/drawing';

export interface ProjectionPoint {
  x: number;
  y: number;
  /** 该点是端点、圆心还是图元交点；用于后续提示和教学说明。 */
  kinds: Array<'endpoint' | 'center' | 'intersection'>;
}

export interface ProjectionSelection {
  view: ViewName;
  point: ProjectionPoint;
}

const POINT_MERGE_TOL = 0.75;
const MATCH_TOL = 1.5;

function near(a: number, b: number, tolerance = POINT_MERGE_TOL) {
  return Math.abs(a - b) <= tolerance;
}

function isOnSegment(value: number) {
  return value >= -POINT_MERGE_TOL && value <= 1 + POINT_MERGE_TOL;
}

function addPoint(
  points: ProjectionPoint[],
  candidate: { x: number; y: number },
  kind: ProjectionPoint['kinds'][number],
) {
  const existing = points.find((point) => near(point.x, candidate.x) && near(point.y, candidate.y));
  if (existing) {
    if (!existing.kinds.includes(kind)) existing.kinds.push(kind);
    return;
  }
  points.push({ x: candidate.x, y: candidate.y, kinds: [kind] });
}

function addLineIntersections(points: ProjectionPoint[], a: Extract<DrawingEntity, { type: 'line' }>, b: Extract<DrawingEntity, { type: 'line' }>) {
  const ax = a.start[0];
  const ay = a.start[1];
  const rx = a.end[0] - ax;
  const ry = a.end[1] - ay;
  const bx = b.start[0];
  const by = b.start[1];
  const sx = b.end[0] - bx;
  const sy = b.end[1] - by;
  const determinant = rx * sy - ry * sx;
  if (Math.abs(determinant) < 1e-8) return;
  const qpx = bx - ax;
  const qpy = by - ay;
  const t = (qpx * sy - qpy * sx) / determinant;
  const u = (qpx * ry - qpy * rx) / determinant;
  if (isOnSegment(t) && isOnSegment(u)) addPoint(points, { x: ax + t * rx, y: ay + t * ry }, 'intersection');
}

function addLineCircleIntersections(
  points: ProjectionPoint[],
  line: Extract<DrawingEntity, { type: 'line' }>,
  circle: Extract<DrawingEntity, { type: 'circle' }>,
) {
  const x0 = line.start[0] - circle.center[0];
  const y0 = line.start[1] - circle.center[1];
  const dx = line.end[0] - line.start[0];
  const dy = line.end[1] - line.start[1];
  const a = dx * dx + dy * dy;
  if (a < 1e-8) return;
  const b = 2 * (x0 * dx + y0 * dy);
  const c = x0 * x0 + y0 * y0 - circle.radius * circle.radius;
  const discriminant = b * b - 4 * a * c;
  if (discriminant < -1e-8) return;
  const root = Math.sqrt(Math.max(0, discriminant));
  for (const t of [(-b - root) / (2 * a), (-b + root) / (2 * a)]) {
    if (isOnSegment(t)) addPoint(points, { x: line.start[0] + t * dx, y: line.start[1] + t * dy }, 'intersection');
  }
}

function addCircleIntersections(
  points: ProjectionPoint[],
  a: Extract<DrawingEntity, { type: 'circle' }>,
  b: Extract<DrawingEntity, { type: 'circle' }>,
) {
  const dx = b.center[0] - a.center[0];
  const dy = b.center[1] - a.center[1];
  const distance = Math.hypot(dx, dy);
  if (distance < 1e-8 || distance > a.radius + b.radius || distance < Math.abs(a.radius - b.radius)) return;
  const along = (a.radius * a.radius - b.radius * b.radius + distance * distance) / (2 * distance);
  const heightSquared = a.radius * a.radius - along * along;
  if (heightSquared < -1e-8) return;
  const height = Math.sqrt(Math.max(0, heightSquared));
  const baseX = a.center[0] + (along * dx) / distance;
  const baseY = a.center[1] + (along * dy) / distance;
  const offsetX = (-dy * height) / distance;
  const offsetY = (dx * height) / distance;
  addPoint(points, { x: baseX + offsetX, y: baseY + offsetY }, 'intersection');
  addPoint(points, { x: baseX - offsetX, y: baseY - offsetY }, 'intersection');
}

/** 从已知投影视图的端点、圆心及图元交点生成可吸附的教学点。 */
export function collectProjectionPoints(entities: DrawingEntity[]): ProjectionPoint[] {
  const points: ProjectionPoint[] = [];
  for (const entity of entities) {
    if (entity.type === 'line') {
      addPoint(points, { x: entity.start[0], y: entity.start[1] }, 'endpoint');
      addPoint(points, { x: entity.end[0], y: entity.end[1] }, 'endpoint');
    } else if (entity.type === 'circle') {
      addPoint(points, { x: entity.center[0], y: entity.center[1] }, 'center');
    } else if (entity.type !== 'label' && entity.type !== 'point' && entity.type !== 'arc' && entity.type !== 'ellipse') {
      for (const point of entity.points) addPoint(points, { x: point[0], y: point[1] }, 'endpoint');
    }
  }
  for (let index = 0; index < entities.length; index += 1) {
    for (let otherIndex = index + 1; otherIndex < entities.length; otherIndex += 1) {
      const first = entities[index];
      const second = entities[otherIndex];
      if (first.type === 'line' && second.type === 'line') addLineIntersections(points, first, second);
      else if (first.type === 'line' && second.type === 'circle') addLineCircleIntersections(points, first, second);
      else if (first.type === 'circle' && second.type === 'line') addLineCircleIntersections(points, second, first);
      else if (first.type === 'circle' && second.type === 'circle') addCircleIntersections(points, first, second);
    }
  }
  return points;
}

export function nearestProjectionPoint(point: { x: number; y: number }, candidates: ProjectionPoint[], tolerance: number): ProjectionPoint | null {
  let nearest: ProjectionPoint | null = null;
  let nearestDistance = tolerance;
  for (const candidate of candidates) {
    const distance = Math.hypot(point.x - candidate.x, point.y - candidate.y);
    if (distance <= nearestDistance) {
      nearest = candidate;
      nearestDistance = distance;
    }
  }
  return nearest;
}

/**
 * 当前教学图纸的约定：主视图=[Z,Y]、俯视图=[Z,X]、左视图=[X,Y]。
 * 第一角排布下，俯视图的第二坐标转到左视图时需取反，正是 45° 转向线所表达的关系。
 */
export function projectSelectedPoints(
  targetView: ViewName,
  selections: Partial<Record<ViewName, ProjectionPoint>>,
): ProjectionPoint | null {
  const front = selections.front;
  const top = selections.top;
  const left = selections.left;
  if (targetView === 'left' && front && top && near(front.x, top.x, MATCH_TOL)) {
    return { x: -top.y, y: front.y, kinds: ['intersection'] };
  }
  if (targetView === 'top' && front && left && near(front.y, left.y, MATCH_TOL)) {
    return { x: front.x, y: -left.x, kinds: ['intersection'] };
  }
  if (targetView === 'front' && top && left && near(top.y, -left.x, MATCH_TOL)) {
    return { x: top.x, y: left.y, kinds: ['intersection'] };
  }
  return null;
}
