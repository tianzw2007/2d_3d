import * as THREE from 'three';
import type { ModelPartSpec } from './buildModel';

export interface SceneMeshJson {
  meshes: Array<{
    id: string;
    vertices: Array<[number,number,number]>;
    faces: Array<{ vertices:[number,number,number]; featureId:string }>;
  }>;
}

const COLORS=['#52738c','#7f9f9a','#6b8292','#78909c','#607d8b','#8aa4a8'];

export function buildSceneMeshParts(scene:SceneMeshJson):ModelPartSpec[] {
  const parts:ModelPartSpec[]=[];
  let colorIndex=0;
  for(const mesh of scene.meshes){
    const byFeature=new Map<string,number[]>();
    for(const face of mesh.faces){
      const positions=byFeature.get(face.featureId)??[];
      for(const index of face.vertices)positions.push(...mesh.vertices[index]);
      byFeature.set(face.featureId,positions);
    }
    for(const [featureId,positions] of byFeature){
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      geometry.computeVertexNormals();
      parts.push({nodeName:featureId||mesh.id,geometry,materialColor:COLORS[colorIndex%COLORS.length],materialSide:THREE.DoubleSide,showEdges:true});
      colorIndex+=1;
    }
  }
  return parts;
}
