import type { DrawingEntity, GradeResult, Question, ViewName } from '../types/drawing';
import { gradeEntities } from './gradeDrawing';

export type StudentEntitiesByView = Partial<Record<ViewName, DrawingEntity[]>>;

/** 按视图判题后汇总为整题分数；各视图答案权重之和应为 question.maxScore。 */
export function gradeQuestionViews(
  studentByView: StudentEntitiesByView,
  question: Question,
): GradeResult {
  const editableViews = question.editableViews ?? [question.targetView];
  const correct: GradeResult['correct'] = [];
  const diagnostics: GradeResult['diagnostics'] = [];
  let score = 0;

  for (const view of editableViews) {
    const answers = question.answerViews?.[view]
      ?? (view === question.targetView ? question.answerEntities : []);
    const viewMaxScore = answers.reduce((sum, entity) => sum + entity.scoreWeight, 0);
    if (viewMaxScore <= 0) continue;
    const result = gradeEntities(studentByView[view] ?? [], answers, {
      tolerance: question.tolerance,
      snapGrid: question.snapGrid,
      positionErrorThreshold: question.positionErrorThreshold,
      maxScore: viewMaxScore,
    });
    score += result.score;
    correct.push(...result.correct);
    diagnostics.push(...result.diagnostics.map((item) => ({ ...item, id: `${view}-${item.id}` })));
  }

  return {
    score: Math.max(0, Math.min(question.maxScore, Math.round(score))),
    correct,
    diagnostics,
  };
}
