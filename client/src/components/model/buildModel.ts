// 按 model-spec.json 的分组 fallback 方案构建三维模型（不依赖 CSG，保持稳定）
import * as THREE from 'three';
import {
  createOpenedTubeSide,
  createRecessWallAtX,
  createRecessWallAtZ,
} from './openedTubeGeometry';
import { createSquareBossSurfaceGeometries } from './bossGeometry';

export interface ModelPartSpec {
  nodeName: string;
  geometry: THREE.BufferGeometry;
  position?: [number, number, number];
  rotation?: [number, number, number];
  materialColor: string;
  materialSide?: THREE.Side;
  showEdges?: boolean;
  hiddenByDefault?: boolean;
}

export interface QuestionModelDefinition {
  buildParts: () => ModelPartSpec[];
}

const CYLINDER_COLOR = '#52738c';
const BOSS_COLOR = '#7f9f9a';
const RECESS_COLOR = '#3f5d68';
const BORE_COLOR = '#263b49';
const AXIS_COLOR = '#38bdf8';

/** 沿 X 轴的圆柱几何 */
function cylinderAlongX(radius: number, length: number, segments = 96): THREE.CylinderGeometry {
  const geo = new THREE.CylinderGeometry(radius, radius, length, segments);
  geo.rotateZ(Math.PI / 2);
  return geo;
}

export function buildModelParts(): ModelPartSpec[] {
  const parts: ModelPartSpec[] = [];

  const tubeLength = 170;
  const outerRadius = 50;
  const boreRadius = 35;
  const openingHalfLength = 25;
  const openingHalfWidth = 25;
  const bossTopY = 70;

  // 中空圆筒：顶部方孔同时切开外圆柱面和内孔面，真正连通圆筒内腔。
  parts.push({
    nodeName: 'cylinder_outer_side',
    geometry: createOpenedTubeSide({
      radius: outerRadius,
      length: tubeLength,
      openingHalfLength,
      openingHalfWidth,
    }),
    materialColor: CYLINDER_COLOR,
  });
  parts.push({
    nodeName: 'cylinder_bore',
    geometry: createOpenedTubeSide({
      radius: boreRadius,
      length: tubeLength + 0.2,
      openingHalfLength,
      openingHalfWidth,
      inward: true,
    }),
    materialColor: BORE_COLOR,
    showEdges: false,
  });
  parts.push({
    nodeName: 'cylinder_end_left',
    geometry: new THREE.RingGeometry(boreRadius, outerRadius, 96),
    position: [-85, 0, 0],
    rotation: [0, -Math.PI / 2, 0],
    materialColor: CYLINDER_COLOR,
  });
  parts.push({
    nodeName: 'cylinder_end_right',
    geometry: new THREE.RingGeometry(boreRadius, outerRadius, 96),
    position: [85, 0, 0],
    rotation: [0, Math.PI / 2, 0],
    materialColor: CYLINDER_COLOR,
  });

  // 凸台仍是同一实体，但按真实表面拆为独立网格，供二维线框精确高亮。
  const bossSurfaces = createSquareBossSurfaceGeometries({
    outerSizeX: 100,
    outerSizeZ: 80,
    openingSizeX: 50,
    openingSizeZ: 50,
    topY: bossTopY,
    cylinderRadius: outerRadius,
  });
  const bossParts: Array<[string, THREE.BufferGeometry]> = [
    ['boss_top_surface', bossSurfaces.top],
    ['boss_end_left_surface', bossSurfaces.endLeft],
    ['boss_end_right_surface', bossSurfaces.endRight],
    ['boss_side_negative_z_surface', bossSurfaces.sideNegativeZ],
    ['boss_side_positive_z_surface', bossSurfaces.sidePositiveZ],
  ];
  for (const [nodeName, geometry] of bossParts) {
    parts.push({
      nodeName,
      geometry,
      materialColor: BOSS_COLOR,
      // 共面顶面和表面接缝不使用自动描边，避免出现内部黑色拼缝。
      showEdges: false,
    });
  }

  // 方孔内壁从凸台顶面一直延伸到圆筒内孔，底边随内孔圆弧变化。
  const recessWalls: Array<[string, THREE.BufferGeometry]> = [
    ['square_recess_walls_x1', createRecessWallAtX(-openingHalfLength, openingHalfWidth, bossTopY, boreRadius)],
    ['square_recess_walls_x2', createRecessWallAtX(openingHalfLength, openingHalfWidth, bossTopY, boreRadius)],
    ['square_recess_walls_z1', createRecessWallAtZ(-openingHalfWidth, openingHalfLength, bossTopY, boreRadius)],
    ['square_recess_walls_z2', createRecessWallAtZ(openingHalfWidth, openingHalfLength, bossTopY, boreRadius)],
  ];
  for (const [name, geometry] of recessWalls) {
    parts.push({
      nodeName: name,
      geometry,
      materialColor: RECESS_COLOR,
      materialSide: THREE.DoubleSide,
      showEdges: false,
    });
  }
  // 轴线默认隐藏，仅在二维中心线被选中时显示。
  parts.push({
    nodeName: 'cylinder_axis_helper',
    geometry: cylinderAlongX(0.8, 182, 12),
    materialColor: AXIS_COLOR,
    hiddenByDefault: true,
  });
  parts.push({
    nodeName: 'boss_axis_helper',
    geometry: new THREE.CylinderGeometry(0.8, 0.8, 78, 12),
    position: [0, 30, 0],
    materialColor: AXIS_COLOR,
    hiddenByDefault: true,
  });

  return parts;
}

export const q001Model: QuestionModelDefinition = {
  buildParts: buildModelParts,
};
