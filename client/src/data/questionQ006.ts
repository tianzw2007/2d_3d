// Q006 题目数据：由题库导入工作流生成。
import questionJson from './q006/question.json';
import dimensionsJson from './q006/dimensions.json';
import frontJson from './q006/front.json';
import topJson from './q006/top.json';
import leftJson from './q006/left.json';
import featureMapJson from './q006/feature-map.json';
import highlightMapJson from './q006/highlight-map.json';
import correctJson from './q006/correct-left.json';
import hintsJson from './q006/hints.json';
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

export const questionQ006 = loadQuestion({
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

export const q006Model: QuestionModelDefinition = {
  buildParts: () => buildBlockWithHoleModelParts(MODEL_PARAMS),
};
