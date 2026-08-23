// Q015 题目数据：由 scene.v1 统一几何内核生成。
import questionJson from './q015/question.json';
import dimensionsJson from './q015/dimensions.json';
import frontJson from './q015/front.json';
import topJson from './q015/top.json';
import leftJson from './q015/left.json';
import featureMapJson from './q015/feature-map.json';
import highlightMapJson from './q015/highlight-map.json';
import correctJson from './q015/correct-left.json';
import hintsJson from './q015/hints.json';
import sceneMeshJson from './q015/scene-mesh.json';
import { loadQuestion } from './loadQuestion';
import { buildSceneMeshParts } from '../components/model/buildSceneMesh';
import type { SceneMeshJson } from '../components/model/buildSceneMesh';
import type { QuestionModelDefinition } from '../components/model/buildModel';

export const questionQ015=loadQuestion({questionJson,dimensionsJson,frontJson,topJson,leftJson,featureMapJson,highlightMapJson,correctJson,hintsJson});
export const q015Model:QuestionModelDefinition={buildParts:()=>buildSceneMeshParts(sceneMeshJson as unknown as SceneMeshJson)};
