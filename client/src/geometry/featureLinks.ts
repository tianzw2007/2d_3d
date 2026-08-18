import type { DrawingLine, GradeResult } from '../types/drawing';

/**
 * 把学生线关联到标准答案的稳定 featureId。
 * 画板只负责渲染，判题结果到教学特征的转换集中在这里维护。
 */
export function buildStudentFeatureMap(
  answerLines: DrawingLine[],
  gradeResult: GradeResult | null,
): Record<string, string> {
  const links: Record<string, string> = {};
  if (!gradeResult) return links;

  const answerById = new Map(answerLines.map((line) => [line.id, line]));
  for (const match of gradeResult.correct) {
    const answer = answerById.get(match.answerId);
    if (answer?.featureId) links[match.studentId] = answer.featureId;
  }
  for (const diagnostic of gradeResult.diagnostics) {
    if (diagnostic.studentEntityId && diagnostic.featureId) {
      links[diagnostic.studentEntityId] = diagnostic.featureId;
    }
  }
  return links;
}
