import { describe, expect, it } from 'vitest';
import { questionQ001 } from '../data/questionQ001';
import { buildProjectionLayout } from '../geometry/projectionLayout';

describe('三视图联合作图区', () => {
  it('第一角投影中，俯视图在主视图下方，左视图与主视图高平齐', () => {
    const layout = buildProjectionLayout(questionQ001);
    const front = questionQ001.bounds.front;
    const top = questionQ001.bounds.top;
    const left = questionQ001.bounds.left;

    expect(layout.placements.top.y + top.maxY).toBeLessThan(layout.placements.front.y + front.minY);
    expect(layout.placements.left.x + left.minX).toBeGreaterThan(layout.placements.front.x + front.maxX);
    expect(layout.placements.left.y + left.minY).toBe(layout.placements.front.y + front.minY);
    expect(layout.placements.left.y + left.maxY).toBe(layout.placements.front.y + front.maxY);
  });
});
