import { describe, expect, it } from 'vitest';
import { getQuestionPackage, getQuestionPackageForViews, questionCatalog } from '../data/questionCatalog';
import { questionMatchCatalog } from '../../../server/questionCatalog';
import { questionQ001 } from '../data/questionQ001';
import { gradeEntities } from '../geometry/gradeDrawing';
import {
  buildEntityHighlightMap,
  buildStudentFeatureMap,
  buildStudentHighlightMap,
} from '../geometry/featureLinks';

describe('questionCatalog', () => {
  it('题目 ID 唯一且可以按 ID 切换加载', () => {
    const ids = questionCatalog.map((item) => item.question.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const id of ids) {
      expect(getQuestionPackage(id).question.id).toBe(id);
    }
  });

  it('前端可运行题库与服务端视觉检索目录题号一致', () => {
    expect(questionMatchCatalog.map((item) => item.id).sort()).toEqual(
      questionCatalog.map((item) => item.question.id).sort(),
    );
  });

  it('每道题都有目标视图、已知视图和标准答案', () => {
    for (const { question } of questionCatalog) {
      expect(question.givenViews[question.targetView]).toBeUndefined();
      expect(Object.values(question.givenViews).flat().length).toBeGreaterThan(0);
      expect(question.answerEntities.length).toBeGreaterThan(0);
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

  it('重要线与线框只引用存在的二维图元和可高亮三维表面', () => {
    for (const { question, model } of questionCatalog) {
      const nodeNames = new Set(model.buildParts().map((part) => part.nodeName));
      const groupIds = new Set<string>();
      const mappedEntities = new Set<string>();

      for (const group of question.highlightGroups) {
        expect(groupIds.has(group.id), `重复高亮组：${group.id}`).toBe(false);
        groupIds.add(group.id);
        expect(group.entityIds.length, `${group.id}: 没有二维图元`).toBeGreaterThan(0);
        expect(group.modelNodeIds.length, `${group.id}: 没有三维表面`).toBeGreaterThan(0);

        const viewEntities = group.view === question.targetView
          ? question.answerEntities
          : question.givenViews[group.view] ?? [];
        const viewEntityIds = new Set(viewEntities.map((entity) => entity.id));
        for (const entityId of group.entityIds) {
          const scopedId = `${group.view}:${entityId}`;
          expect(mappedEntities.has(scopedId), `二维图元重复映射：${scopedId}`).toBe(false);
          mappedEntities.add(scopedId);
          expect(viewEntityIds.has(entityId), `${group.id}: ${entityId}`).toBe(true);
        }
        for (const nodeName of group.modelNodeIds) {
          expect(nodeNames.has(nodeName), `${group.id}: ${nodeName}`).toBe(true);
        }
      }
    }
  });

  it('Q001 中心线不参与表面高亮', () => {
    const frontLinks = buildEntityHighlightMap(questionQ001.highlightGroups, 'front');
    expect(frontLinks['F-C01']).toBeUndefined();
    expect(frontLinks['F-C02']).toBeUndefined();
  });

  it('未知题目不会静默回退到其他题目', () => {
    expect(() => getQuestionPackage('UNKNOWN')).toThrow('未登记题目');
  });

  it('俯视图和左视图上传后，自动把主视图及同心圆切换为标准答案', () => {
    const variant = getQuestionPackageForViews('Q001', ['top', 'left']).question;
    expect(variant.targetView).toBe('front');
    expect(Object.keys(variant.givenViews).sort()).toEqual(['left', 'top']);
    expect(variant.answerEntities.filter((entity) => entity.type === 'circle')).toHaveLength(2);

    const grade = gradeEntities(variant.correctSample, variant.answerEntities, {
      tolerance: variant.tolerance,
      snapGrid: variant.snapGrid,
      positionErrorThreshold: variant.positionErrorThreshold,
      maxScore: variant.maxScore,
    });
    expect(grade.score).toBe(variant.maxScore);
    expect(grade.diagnostics).toHaveLength(0);
  });

  it('正确答案中的每条线都能联动到三维特征', () => {
    const grade = gradeEntities(questionQ001.correctSample, questionQ001.answerEntities, {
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

  it('Q001 正确答案判题后能关联到精确高亮组', () => {
    const grade = gradeEntities(questionQ001.correctSample, questionQ001.answerEntities, {
      tolerance: questionQ001.tolerance,
      snapGrid: questionQ001.snapGrid,
      positionErrorThreshold: questionQ001.positionErrorThreshold,
      maxScore: questionQ001.maxScore,
    });
    const links = buildStudentHighlightMap(
      questionQ001.answerLines,
      grade,
      questionQ001.highlightGroups,
      questionQ001.targetView,
    );

    for (const line of questionQ001.correctSample) {
      expect(links[line.id], line.id).toBeTruthy();
    }
  });
});
