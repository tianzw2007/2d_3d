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
import { buildBlockWithHoleModelParts } from '../components/model/buildModel';
import type { BlockWithHoleModelParams, QuestionModelDefinition } from '../components/model/buildModel';

const MODEL_PARAMS: BlockWithHoleModelParams = {
  lengthX: 100,
  widthZ: 60,
  heightY: 40,
  holeDiameter: 20,
  holeCenterY: 0,
  holeCenterZ: 0,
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
  buildParts: () => buildBlockWithHoleModelParts(MODEL_PARAMS),
};
