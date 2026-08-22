// Q010 题目数据：由题库导入工作流生成。
import questionJson from './q010/question.json';
import dimensionsJson from './q010/dimensions.json';
import frontJson from './q010/front.json';
import topJson from './q010/top.json';
import leftJson from './q010/left.json';
import featureMapJson from './q010/feature-map.json';
import highlightMapJson from './q010/highlight-map.json';
import correctJson from './q010/correct-left.json';
import hintsJson from './q010/hints.json';
import { loadQuestion } from './loadQuestion';
import { buildCutCornerBlockModelParts } from '../components/model/buildModel';
import type { CutCornerBlockModelParams, QuestionModelDefinition } from '../components/model/buildModel';

const MODEL_PARAMS: CutCornerBlockModelParams = {
  lengthX: 100,
  widthZ: 60,
  heightY: 40,
  cutDepthX: 30,
  cutDepthY: 20,
  cutDepthZ: 20,
};

export const questionQ010 = loadQuestion({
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

export const q010Model: QuestionModelDefinition = {
  buildParts: () => buildCutCornerBlockModelParts(MODEL_PARAMS),
};
