import type { ViewName } from './questionCatalog';
import type { ParsedImageFeatures } from './questionMatcher';

const ALLOWED_SHAPES = new Set([
  '矩形', '正方形', '圆', '同心圆', '三角形', '六边形', '梯形', 'U形', 'V形',
  '槽形', '椭圆', '半圆环', '不确定',
]);

/**
 * 第一阶段只做“结构化观察”，不让视觉模型直接输出题号。
 * 受控词汇让后续题库检索有稳定输入，也方便人工复核模型看到了什么。
 */
export function buildImageFeaturePrompt(declaredViews: readonly ViewName[]): string {
  const labels = declaredViews.map((view, index) => `图片${index + 1}=${viewLabel(view)}`).join('，');
  return `你是机械制图图像解析器，只提取图片中的几何结构事实，不判断题号。${labels}。

请分别观察每张图片，忽略标题、尺寸文字、浅色投影辅助线和空白边距。重点记录：
- 外轮廓主形状（矩形、圆、同心圆、三角形、六边形、梯形、U形、V形、槽形、椭圆、半圆环或不确定）；
- 可见实线、被遮挡虚线、中心线的大致条数（看不清就填 null，不要猜）；
- 有无孔、槽、凸台、阶梯、斜面、圆锥、圆柱、球、回转体、贯穿等结构词；
- 线是水平/竖直/斜向，是否对称，是否有同心/同轴关系。

只输出 JSON，不要 Markdown 或解释：
{
  "views": [
    {
      "view": "front | top | left",
      "shape": "受控形状词",
      "visible_line_count": 0,
      "hidden_line_count": 0,
      "center_line_count": 0,
      "tokens": ["矩形", "水平虚线", "V槽"],
      "notes": ["仅记录看得见的几何事实"]
    }
  ],
  "global_tokens": ["两视图外轮廓相同", "可能是贯穿槽"]
}
要求：views 必须按图片顺序返回且恰好 ${declaredViews.length} 项；数量看不清用 null；tokens/notes 每项最多 12 个；不得出现题号。`;
}

export function parseImageFeatureResponse(
  content: string,
  declaredViews: readonly ViewName[],
): ParsedImageFeatures | null {
  const json = extractJsonObject(content);
  if (!json) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const root = raw as Record<string, unknown>;
  const rawViews = Array.isArray(root.views) ? root.views : [];
  if (rawViews.length < declaredViews.length) return null;
  const views = declaredViews.map((declaredView, index) => {
    const item = rawViews[index] && typeof rawViews[index] === 'object'
      ? rawViews[index] as Record<string, unknown>
      : {};
    return {
      view: declaredView,
      shape: normalizeShape(item.shape),
      visibleLineCount: normalizeCount(item.visible_line_count),
      hiddenLineCount: normalizeCount(item.hidden_line_count),
      centerLineCount: normalizeCount(item.center_line_count),
      tokens: normalizeTextArray(item.tokens),
      notes: normalizeTextArray(item.notes),
    };
  });
  const globalTokens = normalizeTextArray(root.global_tokens);
  return { views, globalTokens };
}

function extractJsonObject(content: string): string | null {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  return start >= 0 && end > start ? cleaned.slice(start, end + 1) : null;
}

function normalizeShape(value: unknown): string {
  const shape = typeof value === 'string' ? value.trim().slice(0, 30) : '';
  if (ALLOWED_SHAPES.has(shape)) return shape;
  if (/同心/.test(shape) && /圆/.test(shape)) return '同心圆';
  if (/V|v|槽/.test(shape)) return 'V形';
  if (/U|u/.test(shape)) return 'U形';
  if (/矩形|长方形/.test(shape)) return '矩形';
  if (/圆/.test(shape)) return '圆';
  if (/三角/.test(shape)) return '三角形';
  if (/六边/.test(shape)) return '六边形';
  return '不确定';
}

function normalizeCount(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.max(0, Math.min(30, Math.round(value)));
}

function normalizeTextArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 12);
}

function viewLabel(view: ViewName): string {
  if (view === 'front') return '主视图';
  if (view === 'top') return '俯视图';
  return '左视图';
}
