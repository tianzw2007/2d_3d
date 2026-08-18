// 千问服务端代理：/api/health、/api/ai/explain、/api/ai/chat
import 'dotenv/config';
import express, { type ErrorRequestHandler } from 'express';
import type { DiagnosticItem } from './shared/types';
import { chatCompletion, loadQwenEnv, QwenError, visionCompletion } from './qwenClient';
import { buildChatPrompt, buildExplainPrompt } from './prompts';
import { MAX_IMAGE_BYTES, TemporaryImageStore, validateImageUpload } from './imageUploads';
import { questionMatchCatalog, type ViewName } from './questionCatalog';
import { buildQuestionMatchPrompt, parseQuestionMatchResponse } from './questionMatcher';

const app = express();
const PORT = Number(process.env.PORT ?? 3001);
const env = loadQwenEnv();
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

  const prompt = buildQuestionMatchPrompt(questionMatchCatalog, views.map((view) => view.viewType));
  try {
    const content = await visionCompletion(
      env,
      '你是机械制图题库的视觉检索器。只进行输入检查和候选题匹配，不生成尺寸，不臆测题库外结构。',
      prompt,
      records.map((record) => ({ mimeType: record!.mimeType, data: record!.data })),
    );
    const result = parseQuestionMatchResponse(
      content,
      new Set(questionMatchCatalog.map((candidate) => candidate.id)),
    );
    res.json({ ok: true, ...result });
  } catch (error) {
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
    aiConfigured: env !== null,
    model: env?.model ?? null,
    visionModel: env?.visionModel ?? null,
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
function readableQwenError(e: unknown, kind: '讲解' | '问答'): string {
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

  if (!env) {
    res.status(503).json({ ok: false, error: 'AI 未配置（本地演示模式）' });
    return;
  }
  const prompt = buildChatPrompt({
    questionId,
    title: String(body.title ?? 'Q001').slice(0, 200),
    projectionMethod,
    targetView,
    maxScore,
    knowledgePoints: Array.isArray(body.knowledgePoints)
      ? body.knowledgePoints.map((s: unknown) => String(s).slice(0, 100)).slice(0, 20)
      : [],
    viewsSummary,
    studentLineSummary,
    grade,
    selectedFeatureId,
    history,
    question,
    mode,
  });
  try {
    const content = await chatCompletion(env, '你是机械制图课程助教。', prompt);
    res.json({ ok: true, content });
  } catch (e) {
    const msg = readableQwenError(e, '问答');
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
  console.log(`[server] AI 已配置 / 未配置：${env ? '已配置' : '未配置（本地演示模式）'}`);
});
