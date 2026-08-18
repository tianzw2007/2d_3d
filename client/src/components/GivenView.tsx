// 已知视图（俯视图 / 左视图）：按 JSON 渲染，支持悬停跨视图联动高亮 + 点击 3D 联动
import { useMemo } from 'react';
import type { DrawingEntity, ViewName } from '../types/drawing';
import { questionQ001 } from '../data/questionQ001';

interface Props {
  view: Exclude<ViewName, 'front'>;
  activeFeatureId: string | null;
  hoverFeatureId: string | null;
  onSelectFeature: (featureId: string, entityId: string) => void;
  onHoverFeature: (featureId: string | null) => void;
  title: string;
}

interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const MARGIN = 12;

export function GivenView({ view, activeFeatureId, hoverFeatureId, onSelectFeature, onHoverFeature, title }: Props) {
  const entities = questionQ001.givenViews[view];
  const bounds = questionQ001.bounds[view] as Bounds;

  const width = (bounds.maxX - bounds.minX + MARGIN * 2) * 2.2;
  const height = (bounds.maxY - bounds.minY + MARGIN * 2) * 2.2;

  const toScreen = (x: number, y: number) => ({
    x: (x - bounds.minX + MARGIN) * 2.2,
    y: height - (y - bounds.minY + MARGIN) * 2.2,
  });

  const gridLines = useMemo(() => {
    const lines: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    const g = questionQ001.snapGrid;
    for (let gx = Math.floor(bounds.minX / g) * g; gx <= bounds.maxX; gx += g) {
      const a = toScreen(gx, bounds.minY);
      const b = toScreen(gx, bounds.maxY);
      lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
    for (let gy = Math.floor(bounds.minY / g) * g; gy <= bounds.maxY; gy += g) {
      const a = toScreen(bounds.minX, gy);
      const b = toScreen(bounds.maxX, gy);
      lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
    return lines;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  const dashFor = (t: DrawingEntity['lineType']) =>
    t === 'hidden' ? '6 4' : t === 'center' ? '14 3 3 3' : '';

  const renderEntity = (e: DrawingEntity) => {
    // 点击选中（active）与悬停（hover）都高亮，便于跨视图观察投影对应关系
    const active = activeFeatureId === e.featureId || hoverFeatureId === e.featureId;
    const stroke = active ? '#f59e0b' : e.featureId.includes('bore') ? '#334155' : '#1e293b';
    const sw = active ? 3 : e.lineType === 'center' ? 1 : e.lineType === 'hidden' ? 1.4 : 1.8;
    const common = {
      stroke,
      strokeWidth: sw,
      strokeDasharray: dashFor(e.lineType),
      className: 'given-entity',
      onClick: () => onSelectFeature(e.featureId, e.id),
      onMouseEnter: () => onHoverFeature(e.featureId),
      onMouseLeave: () => onHoverFeature(null),
      style: { cursor: 'pointer' },
      'data-feature': e.featureId,
    } as const;
    if (e.type === 'circle') {
      const c = toScreen(e.center[0], e.center[1]);
      return <circle key={e.id} cx={c.x} cy={c.y} r={e.radius * 2.2} fill="none" {...common} />;
    }
    const a = toScreen(e.start[0], e.start[1]);
    const b = toScreen(e.end[0], e.end[1]);
    return <line key={e.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} {...common} />;
  };

  return (
    <div className="given-view">
      <div className="given-view__title">{title}</div>
      <svg
        className="given-view__svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${title}已知图元，可点击查看三维结构`}
      >
        <rect x={0} y={0} width={width} height={height} className="canvas-bg" />
        {gridLines.map((g, i) => (
          <line key={i} x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} className="grid-line" />
        ))}
        {entities.map(renderEntity)}
      </svg>
    </div>
  );
}
