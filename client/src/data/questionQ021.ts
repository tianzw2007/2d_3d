// Q021 题目数据：由 scene.v1 统一几何内核生成。
import questionJson from './q021/question.json';
import dimensionsJson from './q021/dimensions.json';
import frontJson from './q021/front.json';
import topJson from './q021/top.json';
import leftJson from './q021/left.json';
import featureMapJson from './q021/feature-map.json';
import highlightMapJson from './q021/highlight-map.json';
import correctJson from './q021/correct-top.json';
import hintsJson from './q021/hints.json';
import sceneMeshJson from './q021/scene-mesh.json';
import { loadQuestion } from './loadQuestion';
import { buildSceneMeshParts } from '../components/model/buildSceneMesh';
import type { SceneMeshJson } from '../components/model/buildSceneMesh';
import type { QuestionModelDefinition } from '../components/model/buildModel';

export const questionQ021=loadQuestion({questionJson,dimensionsJson,frontJson,topJson,leftJson,featureMapJson,highlightMapJson,correctJson,hintsJson});
export const q021Model:QuestionModelDefinition={buildParts:()=>buildSceneMeshParts(sceneMeshJson as unknown as SceneMeshJson)};
