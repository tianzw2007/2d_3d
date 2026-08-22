import { describe,expect,it } from 'vitest';
import { buildSceneMeshParts } from '../components/model/buildSceneMesh';

describe('buildSceneMeshParts',()=>{
  it('groups triangles by feature so 2D/3D highlighting uses the same ids',()=>{
    const parts=buildSceneMeshParts({meshes:[{id:'m',vertices:[[0,0,0],[1,0,0],[0,1,0],[0,0,1]],faces:[{vertices:[0,1,2],featureId:'surface-p'},{vertices:[0,3,1],featureId:'body'}]}]});
    expect(parts.map(part=>part.nodeName).sort()).toEqual(['body','surface-p']);
    expect(parts.every(part=>part.geometry.getAttribute('position').count===3)).toBe(true);
  });
});
