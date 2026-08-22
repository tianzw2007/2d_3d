import { describe, expect, it } from 'vitest';
import { buildCutCornerBlockModelParts } from '../components/model/buildModel';

function vertices(partName: string): number[][] {
  const part = buildCutCornerBlockModelParts({
    lengthX: 100,
    widthZ: 60,
    heightY: 40,
    cutDepthX: 30,
    cutDepthY: 20,
    cutDepthZ: 20,
  }).find((candidate) => candidate.nodeName === partName);
  if (!part) throw new Error(`找不到模型节点 ${partName}`);
  const attribute = part.geometry.getAttribute('position');
  return Array.from({ length: attribute.count }, (_, index) => [attribute.getX(index), attribute.getY(index), attribute.getZ(index)]);
}

describe('切角块三维几何', () => {
  it('真实移除 (+X,+Y,+Z) 顶角并保留三条切角边界点', () => {
    const blockVertices = vertices('block');
    expect(blockVertices).not.toContainEqual([50, 20, 30]);
    expect(blockVertices).toContainEqual([20, 20, 30]);
    expect(blockVertices).toContainEqual([50, 0, 30]);
    expect(blockVertices).toContainEqual([50, 20, 10]);
  });

  it('独立切角面由三个截切点构成', () => {
    expect(vertices('cut_face')).toEqual(expect.arrayContaining([
      [20, 20, 30],
      [50, 0, 30],
      [50, 20, 10],
    ]));
  });
});
