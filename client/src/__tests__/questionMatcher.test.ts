import { describe, expect, it } from 'vitest';
import { questionMatchCatalog } from '../../../server/questionCatalog';
import {
  buildQuestionMatchPrompt,
  filterQuestionMatchCandidates,
  parseQuestionMatchResponse,
  rankQuestionMatchCandidatesByFeatures,
  requiresQuestionConfirmation,
} from '../../../server/questionMatcher';
import { buildImageFeaturePrompt, parseImageFeatureResponse } from '../../../server/imageFeatureParser';

describe('视觉题库匹配', () => {
  const allowedIds = new Set(questionMatchCatalog.map((candidate) => candidate.id));

  it('提示词按图片顺序声明视图并列出候选结构', () => {
    const prompt = buildQuestionMatchPrompt(questionMatchCatalog, ['front', 'left']);
    expect(prompt).toContain('图片1：主视图');
    expect(prompt).toContain('图片2：左视图');
    expect(prompt).toContain('题号：Q001');
    expect(prompt).toContain('不要仅因为题库只有一个候选就强行匹配');
    expect(prompt).toContain('来源视图组合');
  });

  it('任意两张视图都保留候选，不把原题给定视图误当成上传限制', () => {
    const candidates = filterQuestionMatchCandidates(questionMatchCatalog, ['front', 'left']);
    const ids = new Set(candidates.map((candidate) => candidate.id));
    expect(ids.has('Q009')).toBe(true);
    expect(ids.has('Q005')).toBe(true);
    expect(questionMatchCatalog).toHaveLength(16);
    expect(filterQuestionMatchCandidates(questionMatchCatalog, ['top', 'left']).length).toBe(questionMatchCatalog.length);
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

  it('保留模型返回的歧义候选并限制为题库内题号', () => {
    const result = parseQuestionMatchResponse(
      '{"status":"needs_more_info","question_id":null,"confidence":"low","reason":"两个题型视图相似","candidate_ids":["Q009","Q999","Q013","Q016"]}',
      allowedIds,
    );
    expect(result.status).toBe('needs_more_info');
    expect(result.questionId).toBeNull();
    expect(result.candidateIds).toEqual(['Q009', 'Q013', 'Q016']);
  });

  it('先把图片解析成受控结构特征，再用于候选排序', () => {
    const prompt = buildImageFeaturePrompt(['front', 'left']);
    expect(prompt).toContain('不判断题号');
    expect(prompt).toContain('实线、被遮挡虚线、中心线');
    const features = parseImageFeatureResponse(`
      {"views":[
        {"view":"front","shape":"矩形","visible_line_count":4,"hidden_line_count":1,"center_line_count":0,"tokens":["水平虚线"],"notes":[]},
        {"view":"left","shape":"V形","visible_line_count":6,"hidden_line_count":0,"center_line_count":1,"tokens":["V槽"],"notes":["左右对称"]}
      ],"global_tokens":["贯穿槽"]}
    `, ['front', 'left']);
    expect(features?.views[1].shape).toBe('V形');
    const ranked = rankQuestionMatchCandidatesByFeatures(
      filterQuestionMatchCandidates(questionMatchCatalog, ['front', 'left']),
      features,
    );
    expect(ranked[0].id).toBe('Q009');
  });

  it('只有不确定匹配才需要候选确认', () => {
    expect(requiresQuestionConfirmation({
      status: 'matched', questionId: 'Q009', confidence: 'high', reason: '', observations: [], normalizedRotations: [0, 0],
    })).toBe(false);
    expect(requiresQuestionConfirmation({
      status: 'matched', questionId: 'Q009', confidence: 'medium', reason: '', observations: [], normalizedRotations: [0, 0],
    })).toBe(true);
    expect(requiresQuestionConfirmation({
      status: 'needs_more_info', questionId: null, confidence: 'low', reason: '', observations: [], normalizedRotations: [0, 0],
    })).toBe(true);
  });

  it('按每张图片的视图角色优先识别保留的 Q009', () => {
    const features = {
      views: [
        { view: 'front' as const, shape: 'V形', visibleLineCount: 7, hiddenLineCount: 0, centerLineCount: 0, tokens: ['V槽'], notes: [] },
        { view: 'left' as const, shape: '矩形', visibleLineCount: 4, hiddenLineCount: 1, centerLineCount: 0, tokens: ['水平虚线'], notes: [] },
      ],
      globalTokens: ['贯穿槽'],
    };
    const ranked = rankQuestionMatchCandidatesByFeatures(
      filterQuestionMatchCandidates(questionMatchCatalog, ['front', 'left']),
      features,
    );
    expect(ranked[0].id).toBe('Q009');

    const topLeftRanked = rankQuestionMatchCandidatesByFeatures(
      filterQuestionMatchCandidates(questionMatchCatalog, ['top', 'left']),
      {
        views: [
          { view: 'top' as const, shape: '矩形', visibleLineCount: 6, hiddenLineCount: 0, centerLineCount: 0, tokens: ['V槽'], notes: [] },
          { view: 'left' as const, shape: '矩形', visibleLineCount: 4, hiddenLineCount: 1, centerLineCount: 0, tokens: ['水平虚线'], notes: [] },
        ],
        globalTokens: ['贯穿槽'],
      },
    );
    expect(topLeftRanked[0].id).toBe('Q008');
  });
});
