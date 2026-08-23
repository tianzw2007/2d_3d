import { describe, expect, it } from 'vitest';
import type { DrawingArc, DrawingEllipse, DrawingSpline } from '../types/drawing';
import { sampleCurve } from '../geometry/sampleCurve';

const base = { featureId: 'f', label: 'curve', scoreWeight: 10, lineType: 'visible' as const };

describe('sampleCurve', () => {
  it('圆弧按角度生成准确端点', () => {
    const arc: DrawingArc = { ...base, id: 'A', type: 'arc', center: [10, 20], radius: 5, startAngleDeg: 0, endAngleDeg: 90 };
    const points = sampleCurve(arc, 18);
    expect(points[0][0]).toBeCloseTo(15);
    expect(points[0][1]).toBeCloseTo(20);
    expect(points.at(-1)?.[0]).toBeCloseTo(10);
    expect(points.at(-1)?.[1]).toBeCloseTo(25);
  });

  it('旋转椭圆保持中心对称和封闭', () => {
    const ellipse: DrawingEllipse = { ...base, id: 'E', type: 'ellipse', center: [3, -2], radiusX: 20, radiusY: 10, rotationDeg: 35 };
    const points = sampleCurve(ellipse, 72);
    expect(points[0][0]).toBeCloseTo(points.at(-1)![0]);
    expect(points[0][1]).toBeCloseTo(points.at(-1)![1]);
  });

  it('样条经过首尾控制点', () => {
    const spline: DrawingSpline = { ...base, id: 'S', type: 'spline', points: [[0, 0], [10, 8], [20, 0]] };
    const points = sampleCurve(spline);
    expect(points[0]).toEqual([0, 0]);
    expect(points.at(-1)).toEqual([20, 0]);
  });
});
