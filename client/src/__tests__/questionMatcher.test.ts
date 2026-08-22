import { describe, expect, it } from 'vitest';
import { questionMatchCatalog } from '../../../server/questionCatalog';
import { buildQuestionMatchPrompt, parseQuestionMatchResponse } from '../../../server/questionMatcher';

describe('视觉题库匹配', () => {
  const allowedIds = new Set(questionMatchCatalog.map((candidate) => candidate.id));

  it('提示词按图片顺序声明视图并列出候选结构', () => {
    const prompt = buildQuestionMatchPrompt(questionMatchCatalog, ['front', 'left']);
    expect(prompt).toContain('图片1：主视图');
    expect(prompt).toContain('图片2：左视图');
    expect(prompt).toContain('题号：Q001');
    expect(prompt).toContain('不要仅因为题库只有一个候选就强行匹配');
  });

  it('解析合法匹配并清理 Markdown 代码围栏', () => {
    const result = parseQuestionMatchResponse(`\`\`\`json
      {"status":"matched","question_id":"Q001","confidence":"high","reason":"结构一致","observations":["同心圆","凸台矩形"]}
    \`\`\``, allowedIds);
    expect(result).toEqual({
      status: 'matched',
      questionId: 'Q001',
      confidence: 'high',
      reason: '结构一致',
      observations: ['同心圆', '凸台矩形'],
      normalizedRotations: [0, 0],
    });
  });

  it('允许图片按 90 度倍数旋转并返回旋正角度', () => {
    const prompt = buildQuestionMatchPrompt(questionMatchCatalog, ['top', 'left']);
    expect(prompt).toContain('90°');
    expect(prompt).toContain('自动旋正');

    const result = parseQuestionMatchResponse(
      '{"status":"matched","question_id":"Q001","confidence":"high","reason":"旋正后结构一致","observations":[],"rotations_to_upright":[90,270]}',
      allowedIds,
    );
    expect(result.normalizedRotations).toEqual([90, 270]);
  });

  it('阻止视觉模型返回题库外题号', () => {
    const result = parseQuestionMatchResponse(
      '{"status":"matched","question_id":"Q999","confidence":"high","reason":"猜测","observations":[]}',
      allowedIds,
    );
    expect(result.status).toBe('needs_more_info');
    expect(result.questionId).toBeNull();
    expect(result.confidence).toBe('low');
  });
});
