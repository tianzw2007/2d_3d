// Q003 题目数据：由题库导入工作流生成。
import questionJson from './q003/question.json';
import dimensionsJson from './q003/dimensions.json';
import frontJson from './q003/front.json';
import topJson from './q003/top.json';
import leftJson from './q003/left.json';
import featureMapJson from './q003/feature-map.json';
import highlightMapJson from './q003/highlight-map.json';
import correctJson from './q003/correct-left.json';
import hintsJson from './q003/hints.json';
import { loadQuestion } from './loadQuestion';
import { buildSteppedBlockModelParts } from '../components/model/buildModel';
import type { SteppedBlockModelParams, QuestionModelDefinition } from '../components/model/buildModel';

const MODEL_PARAMS: SteppedBlockModelParams = {
  baseLengthX: 100,
  baseWidthZ: 60,
  baseHeightY: 30,
  topLengthX: 60,
  topWidthZ: 40,
  topHeightY: 30,
  topOffsetX: 0,
  topOffsetZ: 0,
};

export const questionQ003 = loadQuestion({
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

export const q003Model: QuestionModelDefinition = {
  buildParts: () => buildSteppedBlockModelParts(MODEL_PARAMS),
};
