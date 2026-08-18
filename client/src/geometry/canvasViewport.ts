export interface CanvasViewport {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CanvasSize {
  width: number;
  height: number;
}

export interface FullWorldBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const MIN_CANVAS_ZOOM = 1;
export const MAX_CANVAS_ZOOM = 4;

export function fitViewport(size: CanvasSize): CanvasViewport {
  return { x: 0, y: 0, width: size.width, height: size.height };
}

export function viewportZoom(viewport: CanvasViewport, size: CanvasSize): number {
  return size.width / viewport.width;
}

/** 围绕鼠标或画板中心缩放，并始终把视口限制在完整画板内。 */
export function zoomViewport(
  viewport: CanvasViewport,
  size: CanvasSize,
  requestedZoom: number,
  anchor: { x: number; y: number },
): CanvasViewport {
  const zoom = clamp(requestedZoom, MIN_CANVAS_ZOOM, MAX_CANVAS_ZOOM);
  const nextWidth = size.width / zoom;
  const nextHeight = size.height / zoom;
  const ratioX = nextWidth / viewport.width;
  const ratioY = nextHeight / viewport.height;
  return clampViewport({
    x: anchor.x - (anchor.x - viewport.x) * ratioX,
    y: anchor.y - (anchor.y - viewport.y) * ratioY,
    width: nextWidth,
    height: nextHeight,
  }, size);
}

export function panViewport(
  viewport: CanvasViewport,
  size: CanvasSize,
  deltaX: number,
  deltaY: number,
): CanvasViewport {
  return clampViewport({ ...viewport, x: viewport.x + deltaX, y: viewport.y + deltaY }, size);
}

export function isInsideWorldBounds(point: { x: number; y: number }, bounds: FullWorldBounds): boolean {
  return point.x >= bounds.minX && point.x <= bounds.maxX && point.y >= bounds.minY && point.y <= bounds.maxY;
}

export function clampWorldPoint(point: { x: number; y: number }, bounds: FullWorldBounds) {
  return {
    x: clamp(point.x, bounds.minX, bounds.maxX),
    y: clamp(point.y, bounds.minY, bounds.maxY),
  };
}

export function maxCircleRadius(center: { x: number; y: number }, bounds: FullWorldBounds): number {
  return Math.max(0, Math.min(
    center.x - bounds.minX,
    bounds.maxX - center.x,
    center.y - bounds.minY,
    bounds.maxY - center.y,
  ));
}

function clampViewport(viewport: CanvasViewport, size: CanvasSize): CanvasViewport {
  return {
    ...viewport,
    x: clamp(viewport.x, 0, Math.max(0, size.width - viewport.width)),
    y: clamp(viewport.y, 0, Math.max(0, size.height - viewport.height)),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
