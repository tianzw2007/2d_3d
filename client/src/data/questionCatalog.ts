import type { Question } from '../types/drawing';
import type { QuestionModelDefinition } from '../components/model/buildModel';
import { q001Model } from '../components/model/buildModel';
import { createQ001ViewVariant, questionQ001 } from './questionQ001';
import { questionQ012, q012Model } from './questionQ012';
import { questionQ011, q011Model } from './questionQ011';
import { questionQ010, q010Model } from './questionQ010';
import { questionQ009, q009Model } from './questionQ009';
import { questionQ008, q008Model } from './questionQ008';
import { questionQ007, q007Model } from './questionQ007';
import { questionQ006, q006Model } from './questionQ006';
import { questionQ005, q005Model } from './questionQ005';
import { questionQ004, q004Model } from './questionQ004';
import { questionQ003, q003Model } from './questionQ003';
import { questionQ002, q002Model } from './questionQ002';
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
  { question: questionQ012, model: q012Model },
  { question: questionQ011, model: q011Model },
  { question: questionQ010, model: q010Model },
  { question: questionQ009, model: q009Model },
  { question: questionQ008, model: q008Model },
  { question: questionQ007, model: q007Model },
  { question: questionQ006, model: q006Model },
  { question: questionQ005, model: q005Model },
  { question: questionQ004, model: q004Model },
  { question: questionQ003, model: q003Model },
  { question: questionQ002, model: q002Model },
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
