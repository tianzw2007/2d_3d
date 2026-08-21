// Q008 题目数据：由题库导入工作流生成。
import questionJson from './q008/question.json';
import dimensionsJson from './q008/dimensions.json';
import frontJson from './q008/front.json';
import topJson from './q008/top.json';
import leftJson from './q008/left.json';
import featureMapJson from './q008/feature-map.json';
import highlightMapJson from './q008/highlight-map.json';
import correctJson from './q008/correct-left.json';
import hintsJson from './q008/hints.json';
import { loadQuestion } from './loadQuestion';
import { buildSolidCylinderModelParts } from '../components/model/buildModel';
import type { SolidCylinderModelParams, QuestionModelDefinition } from '../components/model/buildModel';

const MODEL_PARAMS: SolidCylinderModelParams = {
  diameter: 50,
  lengthX: 100,
};

export const questionQ008 = loadQuestion({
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

export const q008Model: QuestionModelDefinition = {
  buildParts: () => buildSolidCylinderModelParts(MODEL_PARAMS),
};
