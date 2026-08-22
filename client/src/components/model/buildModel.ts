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

/** cylinder-boss 模板的三维尺寸参数（由 dimensions.json 推导）。 */
export interface CylinderBossModelParams {
  tubeLength: number; // 圆筒长度
  outerRadius: number; // 外半径
  boreRadius: number; // 内孔半径
  bossOuterSizeX: number; // 凸台 X 尺寸
  bossOuterSizeZ: number; // 凸台 Z 尺寸
  bossBottomY: number; // 凸台交线高度
  bossTopY: number; // 凸台顶面高度
  recessSizeX: number; // 方孔 X 尺寸
  recessSizeZ: number; // 方孔 Z 尺寸
}

/** Q001 的已知尺寸（回归真源，与原硬编码值一致）。 */
export const Q001_MODEL_PARAMS: CylinderBossModelParams = {
  tubeLength: 170,
  outerRadius: 50,
  boreRadius: 35,
  bossOuterSizeX: 100,
  bossOuterSizeZ: 80,
  bossBottomY: 30,
  bossTopY: 70,
  recessSizeX: 50,
  recessSizeZ: 50,
};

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

export function buildModelParts(params: CylinderBossModelParams = Q001_MODEL_PARAMS): ModelPartSpec[] {
  const parts: ModelPartSpec[] = [];

  const tubeLength = params.tubeLength;
  const outerRadius = params.outerRadius;
  const boreRadius = params.boreRadius;
  const openingHalfLength = params.recessSizeX / 2;
  const openingHalfWidth = params.recessSizeZ / 2;
  const bossBottomY = params.bossBottomY;
  const bossTopY = params.bossTopY;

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
    position: [-tubeLength / 2, 0, 0],
    rotation: [0, -Math.PI / 2, 0],
    materialColor: CYLINDER_COLOR,
  });
  parts.push({
    nodeName: 'cylinder_end_right',
    geometry: new THREE.RingGeometry(boreRadius, outerRadius, 96),
    position: [tubeLength / 2, 0, 0],
    rotation: [0, Math.PI / 2, 0],
    materialColor: CYLINDER_COLOR,
  });

  // 凸台仍是同一实体，但按真实表面拆为独立网格，供二维线框精确高亮。
  const bossSurfaces = createSquareBossSurfaceGeometries({
    outerSizeX: params.bossOuterSizeX,
    outerSizeZ: params.bossOuterSizeZ,
    openingSizeX: params.recessSizeX,
    openingSizeZ: params.recessSizeZ,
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
    geometry: cylinderAlongX(0.8, tubeLength + 12, 12),
    materialColor: AXIS_COLOR,
    hiddenByDefault: true,
  });
  parts.push({
    nodeName: 'boss_axis_helper',
    geometry: new THREE.CylinderGeometry(0.8, 0.8, bossTopY + 8, 12),
    position: [0, bossBottomY, 0],
    materialColor: AXIS_COLOR,
    hiddenByDefault: true,
  });

  return parts;
}

export const q001Model: QuestionModelDefinition = {
  buildParts: buildModelParts,
};

// ============ 以下为题库扩展模板的三维构建器（v0.0.4 题库迁移） ============

export interface PlateWithHoleModelParams {
  lengthX: number;
  widthZ: number;
  heightY: number;
  holeDiameter: number;
  holeCenterX: number;
  holeCenterZ: number;
}

const PLATE_COLOR = '#8a9aa8';
const HOLE_COLOR = '#33415c';

/** 带圆孔的矩形面（X-Z 平面内，法线 +Y）。 */
function plateFaceGeometry(halfX: number, halfZ: number, holeR: number, holeX: number, holeZ: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-halfX, -halfZ);
  shape.lineTo(halfX, -halfZ);
  shape.lineTo(halfX, halfZ);
  shape.lineTo(-halfX, halfZ);
  shape.closePath();
  const hole = new THREE.Path();
  const segments = 64;
  for (let i = 0; i <= segments; i += 1) {
    const a = (i / segments) * Math.PI * 2;
    const x = holeX + holeR * Math.cos(a);
    const z = holeZ + holeR * Math.sin(a);
    if (i === 0) hole.moveTo(x, z);
    else hole.lineTo(x, z);
  }
  shape.holes.push(hole);
  const geo = new THREE.ShapeGeometry(shape, 24);
  geo.rotateX(Math.PI / 2);
  return geo;
}

export function buildPlateWithHoleModelParts(params: PlateWithHoleModelParams): ModelPartSpec[] {
  const { lengthX, widthZ, heightY, holeDiameter, holeCenterX, holeCenterZ } = params;
  const halfX = lengthX / 2;
  const halfZ = widthZ / 2;
  const halfY = heightY / 2;
  const holeR = holeDiameter / 2;
  const parts: ModelPartSpec[] = [];

  parts.push({
    nodeName: 'plate_top',
    geometry: plateFaceGeometry(halfX, halfZ, holeR, holeCenterX, holeCenterZ),
    position: [0, halfY, 0],
    materialColor: PLATE_COLOR,
    materialSide: THREE.DoubleSide,
    showEdges: false,
  });
  parts.push({
    nodeName: 'plate_bottom',
    geometry: plateFaceGeometry(halfX, halfZ, holeR, holeCenterX, holeCenterZ),
    position: [0, -halfY, 0],
    rotation: [Math.PI, 0, 0],
    materialColor: PLATE_COLOR,
    materialSide: THREE.DoubleSide,
    showEdges: false,
  });
  parts.push({ nodeName: 'plate_side_pos_x', geometry: new THREE.PlaneGeometry(widthZ, heightY), position: [halfX, 0, 0], rotation: [0, Math.PI / 2, 0], materialColor: PLATE_COLOR, materialSide: THREE.DoubleSide, showEdges: false });
  parts.push({ nodeName: 'plate_side_neg_x', geometry: new THREE.PlaneGeometry(widthZ, heightY), position: [-halfX, 0, 0], rotation: [0, -Math.PI / 2, 0], materialColor: PLATE_COLOR, materialSide: THREE.DoubleSide, showEdges: false });
  parts.push({ nodeName: 'plate_side_pos_z', geometry: new THREE.PlaneGeometry(lengthX, heightY), position: [0, 0, halfZ], materialColor: PLATE_COLOR, materialSide: THREE.DoubleSide, showEdges: false });
  parts.push({ nodeName: 'plate_side_neg_z', geometry: new THREE.PlaneGeometry(lengthX, heightY), position: [0, 0, -halfZ], rotation: [0, Math.PI, 0], materialColor: PLATE_COLOR, materialSide: THREE.DoubleSide, showEdges: false });

  parts.push({
    nodeName: 'hole_wall',
    geometry: new THREE.CylinderGeometry(holeR, holeR, heightY + 0.4, 64, 1, true),
    position: [holeCenterX, 0, holeCenterZ],
    materialColor: HOLE_COLOR,
    materialSide: THREE.DoubleSide,
    showEdges: false,
  });

  return parts;
}

// ============ stepped-block ============

export interface SteppedBlockModelParams {
  baseLengthX: number;
  baseWidthZ: number;
  baseHeightY: number;
  topLengthX: number;
  topWidthZ: number;
  topHeightY: number;
  topOffsetX: number;
  topOffsetZ: number;
}

const STEP_BASE_COLOR = '#8a9aa8';
const STEP_TOP_COLOR = '#7f9f9a';

/** 生成长方体 6 个面的 parts（面朝外）。 */
function boxFaceParts(nodePrefix: string, lengthX: number, widthZ: number, heightY: number, offsetY: number, color: string): ModelPartSpec[] {
  const halfX = lengthX / 2;
  const halfZ = widthZ / 2;
  const halfY = heightY / 2;
  const side = { materialColor: color, materialSide: THREE.DoubleSide, showEdges: false } as const;

  const top = new THREE.PlaneGeometry(lengthX, widthZ);
  top.rotateX(-Math.PI / 2);
  const bottom = new THREE.PlaneGeometry(lengthX, widthZ);
  bottom.rotateX(Math.PI / 2);

  return [
    { nodeName: `${nodePrefix}_top`, geometry: top, position: [0, offsetY + halfY, 0], ...side },
    { nodeName: `${nodePrefix}_bottom`, geometry: bottom, position: [0, offsetY - halfY, 0], ...side },
    { nodeName: `${nodePrefix}_side_pos_x`, geometry: new THREE.PlaneGeometry(widthZ, heightY), position: [halfX, offsetY, 0], rotation: [0, Math.PI / 2, 0], ...side },
    { nodeName: `${nodePrefix}_side_neg_x`, geometry: new THREE.PlaneGeometry(widthZ, heightY), position: [-halfX, offsetY, 0], rotation: [0, -Math.PI / 2, 0], ...side },
    { nodeName: `${nodePrefix}_side_pos_z`, geometry: new THREE.PlaneGeometry(lengthX, heightY), position: [0, offsetY, halfZ], ...side },
    { nodeName: `${nodePrefix}_side_neg_z`, geometry: new THREE.PlaneGeometry(lengthX, heightY), position: [0, offsetY, -halfZ], rotation: [0, Math.PI, 0], ...side },
  ];
}

export function buildSteppedBlockModelParts(params: SteppedBlockModelParams): ModelPartSpec[] {
  const parts: ModelPartSpec[] = [];
  parts.push(...boxFaceParts('base', params.baseLengthX, params.baseWidthZ, params.baseHeightY, 0, STEP_BASE_COLOR));
  // 上层底面与底座顶面重合，高度中心在 baseHeightY/2 + topHeightY/2。
  const baseHalfY = params.baseHeightY / 2;
  const topCenterY = baseHalfY + params.topHeightY / 2;
  const topParts = boxFaceParts('top', params.topLengthX, params.topWidthZ, params.topHeightY, topCenterY, STEP_TOP_COLOR);
  for (const part of topParts) {
    part.position = [(part.position?.[0] ?? 0) + params.topOffsetX, part.position?.[1] ?? 0, (part.position?.[2] ?? 0) + params.topOffsetZ];
  }
  parts.push(...topParts);
  return parts;
}

// ============ block-with-slot ============

export interface BlockWithSlotModelParams {
  lengthX: number;
  widthZ: number;
  heightY: number;
  slotWidthZ: number;
  slotDepthY: number;
}

const BLOCK_COLOR = '#8a9aa8';
const SLOT_COLOR = '#33415c';

/** 块体前后侧面（带槽口的 U 形轮廓，Z-Y 平面）。 */
function uShapeGeometry(halfLz: number, halfLy: number, slotHalfZ: number, slotBottomY: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-halfLz, -halfLy);
  shape.lineTo(halfLz, -halfLy);
  shape.lineTo(halfLz, halfLy);
  shape.lineTo(slotHalfZ, halfLy);
  shape.lineTo(slotHalfZ, slotBottomY);
  shape.lineTo(-slotHalfZ, slotBottomY);
  shape.lineTo(-slotHalfZ, halfLy);
  shape.lineTo(-halfLz, halfLy);
  shape.closePath();
  return new THREE.ShapeGeometry(shape, 12);
}

export function buildBlockWithSlotModelParts(params: BlockWithSlotModelParams): ModelPartSpec[] {
  const { lengthX, widthZ, heightY, slotWidthZ, slotDepthY } = params;
  const halfLx = lengthX / 2;
  const halfLz = widthZ / 2;
  const halfLy = heightY / 2;
  const slotHalfZ = slotWidthZ / 2;
  const slotBottomY = halfLy - slotDepthY;
  const parts: ModelPartSpec[] = [];

  // 顶面：槽沿 X 贯穿，拆成左右两块矩形。
  const topHalfZ = (halfLz - slotHalfZ) / 2;
  const topCenterZ = slotHalfZ + topHalfZ;
  const topLeft = new THREE.PlaneGeometry(lengthX, (halfLz - slotHalfZ));
  topLeft.rotateX(-Math.PI / 2);
  const topRight = topLeft.clone();
  parts.push({ nodeName: 'block_top', geometry: topLeft, position: [0, halfLy, -topCenterZ], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });
  parts.push({ nodeName: 'block_top', geometry: topRight, position: [0, halfLy, topCenterZ], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });

  // 底面（完整矩形）。
  const bottom = new THREE.PlaneGeometry(lengthX, widthZ);
  bottom.rotateX(Math.PI / 2);
  parts.push({ nodeName: 'block_bottom', geometry: bottom, position: [0, -halfLy, 0], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });

  // 左右侧面（Z = ±halfLz，完整矩形）。
  parts.push({ nodeName: 'block_side_pos_z', geometry: new THREE.PlaneGeometry(lengthX, heightY), position: [0, 0, halfLz], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });
  parts.push({ nodeName: 'block_side_neg_z', geometry: new THREE.PlaneGeometry(lengthX, heightY), position: [0, 0, -halfLz], rotation: [0, Math.PI, 0], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });

  // 前后侧面（X = ±halfLx，带槽口 U 形）。
  const uFace = uShapeGeometry(halfLz, halfLy, slotHalfZ, slotBottomY);
  parts.push({ nodeName: 'block_side_pos_x', geometry: uFace.clone(), position: [halfLx, 0, 0], rotation: [0, Math.PI / 2, 0], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });
  parts.push({ nodeName: 'block_side_neg_x', geometry: uFace, position: [-halfLx, 0, 0], rotation: [0, -Math.PI / 2, 0], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });

  // 槽左右壁（Z = ±slotHalfZ，矩形：长 X，深 slotDepthY）。
  const slotWall = new THREE.PlaneGeometry(lengthX, slotDepthY);
  parts.push({ nodeName: 'slot_wall_pos_z', geometry: slotWall.clone(), position: [0, (halfLy + slotBottomY) / 2, slotHalfZ], materialColor: SLOT_COLOR, materialSide: THREE.DoubleSide, showEdges: false });
  parts.push({ nodeName: 'slot_wall_neg_z', geometry: slotWall, position: [0, (halfLy + slotBottomY) / 2, -slotHalfZ], rotation: [0, Math.PI, 0], materialColor: SLOT_COLOR, materialSide: THREE.DoubleSide, showEdges: false });

  // 槽底（Y = slotBottomY，矩形：长 X，宽 slotWidthZ）。
  const slotBottom = new THREE.PlaneGeometry(lengthX, slotWidthZ);
  slotBottom.rotateX(-Math.PI / 2);
  parts.push({ nodeName: 'slot_bottom', geometry: slotBottom, position: [0, slotBottomY, 0], materialColor: SLOT_COLOR, materialSide: THREE.DoubleSide, showEdges: false });

  return parts;
}

// ============ block-with-v-slot ============

export interface BlockWithVSlotModelParams {
  lengthX: number;
  widthZ: number;
  heightY: number;
  vSlotWidthZ: number;
  vSlotDepthY: number;
}

const V_SLOT_COLOR = '#33415c';

/** 块体前后侧面（带 V 形缺口的轮廓，Z-Y 平面）。 */
function vShapeGeometry(halfLz: number, halfLy: number, vHalfWidth: number, vBottomY: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-halfLz, -halfLy);
  shape.lineTo(halfLz, -halfLy);
  shape.lineTo(halfLz, halfLy);
  shape.lineTo(vHalfWidth, halfLy);
  shape.lineTo(0, vBottomY);
  shape.lineTo(-vHalfWidth, halfLy);
  shape.lineTo(-halfLz, halfLy);
  shape.closePath();
  return new THREE.ShapeGeometry(shape, 12);
}

/** V 槽单个斜面（沿 X 方向，在 Z-Y 平面倾斜）。 */
function vSlotFaceGeometry(halfLx: number, halfLy: number, vHalfWidth: number, vBottomY: number, zSign: number): THREE.BufferGeometry {
  const positions = new Float32Array([
    -halfLx, halfLy, zSign * vHalfWidth,
    halfLx, halfLy, zSign * vHalfWidth,
    halfLx, vBottomY, 0,
    -halfLx, vBottomY, 0,
  ]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  return geometry;
}

export function buildBlockWithVSlotModelParts(params: BlockWithVSlotModelParams): ModelPartSpec[] {
  const { lengthX, widthZ, heightY, vSlotWidthZ, vSlotDepthY } = params;
  const halfLx = lengthX / 2;
  const halfLz = widthZ / 2;
  const halfLy = heightY / 2;
  const vHalfWidth = vSlotWidthZ / 2;
  const vBottomY = halfLy - vSlotDepthY;
  const parts: ModelPartSpec[] = [];

  // 顶面：V 槽沿 X 贯穿，拆成左右两块矩形。
  const topHalfZ = (halfLz - vHalfWidth) / 2;
  const topCenterZ = vHalfWidth + topHalfZ;
  const topLeft = new THREE.PlaneGeometry(lengthX, (halfLz - vHalfWidth));
  topLeft.rotateX(-Math.PI / 2);
  const topRight = topLeft.clone();
  parts.push({ nodeName: 'block_top', geometry: topLeft, position: [0, halfLy, -topCenterZ], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });
  parts.push({ nodeName: 'block_top', geometry: topRight, position: [0, halfLy, topCenterZ], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });

  // 底面（完整矩形）。
  const bottom = new THREE.PlaneGeometry(lengthX, widthZ);
  bottom.rotateX(Math.PI / 2);
  parts.push({ nodeName: 'block_bottom', geometry: bottom, position: [0, -halfLy, 0], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });

  // 左右侧面（Z = ±halfLz，完整矩形）。
  parts.push({ nodeName: 'block_side_pos_z', geometry: new THREE.PlaneGeometry(lengthX, heightY), position: [0, 0, halfLz], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });
  parts.push({ nodeName: 'block_side_neg_z', geometry: new THREE.PlaneGeometry(lengthX, heightY), position: [0, 0, -halfLz], rotation: [0, Math.PI, 0], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });

  // 前后侧面（X = ±halfLx，带 V 形缺口）。
  const vFace = vShapeGeometry(halfLz, halfLy, vHalfWidth, vBottomY);
  parts.push({ nodeName: 'block_side_pos_x', geometry: vFace.clone(), position: [halfLx, 0, 0], rotation: [0, Math.PI / 2, 0], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });
  parts.push({ nodeName: 'block_side_neg_x', geometry: vFace, position: [-halfLx, 0, 0], rotation: [0, -Math.PI / 2, 0], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });

  // V 槽两个斜面。
  parts.push({ nodeName: 'v_slot_face_neg', geometry: vSlotFaceGeometry(halfLx, halfLy, vHalfWidth, vBottomY, -1), materialColor: V_SLOT_COLOR, materialSide: THREE.DoubleSide, showEdges: false });
  parts.push({ nodeName: 'v_slot_face_pos', geometry: vSlotFaceGeometry(halfLx, halfLy, vHalfWidth, vBottomY, 1), materialColor: V_SLOT_COLOR, materialSide: THREE.DoubleSide, showEdges: false });

  return parts;
}

// ============ block-with-hole ============

export interface BlockWithHoleModelParams {
  lengthX: number;
  widthZ: number;
  heightY: number;
  holeDiameter: number;
  holeCenterY: number;
  holeCenterZ: number;
}

const BLOCK_HOLE_COLOR = '#33415c';

/** 块体前后侧面（带圆孔的矩形，Z-Y 平面）。 */
function blockSideFaceGeometry(halfLz: number, halfLy: number, holeR: number, cz: number, cy: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-halfLz, -halfLy);
  shape.lineTo(halfLz, -halfLy);
  shape.lineTo(halfLz, halfLy);
  shape.lineTo(-halfLz, halfLy);
  shape.closePath();
  const hole = new THREE.Path();
  const segments = 64;
  for (let i = 0; i <= segments; i += 1) {
    const a = (i / segments) * Math.PI * 2;
    const z = cz + holeR * Math.cos(a);
    const y = cy + holeR * Math.sin(a);
    if (i === 0) hole.moveTo(z, y);
    else hole.lineTo(z, y);
  }
  shape.holes.push(hole);
  return new THREE.ShapeGeometry(shape, 24);
}

export function buildBlockWithHoleModelParts(params: BlockWithHoleModelParams): ModelPartSpec[] {
  const { lengthX, widthZ, heightY, holeDiameter, holeCenterY, holeCenterZ } = params;
  const halfLx = lengthX / 2;
  const halfLz = widthZ / 2;
  const halfLy = heightY / 2;
  const holeR = holeDiameter / 2;
  const parts: ModelPartSpec[] = [];

  // 顶面（完整矩形）。
  const top = new THREE.PlaneGeometry(lengthX, widthZ);
  top.rotateX(-Math.PI / 2);
  parts.push({ nodeName: 'block_top', geometry: top, position: [0, halfLy, 0], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });

  // 底面（完整矩形）。
  const bottom = new THREE.PlaneGeometry(lengthX, widthZ);
  bottom.rotateX(Math.PI / 2);
  parts.push({ nodeName: 'block_bottom', geometry: bottom, position: [0, -halfLy, 0], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });

  // 左右侧面（完整矩形）。
  parts.push({ nodeName: 'block_side_pos_z', geometry: new THREE.PlaneGeometry(lengthX, heightY), position: [0, 0, halfLz], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });
  parts.push({ nodeName: 'block_side_neg_z', geometry: new THREE.PlaneGeometry(lengthX, heightY), position: [0, 0, -halfLz], rotation: [0, Math.PI, 0], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });

  // 前后侧面（带圆孔口）。
  const sideFace = blockSideFaceGeometry(halfLz, halfLy, holeR, holeCenterZ, holeCenterY);
  parts.push({ nodeName: 'block_side_pos_x', geometry: sideFace.clone(), position: [halfLx, 0, 0], rotation: [0, Math.PI / 2, 0], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });
  parts.push({ nodeName: 'block_side_neg_x', geometry: sideFace, position: [-halfLx, 0, 0], rotation: [0, -Math.PI / 2, 0], materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide, showEdges: false });

  // 孔内壁（圆柱沿 X）。
  const holeWall = new THREE.CylinderGeometry(holeR, holeR, lengthX + 0.4, 64, 1, true);
  holeWall.rotateZ(Math.PI / 2);
  parts.push({ nodeName: 'hole_wall', geometry: holeWall, position: [0, holeCenterY, holeCenterZ], materialColor: BLOCK_HOLE_COLOR, materialSide: THREE.DoubleSide, showEdges: false });

  return parts;
}

// ============ solid-cylinder ============

export interface SolidCylinderModelParams {
  diameter: number;
  lengthX: number;
}

const SOLID_CYLINDER_COLOR = '#8a9aa8';

export function buildSolidCylinderModelParts(params: SolidCylinderModelParams): ModelPartSpec[] {
  const r = params.diameter / 2;
  const halfL = params.lengthX / 2;
  const side = new THREE.CylinderGeometry(r, r, params.lengthX, 64);
  side.rotateZ(Math.PI / 2);
  const parts: ModelPartSpec[] = [
    { nodeName: 'cylinder_side', geometry: side, materialColor: SOLID_CYLINDER_COLOR },
    { nodeName: 'cylinder_end_left', geometry: new THREE.CircleGeometry(r, 64), position: [-halfL, 0, 0], rotation: [0, -Math.PI / 2, 0], materialColor: SOLID_CYLINDER_COLOR },
    { nodeName: 'cylinder_end_right', geometry: new THREE.CircleGeometry(r, 64), position: [halfL, 0, 0], rotation: [0, Math.PI / 2, 0], materialColor: SOLID_CYLINDER_COLOR },
  ];
  return parts;
}

// ============ pyramid ============

export interface PyramidModelParams {
  baseSide: number;
  heightY: number;
  circumRadius: number;
}

const PYRAMID_COLOR = '#8a9aa8';

function triangleGeometry(a: [number, number, number], b: [number, number, number], c: [number, number, number]): THREE.BufferGeometry {
  const positions = new Float32Array([...a, ...b, ...c]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function buildPyramidModelParts(params: PyramidModelParams): ModelPartSpec[] {
  const R = params.circumRadius;
  const halfSide = params.baseSide / 2;
  const halfR = R / 2;
  const h = params.heightY;
  // 底面三顶点（Y=0），顶点 (0, h, 0)
  const A: [number, number, number] = [0, 0, R];
  const B: [number, number, number] = [-halfSide, 0, -halfR];
  const C: [number, number, number] = [halfSide, 0, -halfR];
  const P: [number, number, number] = [0, h, 0];
  const parts: ModelPartSpec[] = [
    { nodeName: 'pyramid_face_base', geometry: triangleGeometry(A, C, B), materialColor: PYRAMID_COLOR, materialSide: THREE.DoubleSide, showEdges: false },
    { nodeName: 'pyramid_face_a', geometry: triangleGeometry(P, A, B), materialColor: PYRAMID_COLOR, materialSide: THREE.DoubleSide, showEdges: false },
    { nodeName: 'pyramid_face_b', geometry: triangleGeometry(P, B, C), materialColor: PYRAMID_COLOR, materialSide: THREE.DoubleSide, showEdges: false },
    { nodeName: 'pyramid_face_c', geometry: triangleGeometry(P, C, A), materialColor: PYRAMID_COLOR, materialSide: THREE.DoubleSide, showEdges: false },
  ];
  return parts;
}

// ============ hex-prism ============

export interface HexPrismModelParams {
  circumRadius: number;
  lengthX: number;
}

const HEX_PRISM_COLOR = '#8a9aa8';

export function buildHexPrismModelParts(params: HexPrismModelParams): ModelPartSpec[] {
  const R = params.circumRadius;
  const halfL = params.lengthX / 2;
  const side = new THREE.CylinderGeometry(R, R, params.lengthX, 6);
  side.rotateZ(Math.PI / 2);
  const parts: ModelPartSpec[] = [
    { nodeName: 'hex_prism_side', geometry: side, materialColor: HEX_PRISM_COLOR },
    { nodeName: 'hex_prism_end_left', geometry: new THREE.CircleGeometry(R, 6), position: [-halfL, 0, 0], rotation: [0, -Math.PI / 2, 0], materialColor: HEX_PRISM_COLOR },
    { nodeName: 'hex_prism_end_right', geometry: new THREE.CircleGeometry(R, 6), position: [halfL, 0, 0], rotation: [0, Math.PI / 2, 0], materialColor: HEX_PRISM_COLOR },
  ];
  return parts;
}

// ============ cut-corner-block ============

export interface CutCornerBlockModelParams {
  lengthX: number;
  widthZ: number;
  heightY: number;
  cutDepthX: number;
  cutDepthY: number;
  cutDepthZ: number;
}

const CUT_FACE_COLOR = '#33415c';

function chamferedBlockGeometry(params: CutCornerBlockModelParams): THREE.BufferGeometry {
  const x = params.lengthX / 2;
  const z = params.widthZ / 2;
  const y = params.heightY / 2;
  const v000: [number, number, number] = [-x, -y, -z];
  const v001: [number, number, number] = [-x, -y, z];
  const v010: [number, number, number] = [-x, y, -z];
  const v011: [number, number, number] = [-x, y, z];
  const v100: [number, number, number] = [x, -y, -z];
  const v101: [number, number, number] = [x, -y, z];
  const v110: [number, number, number] = [x, y, -z];
  const p1: [number, number, number] = [x - params.cutDepthX, y, z];
  const p2: [number, number, number] = [x, y - params.cutDepthY, z];
  const p3: [number, number, number] = [x, y, z - params.cutDepthZ];

  // 六个原始表面去掉 (+X,+Y,+Z) 顶角后的多边形；切角三角面由独立节点补上，便于高亮。
  const faces: Array<Array<[number, number, number]>> = [
    [v000, v001, v011, v010],
    [v000, v100, v101, v001],
    [v000, v010, v110, v100],
    [v100, v110, p3, p2, v101],
    [v010, v011, p1, p3, v110],
    [v001, v101, p2, p1, v011],
  ];
  const positions: number[] = [];
  for (const face of faces) {
    for (let index = 1; index < face.length - 1; index += 1) {
      positions.push(...face[0], ...face[index], ...face[index + 1]);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function buildCutCornerBlockModelParts(params: CutCornerBlockModelParams): ModelPartSpec[] {
  const halfLx = params.lengthX / 2;
  const halfLz = params.widthZ / 2;
  const halfLy = params.heightY / 2;
  // 切角斜面三个顶点。
  const p1: [number, number, number] = [halfLx - params.cutDepthX, halfLy, halfLz];
  const p2: [number, number, number] = [halfLx, halfLy - params.cutDepthY, halfLz];
  const p3: [number, number, number] = [halfLx, halfLy, halfLz - params.cutDepthZ];

  const parts: ModelPartSpec[] = [
    { nodeName: 'block', geometry: chamferedBlockGeometry(params), materialColor: BLOCK_COLOR, materialSide: THREE.DoubleSide },
    { nodeName: 'cut_face', geometry: triangleGeometry(p1, p3, p2), materialColor: CUT_FACE_COLOR, materialSide: THREE.DoubleSide, showEdges: false },
  ];
  return parts;
}

// ============ cone ============

export interface ConeModelParams {
  diameter: number;
  lengthX: number;
}

const CONE_COLOR = '#8a9aa8';

export function buildConeModelParts(params: ConeModelParams): ModelPartSpec[] {
  const r = params.diameter / 2;
  const halfL = params.lengthX / 2;
  const side = new THREE.ConeGeometry(r, params.lengthX, 64);
  side.rotateZ(-Math.PI / 2);
  const parts: ModelPartSpec[] = [
    { nodeName: 'cone_side', geometry: side, materialColor: CONE_COLOR },
    { nodeName: 'cone_base', geometry: new THREE.CircleGeometry(r, 64), position: [halfL, 0, 0], rotation: [0, Math.PI / 2, 0], materialColor: CONE_COLOR },
  ];
  return parts;
}

// ============ coaxial-stack ============

export interface CoaxialStackModelParams {
  cylinderDiameter: number;
  cylinderHeight: number;
  coneBaseDiameter: number;
  coneHeight: number;
}

const COAXIAL_CYLINDER_COLOR = '#8a9aa8';
const COAXIAL_CONE_COLOR = '#7f9f9a';

export function buildCoaxialStackModelParts(params: CoaxialStackModelParams): ModelPartSpec[] {
  const r1 = params.cylinderDiameter / 2;
  const r2 = params.coneBaseDiameter / 2;
  const cyl = new THREE.CylinderGeometry(r1, r1, params.cylinderHeight, 64);
  cyl.rotateX(Math.PI / 2);
  const cone = new THREE.ConeGeometry(r2, params.coneHeight, 64);
  cone.rotateX(Math.PI / 2);
  const parts: ModelPartSpec[] = [
    { nodeName: 'cylinder', geometry: cyl, position: [0, 0, -params.cylinderHeight / 2], materialColor: COAXIAL_CYLINDER_COLOR },
    { nodeName: 'cone', geometry: cone, position: [0, 0, params.coneHeight / 2], materialColor: COAXIAL_CONE_COLOR },
  ];
  return parts;
}
