import * as THREE from 'three';

interface OpenedTubeSideOptions {
  radius: number;
  length: number;
  openingHalfLength: number;
  openingHalfWidth: number;
  inward?: boolean;
  radialSegments?: number;
}

/**
 * 生成沿 X 轴的圆柱侧面，并移除顶部方孔覆盖的曲面。
 * 外圆柱面和内孔面分别调用一次，方孔才会真正连通圆筒内腔。
 */
export function createOpenedTubeSide({
  radius,
  length,
  openingHalfLength,
  openingHalfWidth,
  inward = false,
  radialSegments = 128,
}: OpenedTubeSideOptions): THREE.BufferGeometry {
  if (openingHalfWidth >= radius) {
    throw new Error('方孔半宽必须小于圆柱半径');
  }

  const xBreaks = [-length / 2, -openingHalfLength, openingHalfLength, length / 2];
  const openingAngle = Math.asin(openingHalfWidth / radius);
  const angles = buildAngles(radialSegments, [-openingAngle, openingAngle]);
  const positions: number[] = [];
  const indices: number[] = [];

  for (let xIndex = 0; xIndex < xBreaks.length - 1; xIndex += 1) {
    const x0 = xBreaks[xIndex];
    const x1 = xBreaks[xIndex + 1];
    const insideOpeningLength = x0 >= -openingHalfLength && x1 <= openingHalfLength;

    for (let angleIndex = 0; angleIndex < angles.length - 1; angleIndex += 1) {
      const a0 = angles[angleIndex];
      const a1 = angles[angleIndex + 1];
      const mid = (a0 + a1) / 2;
      const insideOpeningWidth = Math.cos(mid) > 0 && Math.abs(radius * Math.sin(mid)) < openingHalfWidth;

      if (insideOpeningLength && insideOpeningWidth) continue;

      const base = positions.length / 3;
      pushCylinderPoint(positions, x0, radius, a0);
      pushCylinderPoint(positions, x1, radius, a0);
      pushCylinderPoint(positions, x1, radius, a1);
      pushCylinderPoint(positions, x0, radius, a1);

      // x × theta 的默认绕序朝向圆柱内部；外圆柱面需要反转。
      if (inward) {
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      } else {
        indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** 方孔沿 X 方向的两块内壁，底边贴合圆筒内孔。 */
export function createRecessWallAtX(
  x: number,
  openingHalfWidth: number,
  topY: number,
  boreRadius: number,
  segments = 32,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];

  for (let index = 0; index <= segments; index += 1) {
    const z = -openingHalfWidth + (2 * openingHalfWidth * index) / segments;
    const bottomY = upperCircleY(boreRadius, z);
    positions.push(x, bottomY, z, x, topY, z);
  }

  for (let index = 0; index < segments; index += 1) {
    const base = index * 2;
    indices.push(base, base + 1, base + 3, base, base + 3, base + 2);
  }

  return createPlanarGeometry(positions, indices);
}

/** 方孔沿 Z 方向的两块内壁，底边与圆筒内孔相交。 */
export function createRecessWallAtZ(
  z: number,
  openingHalfLength: number,
  topY: number,
  boreRadius: number,
): THREE.BufferGeometry {
  const bottomY = upperCircleY(boreRadius, z);
  const positions = [
    -openingHalfLength, bottomY, z,
    openingHalfLength, bottomY, z,
    openingHalfLength, topY, z,
    -openingHalfLength, topY, z,
  ];
  return createPlanarGeometry(positions, [0, 1, 2, 0, 2, 3]);
}

function upperCircleY(radius: number, z: number): number {
  return Math.sqrt(Math.max(0, radius ** 2 - z ** 2));
}

function pushCylinderPoint(target: number[], x: number, radius: number, angle: number): void {
  target.push(x, radius * Math.cos(angle), radius * Math.sin(angle));
}

function buildAngles(segments: number, requiredAngles: number[]): number[] {
  const values = Array.from({ length: segments + 1 }, (_, index) => -Math.PI + (2 * Math.PI * index) / segments);
  values.push(...requiredAngles);
  return [...new Set(values.map((value) => Number(value.toFixed(10))))].sort((a, b) => a - b);
}

function createPlanarGeometry(positions: number[], indices: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
