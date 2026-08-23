// Q011 题目数据：由题库导入工作流生成。
import questionJson from './q011/question.json';
import dimensionsJson from './q011/dimensions.json';
import frontJson from './q011/front.json';
import topJson from './q011/top.json';
import leftJson from './q011/left.json';
import featureMapJson from './q011/feature-map.json';
import highlightMapJson from './q011/highlight-map.json';
import correctJson from './q011/correct-left.json';
import hintsJson from './q011/hints.json';
import { loadQuestion } from './loadQuestion';
import { buildCoaxialStackModelParts } from '../components/model/buildModel';
import type { CoaxialStackModelParams, QuestionModelDefinition } from '../components/model/buildModel';

const MODEL_PARAMS: CoaxialStackModelParams = {
  cylinderDiameter: 50,
  cylinderHeight: 30,
  coneBaseDiameter: 30,
  coneHeight: 40,
};

export const questionQ011 = loadQuestion({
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

export const q011Model: QuestionModelDefinition = {
  buildParts: () => buildCoaxialStackModelParts(MODEL_PARAMS),
};
