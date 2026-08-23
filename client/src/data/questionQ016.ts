// Q016 题目数据：由 scene.v1 统一几何内核生成。
import questionJson from './q016/question.json';
import dimensionsJson from './q016/dimensions.json';
import frontJson from './q016/front.json';
import topJson from './q016/top.json';
import leftJson from './q016/left.json';
import featureMapJson from './q016/feature-map.json';
import highlightMapJson from './q016/highlight-map.json';
import correctJson from './q016/correct-top.json';
import hintsJson from './q016/hints.json';
import sceneMeshJson from './q016/scene-mesh.json';
import { loadQuestion } from './loadQuestion';
import { buildSceneMeshParts } from '../components/model/buildSceneMesh';
import type { SceneMeshJson } from '../components/model/buildSceneMesh';
import type { QuestionModelDefinition } from '../components/model/buildModel';

export const questionQ016=loadQuestion({questionJson,dimensionsJson,frontJson,topJson,leftJson,featureMapJson,highlightMapJson,correctJson,hintsJson});
export const q016Model:QuestionModelDefinition={buildParts:()=>buildSceneMeshParts(sceneMeshJson as unknown as SceneMeshJson)};
