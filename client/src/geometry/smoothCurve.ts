export interface CurvePoint {
  x: number;
  y: number;
}

interface CubicSegment {
  start: CurvePoint;
  control1: CurvePoint;
  control2: CurvePoint;
  end: CurvePoint;
}

function distanceParameter(a: CurvePoint, b: CurvePoint): number {
  // 向心参数化会在点距不均时抑制普通 Catmull–Rom 的尖角、回环和折线感。
  return Math.sqrt(Math.max(1e-6, Math.hypot(b.x - a.x, b.y - a.y)));
}

function extrapolate(anchor: CurvePoint, neighbour: CurvePoint): CurvePoint {
  return { x: 2 * anchor.x - neighbour.x, y: 2 * anchor.y - neighbour.y };
}

function buildSegments(points: readonly CurvePoint[]): CubicSegment[] {
  if (points.length < 3) return [];
  const segments: CubicSegment[] = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    const before = index === 0 ? extrapolate(start, end) : points[index - 1];
    const after = index + 2 >= points.length ? extrapolate(end, start) : points[index + 2];
    const beforeDistance = distanceParameter(before, start);
    const segmentDistance = distanceParameter(start, end);
    const afterDistance = distanceParameter(end, after);
    // 向心 Catmull–Rom 转三次贝塞尔：经过每个点击点，且在点处切线连续。
    const startFactor = segmentDistance / (3 * (beforeDistance + segmentDistance));
    const endFactor = segmentDistance / (3 * (segmentDistance + afterDistance));
    segments.push({
      start,
      control1: { x: start.x + (end.x - before.x) * startFactor, y: start.y + (end.y - before.y) * startFactor },
      control2: { x: end.x - (after.x - start.x) * endFactor, y: end.y - (after.y - start.y) * endFactor },
      end,
    });
  }
  return segments;
}

/** 经过所有控制点的向心 Catmull–Rom 平滑样条，转换为 SVG 三次贝塞尔曲线。 */
export function smoothCurvePath(points: readonly CurvePoint[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  const commands = [`M ${points[0].x} ${points[0].y}`];
  for (const segment of buildSegments(points)) {
    commands.push(`C ${segment.control1.x} ${segment.control1.y}, ${segment.control2.x} ${segment.control2.y}, ${segment.end.x} ${segment.end.y}`);
  }
  return commands.join(' ');
}

/** 用与渲染一致的三次贝塞尔曲线采样，供选择与橡皮擦命中测试使用。 */
export function sampleSmoothCurve(points: readonly CurvePoint[], stepsPerSegment = 20): CurvePoint[] {
  if (points.length < 3) return [...points];
  const result: CurvePoint[] = [];
  for (const segment of buildSegments(points)) {
    for (let step = 0; step <= stepsPerSegment; step += 1) {
      if (result.length > 0 && step === 0) continue;
      const t = step / stepsPerSegment;
      const inverse = 1 - t;
      result.push({
        x: inverse ** 3 * segment.start.x + 3 * inverse ** 2 * t * segment.control1.x + 3 * inverse * t ** 2 * segment.control2.x + t ** 3 * segment.end.x,
        y: inverse ** 3 * segment.start.y + 3 * inverse ** 2 * t * segment.control1.y + 3 * inverse * t ** 2 * segment.control2.y + t ** 3 * segment.end.y,
      });
    }
  }
  return result;
}
