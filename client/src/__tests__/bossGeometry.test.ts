import { describe, expect, it } from 'vitest';
import { createSquareBossGeometry } from '../components/model/bossGeometry';
import { buildModelParts, Q001_MODEL_PARAMS } from '../components/model/buildModel';

describe('方形凸台几何', () => {
  it('由单一带孔几何体生成，范围与题目尺寸一致', () => {
    const geometry = createSquareBossGeometry({
      outerSizeX: 100,
      outerSizeZ: 80,
      openingSizeX: 50,
      openingSizeZ: 50,
      topY: 70,
      cylinderRadius: 50,
    });
    geometry.computeBoundingBox();

    expect(geometry.boundingBox?.min.toArray()).toEqual([-50, 30, -40]);
    expect(geometry.boundingBox?.max.toArray()).toEqual([50, 70, 40]);
  });

  it('凸台端面下边界贴合圆筒外圆且不生成水平底面', () => {
    const geometry = createSquareBossGeometry({
      outerSizeX: 100,
      outerSizeZ: 80,
      openingSizeX: 50,
      openingSizeZ: 50,
      topY: 70,
      cylinderRadius: 50,
      curveSegments: 4,
    });
    const positions = geometry.getAttribute('position');
    const lowerEdgeY = Array.from({ length: positions.count }, (_, index) => ({
      x: positions.getX(index),
      y: positions.getY(index),
      z: positions.getZ(index),
    }))
      .filter((point) => Math.abs(point.x) === 50 && point.y < 70)
      .map((point) => point.y);

    expect(lowerEdgeY).toContain(30);
    expect(lowerEdgeY).toContain(50);
  });

  it('凸台按真实表面拆分以支持精确高亮，且不产生重复内壁轮廓线', () => {
    const parts = buildModelParts(Q001_MODEL_PARAMS);
    const bossSurfaceNames = [
      'boss_top_surface',
      'boss_end_left_surface',
      'boss_end_right_surface',
      'boss_side_negative_z_surface',
      'boss_side_positive_z_surface',
    ];
    const bossParts = parts.filter((part) => bossSurfaceNames.includes(part.nodeName));
    expect(bossParts.map((part) => part.nodeName).sort()).toEqual(bossSurfaceNames.sort());
    expect(bossParts.every((part) => part.showEdges === false)).toBe(true);
    expect(parts.some((part) => part.nodeName === 'boss_body')).toBe(false);
    expect(parts.some((part) => part.nodeName.startsWith('boss_wall_'))).toBe(false);
    for (const part of parts.filter((item) => item.nodeName.startsWith('square_recess_walls_'))) {
      expect(part.showEdges).toBe(false);
    }
  });
});
