import { describe, expect, it } from 'vitest';
import {
  clampWorldPoint,
  fitViewport,
  isInsideWorldBounds,
  maxCircleRadius,
  panViewport,
  viewportZoom,
  zoomViewport,
} from '../geometry/canvasViewport';

const size = { width: 800, height: 600 };

describe('画板视口与边界', () => {
  it('缩放围绕锚点进行，并限制在 100% 到 400%', () => {
    const initial = fitViewport(size);
    const zoomed = zoomViewport(initial, size, 2, { x: 400, y: 300 });
    expect(zoomed).toEqual({ x: 200, y: 150, width: 400, height: 300 });
    expect(viewportZoom(zoomViewport(zoomed, size, 99, { x: 400, y: 300 }), size)).toBe(4);
    expect(viewportZoom(zoomViewport(zoomed, size, 0.1, { x: 400, y: 300 }), size)).toBe(1);
  });

  it('平移不能越过完整画板边界', () => {
    const zoomed = zoomViewport(fitViewport(size), size, 2, { x: 400, y: 300 });
    expect(panViewport(zoomed, size, -999, -999)).toMatchObject({ x: 0, y: 0 });
    expect(panViewport(zoomed, size, 999, 999)).toMatchObject({ x: 400, y: 300 });
  });

  it('绘图点和圆始终限制在题目画幅内', () => {
    const bounds = { minX: -85, minY: -60, maxX: 85, maxY: 75 };
    expect(isInsideWorldBounds({ x: 86, y: 0 }, bounds)).toBe(false);
    expect(clampWorldPoint({ x: 200, y: -100 }, bounds)).toEqual({ x: 85, y: -60 });
    expect(maxCircleRadius({ x: 80, y: 0 }, bounds)).toBe(5);
  });
});
