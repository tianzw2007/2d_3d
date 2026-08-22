import type { Question, ViewName } from '../types/drawing';

export interface ProjectionPlacement {
  x: number;
  y: number;
}

export interface ProjectionLayout {
  placements: Record<ViewName, ProjectionPlacement>;
  boardBounds: { minX: number; minY: number; maxX: number; maxY: number };
}

const GAP = 45;
const OUTER_PADDING = 55;

/**
 * 将三视图放到同一张图纸坐标系。
 * 第一角：俯视图在主视图下，左视图在主视图右；第三角取镜像排布。
 */
export function buildProjectionLayout(question: Question): ProjectionLayout {
  const front = question.bounds.front;
  const top = question.bounds.top;
  const left = question.bounds.left;
  const frontPlacement = { x: -front.minX, y: -front.minY };
  const firstAngle = question.projectionMethod === 'first_angle';
  const topPlacement = {
    x: frontPlacement.x,
    y: firstAngle
      ? frontPlacement.y + front.minY - GAP - top.maxY
      : frontPlacement.y + front.maxY + GAP - top.minY,
  };
  const leftPlacement = {
    x: firstAngle
      ? frontPlacement.x + front.maxX + GAP - left.minX
      : frontPlacement.x + front.minX - GAP - left.maxX,
    y: frontPlacement.y,
  };
  const placements: Record<ViewName, ProjectionPlacement> = {
    front: frontPlacement,
    top: topPlacement,
    left: leftPlacement,
  };

  const viewBounds = (view: ViewName) => {
    const bounds = question.bounds[view];
    const placement = placements[view];
    return {
      minX: bounds.minX + placement.x,
      minY: bounds.minY + placement.y,
      maxX: bounds.maxX + placement.x,
      maxY: bounds.maxY + placement.y,
    };
  };
  const all = (['front', 'top', 'left'] as ViewName[]).map(viewBounds);
  return {
    placements,
    boardBounds: {
      minX: Math.min(...all.map((bounds) => bounds.minX)) - OUTER_PADDING,
      minY: Math.min(...all.map((bounds) => bounds.minY)) - OUTER_PADDING,
      maxX: Math.max(...all.map((bounds) => bounds.maxX)) + OUTER_PADDING,
      maxY: Math.max(...all.map((bounds) => bounds.maxY)) + OUTER_PADDING,
    },
  };
}

export function placePoint(point: { x: number; y: number }, placement: ProjectionPlacement) {
  return { x: point.x + placement.x, y: point.y + placement.y };
}
