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
  buildParts: () => buildPlateWithHoleModelParts(MODEL_PARAMS),
};
