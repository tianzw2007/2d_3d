// 通用“任意两视图 → 补画第三视图”变体构建器。
// 复用 loadQuestion 中已实现的 withEditableView（多视图答案切换）。
import type { DrawingEntity, Question, ViewName } from '../types/drawing';
import { withEditableView } from './loadQuestion';

export const VIEW_LABELS: Record<ViewName, string> = {
  front: '主视图',
  top: '俯视图',
  left: '左视图',
};

const ALL_VIEWS: ViewName[] = ['front', 'top', 'left'];

/**
 * 从题面已有的 givenViews + answerViews + answerEntities 还原三视图图元。
 * 单目标题的 givenViews 含两个视图、answerViews/answerEntities 含第三个，
 * 三者合并即得到完整的三个视图图元。
 */
export function collectAllViewEntities(question: Question): Partial<Record<ViewName, DrawingEntity[]>> {
  const all: Partial<Record<ViewName, DrawingEntity[]>> = { ...(question.answerViews ?? {}) };
  for (const view of ALL_VIEWS) {
    const given = question.givenViews[view];
    if (given) all[view] = given;
  }
  if (question.answerEntities.length > 0 && !all[question.targetView]) {
    all[question.targetView] = question.answerEntities;
  }
  return all;
}

/**
 * 给定任意两个视图，生成“补画第三个视图”的练习变体。
 * 调用方需先确认该两视图能唯一确定第三个视图（见 questionCatalog.isTwoViewPairSupported）。
 */
export function buildTwoViewVariant(base: Question, givenViews: ViewName[]): Question {
  const unique = Array.from(new Set(givenViews));
  if (unique.length !== 2) throw new Error('必须提供两个不同的已知视图');
  const targetView = ALL_VIEWS.find((view) => !unique.includes(view));
  if (!targetView) throw new Error('无法确定缺失视图');

  const all = collectAllViewEntities(base);
  const targetEntities = all[targetView];
  if (!targetEntities || targetEntities.length === 0) {
    throw new Error(`缺少${VIEW_LABELS[targetView]}的图元数据，无法生成变体`);
  }

  // 三个视图均可作为答案：补全 answerViews 与 editableViews
  const answerViews: Partial<Record<ViewName, DrawingEntity[]>> = { ...(base.answerViews ?? {}) };
  for (const view of ALL_VIEWS) answerViews[view] = all[view]!;

  // 缺失视图的答案图元赋予有效权重（源已知图权重可能为 0）
  const defaultWeight = Math.max(1, Math.round(base.maxScore / Math.max(1, targetEntities.length)));
  const weightedTarget = targetEntities.map((entity) =>
    entity.scoreWeight > 0 ? entity : { ...entity, scoreWeight: defaultWeight },
  );
  answerViews[targetView] = weightedTarget;

  const enriched: Question = {
    ...base,
    answerViews,
    editableViews: [...ALL_VIEWS],
  };

  const switched = withEditableView(enriched, targetView);

  const viewNames = unique.map((view) => VIEW_LABELS[view]).join('和');
  const targetLabel = VIEW_LABELS[targetView];

  return {
    ...switched,
    title: base.title.replace(/作\S*视图/, `作${targetLabel}`),
    instruction: `根据已上传并识别出的${viewNames}，在电子画板中补画${targetLabel}。`,
    teachingNote: `当前缺失的是${targetLabel}。画板标准答案、判题范围和答案叠加已随已知视图同步切换。`,
    givenViews: {
      [unique[0]]: all[unique[0]]!,
      [unique[1]]: all[unique[1]]!,
    },
  };
}
