import { describe, expect, it } from 'vitest';
import { questionQ009 } from '../data/questionQ009';
import { questionQ012 } from '../data/questionQ012';
import { withEditableView } from '../data/loadQuestion';
import { gradeQuestionViews } from '../geometry/gradeQuestionViews';

describe('可编辑视图题', () => {
  it('Q012 按 Q001 布局保留两个已知视图，只编辑左视图', () => {
    expect(questionQ012.editableViews).toEqual(['left']);
    expect(questionQ012.givenViews.front).toHaveLength(6);
    expect(questionQ012.givenViews.top).toHaveLength(6);
    expect(questionQ012.answerViews?.front).toBeUndefined();
    expect(questionQ012.answerViews?.left).toHaveLength(5);
    const total = Object.values(questionQ012.answerViews ?? {})
      .flatMap((entities) => entities ?? [])
      .reduce((sum, entity) => sum + entity.scoreWeight, 0);
    expect(total).toBe(100);
  });

  it('Q012 标准左视图得 100 分，漏一条棱线得 80 分', () => {
    const complete = gradeQuestionViews(questionQ012.correctSamplesByView ?? {}, questionQ012);
    expect(complete.score).toBe(100);
    expect(complete.diagnostics).toEqual([]);

    const missingLine = gradeQuestionViews(
      { left: (questionQ012.correctSamplesByView?.left ?? []).slice(0, 4) },
      questionQ012,
    );
    expect(missingLine.score).toBe(80);
    expect(missingLine.diagnostics.some((item) => item.code === 'missing_line')).toBe(true);
  });

  it('切换作答视图只替换当前答案，旧单视图题保持兼容', () => {
    const left = withEditableView(questionQ012, 'left');
    expect(left.targetView).toBe('left');
    expect(left.answerEntities).toHaveLength(5);
    expect(() => withEditableView(questionQ012, 'front')).toThrow('不允许编辑');
    expect(() => withEditableView(questionQ012, 'top')).toThrow('不允许编辑');

    const legacy = withEditableView(questionQ009, questionQ009.targetView);
    expect(legacy.answerEntities).toEqual(questionQ009.answerEntities);
  });
});
