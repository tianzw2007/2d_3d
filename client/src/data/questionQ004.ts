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
import { buildBlockWithSlotModelParts } from '../components/model/buildModel';
import type { BlockWithSlotModelParams, QuestionModelDefinition } from '../components/model/buildModel';

const MODEL_PARAMS: BlockWithSlotModelParams = {
  lengthX: 100,
  widthZ: 60,
  heightY: 40,
  slotWidthZ: 30,
  slotDepthY: 20,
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
  buildParts: () => buildBlockWithSlotModelParts(MODEL_PARAMS),
};
