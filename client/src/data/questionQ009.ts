// Q009 题目数据：由题库导入工作流生成。
import questionJson from './q009/question.json';
import dimensionsJson from './q009/dimensions.json';
import frontJson from './q009/front.json';
import topJson from './q009/top.json';
import leftJson from './q009/left.json';
import featureMapJson from './q009/feature-map.json';
import highlightMapJson from './q009/highlight-map.json';
import correctJson from './q009/correct-left.json';
import hintsJson from './q009/hints.json';
import { loadQuestion } from './loadQuestion';
import { buildPyramidModelParts } from '../components/model/buildModel';
import type { PyramidModelParams, QuestionModelDefinition } from '../components/model/buildModel';

const MODEL_PARAMS: PyramidModelParams = {
  baseSide: 60,
  heightY: 50,
  circumRadius: 35,
};

export const questionQ009 = loadQuestion({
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

export const q009Model: QuestionModelDefinition = {
  buildParts: () => buildPyramidModelParts(MODEL_PARAMS),
};
