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
  candidateIds?: string[];
}

export interface ParsedImageFeatures {
  views: Array<{
    view: ViewName;
    shape: string;
    visibleLineCount: number | null;
    hiddenLineCount: number | null;
    centerLineCount: number | null;
    tokens: string[];
    notes: string[];
  }>;
  globalTokens: string[];
}

/** 只有模型无法唯一确认时才进入人工候选确认；明确的高置信度匹配直接打开题目。 */
export function requiresQuestionConfirmation(result: QuestionMatchResult): boolean {
  if (result.status === 'needs_more_info') return true;
  if (result.status !== 'matched' || !result.questionId) return false;
  return result.confidence !== 'high' || (result.candidateIds?.length ?? 0) > 1;
}

type ViewPair = [ViewName, ViewName];

/**
 * 原题图的已知视图组合。运行时可以生成“任意两视图变体”，但识图锁题
 * 首先要锁定来源题，不能让一个题的主视图+俯视图候选冒充另一个题的主视图+左视图。
 */
const SOURCE_GIVEN_PAIRS: Record<string, ViewPair> = {
  Q001: ['front', 'top'],
  Q002: ['front', 'top'],
  Q003: ['front', 'top'],
  Q004: ['front', 'top'],
  Q005: ['front', 'top'],
  Q006: ['front', 'top'],
  Q007: ['front', 'top'],
  Q008: ['front', 'top'],
  Q009: ['front', 'left'],
  Q010: ['front', 'top'],
  Q011: ['front', 'left'],
  Q012: ['top', 'left'],
  Q013: ['front', 'top'],
  Q014: ['front', 'top'],
  Q015: ['front', 'left'],
  Q016: ['front', 'left'],
};

/**
 * 保留整套题库候选。用户上传的是“任意两张已标注视图”，不一定等于原题的给定视图，
 * 因此不能再用 given_views 把 Q005 这类题提前排除；视图组合只参与后续几何匹配。
 */
export function filterQuestionMatchCandidates(
  candidates: readonly QuestionMatchCandidate[],
  declaredViews: readonly ViewName[],
): readonly QuestionMatchCandidate[] {
  void declaredViews;
  return candidates;
}

/** 用结构解析结果调整候选顺序；解析不确定时保持原题库顺序，不擅自删除候选。 */
export function rankQuestionMatchCandidatesByFeatures(
  candidates: readonly QuestionMatchCandidate[],
  features: ParsedImageFeatures | null | undefined,
): readonly QuestionMatchCandidate[] {
  if (!features) return candidates;
  const terms = features.views.flatMap((view) => [view.shape, ...view.tokens, ...view.notes])
    .concat(features.globalTokens)
    .map((term) => term.trim())
    .filter((term) => term.length >= 2);
  if (terms.length === 0) return candidates;
  const scored = candidates.map((candidate, index) => {
    let score = 0;
    for (const view of features.views) {
      const haystack = candidate.viewSignatures[view.view];
      const viewTerms = [view.shape, ...view.tokens, ...view.notes]
        .map((term) => term.trim())
        .filter((term) => term.length >= 2);
      score += viewTerms.reduce((sum, term) => sum + (matchesVisualTerm(haystack, term) ? 1 : 0), 0);
    }
    const globalHaystack = [candidate.structureSummary, ...Object.values(candidate.viewSignatures)].join('');
    score += features.globalTokens.reduce((sum, term) => sum + (globalHaystack.includes(term) ? 1 : 0), 0);
    return { candidate, index, score };
  });
  if (scored.every((item) => item.score === 0)) return candidates;
  return scored.sort((a, b) => b.score - a.score || a.index - b.index).map((item) => item.candidate);
}

function matchesVisualTerm(haystack: string, term: string): boolean {
  if (term === 'V形') return /V\s*形/.test(haystack);
  if (term.includes('V槽')) return /V\s*形|V\s*槽/.test(haystack);
  if (term === 'U形' || term.includes('矩形槽')) return /U形|矩形槽|通槽/.test(haystack);
  if (term === '矩形') return /矩形|长方形/.test(haystack);
  if (term === '圆') return /圆|圆柱|圆锥|球/.test(haystack);
  if (term === '三角形') return /三角形|三棱/.test(haystack);
  if (term === '同心圆') return /同心圆/.test(haystack);
  return haystack.includes(term);
}

export function buildQuestionMatchPrompt(
  candidates: readonly QuestionMatchCandidate[],
  declaredViews: readonly ViewName[],
  parsedFeatures?: ParsedImageFeatures | null,
): string {
  const candidateText = candidates.map((candidate) => [
    `题号：${candidate.id}`,
    `题名：${candidate.title}`,
    `结构摘要：${candidate.structureSummary}`,
    `来源视图组合：${formatSourcePair(candidate.id)}`,
    ...declaredViews.map((view) => `${viewLabel(view)}特征：${candidate.viewSignatures[view]}`),
  ].join('\n')).join('\n\n');

  const parsedText = parsedFeatures
    ? `\n先前的图片结构解析（仅作为检索证据，必须与原图核对，不得盲信）：\n${formatParsedFeatures(parsedFeatures)}\n`
    : '';

  return `你将看到两张独立的机械制图投影视图。图片顺序与声明如下：
图片1：${viewLabel(declaredViews[0])}
图片2：${viewLabel(declaredViews[1])}

请比较图片中的真实几何拓扑与下列题库候选。忽略图片空白边距、浅色背景、鼠标标记、蓝色定位点和轻微比例差异。上传的可以是题目的任意两张视图，声明的视图名称只代表当前图片，不等于题库中的原始给定视图；不能因为组合不同就排除候选。不要仅因为题库只有一个候选就强行匹配。

${parsedText}
${candidateText}

判断规则：
1. 先确认每张图片只包含一个投影视图。图片可能独立旋转了 0°、90°、180° 或 270°；必须先在视觉上自动旋正再比较，不得仅因横竖方向或文字朝向不同而拒绝。rotations_to_upright 按图片顺序返回需要顺时针旋转多少度才能摆正。
2. 必须按图片声明的视图逐张比较对应候选视图：重点比较同心圆、外轮廓、孔、槽、凸台、虚线和中心线的组合关系，不读取工程尺寸。
3. 两张图的结构必须能共同支持同一个候选；明显冲突时返回 no_match。
4. 图片模糊、缺图或无法可靠判断时返回 needs_more_info。
5. 只有结构特征充分且唯一一致时才返回 matched/high；明确匹配时 candidate_ids 返回空数组，不要为了展示候选而填入整套题库。
6. 如果两个或多个候选的几何证据不足以区分，必须返回 needs_more_info、question_id 为 null，并在 candidate_ids 中列出最多 4 个候选；禁止强行猜一个题号。
7. 同轴回转体识别：当两张视图外形高度一致（都是矩形+同轴三角形，或都是同心圆+矩形）且都缺少径向结构变化时，这是回转体（圆柱/圆锥/组合回转体）的本质特征，应优先匹配题库中含圆柱、圆锥、阶梯轴的候选（如 Q001、Q011 等含圆柱/圆锥结构的题），不得因"两视图外形相同"而误判为 no_match。
8. 严格只输出 JSON，禁止在 JSON 前后附加任何说明、注释、Markdown 代码块或标题，否则系统无法解析。

只返回一个 JSON 对象，不要 Markdown，不要附加文字：
{
  "status": "matched | no_match | needs_more_info",
  "question_id": "匹配题号或 null",
  "confidence": "high | medium | low",
  "reason": "简短中文理由",
  "observations": ["图片1旋正后的观察", "图片2旋正后的观察"],
  "candidate_ids": ["歧义时的候选题号，最多4个；明确匹配时可为空数组"],
  "rotations_to_upright": [0, 90]
}`;
}

function formatParsedFeatures(features: ParsedImageFeatures): string {
  return features.views.map((item) => {
    const counts = [
      item.visibleLineCount === null ? '' : `实线=${item.visibleLineCount}`,
      item.hiddenLineCount === null ? '' : `虚线=${item.hiddenLineCount}`,
      item.centerLineCount === null ? '' : `中心线=${item.centerLineCount}`,
    ].filter(Boolean).join('，');
    return `${viewLabel(item.view)}：形状=${item.shape || '未确定'}；${counts || '线条数量未确定'}；结构词=${item.tokens.join('、') || '无'}；备注=${item.notes.join('；') || '无'}`;
  }).concat(`综合结构词：${features.globalTokens.join('、') || '无'}`).join('\n');
}

export function parseQuestionMatchResponse(
  content: string,
  allowedQuestionIds: ReadonlySet<string>,
): QuestionMatchResult {
  const jsonText = extractJsonObject(content);
  // qwen-vl-max 偶发把 JSON 中的 observations 写成 `["a"], ["b"]`（漏外层 [] 或元素间漏逗号）。
  // 不依赖整体 JSON.parse，改成逐字段正则提取 + 括号配对扫描，对语法错误宽容。
  const status = extractStringField(jsonText, 'status') as MatchStatus | null;
  const questionIdRaw = extractStringField(jsonText, 'question_id');
  const confidence = extractStringField(jsonText, 'confidence') as MatchConfidence | null;
  const reasonRaw = extractStringField(jsonText, 'reason');
  const rotationsRaw = extractArrayField(jsonText, 'rotations_to_upright');
  const observations = extractStringArrayField(jsonText, 'observations');
  const candidateIds = extractStringArrayField(jsonText, 'candidate_ids')
    .filter((id) => allowedQuestionIds.has(id))
    .slice(0, 4);

  const normalizedStatus = isMatchStatus(status) ? status : 'needs_more_info';
  const normalizedConfidence = isConfidence(confidence) ? confidence : 'low';
  const requestedId = typeof questionIdRaw === 'string' ? questionIdRaw.trim() : '';
  const questionId = requestedId && allowedQuestionIds.has(requestedId) ? requestedId : null;
  const reason = typeof reasonRaw === 'string' && reasonRaw
    ? reasonRaw.trim().slice(0, 500)
    : '视觉模型未提供有效理由';
  const normalizedRotations: QuestionMatchResult['normalizedRotations'] = [
    isRightAngleRotation(rotationsRaw[0]) ? rotationsRaw[0] : 0,
    isRightAngleRotation(rotationsRaw[1]) ? rotationsRaw[1] : 0,
  ];

  if (normalizedStatus === 'matched' && !questionId) {
    return {
      status: 'needs_more_info',
      questionId: null,
      confidence: 'low',
      reason: '视觉模型返回了题库中不存在的题号，已阻止自动打开',
      observations,
      normalizedRotations,
    };
  }
  return {
    status: normalizedStatus,
    questionId: normalizedStatus === 'matched' ? questionId : null,
    confidence: normalizedConfidence,
    reason,
    observations,
    normalizedRotations,
    ...(candidateIds.length > 0 ? { candidateIds } : {}),
  };
}

function formatSourcePair(questionId: string): string {
  const pair = SOURCE_GIVEN_PAIRS[questionId];
  return pair ? pair.map(viewLabel).join('＋') : '未登记（不要据此排除）';
}

// 从 JSON 文本里读取某个键的字符串值（带引号或不带）。
function extractStringField(jsonText: string, keyName: string): string | null {
  const keyMatch = new RegExp(`"${keyName}"\\s*:`, 'm').exec(jsonText);
  if (!keyMatch) return null;
  let i = keyMatch.index + keyMatch[0].length;
  while (i < jsonText.length && /\s/.test(jsonText[i])) i += 1;
  if (i >= jsonText.length) return null;
  if (jsonText[i] === '"') {
    // 字符串：扫描到下一个非转义的 "
    let j = i + 1;
    while (j < jsonText.length) {
      if (jsonText[j] === '\\') { j += 2; continue; }
      if (jsonText[j] === '"') return jsonText.slice(i + 1, j);
      j += 1;
    }
    return jsonText.slice(i + 1);
  }
  // 标量（null / true / false / 数字）：直接读到 , 或 }
  let j = i;
  while (j < jsonText.length && jsonText[j] !== ',' && jsonText[j] !== '}' && jsonText[j] !== '\n') j += 1;
  return jsonText.slice(i, j).trim();
}

// 从 JSON 文本里读取某个数组字段中所有数字元素（粗暴但够用）。
function extractArrayField(jsonText: string, keyName: string): unknown[] {
  const keyMatch = new RegExp(`"${keyName}"\\s*:`, 'm').exec(jsonText);
  if (!keyMatch) return [];
  let i = keyMatch.index + keyMatch[0].length;
  while (i < jsonText.length && /\s/.test(jsonText[i])) i += 1;
  if (i >= jsonText.length || jsonText[i] !== '[') return [];
  // 找到数组结束位置（depth 配对）
  let depth = 0;
  let inString = false;
  let escape = false;
  let end = jsonText.length;
  for (let j = i; j < jsonText.length; j += 1) {
    const c = jsonText[j];
    if (inString) {
      if (escape) { escape = false; continue; }
      if (c === '\\') { escape = true; continue; }
      if (c === '"') inString = false;
      continue;
    }
    if (c === '"') { inString = true; continue; }
    if (c === '[') depth += 1;
    if (c === ']') { depth -= 1; if (depth === 0) { end = j; break; } }
  }
  const text = jsonText.slice(i + 1, end);
  const arr: unknown[] = [];
  const re = /-?\d+(?:\.\d+)?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) arr.push(Number(m[0]));
  return arr;
}

// 从 JSON 文本里读取某个数组字段中所有字符串元素（用于 observations，容错方式与数字数组一致）。
function extractStringArrayField(jsonText: string, keyName: string): string[] {
  const keyMatch = new RegExp(`"${keyName}"\\s*:`, 'm').exec(jsonText);
  if (!keyMatch) return [];
  let i = keyMatch.index + keyMatch[0].length;
  while (i < jsonText.length && /\s/.test(jsonText[i])) i += 1;
  if (i >= jsonText.length || jsonText[i] !== '[') return [];
  let depth = 0;
  let inString = false;
  let escape = false;
  let end = jsonText.length;
  for (let j = i; j < jsonText.length; j += 1) {
    const c = jsonText[j];
    if (inString) {
      if (escape) { escape = false; continue; }
      if (c === '\\') { escape = true; continue; }
      if (c === '"') inString = false;
      continue;
    }
    if (c === '"') { inString = true; continue; }
    if (c === '[') depth += 1;
    if (c === ']') { depth -= 1; if (depth === 0) { end = j; break; } }
  }
  const text = jsonText.slice(i + 1, end);
  const arr: string[] = [];
  const re = /"((?:\\.|[^"\\])*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    arr.push(m[1].replace(/\\(["\\/bfnrt])/g, '$1'));
  }
  return arr;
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
