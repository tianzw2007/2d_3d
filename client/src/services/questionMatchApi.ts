import type { ViewName } from '../types/drawing';

export type MatchStatus = 'matched' | 'no_match' | 'needs_more_info';
export type MatchConfidence = 'high' | 'medium' | 'low';

export interface QuestionMatchResponse {
  ok: true;
  status: MatchStatus;
  questionId: string | null;
  confidence: MatchConfidence;
  reason: string;
  observations: string[];
  normalizedRotations: [0 | 90 | 180 | 270, 0 | 90 | 180 | 270];
}

export async function matchQuestionImages(
  views: Array<{ uploadId: string; viewType: ViewName }>,
  signal?: AbortSignal,
): Promise<QuestionMatchResponse> {
  const response = await fetch('/api/questions/match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ views }),
    signal,
  });
  const result = await response.json().catch(() => null) as (QuestionMatchResponse & { error?: string }) | null;
  if (!response.ok || !result?.ok) {
    throw new Error(result?.error || '题库识图服务未返回有效结果');
  }
  return result;
}
