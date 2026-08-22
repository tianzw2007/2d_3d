// Q014 题目数据：由 scene.v1 统一几何内核生成。
import questionJson from './q014/question.json';
import dimensionsJson from './q014/dimensions.json';
import frontJson from './q014/front.json';
import topJson from './q014/top.json';
import leftJson from './q014/left.json';
import featureMapJson from './q014/feature-map.json';
import highlightMapJson from './q014/highlight-map.json';
import correctJson from './q014/correct-top.json';
import hintsJson from './q014/hints.json';
import sceneMeshJson from './q014/scene-mesh.json';
import { loadQuestion } from './loadQuestion';
import { buildSceneMeshParts } from '../components/model/buildSceneMesh';
import type { SceneMeshJson } from '../components/model/buildSceneMesh';
import type { QuestionModelDefinition } from '../components/model/buildModel';

export const questionQ014=loadQuestion({questionJson,dimensionsJson,frontJson,topJson,leftJson,featureMapJson,highlightMapJson,correctJson,hintsJson});
export const q014Model:QuestionModelDefinition={buildParts:()=>buildSceneMeshParts(sceneMeshJson as unknown as SceneMeshJson)};
