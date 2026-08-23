// Q013 题目数据：由 scene.v1 统一几何内核生成。
import questionJson from './q013/question.json';
import dimensionsJson from './q013/dimensions.json';
import frontJson from './q013/front.json';
import topJson from './q013/top.json';
import leftJson from './q013/left.json';
import featureMapJson from './q013/feature-map.json';
import highlightMapJson from './q013/highlight-map.json';
import correctJson from './q013/correct-left.json';
import hintsJson from './q013/hints.json';
import sceneMeshJson from './q013/scene-mesh.json';
import { loadQuestion } from './loadQuestion';
import { buildSceneMeshParts } from '../components/model/buildSceneMesh';
import type { SceneMeshJson } from '../components/model/buildSceneMesh';
import type { QuestionModelDefinition } from '../components/model/buildModel';

export const questionQ013=loadQuestion({questionJson,dimensionsJson,frontJson,topJson,leftJson,featureMapJson,highlightMapJson,correctJson,hintsJson});
export const q013Model:QuestionModelDefinition={buildParts:()=>buildSceneMeshParts(sceneMeshJson as unknown as SceneMeshJson)};
