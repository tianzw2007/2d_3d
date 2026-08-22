// Q012 题目数据：由题库导入工作流生成。
import questionJson from './q012/question.json';
import dimensionsJson from './q012/dimensions.json';
import frontJson from './q012/front.json';
import topJson from './q012/top.json';
import leftJson from './q012/left.json';
import featureMapJson from './q012/feature-map.json';
import highlightMapJson from './q012/highlight-map.json';
import correctJson from './q012/correct-left.json';
import hintsJson from './q012/hints.json';
import { loadQuestion } from './loadQuestion';
import { buildHexPrismModelParts } from '../components/model/buildModel';
import type { HexPrismModelParams, QuestionModelDefinition } from '../components/model/buildModel';

const MODEL_PARAMS: HexPrismModelParams = {
  circumRadius: 40,
  lengthX: 100,
};

export const questionQ012 = loadQuestion({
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

export const q012Model: QuestionModelDefinition = {
  buildParts: () => buildHexPrismModelParts(MODEL_PARAMS),
};
