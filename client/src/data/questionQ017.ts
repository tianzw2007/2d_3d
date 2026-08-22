// Q017 题目数据：由 scene.v1 统一几何内核生成。
import questionJson from './q017/question.json';
import dimensionsJson from './q017/dimensions.json';
import frontJson from './q017/front.json';
import topJson from './q017/top.json';
import leftJson from './q017/left.json';
import featureMapJson from './q017/feature-map.json';
import highlightMapJson from './q017/highlight-map.json';
import correctJson from './q017/correct-front.json';
import hintsJson from './q017/hints.json';
import sceneMeshJson from './q017/scene-mesh.json';
import { loadQuestion } from './loadQuestion';
import { buildSceneMeshParts } from '../components/model/buildSceneMesh';
import type { SceneMeshJson } from '../components/model/buildSceneMesh';
import type { QuestionModelDefinition } from '../components/model/buildModel';

export const questionQ017=loadQuestion({questionJson,dimensionsJson,frontJson,topJson,leftJson,featureMapJson,highlightMapJson,correctJson,hintsJson});
export const q017Model:QuestionModelDefinition={buildParts:()=>buildSceneMeshParts(sceneMeshJson as unknown as SceneMeshJson)};
