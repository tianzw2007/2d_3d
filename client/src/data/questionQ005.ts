// Q005 题目数据：由题库导入工作流生成。
import questionJson from './q005/question.json';
import dimensionsJson from './q005/dimensions.json';
import frontJson from './q005/front.json';
import topJson from './q005/top.json';
import leftJson from './q005/left.json';
import featureMapJson from './q005/feature-map.json';
import highlightMapJson from './q005/highlight-map.json';
import correctJson from './q005/correct-left.json';
import hintsJson from './q005/hints.json';
import { loadQuestion } from './loadQuestion';
import { buildBlockWithVSlotModelParts } from '../components/model/buildModel';
import type { BlockWithVSlotModelParams, QuestionModelDefinition } from '../components/model/buildModel';

const MODEL_PARAMS: BlockWithVSlotModelParams = {
  lengthX: 100,
  widthZ: 60,
  heightY: 40,
  vSlotWidthZ: 40,
  vSlotDepthY: 20,
};

export const questionQ005 = loadQuestion({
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

export const q005Model: QuestionModelDefinition = {
  buildParts: () => buildBlockWithVSlotModelParts(MODEL_PARAMS),
};
