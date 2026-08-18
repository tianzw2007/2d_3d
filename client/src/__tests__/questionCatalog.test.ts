import { describe, expect, it } from 'vitest';
import { getQuestionPackage, questionCatalog } from '../data/questionCatalog';
import { questionQ001 } from '../data/questionQ001';
import { gradeDrawing } from '../geometry/gradeDrawing';
import { buildStudentFeatureMap } from '../geometry/featureLinks';

describe('questionCatalog', () => {
  it('题目 ID 唯一且可以按 ID 切换加载', () => {
    const ids = questionCatalog.map((item) => item.question.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const id of ids) {
      expect(getQuestionPackage(id).question.id).toBe(id);
    }
  });

  it('每道题都有目标视图、已知视图和标准答案', () => {
    for (const { question } of questionCatalog) {
      expect(question.givenViews[question.targetView]).toBeUndefined();
      expect(Object.values(question.givenViews).flat().length).toBeGreaterThan(0);
      expect(question.answerLines.length).toBeGreaterThan(0);
    }
  });

  it('二维特征映射引用的三维节点全部存在', () => {
    for (const { question, model } of questionCatalog) {
      const nodeNames = new Set(model.buildParts().map((part) => part.nodeName));
      for (const mappedNodes of Object.values(question.featureMap)) {
        for (const nodeName of mappedNodes) {
          expect(nodeNames.has(nodeName), `${question.id}: ${nodeName}`).toBe(true);
        }
      }
    }
  });

  it('未知题目不会静默回退到其他题目', () => {
    expect(() => getQuestionPackage('UNKNOWN')).toThrow('未登记题目');
  });

  it('正确答案中的每条线都能联动到三维特征', () => {
    const grade = gradeDrawing(questionQ001.correctSample, questionQ001.answerLines, {
      tolerance: questionQ001.tolerance,
      snapGrid: questionQ001.snapGrid,
      positionErrorThreshold: questionQ001.positionErrorThreshold,
      maxScore: questionQ001.maxScore,
    });
    const links = buildStudentFeatureMap(questionQ001.answerLines, grade);

    expect(grade.score).toBe(questionQ001.maxScore);
    for (const line of questionQ001.correctSample) {
      expect(line.featureId || links[line.id], line.id).not.toBe('');
    }
  });
});
