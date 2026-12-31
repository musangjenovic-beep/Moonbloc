import * as THREE from 'three';
import type { AiPostStroke, BrushFalloff, BrushType } from './sculpt';
import { buildVertexAdjacency, type VertexAdjacency } from './marchingCubes';

export interface BrushParams {
  brush: BrushType;
  radius: number;
  strength: number;
  falloff: BrushFalloff;
  symmetryX: boolean;
  invert?: boolean;
}

export interface GrabState {
  indices: number[];
  weights: number[];
  mirrorIndices: number[];
  mirrorWeights: number[];
  startPoint: THREE.Vector3;
  startPositions: Float32Array;
  isSnake: boolean;
  lastDelta: THREE.Vector3;
}

function falloffWeight(distSq: number, radiusSq: number, falloff: BrushFalloff): number {
  if (distSq >= radiusSq) return 0;
  const r = Math.sqrt(distSq / radiusSq); // 0..1
  switch (falloff) {
    case 'sharp': {
      // Pointed needle-like curve for crisp bone ridges & sharp creases
      const t = 1 - r;
      return t * t * t;
    }
    case 'flat': {
      // Broad plateau with smooth rim for planar sculpting & stamps
      if (r < 0.65) return 1.0;
      const t = (1 - r) / 0.35;
      return t * t * (3 - 2 * t);
    }
    case 'smooth':
    default: {
      const t = 1 - r * r;
      return t * t;
    }
  }
}

function updateVertexMaskColor(
  colorArr: Float32Array,
  aoArr: Float32Array | null,
  index: number,
  maskVal: number
) {
  const i3 = index * 3;
  const ao = aoArr ? aoArr[index] : 1;
  // Blend from (ao, ao, ao) to muted indigo-slate (0.38, 0.44, 0.58) * ao when masked
  colorArr[i3] = (1 - maskVal * 0.62) * ao;
  colorArr[i3 + 1] = (1 - maskVal * 0.56) * ao;
  colorArr[i3 + 2] = (1 - maskVal * 0.42) * ao;
}

function applySingleBrushStroke(
  posAttr: THREE.BufferAttribute,
  normAttr: THREE.BufferAttribute,
  maskAttr: THREE.BufferAttribute | undefined,
  colorAttr: THREE.BufferAttribute | undefined,
  aoAttr: THREE.BufferAttribute | undefined,
  adjacency: VertexAdjacency,
  hitPoint: THREE.Vector3,
  hitNormal: THREE.Vector3,
  brush: BrushType,
  radius: number,
  strength: number,
  falloff: BrushFalloff,
  invert: boolean
): boolean {
  const count = posAttr.count;
  const posArr = posAttr.array as Float32Array;
  const normArr = normAttr.array as Float32Array;
  const maskArr = maskAttr ? (maskAttr.array as Float32Array) : null;
  const colorArr = colorAttr ? (colorAttr.array as Float32Array) : null;
  const aoArr = aoAttr ? (aoAttr.array as Float32Array) : null;

  const radiusSq = radius * radius;
  const hx = hitPoint.x;
  const hy = hitPoint.y;
  const hz = hitPoint.z;
  const nx = hitNormal.x;
  const ny = hitNormal.y;
  const nz = hitNormal.z;

  const sign = invert ? -1 : 1;
  const affected: number[] = [];
  const weights: number[] = [];

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const dx = posArr[i3] - hx;
    const dy = posArr[i3 + 1] - hy;
    const dz = posArr[i3 + 2] - hz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < radiusSq) {
      let w = falloffWeight(d2, radiusSq, falloff);
      if (brush !== 'mask' && maskArr) {
        w *= 1 - maskArr[i];
      }
      if (w > 0.0005) {
        affected.push(i);
        weights.push(w);
      }
    }
  }

  if (affected.length === 0) return false;

  const stepScale = radius * strength * 0.22;

  switch (brush) {
    case 'mask': {
      if (!maskArr || !colorArr) return false;
      const rate = Math.min(0.85, strength * 0.75);
      for (let k = 0; k < affected.length; k++) {
        const vi = affected[k];
        const delta = weights[k] * rate * sign;
        const next = Math.max(0, Math.min(1, maskArr[vi] + delta));
        maskArr[vi] = next;
        updateVertexMaskColor(colorArr, aoArr, vi, next);
      }
      if (maskAttr) maskAttr.needsUpdate = true;
      if (colorAttr) colorAttr.needsUpdate = true;
      return true;
    }

    case 'draw':
    case 'carve': {
      const dir = (brush === 'carve' ? -1 : 1) * sign;
      for (let k = 0; k < affected.length; k++) {
        const i3 = affected[k] * 3;
        const disp = weights[k] * stepScale * dir;
        posArr[i3] += nx * disp;
        posArr[i3 + 1] += ny * disp;
        posArr[i3 + 2] += nz * disp;
      }
      break;
    }

    case 'inflate': {
      for (let k = 0; k < affected.length; k++) {
        const i3 = affected[k] * 3;
        const disp = weights[k] * stepScale * sign;
        posArr[i3] += normArr[i3] * disp;
        posArr[i3 + 1] += normArr[i3 + 1] * disp;
        posArr[i3 + 2] += normArr[i3 + 2] * disp;
      }
      break;
    }

    case 'clay': {
      const targetOffset = radius * 0.08 * strength * sign;
      const planeX = hx + nx * targetOffset;
      const planeY = hy + ny * targetOffset;
      const planeZ = hz + nz * targetOffset;
      const blendRate = Math.min(0.65, strength * 0.55);

      for (let k = 0; k < affected.length; k++) {
        const i3 = affected[k] * 3;
        const vx = posArr[i3];
        const vy = posArr[i3 + 1];
        const vz = posArr[i3 + 2];
        const signedDist = (vx - planeX) * nx + (vy - planeY) * ny + (vz - planeZ) * nz;
        const move = -signedDist * weights[k] * blendRate;
        posArr[i3] += nx * move;
        posArr[i3 + 1] += ny * move;
        posArr[i3 + 2] += nz * move;
      }
      break;
    }

    case 'flatten': {
      const rate = Math.min(0.75, strength * 0.6);
      for (let k = 0; k < affected.length; k++) {
        const i3 = affected[k] * 3;
        const vx = posArr[i3];
        const vy = posArr[i3 + 1];
        const vz = posArr[i3 + 2];
        const distToPlane = (vx - hx) * nx + (vy - hy) * ny + (vz - hz) * nz;
        const factor = weights[k] * rate;
        posArr[i3] -= nx * distToPlane * factor;
        posArr[i3 + 1] -= ny * distToPlane * factor;
        posArr[i3 + 2] -= nz * distToPlane * factor;
      }
      break;
    }

    case 'scrape': {
      // Scrapes down peaks above the tangent plane (leaves valleys untouched)
      const rate = Math.min(0.75, strength * 0.65);
      for (let k = 0; k < affected.length; k++) {
        const i3 = affected[k] * 3;
        const vx = posArr[i3];
        const vy = posArr[i3 + 1];
        const vz = posArr[i3 + 2];
        const distToPlane = (vx - hx) * nx + (vy - hy) * ny + (vz - hz) * nz;
        if ((!invert && distToPlane > 0) || (invert && distToPlane < 0)) {
          const factor = weights[k] * rate;
          posArr[i3] -= nx * distToPlane * factor;
          posArr[i3 + 1] -= ny * distToPlane * factor;
          posArr[i3 + 2] -= nz * distToPlane * factor;
        }
      }
      break;
    }

    case 'fill': {
      // Fills valleys below the tangent plane (leaves peaks untouched)
      const rate = Math.min(0.75, strength * 0.65);
      for (let k = 0; k < affected.length; k++) {
        const i3 = affected[k] * 3;
        const vx = posArr[i3];
        const vy = posArr[i3 + 1];
        const vz = posArr[i3 + 2];
        const distToPlane = (vx - hx) * nx + (vy - hy) * ny + (vz - hz) * nz;
        if ((!invert && distToPlane < 0) || (invert && distToPlane > 0)) {
          const factor = weights[k] * rate;
          posArr[i3] -= nx * distToPlane * factor;
          posArr[i3 + 1] -= ny * distToPlane * factor;
          posArr[i3 + 2] -= nz * distToPlane * factor;
        }
      }
      break;
    }

    case 'pinch': {
      const pullRate = Math.min(0.45, strength * 0.35) * sign;
      for (let k = 0; k < affected.length; k++) {
        const i3 = affected[k] * 3;
        const w = weights[k] * pullRate;
        posArr[i3] += (hx - posArr[i3]) * w;
        posArr[i3 + 1] += (hy - posArr[i3 + 1]) * w;
        posArr[i3 + 2] += (hz - posArr[i3 + 2]) * w;
      }
      break;
    }

    case 'crease': {
      const pinchRate = Math.min(0.38, strength * 0.3);
      const carveDisp = stepScale * 0.85 * -sign;
      for (let k = 0; k < affected.length; k++) {
        const i3 = affected[k] * 3;
        const w = weights[k];
        posArr[i3] += (hx - posArr[i3]) * w * pinchRate + nx * w * carveDisp;
        posArr[i3 + 1] += (hy - posArr[i3 + 1]) * w * pinchRate + ny * w * carveDisp;
        posArr[i3 + 2] += (hz - posArr[i3 + 2]) * w * pinchRate + nz * w * carveDisp;
      }
      break;
    }

    case 'twist': {
      // Rotates affected vertices around hitNormal axis passing through hitPoint
      const maxAngle = strength * 0.28 * sign;
      for (let k = 0; k < affected.length; k++) {
        const i3 = affected[k] * 3;
        const rx = posArr[i3] - hx;
        const ry = posArr[i3 + 1] - hy;
        const rz = posArr[i3 + 2] - hz;

        const theta = weights[k] * maxAngle;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        // Rodrigues' rotation formula around unit hitNormal (nx, ny, nz)
        const dot = nx * rx + ny * ry + nz * rz;
        const cx = ny * rz - nz * ry;
        const cy = nz * rx - nx * rz;
        const cz = nx * ry - ny * rx;

        posArr[i3] = hx + rx * cosT + cx * sinT + nx * dot * (1 - cosT);
        posArr[i3 + 1] = hy + ry * cosT + cy * sinT + ny * dot * (1 - cosT);
        posArr[i3 + 2] = hz + rz * cosT + cz * sinT + nz * dot * (1 - cosT);
      }
      break;
    }

    case 'smooth': {
      const { offsets, neighbors } = adjacency;
      const smoothRate = Math.min(0.8, strength * 0.65);
      const newX = new Float32Array(affected.length);
      const newY = new Float32Array(affected.length);
      const newZ = new Float32Array(affected.length);

      for (let k = 0; k < affected.length; k++) {
        const vi = affected[k];
        const start = offsets[vi];
        const end = offsets[vi + 1];
        const deg = end - start;
        const i3 = vi * 3;
        if (deg === 0) {
          newX[k] = posArr[i3];
          newY[k] = posArr[i3 + 1];
          newZ[k] = posArr[i3 + 2];
          continue;
        }
        let ax = 0, ay = 0, az = 0;
        for (let e = start; e < end; e++) {
          const nb3 = neighbors[e] * 3;
          ax += posArr[nb3];
          ay += posArr[nb3 + 1];
          az += posArr[nb3 + 2];
        }
        ax /= deg;
        ay /= deg;
        az /= deg;

        const w = weights[k] * smoothRate;
        newX[k] = posArr[i3] + (ax - posArr[i3]) * w;
        newY[k] = posArr[i3 + 1] + (ay - posArr[i3 + 1]) * w;
        newZ[k] = posArr[i3 + 2] + (az - posArr[i3 + 2]) * w;
      }

      for (let k = 0; k < affected.length; k++) {
        const i3 = affected[k] * 3;
        posArr[i3] = newX[k];
        posArr[i3 + 1] = newY[k];
        posArr[i3 + 2] = newZ[k];
      }
      break;
    }

    default:
      return false;
  }

  return true;
}

export function applySculptStroke(
  geometry: THREE.BufferGeometry,
  adjacency: VertexAdjacency,
  hitPoint: THREE.Vector3,
  hitNormal: THREE.Vector3,
  params: BrushParams
): boolean {
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normAttr = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const maskAttr = geometry.getAttribute('sculptMask') as THREE.BufferAttribute | undefined;
  const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  const aoAttr = geometry.getAttribute('sculptAO') as THREE.BufferAttribute | undefined;

  let modified = applySingleBrushStroke(
    posAttr,
    normAttr,
    maskAttr,
    colorAttr,
    aoAttr,
    adjacency,
    hitPoint,
    hitNormal,
    params.brush,
    params.radius,
    params.strength,
    params.falloff,
    Boolean(params.invert)
  );

  if (params.symmetryX && Math.abs(hitPoint.x) > params.radius * 0.08) {
    const mirrorPoint = new THREE.Vector3(-hitPoint.x, hitPoint.y, hitPoint.z);
    const mirrorNormal = new THREE.Vector3(-hitNormal.x, hitNormal.y, hitNormal.z);
    const modMirror = applySingleBrushStroke(
      posAttr,
      normAttr,
      maskAttr,
      colorAttr,
      aoAttr,
      adjacency,
      mirrorPoint,
      mirrorNormal,
      params.brush,
      params.radius,
      params.strength,
      params.falloff,
      Boolean(params.invert)
    );
    modified = modified || modMirror;
  }

  if (modified && params.brush !== 'mask') {
    posAttr.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }

  return modified;
}

export function beginGrabStroke(
  geometry: THREE.BufferGeometry,
  hitPoint: THREE.Vector3,
  radius: number,
  falloff: BrushFalloff,
  symmetryX: boolean,
  isSnake = false
): GrabState {
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  const maskAttr = geometry.getAttribute('sculptMask') as THREE.BufferAttribute | undefined;
  const posArr = posAttr.array as Float32Array;
  const maskArr = maskAttr ? (maskAttr.array as Float32Array) : null;
  const radiusSq = radius * radius;

  const indices: number[] = [];
  const weights: number[] = [];
  const mirrorIndices: number[] = [];
  const mirrorWeights: number[] = [];

  const hx = hitPoint.x;
  const hy = hitPoint.y;
  const hz = hitPoint.z;
  const doMirror = symmetryX && Math.abs(hx) > radius * 0.08;

  for (let i = 0; i < posAttr.count; i++) {
    const i3 = i * 3;
    const vx = posArr[i3];
    const vy = posArr[i3 + 1];
    const vz = posArr[i3 + 2];
    const unmasked = maskArr ? 1 - maskArr[i] : 1;
    if (unmasked <= 0.001) continue;

    const dx = vx - hx;
    const dy = vy - hy;
    const dz = vz - hz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < radiusSq) {
      const w = falloffWeight(d2, radiusSq, falloff) * unmasked;
      if (w > 0.001) {
        indices.push(i);
        weights.push(w);
      }
    }

    if (doMirror) {
      const mdx = vx + hx;
      const md2 = mdx * mdx + dy * dy + dz * dz;
      if (md2 < radiusSq) {
        const mw = falloffWeight(md2, radiusSq, falloff) * unmasked;
        if (mw > 0.001) {
          mirrorIndices.push(i);
          mirrorWeights.push(mw);
        }
      }
    }
  }

  return {
    indices,
    weights,
    mirrorIndices,
    mirrorWeights,
    startPoint: hitPoint.clone(),
    startPositions: new Float32Array(posArr),
    isSnake,
    lastDelta: new THREE.Vector3(),
  };
}

export function updateGrabStroke(
  geometry: THREE.BufferGeometry,
  grab: GrabState,
  delta: THREE.Vector3,
  radius: number,
  falloff: BrushFalloff
) {
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  const posArr = posAttr.array as Float32Array;

  if (!grab.isSnake) {
    const startArr = grab.startPositions;
    for (let k = 0; k < grab.indices.length; k++) {
      const i3 = grab.indices[k] * 3;
      const w = grab.weights[k];
      posArr[i3] = startArr[i3] + delta.x * w;
      posArr[i3 + 1] = startArr[i3 + 1] + delta.y * w;
      posArr[i3 + 2] = startArr[i3 + 2] + delta.z * w;
    }

    for (let k = 0; k < grab.mirrorIndices.length; k++) {
      const i3 = grab.mirrorIndices[k] * 3;
      const w = grab.mirrorWeights[k];
      posArr[i3] = startArr[i3] - delta.x * w;
      posArr[i3 + 1] = startArr[i3 + 1] + delta.y * w;
      posArr[i3 + 2] = startArr[i3 + 2] + delta.z * w;
    }
  } else {
    // SnakeHook: incrementally pulls & tapers tip forward along incremental delta
    const stepX = delta.x - grab.lastDelta.x;
    const stepY = delta.y - grab.lastDelta.y;
    const stepZ = delta.z - grab.lastDelta.z;
    grab.lastDelta.copy(delta);

    const tipX = grab.startPoint.x + delta.x;
    const tipY = grab.startPoint.y + delta.y;
    const tipZ = grab.startPoint.z + delta.z;
    const rSq = radius * radius * 1.15;

    for (let k = 0; k < grab.indices.length; k++) {
      const i3 = grab.indices[k] * 3;
      const d2 =
        (posArr[i3] - tipX) ** 2 +
        (posArr[i3 + 1] - tipY) ** 2 +
        (posArr[i3 + 2] - tipZ) ** 2;
      const w = Math.max(grab.weights[k] * 0.35, falloffWeight(d2, rSq, falloff));
      posArr[i3] += stepX * w;
      posArr[i3 + 1] += stepY * w;
      posArr[i3 + 2] += stepZ * w;
    }

    for (let k = 0; k < grab.mirrorIndices.length; k++) {
      const i3 = grab.mirrorIndices[k] * 3;
      const d2 =
        (posArr[i3] + tipX) ** 2 +
        (posArr[i3 + 1] - tipY) ** 2 +
        (posArr[i3 + 2] - tipZ) ** 2;
      const w = Math.max(grab.mirrorWeights[k] * 0.35, falloffWeight(d2, rSq, falloff));
      posArr[i3] -= stepX * w;
      posArr[i3 + 1] += stepY * w;
      posArr[i3 + 2] += stepZ * w;
    }
  }

  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
}

export function clearMeshMask(geometry: THREE.BufferGeometry) {
  const maskAttr = geometry.getAttribute('sculptMask') as THREE.BufferAttribute | undefined;
  const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  const aoAttr = geometry.getAttribute('sculptAO') as THREE.BufferAttribute | undefined;
  if (!maskAttr || !colorAttr) return;
  const maskArr = maskAttr.array as Float32Array;
  const colorArr = colorAttr.array as Float32Array;
  const aoArr = aoAttr ? (aoAttr.array as Float32Array) : null;
  maskArr.fill(0);
  for (let i = 0; i < maskArr.length; i++) {
    updateVertexMaskColor(colorArr, aoArr, i, 0);
  }
  maskAttr.needsUpdate = true;
  colorAttr.needsUpdate = true;
}

export function invertMeshMask(geometry: THREE.BufferGeometry) {
  const maskAttr = geometry.getAttribute('sculptMask') as THREE.BufferAttribute | undefined;
  const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  const aoAttr = geometry.getAttribute('sculptAO') as THREE.BufferAttribute | undefined;
  if (!maskAttr || !colorAttr) return;
  const maskArr = maskAttr.array as Float32Array;
  const colorArr = colorAttr.array as Float32Array;
  const aoArr = aoAttr ? (aoAttr.array as Float32Array) : null;
  for (let i = 0; i < maskArr.length; i++) {
    const next = 1 - maskArr[i];
    maskArr[i] = next;
    updateVertexMaskColor(colorArr, aoArr, i, next);
  }
  maskAttr.needsUpdate = true;
  colorAttr.needsUpdate = true;
}

export function smoothEntireMesh(
  geometry: THREE.BufferGeometry,
  adjacency: VertexAdjacency,
  iterations = 2,
  factor = 0.45
) {
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  const maskAttr = geometry.getAttribute('sculptMask') as THREE.BufferAttribute | undefined;
  const posArr = posAttr.array as Float32Array;
  const maskArr = maskAttr ? (maskAttr.array as Float32Array) : null;
  const count = posAttr.count;
  const { offsets, neighbors } = adjacency;
  const temp = new Float32Array(posArr.length);

  for (let it = 0; it < iterations; it++) {
    for (let i = 0; i < count; i++) {
      const start = offsets[i];
      const end = offsets[i + 1];
      const deg = end - start;
      const i3 = i * 3;
      const unmasked = maskArr ? 1 - maskArr[i] : 1;
      if (deg === 0 || unmasked <= 0.001) {
        temp[i3] = posArr[i3];
        temp[i3 + 1] = posArr[i3 + 1];
        temp[i3 + 2] = posArr[i3 + 2];
        continue;
      }
      let ax = 0, ay = 0, az = 0;
      for (let e = start; e < end; e++) {
        const nb3 = neighbors[e] * 3;
        ax += posArr[nb3];
        ay += posArr[nb3 + 1];
        az += posArr[nb3 + 2];
      }
      ax /= deg;
      ay /= deg;
      az /= deg;
      const f = factor * unmasked;
      temp[i3] = posArr[i3] + (ax - posArr[i3]) * f;
      temp[i3 + 1] = posArr[i3 + 1] + (ay - posArr[i3 + 1]) * f;
      temp[i3 + 2] = posArr[i3 + 2] + (az - posArr[i3 + 2]) * f;
    }
    posArr.set(temp);
  }

  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

export function subdivideGeometry(geometry: THREE.BufferGeometry): {
  geometry: THREE.BufferGeometry;
  adjacency: VertexAdjacency;
} {
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  const maskAttr = geometry.getAttribute('sculptMask') as THREE.BufferAttribute | undefined;
  const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  const aoAttr = geometry.getAttribute('sculptAO') as THREE.BufferAttribute | undefined;
  const indexAttr = geometry.getIndex();
  if (!indexAttr) {
    return { geometry, adjacency: buildVertexAdjacency(geometry) };
  }

  const oldPos = posAttr.array as Float32Array;
  const oldMask = maskAttr ? (maskAttr.array as Float32Array) : new Float32Array(posAttr.count);
  const oldAO = aoAttr ? (aoAttr.array as Float32Array) : new Float32Array(posAttr.count).fill(1);
  const oldColor = colorAttr
    ? (colorAttr.array as Float32Array)
    : new Float32Array(posAttr.count * 3).fill(1);
  const oldIndices = indexAttr.array;

  const newPositions: number[] = Array.from(oldPos);
  const newMasks: number[] = Array.from(oldMask);
  const newAOs: number[] = Array.from(oldAO);
  const newColors: number[] = Array.from(oldColor);
  const newIndices: number[] = [];
  const midpointCache = new Map<string, number>();

  function getMidpoint(a: number, b: number): number {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    const existing = midpointCache.get(key);
    if (existing !== undefined) return existing;

    const idx = newPositions.length / 3;
    const a3 = a * 3;
    const b3 = b * 3;
    newPositions.push(
      (oldPos[a3] + oldPos[b3]) * 0.5,
      (oldPos[a3 + 1] + oldPos[b3 + 1]) * 0.5,
      (oldPos[a3 + 2] + oldPos[b3 + 2]) * 0.5
    );
    newMasks.push((oldMask[a] + oldMask[b]) * 0.5);
    newAOs.push((oldAO[a] + oldAO[b]) * 0.5);
    newColors.push(
      (oldColor[a3] + oldColor[b3]) * 0.5,
      (oldColor[a3 + 1] + oldColor[b3 + 1]) * 0.5,
      (oldColor[a3 + 2] + oldColor[b3 + 2]) * 0.5
    );
    midpointCache.set(key, idx);
    return idx;
  }

  for (let i = 0; i < oldIndices.length; i += 3) {
    const a = oldIndices[i];
    const b = oldIndices[i + 1];
    const c = oldIndices[i + 2];

    const ab = getMidpoint(a, b);
    const bc = getMidpoint(b, c);
    const ca = getMidpoint(c, a);

    newIndices.push(a, ab, ca);
    newIndices.push(b, bc, ab);
    newIndices.push(c, ca, bc);
    newIndices.push(ab, bc, ca);
  }

  const nextGeo = new THREE.BufferGeometry();
  nextGeo.setAttribute('position', new THREE.Float32BufferAttribute(newPositions, 3));
  nextGeo.setAttribute('sculptMask', new THREE.Float32BufferAttribute(newMasks, 1));
  nextGeo.setAttribute('sculptAO', new THREE.Float32BufferAttribute(newAOs, 1));
  nextGeo.setAttribute('color', new THREE.Float32BufferAttribute(newColors, 3));
  nextGeo.setIndex(newIndices);
  if (geometry.userData.sdfTransform) {
    nextGeo.userData.sdfTransform = geometry.userData.sdfTransform;
  }

  const adjacency = buildVertexAdjacency(nextGeo);
  smoothEntireMesh(nextGeo, adjacency, 1, 0.2);

  return { geometry: nextGeo, adjacency };
}

export function applyAiPostStrokes(
  geometry: THREE.BufferGeometry,
  adjacency: VertexAdjacency,
  postStrokes?: AiPostStroke[]
) {
  if (!postStrokes || postStrokes.length === 0) return;

  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  const normAttr = geometry.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!posAttr || !normAttr) return;
  const posArr = posAttr.array as Float32Array;
  const normArr = normAttr.array as Float32Array;
  const tf = geometry.userData.sdfTransform as
    | { translateX: number; translateY: number; translateZ: number; scale: number }
    | undefined;

  for (const stroke of postStrokes) {
    const rawX = tf ? (stroke.pos[0] + tf.translateX) * tf.scale : stroke.pos[0];
    const rawY = tf ? (stroke.pos[1] + tf.translateY) * tf.scale : stroke.pos[1];
    const rawZ = tf ? (stroke.pos[2] + tf.translateZ) * tf.scale : stroke.pos[2];
    const radius = Math.max(0.05, Math.min(0.85, tf ? stroke.radius * tf.scale : stroke.radius));

    // Snap stroke center onto the closest actual skin vertex within reach
    let bestIdx = -1;
    let bestDistSq = Math.max(0.32, radius * 2.4) ** 2;
    for (let i = 0; i < posAttr.count; i++) {
      const i3 = i * 3;
      const dx = posArr[i3] - rawX;
      const dy = posArr[i3 + 1] - rawY;
      const dz = posArr[i3 + 2] - rawZ;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }

    if (bestIdx === -1) continue;

    const b3 = bestIdx * 3;
    const pos = new THREE.Vector3(posArr[b3], posArr[b3 + 1], posArr[b3 + 2]);
    const aiNorm = new THREE.Vector3(stroke.normal[0], stroke.normal[1], stroke.normal[2]);
    const surfNorm = new THREE.Vector3(normArr[b3], normArr[b3 + 1], normArr[b3 + 2]);
    const norm = (aiNorm.lengthSq() > 0.05 ? aiNorm.normalize().lerp(surfNorm, 0.55) : surfNorm).normalize();
    if (norm.lengthSq() < 0.01) norm.set(0, 0, 1);

    applySculptStroke(geometry, adjacency, pos, norm, {
      brush: stroke.brush,
      radius,
      strength: Math.max(0.05, Math.min(1.0, stroke.strength)),
      falloff: stroke.brush === 'crease' || stroke.brush === 'carve' ? 'sharp' : 'smooth',
      symmetryX: Boolean(stroke.mirrorX),
      invert: false,
    });
  }
}
