// Q020 题目数据：由 scene.v1 统一几何内核生成。
import questionJson from './q020/question.json';
import dimensionsJson from './q020/dimensions.json';
import frontJson from './q020/front.json';
import topJson from './q020/top.json';
import leftJson from './q020/left.json';
import featureMapJson from './q020/feature-map.json';
import highlightMapJson from './q020/highlight-map.json';
import correctJson from './q020/correct-top.json';
import hintsJson from './q020/hints.json';
import sceneMeshJson from './q020/scene-mesh.json';
import { loadQuestion } from './loadQuestion';
import { buildSceneMeshParts } from '../components/model/buildSceneMesh';
import type { SceneMeshJson } from '../components/model/buildSceneMesh';
import type { QuestionModelDefinition } from '../components/model/buildModel';

export const questionQ020=loadQuestion({questionJson,dimensionsJson,frontJson,topJson,leftJson,featureMapJson,highlightMapJson,correctJson,hintsJson});
export const q020Model:QuestionModelDefinition={buildParts:()=>buildSceneMeshParts(sceneMeshJson as unknown as SceneMeshJson)};
