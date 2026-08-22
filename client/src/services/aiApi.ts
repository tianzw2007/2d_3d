// 前端 AI 请求封装：统一超时与错误处理，前端永不接触密钥
import type { DiagnosticItem, Question, ViewName } from '../types/drawing';

const TIMEOUT_MS = 60000;

interface ExplainPayload {
  questionId: string;
  title: string;
  projectionMethod: Question['projectionMethod'];
  targetView: ViewName;
  maxScore: number;
  knowledgePoints: string[];
  score: number;
  diagnostics: DiagnosticItem[];
  studentLineSummary: string;
  selectedFeatureId?: string | null;
}

interface ChatPayload {
  questionId: string;
  title: string;
  projectionMethod: Question['projectionMethod'];
  targetView: ViewName;
  maxScore: number;
  knowledgePoints: string[];
  viewsSummary: Record<string, string[]>;
  studentLineSummary: string;
  grade: { score: number; diagnostics: DiagnosticItem[] } | null;
  selectedFeatureId?: string | null;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  mode?: 'general' | 'socratic';
  question: string;
}

interface BasicChatPayload {
  scene: 'basic';
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  studentLevel: 'mechanical_drawing_A1';
}

export interface AiResult {
  ok: boolean;
  content?: string;
  error?: string;
}

async function request<T>(path: string, body: T): Promise<AiResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = (await res.json()) as { content?: string; error?: string };
    if (!res.ok) {
      return { ok: false, error: data.error || `请求失败（${res.status}）` };
    }
    return { ok: true, content: data.content };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : '网络错误' };
  } finally {
    clearTimeout(timer);
  }
}

export async function getHealth(): Promise<{
  online: boolean;
  tutorOnline: boolean;
  tutorProvider?: string;
  model?: string;
}> {
  try {
    const res = await fetch('/api/health');
    const data = (await res.json()) as {
      aiConfigured: boolean;
      tutorConfigured?: boolean;
      tutorProvider?: string;
      model?: string;
    };
    return {
      online: data.aiConfigured === true,
      tutorOnline: data.tutorConfigured === true,
      tutorProvider: data.tutorProvider,
      model: data.model,
    };
  } catch {
    return { online: false, tutorOnline: false };
  }
}

export function postExplain(payload: ExplainPayload): Promise<AiResult> {
  return request('/api/ai/explain', payload);
}

export function postChat(payload: ChatPayload): Promise<AiResult> {
  return request('/api/ai/chat', payload);
}

export function postBasicChat(
  question: string,
  history: BasicChatPayload['history'],
): Promise<AiResult> {
  return request('/api/ai/chat', {
    scene: 'basic',
    question,
    history,
    studentLevel: 'mechanical_drawing_A1',
  } satisfies BasicChatPayload);
}
