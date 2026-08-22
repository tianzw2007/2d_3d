import type { Question } from '../types/drawing';
import type { QuestionModelDefinition } from '../components/model/buildModel';
import { q001Model } from '../components/model/buildModel';
import { questionQ001 } from './questionQ001';
import { questionQ002, q002Model } from './questionQ002';
import { questionQ003, q003Model } from './questionQ003';
import { questionQ004, q004Model } from './questionQ004';
import { questionQ005, q005Model } from './questionQ005';
import { questionQ006, q006Model } from './questionQ006';
import { questionQ007, q007Model } from './questionQ007';
import { questionQ008, q008Model } from './questionQ008';
import { questionQ009, q009Model } from './questionQ009';
import { questionQ010, q010Model } from './questionQ010';
import { questionQ011, q011Model } from './questionQ011';
import { questionQ012, q012Model } from './questionQ012';
import { questionQ013, q013Model } from './questionQ013';
import { questionQ014, q014Model } from './questionQ014';
import { questionQ015, q015Model } from './questionQ015';
import { questionQ016, q016Model } from './questionQ016';
import { questionQ017, q017Model } from './questionQ017';
import { questionQ018, q018Model } from './questionQ018';
import { questionQ019, q019Model } from './questionQ019';
import { questionQ020, q020Model } from './questionQ020';
import { questionQ021, q021Model } from './questionQ021';
import type { ViewName } from '../types/drawing';
import { buildTwoViewVariant } from './viewVariant';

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
  { question: questionQ002, model: q002Model },
  { question: questionQ003, model: q003Model },
  { question: questionQ004, model: q004Model },
  { question: questionQ005, model: q005Model },
  { question: questionQ006, model: q006Model },
  { question: questionQ007, model: q007Model },
  { question: questionQ008, model: q008Model },
  { question: questionQ009, model: q009Model },
  { question: questionQ010, model: q010Model },
  { question: questionQ011, model: q011Model },
  { question: questionQ012, model: q012Model },
  { question: questionQ013, model: q013Model },
  { question: questionQ014, model: q014Model },
  { question: questionQ015, model: q015Model },
  { question: questionQ016, model: q016Model },
  { question: questionQ017, model: q017Model },
  {  question: questionQ018, model: q018Model },
  { question: questionQ019, model: q019Model },
  { question: questionQ020, model: q020Model },
  { question: questionQ021, model: q021Model },
];

export const defaultQuestionPackage = questionCatalog[0];

export function getQuestionPackage(questionId: string): QuestionPackage {
  const found = questionCatalog.find((item) => item.question.id === questionId);
  if (!found) throw new Error(`未登记题目：${questionId}`);
  return found;
}

/**
 * 几何可确定性配置。
 * 默认所有题都支持“任意两视图 → 补画第三视图”，因为两视图（高平齐、长对正、宽相等）
 * 在教材典型基本体/组合体下能唯一确定第三视图。
 *
 * 唯一需要排除的是“轴向等截面体”（圆柱、棱柱等）：其两个侧视图（俯视图+左视图）都只是
 * 矩形，推不出端面（主视图）的形状——圆截面还是方截面无法区分，因此 (top,left)→front 这一
 * 组合是几何歧义的，必须排除，避免让学生画出错误的“唯一答案”。其余组合仍安全。
 */
const TWO_VIEW_SOLVE_EXCLUDED: Record<string, Array<  [ViewName, ViewName]>> = {
  Q001: [['top', 'left']],
  Q007: [['top', 'left']],
  Q009: [['top', 'left']],
  Q012: [['top', 'left']],
  Q016: [['top', 'left']],
};

function pairKey(views: ViewName[]): string {
  return [...views].sort().join('+');
}

/** 该两视图组合是否能唯一确定第三个视图（用于决定是否启用动态变体）。 */
export function isTwoViewPairSupported(questionId: string, givenViews: readonly ViewName[]): boolean {
  if (givenViews.length !== 2) return false;
  const excluded = TWO_VIEW_SOLVE_EXCLUDED[questionId];
  if (!excluded) return true;
  const key = pairKey(givenViews as ViewName[]);
  return !excluded.some((pair) => pairKey(pair) === key);
}

const ALL_VIEW_PAIRS: Array<[ViewName, ViewName]> = [
  ['front', 'top'],
  ['front', 'left'],
  ['top', 'left'],
];

/** 该题目支持作为“双视图上传”的已知视图组合（几何可确定的那些）。 */
export function supportedGivenPairs(questionId: string): Array<[ViewName, ViewName]> {
  return ALL_VIEW_PAIRS.filter((pair) => isTwoViewPairSupported(questionId, pair));
}

/** 为一次双视图上传生成目标为“缺失第三视图”的题目包。 */
export function getQuestionPackageForViews(questionId: string, givenViews: readonly ViewName[]): QuestionPackage {
  const base = getQuestionPackage(questionId);
  if (!isTwoViewPairSupported(questionId, givenViews)) return base;
  try {
    return { ...base, question: buildTwoViewVariant(base.question, givenViews as ViewName[]) };
  } catch {
    return base;
  }
}
