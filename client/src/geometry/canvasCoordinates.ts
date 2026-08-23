export interface CanvasPoint {
  x: number;
  y: number;
}

export interface CanvasBounds {
  minX: number;
  minY: number;
}

export interface CanvasTransform {
  bounds: CanvasBounds;
  height: number;
  margin: number;
  scale: number;
}

export function worldToSvg(point: CanvasPoint, transform: CanvasTransform): CanvasPoint {
  const { bounds, height, margin, scale } = transform;
  return {
    x: (point.x - bounds.minX + margin) * scale,
    y: height - (point.y - bounds.minY + margin) * scale,
  };
}

export function svgToWorld(point: CanvasPoint, transform: CanvasTransform): CanvasPoint {
  const { bounds, height, margin, scale } = transform;
  return {
    x: bounds.minX - margin + point.x / scale,
    y: bounds.minY - margin + (height - point.y) / scale,
  };
}
