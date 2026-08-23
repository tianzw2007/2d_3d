import type { DrawingArc, DrawingEllipse, DrawingPath } from '../types/drawing';

export type SampledCurve = DrawingArc | DrawingEllipse | DrawingPath;

const radians = (degrees: number) => degrees * Math.PI / 180;

function sampleAngles(startDeg: number, endDeg: number, segments: number): number[] {
  let sweep = endDeg - startDeg;
  while (sweep <= 0) sweep += 360;
  return Array.from({ length: segments + 1 }, (_, index) => radians(startDeg + sweep * index / segments));
}

function catmullRom(points: Array<[number, number]>, segmentsPerSpan: number): Array<[number, number]> {
  if (points.length < 3) return points;
  const output: Array<[number, number]> = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    for (let step = 0; step < segmentsPerSpan; step += 1) {
      const t = step / segmentsPerSpan;
      const t2 = t * t;
      const t3 = t2 * t;
      output.push([
        0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2*p0[0] - 5*p1[0] + 4*p2[0] - p3[0]) * t2 + (-p0[0] + 3*p1[0] - 3*p2[0] + p3[0]) * t3),
        0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2*p0[1] - 5*p1[1] + 4*p2[1] - p3[1]) * t2 + (-p0[1] + 3*p1[1] - 3*p2[1] + p3[1]) * t3),
      ]);
    }
  }
  output.push(points[points.length - 1]);
  return output;
}

export function sampleCurve(entity: SampledCurve, segments = 72): Array<[number, number]> {
  if (entity.type === 'polyline' || entity.type === 'spline') {
    return entity.type === 'polyline'
      ? entity.points
      : catmullRom(entity.points, Math.max(4, Math.ceil(segments / Math.max(1, entity.points.length - 1))));
  }
  if (entity.type === 'arc') {
    return sampleAngles(entity.startAngleDeg, entity.endAngleDeg, segments).map((angle) => [
      entity.center[0] + entity.radius * Math.cos(angle),
      entity.center[1] + entity.radius * Math.sin(angle),
    ]);
  }
  const rotation = radians(entity.rotationDeg);
  return sampleAngles(0, 360, segments).map((angle) => {
    const x = entity.radiusX * Math.cos(angle);
    const y = entity.radiusY * Math.sin(angle);
    return [
      entity.center[0] + x * Math.cos(rotation) - y * Math.sin(rotation),
      entity.center[1] + x * Math.sin(rotation) + y * Math.cos(rotation),
    ];
  });
}
