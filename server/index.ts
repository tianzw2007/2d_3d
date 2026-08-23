// AI 服务端代理：百炼负责视觉识图与诊断讲解，Coze 智能体负责“问老师”对话。
import 'dotenv/config';
import express, { type ErrorRequestHandler } from 'express';
import type { DiagnosticItem } from './shared/types';
import { chatCompletion, loadQwenEnv, QwenError, visionCompletion } from './qwenClient';
import { buildExplainPrompt } from './prompts';
import { MAX_IMAGE_BYTES, TemporaryImageStore, validateImageUpload } from './imageUploads';
import { questionMatchCatalog, type QuestionMatchCandidate, type ViewName } from './questionCatalog';
import {
  buildQuestionMatchPrompt,
  filterQuestionMatchCandidates,
  parseQuestionMatchResponse,
  rankQuestionMatchCandidatesByFeatures,
  requiresQuestionConfirmation,
  type ParsedImageFeatures,
} from './questionMatcher';
import { buildImageFeaturePrompt, parseImageFeatureResponse } from './imageFeatureParser';
import { cozeChatCompletion, CozeError, loadCozeEnv } from './cozeClient';

const app = express();
const PORT = Number(process.env.PORT ?? 3001);
const env = loadQwenEnv();
const cozeEnv = loadCozeEnv();
export const pendingQuestionImages = new TemporaryImageStore();

app.post(
  '/api/uploads/question-image',
  express.raw({ type: () => true, limit: MAX_IMAGE_BYTES }),
  (req, res) => {
    if (!Buffer.isBuffer(req.body)) {
      res.status(400).json({ error: '没有收到图片内容' });
      return;
    }

    const advertisedMimeType = String(req.header('content-type') ?? '').split(';')[0].toLowerCase();
    const validation = validateImageUpload(req.body, advertisedMimeType);
    if (!validation.ok) {
      res.status(415).json({ error: validation.message });
      return;
    }

    const encodedFileName = String(req.header('x-upload-filename') ?? 'question-image');
    let fileName = 'question-image';
    try {
      fileName = decodeURIComponent(encodedFileName);
    } catch {
      // 文件名只用于界面提示，解码失败时使用安全默认值。
    }
    const record = pendingQuestionImages.add(req.body, validation.mimeType, fileName);
    res.status(201).json({
      uploadId: record.id,
      fileName: record.fileName,
      mimeType: record.mimeType,
      size: record.size,
      expiresAt: new Date(record.expiresAt).toISOString(),
    });
  },
);

app.delete('/api/uploads/question-image/:uploadId', (req, res) => {
  pendingQuestionImages.delete(req.params.uploadId);
  res.status(204).end();
});

app.use(express.json({ limit: '64kb' }));

app.post('/api/questions/match', async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const rawViews = Array.isArray(body.views) ? body.views : [];
  if (rawViews.length !== 2) {
    res.status(400).json({ ok: false, error: '需要两张独立投影视图' });
    return;
  }

  const views: Array<{ uploadId: string; viewType: ViewName }> = [];
  for (const raw of rawViews) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const uploadId = typeof item.uploadId === 'string' ? item.uploadId.trim() : '';
    const viewType = item.viewType;
    if (!uploadId || (viewType !== 'front' && viewType !== 'top' && viewType !== 'left')) continue;
    views.push({ uploadId: uploadId.slice(0, 100), viewType });
  }
  if (views.length !== 2 || views[0].viewType === views[1].viewType || views[0].uploadId === views[1].uploadId) {
    res.status(400).json({ ok: false, error: '两张图片和视图名称必须分别对应且不能重复' });
    return;
  }

  const records = views.map((view) => pendingQuestionImages.get(view.uploadId));
  if (records.some((record) => !record)) {
    res.status(410).json({ ok: false, error: '上传图片已失效，请重新上传后再识图' });
    return;
  }
  if (!env) {
    res.status(503).json({
      ok: false,
      code: 'VISION_AI_NOT_CONFIGURED',
      error: '视觉模型尚未配置，无法执行题库识图匹配',
    });
    return;
  }

  const declaredViews = views.map((view) => view.viewType);
  const sourceCandidates = filterQuestionMatchCandidates(questionMatchCatalog, declaredViews);
  let parsedFeatures: ParsedImageFeatures | null = null;
  try {
    const featureContent = await visionCompletion(
      env,
      '你是机械制图结构解析器。只提取轮廓、实线、虚线、中心线和几何结构词，不判断题号。',
      buildImageFeaturePrompt(declaredViews),
      records.map((record) => ({ mimeType: record!.mimeType, data: record!.data })),
    );
    parsedFeatures = parseImageFeatureResponse(featureContent, declaredViews);
    if (!parsedFeatures) console.warn('[questions/match] 图片结构解析格式无效，将退回候选匹配');
  } catch (error) {
    // 解析层是增强证据，不应让一次视觉接口网络失败击穿整个 Express 进程。
    // 后续匹配阶段会再次调用视觉服务，并由下方统一转成 502 可读错误。
    console.warn('[questions/match] 图片结构解析失败，将退回候选匹配:', error instanceof Error ? error.message : error);
  }
  const rankedCandidates = rankQuestionMatchCandidatesByFeatures(sourceCandidates, parsedFeatures);
  // 结构解析成功时只把检索前十名交给复核模型，避免整套题库互相干扰；解析失败则保留全库兜底。
  const candidatePool = parsedFeatures ? rankedCandidates.slice(0, 10) : rankedCandidates;
  const prompt = buildQuestionMatchPrompt(candidatePool, declaredViews, parsedFeatures);
  const allowedIds = new Set(candidatePool.map((candidate) => candidate.id));
  let content: string | undefined;
  try {
    const attemptVision = async () => visionCompletion(
      env,
      '你是机械制图题库的视觉检索器。只进行输入检查和候选题匹配，不生成尺寸，不臆测题库外结构。',
      prompt,
      records.map((record) => ({ mimeType: record!.mimeType, data: record!.data })),
    );
    // 偶发格式无效（模型包裹在 Markdown/代码块/思考中）：自动再调一次
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        content = await attemptVision();
        const result = parseQuestionMatchResponse(
          content,
          allowedIds,
        );
        const needsConfirmation = requiresQuestionConfirmation(result);
        // 明确的高置信度匹配不附带候选；只有不确定时最多给 3 个可确认项。
        const fallbackCandidateIds = result.candidateIds?.length
          ? result.candidateIds
          : candidatePool.slice(0, 3).map((candidate) => candidate.id);
        const orderedCandidateIds = result.questionId
          ? [result.questionId, ...fallbackCandidateIds.filter((id) => id !== result.questionId)]
          : fallbackCandidateIds;
        const candidateOptions = needsConfirmation && orderedCandidateIds.length
          ? orderedCandidateIds.slice(0, 3)
            .map((id) => candidatePool.find((candidate) => candidate.id === id))
            .filter((candidate): candidate is QuestionMatchCandidate => Boolean(candidate))
            .map((candidate) => ({ id: candidate.id, title: candidate.title }))
          : undefined;
        res.json({
          ok: true,
          ...result,
          ...(candidateOptions?.length ? { candidateOptions } : {}),
        });
        return;
      } catch (error) {
        lastError = error;
        const isFormatError = error instanceof SyntaxError
          || (error instanceof Error && /JSON|未返回 JSON|视觉模型未返回/.test(error.message));
        if (!isFormatError || attempt === 1) {
          throw error;
        }
        console.warn(`[questions/match] 模型返回非 JSON，自动重试 (attempt ${attempt + 2})`);
      }
    }
    throw lastError;
  } catch (error) {
    console.error('[questions/match] failed:', error instanceof Error ? error.message : error);
    if (content) {
      console.error('[questions/match] raw model content:', content);
    }
    const message = error instanceof QwenError && error.message.includes('超时')
      ? '识图匹配超时，请稍后重试'
      : error instanceof SyntaxError || (error instanceof Error && error.message.includes('JSON'))
        ? '视觉模型返回格式无效，请重试'
        : '视觉识图服务暂时不可用，请稍后重试';
    res.status(502).json({ ok: false, error: message });
  }
});

// 基础请求校验：限制长度，防止无限长度消息
function sanitizeDiag(d: unknown): DiagnosticItem | null {
  if (!d || typeof d !== 'object') return null;
  const o = d as Record<string, unknown>;
  if (typeof o.id !== 'string' || typeof o.featureId !== 'string' || typeof o.label !== 'string') return null;
  const code = String(o.code);
  if (!['missing_line', 'extra_line', 'wrong_line_type', 'wrong_position'].includes(code)) return null;
  return {
    id: o.id.slice(0, 100),
    code: code as DiagnosticItem['code'],
    studentEntityId: typeof o.studentEntityId === 'string' ? o.studentEntityId.slice(0, 100) : undefined,
    answerEntityId: typeof o.answerEntityId === 'string' ? o.answerEntityId.slice(0, 100) : undefined,
    featureId: String(o.featureId).slice(0, 100),
    label: String(o.label).slice(0, 200),
    deduction: typeof o.deduction === 'number' ? o.deduction : 0,
  };
}

app.get('/api/health', (_req, res) => {
  // 只返回配置状态，绝不返回密钥
  res.json({
    ok: true,
    aiConfigured: env !== null || cozeEnv !== null,
    model: env?.model ?? null,
    visionModel: env?.visionModel ?? null,
    tutorConfigured: cozeEnv !== null,
    tutorProvider: cozeEnv ? 'coze' : null,
  });
});

app.post('/api/ai/explain', async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const diagnostics = Array.isArray(body.diagnostics)
    ? body.diagnostics.map(sanitizeDiag).filter((d): d is DiagnosticItem => d !== null).slice(0, 50)
    : [];
  const knowledgePoints = Array.isArray(body.knowledgePoints)
    ? body.knowledgePoints.map((s: unknown) => String(s).slice(0, 100)).slice(0, 20)
    : [];
  const title = String(body.title ?? 'Q001').slice(0, 200);
  const questionId = String(body.questionId ?? '').slice(0, 100);
  const projectionMethod = body.projectionMethod === 'third_angle' ? 'third_angle' : 'first_angle';
  const targetView = ['front', 'top', 'left'].includes(String(body.targetView)) ? String(body.targetView) : 'front';
  const maxScore = typeof body.maxScore === 'number' ? Math.max(1, Math.min(1000, body.maxScore)) : 100;
  const studentLineSummary = String(body.studentLineSummary ?? '').slice(0, 4000);
  const selectedFeatureId = typeof body.selectedFeatureId === 'string' ? body.selectedFeatureId.slice(0, 100) : null;
  const score = typeof body.score === 'number' ? Math.max(0, Math.min(maxScore, body.score)) : 0;

  if (!env) {
    res.status(503).json({ ok: false, error: 'AI 未配置（本地演示模式）' });
    return;
  }
  const prompt = buildExplainPrompt({
    questionId,
    title,
    projectionMethod,
    targetView,
    maxScore,
    knowledgePoints,
    score,
    diagnostics,
    studentLineSummary,
    selectedFeatureId,
  });
  try {
    const content = await chatCompletion(env, '你是机械制图课程助教。', prompt);
    res.json({ ok: true, content });
  } catch (e) {
    const msg = readableQwenError(e, '讲解');
    res.status(502).json({ ok: false, error: msg });
  }
});

/** 把千问错误转成可读信息，不向前端暴露堆栈或请求细节 */
function readableQwenError(e: unknown, kind: '讲解'): string {
  if (e instanceof QwenError && e.message.includes('超时')) {
    return `${kind}请求超时，请稍后重试`;
  }
  return `千问${kind}暂时不可用，请稍后重试`;
}

app.post('/api/ai/chat', async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const question = String(body.question ?? '').slice(0, 500).trim();
  if (!question) {
    res.status(400).json({ ok: false, error: '问题不能为空' });
    return;
  }
  const history = Array.isArray(body.history)
    ? body.history
        .filter((m: unknown): m is { role: string; content: unknown } => {
          if (!m || typeof m !== 'object') return false;
          const role = (m as { role?: unknown }).role;
          return role === 'user' || role === 'assistant';
        })
        .map((m: { role: string; content: unknown }) => ({
          role: m.role as 'user' | 'assistant',
          content: String(m.content ?? '').slice(0, 1000),
        }))
        .slice(-10)
    : [];

  const views = (body.viewsSummary ?? {}) as Record<string, unknown>;
  const viewsSummary: Record<string, string[]> = {};
  for (const view of ['front', 'top', 'left']) {
    if (Array.isArray(views[view])) {
      viewsSummary[view] = views[view].map((s: unknown) => String(s).slice(0, 200)).slice(0, 40);
    }
  }
  const studentLineSummary = String(body.studentLineSummary ?? '').slice(0, 4000);
  const selectedFeatureId = typeof body.selectedFeatureId === 'string' ? body.selectedFeatureId.slice(0, 100) : null;
  const mode = body.mode === 'socratic' ? 'socratic' : 'general';
  const questionId = String(body.questionId ?? '').slice(0, 100);
  const projectionMethod = body.projectionMethod === 'third_angle' ? 'third_angle' : 'first_angle';
  const targetView = ['front', 'top', 'left'].includes(String(body.targetView)) ? String(body.targetView) : 'front';
  const maxScore = typeof body.maxScore === 'number' ? Math.max(1, Math.min(1000, body.maxScore)) : 100;
  const rawGrade = body.grade as { score?: unknown; diagnostics?: unknown } | null | undefined;
  const grade =
    rawGrade && typeof rawGrade === 'object' && typeof rawGrade.score === 'number'
      ? {
          score: Math.max(0, Math.min(maxScore, rawGrade.score)),
          diagnostics: Array.isArray(rawGrade.diagnostics)
            ? rawGrade.diagnostics.map(sanitizeDiag).filter((d): d is DiagnosticItem => d !== null).slice(0, 50)
            : [],
        }
      : null;

  if (!cozeEnv) {
    res.status(503).json({ ok: false, error: 'Coze 制图老师尚未配置' });
    return;
  }
  if (body.scene === 'basic') {
    const priorHistory = history.at(-1)?.role === 'user' && history.at(-1)?.content === question
      ? history.slice(0, -1)
      : history;
    // 与 Coze 的 basic_knowledge 对话流约定：USER_INPUT 是下面的 JSON 字符串。
    // 对话流会将它拆成 basicqa_v1 所需的 user_question 和 history_json 两个输入。
    const flowInput = JSON.stringify({
      user_question: question,
      history_json: JSON.stringify(priorHistory),
    });
    try {
      const content = await cozeChatCompletion(cozeEnv, flowInput, 'drawing-web-basic');
      res.json({ ok: true, content });
    } catch (e) {
      const msg = e instanceof CozeError && e.message.includes('超时')
        ? '制图老师响应超时，请稍后重试'
        : '制图老师暂时不可用，请稍后重试';
      res.status(502).json({ ok: false, error: msg });
    }
    return;
  }
  const title = String(body.title ?? 'Q001').slice(0, 200);
  const knowledgePoints = Array.isArray(body.knowledgePoints)
      ? body.knowledgePoints.map((s: unknown) => String(s).slice(0, 100)).slice(0, 20)
      : [];
  const priorHistory = history.at(-1)?.role === 'user' && history.at(-1)?.content === question
    ? history.slice(0, -1)
    : history;
  const contextJson = JSON.stringify({
    question_id: questionId,
    title,
    projection_method: projectionMethod,
    target_view: targetView,
    max_score: maxScore,
    knowledge_points: knowledgePoints,
    views_summary: viewsSummary,
    student_drawing: studentLineSummary,
    grade,
    selected_feature: selectedFeatureId,
    history: priorHistory,
  });
  const agentRequest = [
    '这是来自网页“问老师”的机械制图教学请求。请按照你已配置的人设处理；若已配置教学工作流，必须调用该工作流。',
    `context_json: ${contextJson}`,
    `user_question: ${question}`,
    `chat_mode: ${mode}`,
    '只返回面向学生的纯文本最终回答，不使用 Markdown，不展示工作流参数、调试信息或推理过程。',
  ].join('\n');
  try {
    const content = await cozeChatCompletion(cozeEnv, agentRequest, `drawing-web-${questionId || 'guest'}`);
    res.json({ ok: true, content });
  } catch (e) {
    const msg = e instanceof CozeError && e.message.includes('超时')
      ? '制图老师响应超时，请稍后重试'
      : '制图老师暂时不可用，请稍后重试';
    res.status(502).json({ ok: false, error: msg });
  }
});

const handleRequestError: ErrorRequestHandler = (error, _req, res, next) => {
  if (error && typeof error === 'object' && 'type' in error && error.type === 'entity.too.large') {
    res.status(413).json({ error: '图片不能超过 10 MB' });
    return;
  }
  if (error && typeof error === 'object' && 'type' in error && error.type === 'entity.parse.failed') {
    res.status(400).json({ error: '请求 JSON 格式无效' });
    return;
  }
  next(error);
};
app.use(handleRequestError);

app.listen(PORT, () => {
  // 只输出配置状态，绝不输出密钥
  console.log(`[server] listening on http://localhost:${PORT}`);
  console.log(`[server] 百炼视觉：${env ? '已配置' : '未配置'}；Coze 制图老师：${cozeEnv ? '已配置' : '未配置'}`);
});
