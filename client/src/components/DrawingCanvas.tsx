// 电子画板：SVG 网格 + 画线/画圆/矩形/选择/橡皮擦/撤销/重做/清空 + 判题颜色 + 标准答案叠加
import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import type { DrawingCircle, DrawingEntity, DrawingLine, GradeResult, LineType, ToolName } from '../types/drawing';
import { snapPoint, dist } from '../geometry/lineUtils';
import { questionQ001 } from '../data/questionQ001';
import { LineToolbar } from './LineToolbar';

interface Props {
  entities: DrawingEntity[];
  tool: ToolName;
  onToolChange: (t: ToolName) => void;
  onChange: (entities: DrawingEntity[]) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  gradeResult: GradeResult | null;
  submitted: boolean;
  showOverlay: boolean;
  overlayOpacity: number;
  highlightStudentId: string | null;
  hoverFeatureId: string | null;
  onHoverFeature: (featureId: string | null) => void;
}

interface Pt {
  x: number;
  y: number;
}

const Q = questionQ001;
const bounds = Q.bounds.front;
const MARGIN = 15;
const SCALE = 4; // px per mm
const SNAP_TOL = 3; // 端点吸附容差（世界单位 mm）

function makeId(): string {
  return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function w2p(p: [number, number]): { x: number; y: number } {
  return { x: p[0], y: p[1] };
}

function distToSegment(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len2 = abx * abx + aby * aby;
  if (len2 === 0) return dist([p.x, p.y], [a.x, a.y]);
  let t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2;
  t = Math.max(0, Math.min(1, t));
  const px = a.x + t * abx;
  const py = a.y + t * aby;
  return dist([p.x, p.y], [px, py]);
}

/** 点到图元的距离：线段用垂距，圆用 |到圆心距离 - 半径| */
function distToEntity(p: Pt, e: DrawingEntity): number {
  if (e.type === 'line') {
    return distToSegment(p, w2p(e.start), w2p(e.end));
  }
  return Math.abs(dist([p.x, p.y], e.center) - e.radius);
}

/** 端点吸附：网格吸附后，再就近捕捉已画图元的端点/圆心，便于线段拼接 */
function snapToEndpoint(p: Pt, ents: DrawingEntity[]): Pt {
  let best = p;
  let bestD = SNAP_TOL;
  for (const e of ents) {
    const pts: Pt[] = e.type === 'line' ? [w2p(e.start), w2p(e.end)] : [w2p(e.center)];
    for (const q of pts) {
      const d = dist([p.x, p.y], [q.x, q.y]);
      if (d < bestD) {
        bestD = d;
        best = q;
      }
    }
  }
  return best;
}

function isLineTool(t: ToolName): boolean {
  return t === 'visible' || t === 'hidden' || t === 'center';
}

export function DrawingCanvas(props: Props) {
  const {
    entities,
    tool,
    onToolChange,
    onChange,
    selectedId,
    onSelect,
    gradeResult,
    submitted,
    showOverlay,
    overlayOpacity,
    highlightStudentId,
    hoverFeatureId,
    onHoverFeature,
  } = props;

  const svgRef = useRef<SVGSVGElement>(null);
  const [draft, setDraft] = useState<Pt | null>(null);
  const [preview, setPreview] = useState<Pt | null>(null);
  const [mouseWorld, setMouseWorld] = useState<Pt | null>(null);

  const width = (bounds.maxX - bounds.minX + MARGIN * 2) * SCALE;
  const height = (bounds.maxY - bounds.minY + MARGIN * 2) * SCALE;

  const toScreen = useCallback((wx: number, wy: number): Pt => {
    return {
      x: (wx - bounds.minX + MARGIN) * SCALE,
      y: height - (wy - bounds.minY + MARGIN) * SCALE,
    };
  }, [height]);

  const fromEvent = useCallback((e: React.MouseEvent): Pt => {
    const svg = svgRef.current!;
    const rect = svg.getBoundingClientRect();
    const vx = ((e.clientX - rect.left) / rect.width) * width;
    const vy = ((e.clientY - rect.top) / rect.height) * height;
    const wx = bounds.minX - MARGIN + vx / SCALE;
    const wy = bounds.minY - MARGIN + (height - vy) / SCALE;
    const [sx, sy] = snapPoint([wx, wy], Q.snapGrid);
    return { x: sx, y: sy };
  }, [width, height]);

  // Esc 取消当前绘制的草稿
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDraft(null);
        setPreview(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const gridLines = useMemo(() => {
    const lines: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    const minX = Math.floor(bounds.minX / Q.snapGrid) * Q.snapGrid;
    const maxX = Math.ceil(bounds.maxX / Q.snapGrid) * Q.snapGrid;
    for (let gx = minX; gx <= maxX; gx += Q.snapGrid) {
      const a = toScreen(gx, bounds.minY);
      const b = toScreen(gx, bounds.maxY);
      lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
    const minY = Math.floor(bounds.minY / Q.snapGrid) * Q.snapGrid;
    const maxY = Math.ceil(bounds.maxY / Q.snapGrid) * Q.snapGrid;
    for (let gy = minY; gy <= maxY; gy += Q.snapGrid) {
      const a = toScreen(bounds.minX, gy);
      const b = toScreen(bounds.maxX, gy);
      lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
    return lines;
  }, [toScreen]);

  // 判题后每条学生图元的状态颜色（圆不计分，保持默认色）
  const colorMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (!gradeResult) return map;
    for (const c of gradeResult.correct) map[c.studentId] = Q.colors.correct;
    for (const d of gradeResult.diagnostics) {
      if (d.studentEntityId) {
        map[d.studentEntityId] =
          d.code === 'extra_line' ? Q.colors.extra : Q.colors.wrong;
      }
    }
    return map;
  }, [gradeResult]);

  // 漏画的标准线（提交后以蓝色半透明显示）
  const missingLines = useMemo(() => {
    if (!submitted || !gradeResult) return [];
    const matched = new Set(gradeResult.correct.map((c) => c.answerId));
    for (const d of gradeResult.diagnostics) {
      if (d.answerEntityId) matched.add(d.answerEntityId);
    }
    return Q.answerLines.filter((l) => !matched.has(l.id));
  }, [submitted, gradeResult]);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      const w = fromEvent(e);
      setMouseWorld(w);
      if (draft) {
        // 绘制过程中对预览点做端点吸附，便于线段拼接
        setPreview(isLineTool(tool) || tool === 'circle' || tool === 'rect' ? snapToEndpoint(w, entities) : w);
      }
    },
    [draft, fromEvent, tool, entities],
  );

  const finishDraft = useCallback(
    (p: Pt) => {
      if (isLineTool(tool)) {
        if (p.x !== draft!.x || p.y !== draft!.y) {
          const lineType: LineType = tool === 'hidden' ? 'hidden' : tool === 'center' ? 'center' : 'visible';
          const nl: DrawingLine = {
            id: makeId(),
            type: 'line',
            start: [draft!.x, draft!.y],
            end: [p.x, p.y],
            lineType,
            featureId: '',
            label: '',
            scoreWeight: 0,
          };
          onChange([...entities, nl]);
        }
      } else if (tool === 'circle') {
        const radius = dist([draft!.x, draft!.y], [p.x, p.y]);
        if (radius > 0.1) {
          const nc: DrawingCircle = {
            id: makeId(),
            type: 'circle',
            center: [draft!.x, draft!.y],
            radius,
            lineType: 'visible',
            featureId: '',
            label: '',
            scoreWeight: 0,
          };
          onChange([...entities, nc]);
        }
      } else if (tool === 'rect') {
        const x1 = draft!.x;
        const y1 = draft!.y;
        const x2 = p.x;
        const y2 = p.y;
        if (Math.abs(x2 - x1) > 0.1 && Math.abs(y2 - y1) > 0.1) {
          const mk = (a: [number, number], b: [number, number]): DrawingLine => ({
            id: makeId(),
            type: 'line',
            start: a,
            end: b,
            lineType: 'visible',
            featureId: '',
            label: '',
            scoreWeight: 0,
          });
          const rectLines: DrawingLine[] = [
            mk([x1, y1], [x2, y1]),
            mk([x2, y1], [x2, y2]),
            mk([x2, y2], [x1, y2]),
            mk([x1, y2], [x1, y1]),
          ];
          onChange([...entities, ...rectLines]);
        }
      }
      setDraft(null);
      setPreview(null);
    },
    [tool, draft, entities, onChange],
  );

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      const p = fromEvent(e);
      if (tool === 'select') {
        // 就近选择图元
        let bestId: string | null = null;
        let bestD = 8 / SCALE; // 选择容差（世界单位）
        for (const ent of entities) {
          const d = distToEntity(p, ent);
          if (d < bestD) {
            bestD = d;
            bestId = ent.id;
          }
        }
        onSelect(bestId);
        return;
      }
      if (tool === 'eraser') {
        // 橡皮擦：点选最近线段/圆删除
        let bestId: string | null = null;
        let bestD = 8 / SCALE;
        for (const ent of entities) {
          const d = distToEntity(p, ent);
          if (d < bestD) {
            bestD = d;
            bestId = ent.id;
          }
        }
        if (bestId) onChange(entities.filter((x) => x.id !== bestId));
        return;
      }
      // 绘制类工具：第一次点击定锚点，第二次点击成形
      const sp = isLineTool(tool) || tool === 'circle' || tool === 'rect' ? snapToEndpoint(p, entities) : p;
      if (!draft) {
        setDraft(sp);
        setPreview(sp);
      } else {
        finishDraft(sp);
      }
    },
    [tool, draft, entities, onChange, onSelect, fromEvent, finishDraft],
  );

  const renderLine = (
    line: DrawingLine,
    color: string,
    strokeWidth: number,
    dash: string,
    opacity = 1,
    emphasized = false,
    onEnter?: () => void,
    onLeave?: () => void,
  ) => {
    const a = toScreen(line.start[0], line.start[1]);
    const b = toScreen(line.end[0], line.end[1]);
    return (
      <line
        key={line.id}
        x1={a.x}
        y1={a.y}
        x2={b.x}
        y2={b.y}
        stroke={color}
        strokeWidth={emphasized ? strokeWidth + 2 : strokeWidth}
        strokeDasharray={dash}
        opacity={opacity}
        onMouseEnter={onEnter}
        onMouseLeave={onLeave}
        className={emphasized ? 'draw-line draw-line--hl' : 'draw-line'}
      />
    );
  };

  const renderCircle = (
    circle: DrawingCircle,
    color: string,
    strokeWidth: number,
    emphasized = false,
  ) => {
    const c = toScreen(circle.center[0], circle.center[1]);
    return (
      <circle
        key={circle.id}
        cx={c.x}
        cy={c.y}
        r={circle.radius * SCALE}
        stroke={color}
        strokeWidth={emphasized ? strokeWidth + 2 : strokeWidth}
        strokeDasharray={dashFor(circle.lineType)}
        fill="none"
        className={emphasized ? 'draw-line draw-line--hl' : 'draw-line'}
      />
    );
  };

  const dashFor = (t: LineType) => (t === 'hidden' ? '8 5' : t === 'center' ? '16 4 4 4' : '');

  const activeLineType: LineType = tool === 'hidden' ? 'hidden' : tool === 'center' ? 'center' : 'visible';

  // 矩形预览的四条边
  const rectPreviewEdges = useMemo(() => {
    if (tool !== 'rect' || !draft || !preview) return null;
    const a = toScreen(draft.x, draft.y);
    const b = toScreen(preview.x, preview.y);
    return [
      { x1: a.x, y1: a.y, x2: b.x, y2: a.y },
      { x1: b.x, y1: a.y, x2: b.x, y2: b.y },
      { x1: b.x, y1: b.y, x2: a.x, y2: b.y },
      { x1: a.x, y1: b.y, x2: a.x, y2: a.y },
    ];
  }, [tool, draft, preview, toScreen]);

  return (
    <div className="canvas-wrap">
      <LineToolbar tool={tool} onToolChange={onToolChange} />
      <svg
        ref={svgRef}
        className={`drawing-svg${tool === 'eraser' ? ' drawing-svg--eraser' : ''}`}
        width="100%"
        style={{ aspectRatio: `${width} / ${height}` }}
        viewBox={`0 0 ${width} ${height}`}
        onMouseMove={handleMouseMove}
        onClick={handleClick}
        onMouseLeave={() => setMouseWorld(null)}
      >
        <rect x={0} y={0} width={width} height={height} className="canvas-bg" />
        {gridLines.map((g, i) => (
          <line
            key={i}
            x1={g.x1}
            y1={g.y1}
            x2={g.x2}
            y2={g.y2}
            className="grid-line"
          />
        ))}
        {/* 标准答案叠加（可悬停联动，pointerEvents 需开启才能接收鼠标） */}
        {showOverlay &&
          Q.answerLines.map((l) => {
            const a = toScreen(l.start[0], l.start[1]);
            const b = toScreen(l.end[0], l.end[1]);
            const hovered = hoverFeatureId === l.featureId;
            return (
              <line
                key={`ov-${l.id}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={hovered ? '#f59e0b' : Q.colors.overlay}
                strokeWidth={hovered ? 4 : 2.5}
                strokeDasharray={dashFor(l.lineType)}
                opacity={overlayOpacity}
                pointerEvents="auto"
                onMouseEnter={() => onHoverFeature(l.featureId)}
                onMouseLeave={() => onHoverFeature(null)}
              />
            );
          })}
        {/* 漏画标准线 */}
        {missingLines.map((l) =>
          renderLine(
            l,
            hoverFeatureId === l.featureId ? '#f59e0b' : Q.colors.missing,
            2.5,
            dashFor(l.lineType),
            0.55,
            hoverFeatureId === l.featureId,
            () => onHoverFeature(l.featureId),
            () => onHoverFeature(null),
          ),
        )}
        {/* 学生图元 */}
        {entities.map((ent) =>
          ent.type === 'line'
            ? renderLine(
                ent,
                colorMap[ent.id] ?? '#1e293b',
                ent.lineType === 'visible' ? 1.8 : 1.4,
                dashFor(ent.lineType),
                1,
                selectedId === ent.id ||
                  highlightStudentId === ent.id ||
                  (hoverFeatureId !== null && ent.featureId === hoverFeatureId),
              )
            : renderCircle(
                ent,
                colorMap[ent.id] ?? '#1e293b',
                ent.lineType === 'visible' ? 1.8 : 1.4,
                selectedId === ent.id ||
                  highlightStudentId === ent.id ||
                  (hoverFeatureId !== null && ent.featureId === hoverFeatureId),
              ),
        )}
        {/* 正在绘制的预览 */}
        {draft && preview && tool === 'circle' && (
          <circle
            cx={toScreen(draft.x, draft.y).x}
            cy={toScreen(draft.x, draft.y).y}
            r={Math.max(0.5, dist([draft.x, draft.y], [preview.x, preview.y]) * SCALE)}
            className="preview-line"
            fill="none"
            pointerEvents="none"
          />
        )}
        {rectPreviewEdges && (
          <g className="preview-line" pointerEvents="none">
            {rectPreviewEdges.map((e, i) => (
              <line key={i} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} />
            ))}
          </g>
        )}
        {draft && preview && isLineTool(tool) && draft !== preview && (
          <line
            x1={toScreen(draft.x, draft.y).x}
            y1={toScreen(draft.x, draft.y).y}
            x2={toScreen(preview.x, preview.y).x}
            y2={toScreen(preview.x, preview.y).y}
            className="preview-line"
            strokeDasharray={dashFor(activeLineType)}
            pointerEvents="none"
          />
        )}
        {/* 十字光标标记 */}
        {mouseWorld && (
          <g opacity={0.5}>
            <line
              x1={toScreen(mouseWorld.x, mouseWorld.y).x - 8}
              y1={toScreen(mouseWorld.x, mouseWorld.y).y}
              x2={toScreen(mouseWorld.x, mouseWorld.y).x + 8}
              y2={toScreen(mouseWorld.x, mouseWorld.y).y}
              stroke="#334155"
            />
            <line
              x1={toScreen(mouseWorld.x, mouseWorld.y).x}
              y1={toScreen(mouseWorld.x, mouseWorld.y).y - 8}
              x2={toScreen(mouseWorld.x, mouseWorld.y).x}
              y2={toScreen(mouseWorld.x, mouseWorld.y).y + 8}
              stroke="#334155"
            />
          </g>
        )}
      </svg>
      <div className="canvas-status">
        <span>工具：{toolName(tool)}</span>
        <span>线型：{lineTypeName(tool)}</span>
        <span>
          坐标：{mouseWorld ? `(${mouseWorld.x}, ${mouseWorld.y}) mm` : '—'}
        </span>
        <span>操作：Delete 删除选中 · Ctrl+Z 撤销 · Ctrl+Shift+Z 重做 · Esc 取消</span>
      </div>
    </div>
  );
}

function toolName(t: ToolName): string {
  if (t === 'visible') return '可见轮廓线';
  if (t === 'hidden') return '虚线';
  if (t === 'center') return '中心线';
  if (t === 'circle') return '圆';
  if (t === 'rect') return '矩形';
  if (t === 'eraser') return '橡皮擦';
  return '选择';
}

function lineTypeName(t: ToolName): string {
  if (t === 'hidden') return '虚线';
  if (t === 'center') return '中心线';
  if (t === 'visible' || t === 'circle' || t === 'rect') return '可见轮廓线';
  return '—';
}
