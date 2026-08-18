import { describe, expect, it } from 'vitest';
import {
  createOpenedTubeSide,
  createRecessWallAtX,
} from '../components/model/openedTubeGeometry';

describe('带方孔的圆筒几何', () => {
  it.each([
    { label: '外圆柱面', radius: 50 },
    { label: '内孔面', radius: 35 },
  ])('$label 的顶部方孔区域没有残留三角面', ({ radius }) => {
    const geometry = createOpenedTubeSide({
      radius,
      length: 120,
      openingHalfLength: 25,
      openingHalfWidth: 25,
      inward: radius === 35,
    });
    const positions = geometry.getAttribute('position');
    const index = geometry.getIndex();
    expect(index).not.toBeNull();

    for (let offset = 0; offset < index!.count; offset += 3) {
      const vertexIndices = [index!.getX(offset), index!.getX(offset + 1), index!.getX(offset + 2)];
      const centroid = vertexIndices.reduce(
        (sum, vertexIndex) => ({
          x: sum.x + positions.getX(vertexIndex) / 3,
          y: sum.y + positions.getY(vertexIndex) / 3,
          z: sum.z + positions.getZ(vertexIndex) / 3,
        }),
        { x: 0, y: 0, z: 0 },
      );
      const insideTopOpening = Math.abs(centroid.x) < 25 && centroid.y > 0 && Math.abs(centroid.z) < 25;
      expect(insideTopOpening).toBe(false);
    }
  });

  it('方孔内壁的曲线底边落在圆筒内孔上', () => {
    const geometry = createRecessWallAtX(-25, 25, 65, 30, 2);
    const positions = geometry.getAttribute('position');

    expect(positions.getY(0)).toBeCloseTo(Math.sqrt(30 ** 2 - 25 ** 2), 5);
    expect(positions.getY(2)).toBeCloseTo(30, 5);
    expect(positions.getY(4)).toBeCloseTo(Math.sqrt(30 ** 2 - 25 ** 2), 5);
  });
});
