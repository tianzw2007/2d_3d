import type {
  DrawingEntity,
  GradeResult,
  HighlightGroup,
  ViewName,
} from '../types/drawing';

/**
 * 把学生线关联到标准答案的稳定 featureId。
 * 画板只负责渲染，判题结果到教学特征的转换集中在这里维护。
 */
export function buildStudentFeatureMap(
  answerLines: DrawingEntity[],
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

/** 为某个视图建立“二维图元 ID → 高亮组 ID”索引。未登记图元不会参与高亮。 */
export function buildEntityHighlightMap(
  groups: HighlightGroup[],
  view: ViewName,
): Record<string, string> {
  const links: Record<string, string> = {};
  for (const group of groups) {
    if (group.view !== view) continue;
    for (const entityId of group.entityIds) links[entityId] = group.id;
  }
  return links;
}

/**
 * 判题后先把学生线关联到标准答案线，再转换成精确高亮组。
 * 多余线没有可靠标准答案来源，因此不会猜测三维表面。
 */
export function buildStudentHighlightMap(
  answerLines: DrawingEntity[],
  gradeResult: GradeResult | null,
  groups: HighlightGroup[],
  view: ViewName,
): Record<string, string> {
  if (!gradeResult) return {};
  const groupByAnswerId = buildEntityHighlightMap(groups, view);
  const answerIds = new Set(answerLines.map((line) => line.id));
  const links: Record<string, string> = {};

  for (const match of gradeResult.correct) {
    const groupId = groupByAnswerId[match.answerId];
    if (groupId && answerIds.has(match.answerId)) links[match.studentId] = groupId;
  }
  for (const diagnostic of gradeResult.diagnostics) {
    if (!diagnostic.studentEntityId || !diagnostic.answerEntityId) continue;
    const groupId = groupByAnswerId[diagnostic.answerEntityId];
    if (groupId && answerIds.has(diagnostic.answerEntityId)) {
      links[diagnostic.studentEntityId] = groupId;
    }
  }
  return links;
}
