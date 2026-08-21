import { describe, expect, it } from 'vitest';
import type { DrawingEntity } from '../types/drawing';
import { collectProjectionPoints, projectSelectedPoints } from '../geometry/projectionPoints';

const line = (id: string, start: [number, number], end: [number, number]): DrawingEntity => ({
  id,
  type: 'line',
  start,
  end,
  lineType: 'visible',
  featureId: '',
  label: '',
  scoreWeight: 0,
});

describe('projection point assistance', () => {
  it('collects endpoints and crossing points from a given view', () => {
    const points = collectProjectionPoints([
      line('horizontal', [-10, 0], [10, 0]),
      line('vertical', [0, -10], [0, 10]),
    ]);
    expect(points.some((point) => point.x === 0 && point.y === 0 && point.kinds.includes('intersection'))).toBe(true);
    expect(points.some((point) => point.x === -10 && point.y === 0 && point.kinds.includes('endpoint'))).toBe(true);
  });

  it('uses the first-angle 45-degree transfer to construct a left-view point', () => {
    const projected = projectSelectedPoints('left', {
      front: { x: -40, y: 70, kinds: ['endpoint'] },
      top: { x: -40, y: 50, kinds: ['endpoint'] },
    });
    expect(projected).toMatchObject({ x: -50, y: 70 });
  });

  it('does not construct a point when the two selected projections do not share their common coordinate', () => {
    const projected = projectSelectedPoints('left', {
      front: { x: -40, y: 70, kinds: ['endpoint'] },
      top: { x: 40, y: 50, kinds: ['endpoint'] },
    });
    expect(projected).toBeNull();
  });
});
