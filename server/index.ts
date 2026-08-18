// 千问服务端代理：/api/health、/api/ai/explain、/api/ai/chat
import 'dotenv/config';
import express from 'express';
import type { DiagnosticItem } from './shared/types';
import { chatCompletion, loadQwenEnv, QwenError } from './qwenClient';
import { buildChatPrompt, buildExplainPrompt } from './prompts';

const app = express();
const PORT = Number(process.env.PORT ?? 3001);
const env = loadQwenEnv();

app.use(express.json({ limit: '64kb' }));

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
  const studentLineSummary = String(body.studentLineSummary ?? '').slice(0, 4000);
  const selectedFeatureId = typeof body.selectedFeatureId === 'string' ? body.selectedFeatureId.slice(0, 100) : null;
  const score = typeof body.score === 'number' ? Math.max(0, Math.min(100, body.score)) : 0;

  if (!env) {
    res.status(503).json({ ok: false, error: 'AI 未配置（本地演示模式）' });
    return;
  }
  const prompt = buildExplainPrompt({
    title,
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

  const views = (body.viewsSummary ?? {}) as { top?: unknown; left?: unknown };
  const viewsSummary = {
    top: Array.isArray(views.top) ? views.top.map((s: unknown) => String(s).slice(0, 200)).slice(0, 40) : [],
    left: Array.isArray(views.left) ? views.left.map((s: unknown) => String(s).slice(0, 200)).slice(0, 40) : [],
  };
  const studentLineSummary = String(body.studentLineSummary ?? '').slice(0, 4000);
  const selectedFeatureId = typeof body.selectedFeatureId === 'string' ? body.selectedFeatureId.slice(0, 100) : null;
  const mode = body.mode === 'socratic' ? 'socratic' : 'general';
  const rawGrade = body.grade as { score?: unknown; diagnostics?: unknown } | null | undefined;
  const grade =
    rawGrade && typeof rawGrade === 'object' && typeof rawGrade.score === 'number'
      ? {
          score: Math.max(0, Math.min(100, rawGrade.score)),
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
    title: String(body.title ?? 'Q001').slice(0, 200),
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

app.listen(PORT, () => {
  // 只输出配置状态，绝不输出密钥
  console.log(`[server] listening on http://localhost:${PORT}`);
  console.log(`[server] AI 已配置 / 未配置：${env ? '已配置' : '未配置（本地演示模式）'}`);
});
