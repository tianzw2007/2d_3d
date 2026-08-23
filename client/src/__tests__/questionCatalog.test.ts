import { describe, expect, it } from 'vitest';
import type { ViewName } from '../types/drawing';
import { getQuestionPackage, getQuestionPackageForViews, isTwoViewPairSupported, questionCatalog } from '../data/questionCatalog';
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
      // 答案可以是线/圆/折线等任意计分图元（如 Q011 左视为两个圆）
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

  it('Q001 主视图+左视图上传后，自动把俯视图及矩形切换为标准答案', () => {
    const variant = getQuestionPackageForViews('Q001', ['front', 'left']).question;
    expect(variant.targetView).toBe('top');
    expect(Object.keys(variant.givenViews).sort()).toEqual(['front', 'left']);

    const grade = gradeEntities(variant.correctSample, variant.answerEntities, {
      tolerance: variant.tolerance,
      snapGrid: variant.snapGrid,
      positionErrorThreshold: variant.positionErrorThreshold,
      maxScore: variant.maxScore,
    });
    expect(grade.score).toBe(variant.maxScore);
    expect(grade.diagnostics).toHaveLength(0);
  });

  it('Q001 俯视图+左视图不能唯一确定主视图（圆柱端形歧义），按规则排除并回退原始题', () => {
    expect(isTwoViewPairSupported('Q001', ['top', 'left'])).toBe(false);
    const variant = getQuestionPackageForViews('Q001', ['top', 'left']).question;
    // 回退为原始题：已知主+俯，补画左视图
    expect(variant.targetView).toBe('left');
    expect(Object.keys(variant.givenViews).sort()).toEqual(['front', 'top']);
  });

  it('Q002 三种组合均能唯一确定第三视图并生成正确变体', () => {
    const pairs: Array<[ViewName, ViewName, ViewName]> = [
      ['front', 'top', 'left'],
      ['front', 'left', 'top'],
      ['top', 'left', 'front'],
    ];
    for (const [a, b, expectedTarget] of pairs) {
      const variant = getQuestionPackageForViews('Q002', [a, b]).question;
      expect(variant.targetView, `${a}+${b}`).toBe(expectedTarget);
      expect(Object.keys(variant.givenViews).sort(), `${a}+${b}`).toEqual([a, b].sort());
      expect(variant.answerEntities.length).toBeGreaterThan(0);
    }
  });

  it('Q007（圆柱）俯视图+左视图不能唯一确定主视图，按规则排除', () => {
    expect(isTwoViewPairSupported('Q007', ['top', 'left'])).toBe(false);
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
