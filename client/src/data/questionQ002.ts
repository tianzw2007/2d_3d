// Q002 题目数据：由题库导入工作流生成。
import questionJson from './q002/question.json';
import dimensionsJson from './q002/dimensions.json';
import frontJson from './q002/front.json';
import topJson from './q002/top.json';
import leftJson from './q002/left.json';
import featureMapJson from './q002/feature-map.json';
import highlightMapJson from './q002/highlight-map.json';
import correctJson from './q002/correct-left.json';
import hintsJson from './q002/hints.json';
import { loadQuestion } from './loadQuestion';
import { buildPlateWithHoleModelParts } from '../components/model/buildModel';
import type { PlateWithHoleModelParams, QuestionModelDefinition } from '../components/model/buildModel';

const MODEL_PARAMS: PlateWithHoleModelParams = {
  lengthX: 100,
  widthZ: 60,
  heightY: 40,
  holeDiameter: 20,
  holeCenterX: 0,
  holeCenterZ: 0,
};

export const questionQ002 = loadQuestion({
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

export const q002Model: QuestionModelDefinition = {
  buildParts: () => buildPlateWithHoleModelParts(MODEL_PARAMS),
};
