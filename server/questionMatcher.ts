import type { QuestionMatchCandidate, ViewName } from './questionCatalog';

export type MatchStatus = 'matched' | 'no_match' | 'needs_more_info';
export type MatchConfidence = 'high' | 'medium' | 'low';

export interface QuestionMatchResult {
  status: MatchStatus;
  questionId: string | null;
  confidence: MatchConfidence;
  reason: string;
  observations: string[];
  normalizedRotations: [0 | 90 | 180 | 270, 0 | 90 | 180 | 270];
}

export function buildQuestionMatchPrompt(
  candidates: readonly QuestionMatchCandidate[],
  declaredViews: readonly ViewName[],
): string {
  const candidateText = candidates.map((candidate) => [
    `题号：${candidate.id}`,
    `题名：${candidate.title}`,
    `结构摘要：${candidate.structureSummary}`,
    ...declaredViews.map((view) => `${viewLabel(view)}特征：${candidate.viewSignatures[view]}`),
  ].join('\n')).join('\n\n');

  return `你将看到两张独立的机械制图投影视图。图片顺序与声明如下：
图片1：${viewLabel(declaredViews[0])}
图片2：${viewLabel(declaredViews[1])}

请比较图片中的真实几何拓扑与下列题库候选。忽略图片空白边距、浅色背景、鼠标标记、蓝色定位点和轻微比例差异。不要仅因为题库只有一个候选就强行匹配。

${candidateText}

判断规则：
1. 先确认每张图片只包含一个投影视图。图片可能独立旋转了 0°、90°、180° 或 270°；必须先在视觉上自动旋正再比较，不得仅因横竖方向或文字朝向不同而拒绝。rotations_to_upright 按图片顺序返回需要顺时针旋转多少度才能摆正。
2. 重点比较同心圆、外轮廓、孔、槽、凸台、虚线和中心线的组合关系，不读取工程尺寸。
3. 两张图的结构必须能共同支持同一个候选；明显冲突时返回 no_match。
4. 图片模糊、缺图或无法可靠判断时返回 needs_more_info。
5. 只有结构特征充分一致时才返回 matched；置信度不得虚高。

只返回一个 JSON 对象，不要 Markdown，不要附加文字：
{
  "status": "matched | no_match | needs_more_info",
  "question_id": "匹配题号或 null",
  "confidence": "high | medium | low",
  "reason": "简短中文理由",
  "observations": ["图片1旋正后的观察", "图片2旋正后的观察"],
  "rotations_to_upright": [0, 90]
}`;
}

export function parseQuestionMatchResponse(
  content: string,
  allowedQuestionIds: ReadonlySet<string>,
): QuestionMatchResult {
  const jsonText = extractJsonObject(content);
  const raw = JSON.parse(jsonText) as Record<string, unknown>;
  const status = isMatchStatus(raw.status) ? raw.status : 'needs_more_info';
  const confidence = isConfidence(raw.confidence) ? raw.confidence : 'low';
  const requestedId = typeof raw.question_id === 'string' ? raw.question_id.trim() : '';
  const questionId = requestedId && allowedQuestionIds.has(requestedId) ? requestedId : null;
  const reason = typeof raw.reason === 'string' ? raw.reason.trim().slice(0, 500) : '视觉模型未提供有效理由';
  const observations = Array.isArray(raw.observations)
    ? raw.observations.map((item) => String(item).trim().slice(0, 300)).filter(Boolean).slice(0, 4)
    : [];
  const rotations = Array.isArray(raw.rotations_to_upright) ? raw.rotations_to_upright : [];
  const normalizedRotations: QuestionMatchResult['normalizedRotations'] = [
    isRightAngleRotation(rotations[0]) ? rotations[0] : 0,
    isRightAngleRotation(rotations[1]) ? rotations[1] : 0,
  ];

  if (status === 'matched' && !questionId) {
    return {
      status: 'needs_more_info',
      questionId: null,
      confidence: 'low',
      reason: '视觉模型返回了题库中不存在的题号，已阻止自动打开',
      observations,
      normalizedRotations,
    };
  }
  return { status, questionId: status === 'matched' ? questionId : null, confidence, reason, observations, normalizedRotations };
}

function isRightAngleRotation(value: unknown): value is 0 | 90 | 180 | 270 {
  return value === 0 || value === 90 || value === 180 || value === 270;
}

function extractJsonObject(content: string): string {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('视觉模型未返回 JSON');
  return cleaned.slice(start, end + 1);
}

function isMatchStatus(value: unknown): value is MatchStatus {
  return value === 'matched' || value === 'no_match' || value === 'needs_more_info';
}

function isConfidence(value: unknown): value is MatchConfidence {
  return value === 'high' || value === 'medium' || value === 'low';
}

function viewLabel(view: ViewName): string {
  if (view === 'front') return '主视图';
  if (view === 'top') return '俯视图';
  return '左视图';
}
