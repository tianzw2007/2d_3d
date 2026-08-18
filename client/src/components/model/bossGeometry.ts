import * as THREE from 'three';

export interface SquareBossOptions {
  outerSizeX: number;
  outerSizeZ: number;
  openingSizeX: number;
  openingSizeZ: number;
  topY: number;
  cylinderRadius: number;
  curveSegments?: number;
}

export interface SquareBossSurfaceGeometries {
  top: THREE.BufferGeometry;
  endLeft: THREE.BufferGeometry;
  endRight: THREE.BufferGeometry;
  sideNegativeZ: THREE.BufferGeometry;
  sidePositiveZ: THREE.BufferGeometry;
}

/**
 * 生成凸台的顶面和外侧面。
 *
 * 凸台不是一个带水平底面的方环：它与圆筒合并后，两个端面的下边界
 * 应沿圆筒外圆弯曲。这里不生成会藏在实体内部的底面；方孔内壁由
 * openedTubeGeometry 单独生成，便于二维—三维高亮映射。
 */
export function createSquareBossGeometry({
  outerSizeX,
  outerSizeZ,
  openingSizeX,
  openingSizeZ,
  topY,
  cylinderRadius,
  curveSegments = 32,
}: SquareBossOptions): THREE.BufferGeometry {
  const outerHalfX = outerSizeX / 2;
  const outerHalfZ = outerSizeZ / 2;
  const openingHalfX = openingSizeX / 2;
  const openingHalfZ = openingSizeZ / 2;

  if (outerHalfZ >= cylinderRadius) {
    throw new Error('凸台半宽必须小于圆筒半径');
  }

  const positions: number[] = [];
  const indices: number[] = [];

  // 顶部方环由四个互不重叠的矩形组成，不产生中间拼缝。
  pushTopRect(positions, indices, -outerHalfX, -openingHalfX, -outerHalfZ, outerHalfZ, topY);
  pushTopRect(positions, indices, openingHalfX, outerHalfX, -outerHalfZ, outerHalfZ, topY);
  pushTopRect(positions, indices, -openingHalfX, openingHalfX, -outerHalfZ, -openingHalfZ, topY);
  pushTopRect(positions, indices, -openingHalfX, openingHalfX, openingHalfZ, outerHalfZ, topY);

  // X 两端的下边界是圆筒外圆弧，而不是水平直线。
  pushCurvedEndFace(positions, indices, -outerHalfX, outerHalfZ, topY, cylinderRadius, -1, curveSegments);
  pushCurvedEndFace(positions, indices, outerHalfX, outerHalfZ, topY, cylinderRadius, 1, curveSegments);

  // Z 两侧与圆筒相交在固定高度，形成两块平直侧面。
  const sideBottomY = circleUpperY(cylinderRadius, outerHalfZ);
  pushSideFace(positions, indices, -outerHalfZ, -outerHalfX, outerHalfX, sideBottomY, topY, -1);
  pushSideFace(positions, indices, outerHalfZ, -outerHalfX, outerHalfX, sideBottomY, topY, 1);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * 与完整凸台几何相同，但按可教学高亮的真实表面拆分。
 * 各表面保持独立 nodeName，二维线框才能只点亮对应面。
 */
export function createSquareBossSurfaceGeometries({
  outerSizeX,
  outerSizeZ,
  openingSizeX,
  openingSizeZ,
  topY,
  cylinderRadius,
  curveSegments = 32,
}: SquareBossOptions): SquareBossSurfaceGeometries {
  const outerHalfX = outerSizeX / 2;
  const outerHalfZ = outerSizeZ / 2;
  const openingHalfX = openingSizeX / 2;
  const openingHalfZ = openingSizeZ / 2;

  if (outerHalfZ >= cylinderRadius) {
    throw new Error('凸台半宽必须小于圆筒半径');
  }

  const top = createGeometry((positions, indices) => {
    pushTopRect(positions, indices, -outerHalfX, -openingHalfX, -outerHalfZ, outerHalfZ, topY);
    pushTopRect(positions, indices, openingHalfX, outerHalfX, -outerHalfZ, outerHalfZ, topY);
    pushTopRect(positions, indices, -openingHalfX, openingHalfX, -outerHalfZ, -openingHalfZ, topY);
    pushTopRect(positions, indices, -openingHalfX, openingHalfX, openingHalfZ, outerHalfZ, topY);
  });
  const endLeft = createGeometry((positions, indices) => {
    pushCurvedEndFace(positions, indices, -outerHalfX, outerHalfZ, topY, cylinderRadius, -1, curveSegments);
  });
  const endRight = createGeometry((positions, indices) => {
    pushCurvedEndFace(positions, indices, outerHalfX, outerHalfZ, topY, cylinderRadius, 1, curveSegments);
  });
  const sideBottomY = circleUpperY(cylinderRadius, outerHalfZ);
  const sideNegativeZ = createGeometry((positions, indices) => {
    pushSideFace(positions, indices, -outerHalfZ, -outerHalfX, outerHalfX, sideBottomY, topY, -1);
  });
  const sidePositiveZ = createGeometry((positions, indices) => {
    pushSideFace(positions, indices, outerHalfZ, -outerHalfX, outerHalfX, sideBottomY, topY, 1);
  });

  return { top, endLeft, endRight, sideNegativeZ, sidePositiveZ };
}

function createGeometry(
  build: (positions: number[], indices: number[]) => void,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  build(positions, indices);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function pushTopRect(
  positions: number[],
  indices: number[],
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  y: number,
): void {
  const base = positions.length / 3;
  positions.push(x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0);
  indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function pushCurvedEndFace(
  positions: number[],
  indices: number[],
  x: number,
  halfZ: number,
  topY: number,
  cylinderRadius: number,
  normalX: -1 | 1,
  segments: number,
): void {
  for (let index = 0; index <= segments; index += 1) {
    const z = -halfZ + (2 * halfZ * index) / segments;
    positions.push(x, circleUpperY(cylinderRadius, z), z, x, topY, z);
  }

  const firstVertex = positions.length / 3 - (segments + 1) * 2;
  for (let index = 0; index < segments; index += 1) {
    const bottom = firstVertex + index * 2;
    const top = bottom + 1;
    const nextBottom = bottom + 2;
    const nextTop = bottom + 3;
    if (normalX > 0) {
      indices.push(bottom, top, nextTop, bottom, nextTop, nextBottom);
    } else {
      indices.push(bottom, nextTop, top, bottom, nextBottom, nextTop);
    }
  }
}

function pushSideFace(
  positions: number[],
  indices: number[],
  z: number,
  x0: number,
  x1: number,
  bottomY: number,
  topY: number,
  normalZ: -1 | 1,
): void {
  const base = positions.length / 3;
  positions.push(
    x0, bottomY, z,
    x1, bottomY, z,
    x1, topY, z,
    x0, topY, z,
  );
  if (normalZ > 0) {
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  } else {
    indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
}

function circleUpperY(radius: number, z: number): number {
  return Math.sqrt(Math.max(0, radius ** 2 - z ** 2));
}
