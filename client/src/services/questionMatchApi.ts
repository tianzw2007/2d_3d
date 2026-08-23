import type { ViewName } from '../types/drawing';

export type MatchStatus = 'matched' | 'no_match' | 'needs_more_info';
export type MatchConfidence = 'high' | 'medium' | 'low';

export interface MatchCandidateOption {
  id: string;
  title: string;
}

export interface QuestionMatchResponse {
  ok: true;
  status: MatchStatus;
  questionId: string | null;
  confidence: MatchConfidence;
  reason: string;
  observations: string[];
  normalizedRotations: [0 | 90 | 180 | 270, 0 | 90 | 180 | 270];
  candidateOptions?: MatchCandidateOption[];
}

/** 两次视觉调用串行执行，前端必须有明确的总等待上限，避免界面无限停留在识图中。 */
export const QUESTION_MATCH_TIMEOUT_MS = 100_000;

export async function matchQuestionImages(
  views: Array<{ uploadId: string; viewType: ViewName }>,
  signal?: AbortSignal,
): Promise<QuestionMatchResponse> {
  const controller = new AbortController();
  let timedOut = false;
  const abortFromCaller = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener('abort', abortFromCaller, { once: true });
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, QUESTION_MATCH_TIMEOUT_MS);

  try {
    const response = await fetch('/api/questions/match', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ views }),
      signal: controller.signal,
    });
    const result = await response.json().catch(() => null) as (QuestionMatchResponse & { error?: string }) | null;
    if (!response.ok || !result?.ok) {
      throw new Error(result?.error || '题库识图服务未返回有效结果');
    }
    return result;
  } catch (error) {
    if (timedOut) throw new Error('识图匹配超时（视觉服务未在 100 秒内返回），请点击“重新识图”再试');
    throw error;
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', abortFromCaller);
  }
}
