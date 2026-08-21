// Q004 题目数据：由题库导入工作流生成。
import questionJson from './q004/question.json';
import dimensionsJson from './q004/dimensions.json';
import frontJson from './q004/front.json';
import topJson from './q004/top.json';
import leftJson from './q004/left.json';
import featureMapJson from './q004/feature-map.json';
import highlightMapJson from './q004/highlight-map.json';
import correctJson from './q004/correct-left.json';
import hintsJson from './q004/hints.json';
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

export const questionQ004 = loadQuestion({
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

export const q004Model: QuestionModelDefinition = {
  buildParts: () => buildSteppedBlockModelParts(MODEL_PARAMS),
};
