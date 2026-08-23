import { describe, expect, it } from 'vitest';
import { svgToWorld, worldToSvg } from '../geometry/canvasCoordinates';

describe('canvasCoordinates', () => {
  it('世界坐标与 SVG 坐标可以无误差往返', () => {
    const transform = {
      bounds: { minX: -70, minY: -60 },
      height: 660,
      margin: 15,
      scale: 4,
    };

    for (const point of [
      { x: -70, y: -60 },
      { x: 0, y: 0 },
      { x: 25, y: 20 },
      { x: 70, y: 75 },
    ]) {
      const restored = svgToWorld(worldToSvg(point, transform), transform);
      expect(restored.x).toBeCloseTo(point.x, 8);
      expect(restored.y).toBeCloseTo(point.y, 8);
    }
  });
});
