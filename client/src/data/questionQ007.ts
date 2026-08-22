// Q007 题目数据：由题库导入工作流生成。
import questionJson from './q007/question.json';
import dimensionsJson from './q007/dimensions.json';
import frontJson from './q007/front.json';
import topJson from './q007/top.json';
import leftJson from './q007/left.json';
import featureMapJson from './q007/feature-map.json';
import highlightMapJson from './q007/highlight-map.json';
import correctJson from './q007/correct-left.json';
import hintsJson from './q007/hints.json';
import { loadQuestion } from './loadQuestion';
import { buildSolidCylinderModelParts } from '../components/model/buildModel';
import type { SolidCylinderModelParams, QuestionModelDefinition } from '../components/model/buildModel';

const MODEL_PARAMS: SolidCylinderModelParams = {
  diameter: 50,
  lengthX: 100,
};

export const questionQ007 = loadQuestion({
  questionJson,
  dimensionsJson,
  frontJson,
  topJson,
  leftJson,
  featureMapJson,
  highlightMapJson,
  correctJson,
  hintsJson,
});

export const q007Model: QuestionModelDefinition = {
  buildParts: () => buildSolidCylinderModelParts(MODEL_PARAMS),
};
