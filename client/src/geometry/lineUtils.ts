// 线段几何工具：归一化、吸附、距离、方向
import type { DrawingLine } from '../types/drawing';

export type Point = [number, number];

/** 归一化线段：交换起终点使 (start, end) 按字典序排列，消除反向绘制差异 */
export function normalizeLine(line: DrawingLine): { start: Point; end: Point } {
  const [sx, sy] = line.start;
  const [ex, ey] = line.end;
  if (sx < ex || (sx === ex && sy <= ey)) {
    return { start: [sx, sy], end: [ex, ey] };
  }
  return { start: [ex, ey], end: [sx, sy] };
}

/** 吸附到网格 */
export function snap(value: number, grid: number): number {
  return Math.round(value / grid) * grid;
}

export function snapPoint(p: Point, grid: number): Point {
  return [snap(p[0], grid), snap(p[1], grid)];
}

/** 欧氏距离 */
export function dist(a: Point, b: Point): number {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  return Math.sqrt(dx * dx + dy * dy);
}

/** 点到线段的最短距离 */
export function pointToSegmentDist(p: Point, a: Point, b: Point): number {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const len2 = abx * abx + aby * aby;
  if (len2 === 0) return dist(p, a);
  let t = ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby) / len2;
  t = Math.max(0, Math.min(1, t));
  const proj: Point = [a[0] + t * abx, a[1] + t * aby];
  return dist(p, proj);
}

/** 两条线段间的最短距离 */
export function segmentDistance(l1: DrawingLine, l2: DrawingLine): number {
  const a = l1.start;
  const b = l1.end;
  const c = l2.start;
  const d = l2.end;
  return Math.min(
    pointToSegmentDist(a, c, d),
    pointToSegmentDist(b, c, d),
    pointToSegmentDist(c, a, b),
    pointToSegmentDist(d, a, b),
  );
}

/** 线段方向角（归一化后，弧度） */
export function lineAngle(l: DrawingLine): number {
  const { start, end } = normalizeLine(l);
  return Math.atan2(end[1] - start[1], end[0] - start[0]);
}

/** 是否近似平行（角度差容差 rad） */
export function isParallel(l1: DrawingLine, l2: DrawingLine, tol = 0.06): boolean {
  const a1 = lineAngle(l1);
  const a2 = lineAngle(l2);
  let diff = Math.abs(a1 - a2);
  diff = Math.min(diff, Math.PI - diff);
  return diff <= tol;
}

/** 线段长度 */
export function lineLength(l: DrawingLine): number {
  return dist(l.start, l.end);
}
