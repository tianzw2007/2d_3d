// Q018 题目数据：由 scene.v1 统一几何内核生成。
import questionJson from './q018/question.json';
import dimensionsJson from './q018/dimensions.json';
import frontJson from './q018/front.json';
import topJson from './q018/top.json';
import leftJson from './q018/left.json';
import featureMapJson from './q018/feature-map.json';
import highlightMapJson from './q018/highlight-map.json';
import correctJson from './q018/correct-left.json';
import hintsJson from './q018/hints.json';
import sceneMeshJson from './q018/scene-mesh.json';
import { loadQuestion } from './loadQuestion';
import { buildSceneMeshParts } from '../components/model/buildSceneMesh';
import type { SceneMeshJson } from '../components/model/buildSceneMesh';
import type { QuestionModelDefinition } from '../components/model/buildModel';

export const questionQ018=loadQuestion({questionJson,dimensionsJson,frontJson,topJson,leftJson,featureMapJson,highlightMapJson,correctJson,hintsJson});
export const q018Model:QuestionModelDefinition={buildParts:()=>buildSceneMeshParts(sceneMeshJson as unknown as SceneMeshJson)};
