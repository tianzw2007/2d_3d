// Q019 题目数据：由 scene.v1 统一几何内核生成。
import questionJson from './q019/question.json';
import dimensionsJson from './q019/dimensions.json';
import frontJson from './q019/front.json';
import topJson from './q019/top.json';
import leftJson from './q019/left.json';
import featureMapJson from './q019/feature-map.json';
import highlightMapJson from './q019/highlight-map.json';
import correctJson from './q019/correct-left.json';
import hintsJson from './q019/hints.json';
import sceneMeshJson from './q019/scene-mesh.json';
import { loadQuestion } from './loadQuestion';
import { buildSceneMeshParts } from '../components/model/buildSceneMesh';
import type { SceneMeshJson } from '../components/model/buildSceneMesh';
import type { QuestionModelDefinition } from '../components/model/buildModel';

export const questionQ019=loadQuestion({questionJson,dimensionsJson,frontJson,topJson,leftJson,featureMapJson,highlightMapJson,correctJson,hintsJson});
export const q019Model:QuestionModelDefinition={buildParts:()=>buildSceneMeshParts(sceneMeshJson as unknown as SceneMeshJson)};
