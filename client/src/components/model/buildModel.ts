// 按 model-spec.json 的分组 fallback 方案构建三维模型（不依赖 CSG，保持稳定）
import * as THREE from 'three';

export interface ModelPartSpec {
  nodeName: string;
  geometry: THREE.BufferGeometry;
  position?: [number, number, number];
  materialColor: string;
}

const DEFAULT_COLOR = '#9ca3af';
const BORE_COLOR = '#4b5563';
const AXIS_COLOR = '#64748b';

/** 沿 X 轴的圆柱几何 */
function cylinderAlongX(radius: number, length: number, segments = 96): THREE.CylinderGeometry {
  const geo = new THREE.CylinderGeometry(radius, radius, length, segments);
  geo.rotateZ(Math.PI / 2);
  return geo;
}

export function buildModelParts(): ModelPartSpec[] {
  const parts: ModelPartSpec[] = [];

  // 圆筒外壳
  parts.push({
    nodeName: 'cylinder_shell',
    geometry: cylinderAlongX(50, 120),
    materialColor: DEFAULT_COLOR,
  });

  // 内孔（稍长以露出两端开口）
  parts.push({
    nodeName: 'cylinder_bore',
    geometry: cylinderAlongX(30, 124),
    materialColor: BORE_COLOR,
  });

  // 方形凸台主体（y: 30 ~ 65）
  parts.push({
    nodeName: 'square_boss_outer',
    geometry: new THREE.BoxGeometry(80, 35, 80),
    position: [0, 47.5, 0],
    materialColor: DEFAULT_COLOR,
  });

  // 凸台与圆筒相交段（y: 30 ~ 45）
  parts.push({
    nodeName: 'boss_cylinder_joint',
    geometry: new THREE.BoxGeometry(80, 15, 80),
    position: [0, 37.5, 0],
    materialColor: DEFAULT_COLOR,
  });

  // 方孔四壁（y: 35 ~ 65）
  const wallThickness = 2;
  const wallSpecs: Array<[string, number, number, [number, number, number]]> = [
    ['square_recess_walls_x1', 2, 30, [-25, 50, 0]],
    ['square_recess_walls_x2', 2, 30, [25, 50, 0]],
    ['square_recess_walls_z1', 30, 2, [0, 50, -25]],
    ['square_recess_walls_z2', 30, 2, [0, 50, 25]],
  ];
  for (const [name, sx, sz, pos] of wallSpecs) {
    parts.push({
      nodeName: name,
      geometry: new THREE.BoxGeometry(
        sx === 2 ? wallThickness : 50,
        30,
        sz === 2 ? wallThickness : 50,
      ),
      position: pos,
      materialColor: BORE_COLOR,
    });
  }

  // 方孔底面（y = 35）
  parts.push({
    nodeName: 'square_recess_bottom',
    geometry: new THREE.BoxGeometry(50, 2, 50),
    position: [0, 36, 0],
    materialColor: BORE_COLOR,
  });

  // 轴线辅助（用于 feature-axis 高亮）
  parts.push({
    nodeName: 'cylinder_axis_helper',
    geometry: cylinderAlongX(1.2, 124, 12),
    materialColor: AXIS_COLOR,
  });
  parts.push({
    nodeName: 'boss_axis_helper',
    geometry: new THREE.CylinderGeometry(1.2, 1.2, 50, 12),
    position: [0, 45, 0],
    materialColor: AXIS_COLOR,
  });

  return parts;
}

/** 高亮组：featureId -> 节点名列表 */
export const modelHighlightGroups: Record<string, string[]> = {
  'feature-cylinder-outer': ['cylinder_shell'],
  'feature-cylinder-bore': ['cylinder_bore'],
  'feature-square-boss': ['square_boss_outer', 'boss_cylinder_joint'],
  'feature-square-recess': [
    'square_recess_walls_x1',
    'square_recess_walls_x2',
    'square_recess_walls_z1',
    'square_recess_walls_z2',
    'square_recess_bottom',
  ],
  'feature-axis': ['cylinder_axis_helper', 'boss_axis_helper'],
};
