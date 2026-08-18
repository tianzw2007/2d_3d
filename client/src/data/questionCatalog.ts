import type { Question } from '../types/drawing';
import type { QuestionModelDefinition } from '../components/model/buildModel';
import { q001Model } from '../components/model/buildModel';
import { createQ001ViewVariant, questionQ001 } from './questionQ001';
import type { ViewName } from '../types/drawing';

/** 一道可运行题目的数据与三维模型入口。 */
export interface QuestionPackage {
  question: Question;
  model: QuestionModelDefinition;
}

/**
 * 题目目录是页面唯一的数据入口。
 * 新题完成数据包与模型适配后，只需在这里登记，不再修改页面组件。
 */
export const questionCatalog: readonly QuestionPackage[] = [
  { question: questionQ001, model: q001Model },
];

export const defaultQuestionPackage = questionCatalog[0];

export function getQuestionPackage(questionId: string): QuestionPackage {
  const found = questionCatalog.find((item) => item.question.id === questionId);
  if (!found) throw new Error(`未登记题目：${questionId}`);
  return found;
}

/** 为一次双视图上传生成目标为“缺失第三视图”的题目包。 */
export function getQuestionPackageForViews(questionId: string, givenViews: readonly ViewName[]): QuestionPackage {
  const base = getQuestionPackage(questionId);
  if (questionId === 'Q001') {
    return { ...base, question: createQ001ViewVariant(givenViews) };
  }
  return base;
}
