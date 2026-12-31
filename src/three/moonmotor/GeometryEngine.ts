/**
 * Moonbloc 3D Engine — Geometry Engine
 * Parametric organic modeling: Bézier/Catmull-Rom curves, multi-ring lofting,
 * sculpted revolution, beveled extrusions, Smooth-Minimum SDF + Surface Nets
 * isosurface extraction (seamless anatomy), Taubin volume-preserving smoothing,
 * cloth shell solidification, tapered hair ribbons/coils, spatial deformations,
 * geometry merging, planar slicing, vertex welding, and topology checks.
 */

import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface LoftRing {
  center: THREE.Vector3;
  rx: number;
  rz: number;
  tiltX?: number;
  tiltZ?: number;
  twist?: number;
  squareness?: number;
  modulate?: (angle: number, point: THREE.Vector3) => void;
}

export interface LoftOptions {
  radialSegments?: number;
  capStart?: boolean;
  capEnd?: boolean;
  uvScaleV?: number;
}

export interface DeformOptions {
  bend?: number;
  twist?: number;
  taper?: number;
  bulge?: number;
  noiseAmount?: number;
  noiseFreq?: number;
  seed?: number;
}

export interface TopologyStats {
  vertices: number;
  triangles: number;
  degenerateTriangles: number;
  zeroLengthNormals: number;
  nonUnitNormals: number;
  invertedNormals: number;
  microTriangles: number;
  boundingBox: THREE.Box3;
}

export interface MeshTopologyDiagnostic extends TopologyStats {
  meshName: string;
  degenerateIndices: number[];
  degeneratePositions: Array<[number, number, number]>;
  badNormalIndices: number[];
  badNormalPositions: Array<[number, number, number]>;
  probableOrigin: string;
}

export interface SDFExtractOptions {
  min: [number, number, number];
  max: [number, number, number];
  resolution: [number, number, number];
  /** Optional symmetry along X=0 to cut SDF evaluations in half */
  mirrorX?: boolean;
  /** Number of Taubin smoothing iterations (preserves volume, removes grid stepping) */
  smoothIterations?: number;
  uvMode?: 'spherical' | 'cylindrical' | 'triplanar';
}

/* ---------------- SDF Primitives & Smooth Boolean Operators ---------------- */

export function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / Math.max(1e-6, k);
  return Math.min(a, b) - h * h * k * 0.25;
}

export function smax(a: number, b: number, k: number): number {
  return -smin(-a, -b, k);
}

export function sdEllipsoid(
  px: number, py: number, pz: number,
  cx: number, cy: number, cz: number,
  rx: number, ry: number, rz: number
): number {
  const x = (px - cx) / rx;
  const y = (py - cy) / ry;
  const z = (pz - cz) / rz;
  const k0 = Math.sqrt(x * x + y * y + z * z);
  if (k0 < 1e-6) return -Math.min(rx, ry, rz);
  const x2 = x / rx;
  const y2 = y / ry;
  const z2 = z / rz;
  const k1 = Math.sqrt(x2 * x2 + y2 * y2 + z2 * z2);
  return (k0 * (k0 - 1)) / Math.max(1e-6, k1);
}

export function sdRoundCone(
  px: number, py: number, pz: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  r1: number, r2: number
): number {
  const bax = bx - ax;
  const bay = by - ay;
  const baz = bz - az;
  const l2 = bax * bax + bay * bay + baz * baz;
  if (l2 < 1e-10) {
    return Math.hypot(px - ax, py - ay, pz - az) - Math.max(r1, r2);
  }
  const pax = px - ax;
  const pay = py - ay;
  const paz = pz - az;
  const t = Math.max(0, Math.min(1, (pax * bax + pay * bay + paz * baz) / l2));
  const dx = pax - bax * t;
  const dy = pay - bay * t;
  const dz = paz - baz * t;
  const r = r1 + (r2 - r1) * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
}

export function sdCapsule(
  px: number, py: number, pz: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  r: number
): number {
  return sdRoundCone(px, py, pz, ax, ay, az, bx, by, bz, r, r);
}

export function sdRoundBox(
  px: number, py: number, pz: number,
  cx: number, cy: number, cz: number,
  bx: number, by: number, bz: number,
  r: number
): number {
  const qx = Math.abs(px - cx) - bx;
  const qy = Math.abs(py - cy) - by;
  const qz = Math.abs(pz - cz) - bz;
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  const oz = Math.max(qz, 0);
  return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, Math.max(qy, qz)), 0) - r;
}

/* ---------------- Surface Nets SDF Isosurface Extractor ---------------- */

const CUBE_CORNERS: ReadonlyArray<[number, number, number]> = [
  [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
  [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
];

const CUBE_EDGES: ReadonlyArray<[number, number]> = [
  [0, 1], [2, 3], [4, 5], [6, 7],
  [0, 2], [1, 3], [4, 6], [5, 7],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

/**
 * Extracts a clean, watertight, outward-winding smooth BufferGeometry from an SDF function
 * using Naive Surface Nets + Taubin volume-preserving relaxation.
 */
export function extractSurfaceNetsSDF(
  sdf: (x: number, y: number, z: number) => number,
  options: SDFExtractOptions
): THREE.BufferGeometry {
  const [nx, ny, nz] = options.resolution;
  const [minX, minY, minZ] = options.min;
  const [maxX, maxY, maxZ] = options.max;
  const dx = (maxX - minX) / (nx - 1);
  const dy = (maxY - minY) / (ny - 1);
  const dz = (maxZ - minZ) / (nz - 1);

  const field = new Float32Array(nx * ny * nz);
  const fIdx = (x: number, y: number, z: number) => x + nx * (y + ny * z);

  for (let z = 0; z < nz; z++) {
    const wz = minZ + z * dz;
    for (let y = 0; y < ny; y++) {
      const wy = minY + y * dy;
      for (let x = 0; x < nx; x++) {
        const wx = minX + x * dx;
        field[fIdx(x, y, z)] = sdf(options.mirrorX ? Math.abs(wx) : wx, wy, wz);
      }
    }
  }

  // Vertex index per active cell
  const cellVerts = new Int32Array((nx - 1) * (ny - 1) * (nz - 1));
  cellVerts.fill(-1);
  const cIdx = (x: number, y: number, z: number) => x + (nx - 1) * (y + (ny - 1) * z);

  const positions: number[] = [];
  const cornerVals = new Float32Array(8);

  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const [cx, cy, cz] = CUBE_CORNERS[c];
          const val = field[fIdx(x + cx, y + cy, z + cz)];
          cornerVals[c] = val;
          if (val < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;

        let sx = 0;
        let sy = 0;
        let sz = 0;
        let edgeCount = 0;
        for (let e = 0; e < 12; e++) {
          const [a, b] = CUBE_EDGES[e];
          const va = cornerVals[a];
          const vb = cornerVals[b];
          if ((va < 0) === (vb < 0)) continue;
          const denom = va - vb;
          const t = Math.abs(denom) > 1e-8 ? va / denom : 0.5;
          const [ax, ay, az] = CUBE_CORNERS[a];
          const [bx, by, bz] = CUBE_CORNERS[b];
          sx += ax + (bx - ax) * t;
          sy += ay + (by - ay) * t;
          sz += az + (bz - az) * t;
          edgeCount++;
        }

        if (edgeCount === 0) continue;
        const vIndex = positions.length / 3;
        cellVerts[cIdx(x, y, z)] = vIndex;
        positions.push(
          minX + (x + sx / edgeCount) * dx,
          minY + (y + sy / edgeCount) * dy,
          minZ + (z + sz / edgeCount) * dz
        );
      }
    }
  }

  const indices: number[] = [];

  // Emit quads for sign-changing interior edges
  // X-aligned edges (from (x,y,z) to (x+1,y,z))
  for (let z = 1; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        const v0 = field[fIdx(x, y, z)] < 0;
        const v1 = field[fIdx(x + 1, y, z)] < 0;
        if (v0 === v1) continue;
        const c00 = cellVerts[cIdx(x, y - 1, z - 1)];
        const c10 = cellVerts[cIdx(x, y, z - 1)];
        const c11 = cellVerts[cIdx(x, y, z)];
        const c01 = cellVerts[cIdx(x, y - 1, z)];
        if (c00 < 0 || c10 < 0 || c11 < 0 || c01 < 0) continue;
        if (v0) {
          indices.push(c00, c10, c11, c00, c11, c01);
        } else {
          indices.push(c00, c11, c10, c00, c01, c11);
        }
      }
    }
  }

  // Y-aligned edges
  for (let z = 1; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const v0 = field[fIdx(x, y, z)] < 0;
        const v1 = field[fIdx(x, y + 1, z)] < 0;
        if (v0 === v1) continue;
        const c00 = cellVerts[cIdx(x - 1, y, z - 1)];
        const c10 = cellVerts[cIdx(x - 1, y, z)];
        const c11 = cellVerts[cIdx(x, y, z)];
        const c01 = cellVerts[cIdx(x, y, z - 1)];
        if (c00 < 0 || c10 < 0 || c11 < 0 || c01 < 0) continue;
        if (v0) {
          indices.push(c00, c10, c11, c00, c11, c01);
        } else {
          indices.push(c00, c11, c10, c00, c01, c11);
        }
      }
    }
  }

  // Z-aligned edges
  for (let z = 0; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const v0 = field[fIdx(x, y, z)] < 0;
        const v1 = field[fIdx(x, y, z + 1)] < 0;
        if (v0 === v1) continue;
        const c00 = cellVerts[cIdx(x - 1, y - 1, z)];
        const c10 = cellVerts[cIdx(x, y - 1, z)];
        const c11 = cellVerts[cIdx(x, y, z)];
        const c01 = cellVerts[cIdx(x - 1, y, z)];
        if (c00 < 0 || c10 < 0 || c11 < 0 || c01 < 0) continue;
        if (v0) {
          indices.push(c00, c10, c11, c00, c11, c01);
        } else {
          indices.push(c00, c11, c10, c00, c01, c11);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);

  // Verify triangle winding agrees with SDF outward normals BEFORE Taubin smoothing
  const idx = geo.index!;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const bc = new THREE.Vector3();
  const fn = new THREE.Vector3();
  const sn = new THREE.Vector3();

  const evalFn = (x: number, y: number, z: number) => sdf(options.mirrorX ? Math.abs(x) : x, y, z);
  const eps = Math.min(dx, dy, dz) * 0.45;
  const posAttr = geo.attributes.position as THREE.BufferAttribute;

  // Measure SDF outward direction at vertices and flip index winding globally if needed
  let flipScore = 0;
  const sampleCount = Math.min(400, Math.floor(idx.count / 3));
  for (let t = 0; t < sampleCount; t++) {
    const i0 = idx.getX(t * 3);
    const i1 = idx.getX(t * 3 + 1);
    const i2 = idx.getX(t * 3 + 2);
    a.fromBufferAttribute(posAttr, i0);
    b.fromBufferAttribute(posAttr, i1);
    c.fromBufferAttribute(posAttr, i2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    fn.crossVectors(ab, ac);
    const gx = evalFn(a.x + eps, a.y, a.z) - evalFn(a.x - eps, a.y, a.z);
    const gy = evalFn(a.x, a.y + eps, a.z) - evalFn(a.x, a.y - eps, a.z);
    const gz = evalFn(a.x, a.y, a.z + eps) - evalFn(a.x, a.y, a.z - eps);
    sn.set(gx, gy, gz);
    flipScore += fn.dot(sn);
  }
  if (flipScore < 0) {
    const arr = idx.array as Uint16Array | Uint32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    idx.needsUpdate = true;
  }

  // Taubin smoothing removes Surface Nets cell facets while preserving sculpted volume!
  const iters = options.smoothIterations ?? 5;
  if (iters > 0 && positions.length > 0 && indices.length > 0) {
    taubinSmooth(geo, iters, 0.5, -0.53);
  }

  // Filter out any near-zero/sliver quad-diagonal triangles caused by tight SDF creases after smoothing,
  // and ensure every surviving triangle's winding agrees with the outward SDF gradient.
  const cleanedIndices: number[] = [];
  for (let t = 0; t < Math.floor(idx.count / 3); t++) {
    const i0 = idx.getX(t * 3);
    const i1 = idx.getX(t * 3 + 1);
    const i2 = idx.getX(t * 3 + 2);
    if (i0 === i1 || i1 === i2 || i0 === i2) continue;
    a.fromBufferAttribute(posAttr, i0);
    b.fromBufferAttribute(posAttr, i1);
    c.fromBufferAttribute(posAttr, i2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    bc.subVectors(c, b);
    fn.crossVectors(ab, ac);
    const lsq = fn.lengthSq();
    const maxE2 = Math.max(ab.lengthSq(), ac.lengthSq(), bc.lengthSq());
    if (lsq >= 1e-16 && maxE2 > 1e-14 && Math.sqrt(lsq) / maxE2 >= 0.01) {
      fn.normalize();
      const cx = (a.x + b.x + c.x) / 3;
      const cy = (a.y + b.y + c.y) / 3;
      const cz = (a.z + b.z + c.z) / 3;
      sn.set(
        evalFn(cx + eps, cy, cz) - evalFn(cx - eps, cy, cz),
        evalFn(cx, cy + eps, cz) - evalFn(cx, cy - eps, cz),
        evalFn(cx, cy, cz + eps) - evalFn(cx, cy, cz - eps)
      );
      if (sn.lengthSq() > 1e-10 && fn.dot(sn.normalize()) < -0.55) {
        cleanedIndices.push(i0, i2, i1);
      } else {
        cleanedIndices.push(i0, i1, i2);
      }
    }
  }
  if (cleanedIndices.length !== idx.count) {
    geo.setIndex(cleanedIndices);
  } else {
    geo.setIndex(cleanedIndices);
  }

  // Blend analytical SDF gradient normals with post-Taubin smooth geometric normals,
  // ensuring every vertex normal remains unit-length and coherent with adjacent triangle faces.
  geo.computeVertexNormals();
  const geoNormAttr = geo.attributes.normal as THREE.BufferAttribute;
  const normals = new Float32Array(posAttr.count * 3);
  const gNorm = new THREE.Vector3();
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    const pz = posAttr.getZ(i);
    const gx = evalFn(px + eps, py, pz) - evalFn(px - eps, py, pz);
    const gy = evalFn(px, py + eps, pz) - evalFn(px, py - eps, pz);
    const gz = evalFn(px, py, pz + eps) - evalFn(px, py, pz - eps);
    sn.set(gx, gy, gz);
    const sLenSq = sn.lengthSq();
    gNorm.fromBufferAttribute(geoNormAttr, i);
    const gLenSq = gNorm.lengthSq();
    if (gLenSq > 1e-8) gNorm.normalize();
    if (sLenSq > 1e-10) {
      sn.normalize();
      if (gLenSq > 1e-8) {
        const align = sn.dot(gNorm);
        if (align < 0.35) {
          // Tight anatomical creases or thin clothing walls follow smoothed surface orientation safely
          sn.copy(gNorm);
        } else {
          sn.lerp(gNorm, align < 0.75 ? 0.55 : 0.35).normalize();
        }
      }
    } else if (gLenSq > 1e-8) {
      sn.copy(gNorm);
    } else {
      sn.set(0, 1, 0);
    }
    normals[i * 3] = sn.x;
    normals[i * 3 + 1] = sn.y;
    normals[i * 3 + 2] = sn.z;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));

  // Generate clean continuous UVs so skin/fabric normal & roughness maps render crisp
  assignProjectedUVs(geo, options.uvMode ?? 'cylindrical');
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/** Volume-preserving Taubin smoothing (shrinkage-free organic polish) */
export function taubinSmooth(
  geometry: THREE.BufferGeometry,
  iterations = 4,
  lambda = 0.5,
  mu = -0.53
): void {
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const idx = geometry.index;
  if (!idx || pos.count === 0) return;

  const count = pos.count;
  const sums = new Float32Array(count * 3);
  const counts = new Uint16Array(count);

  const stepPass = (factor: number) => {
    sums.fill(0);
    counts.fill(0);
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i);
      const b = idx.getX(i + 1);
      const c = idx.getX(i + 2);
      const add = (p: number, q: number) => {
        sums[p * 3] += pos.getX(q);
        sums[p * 3 + 1] += pos.getY(q);
        sums[p * 3 + 2] += pos.getZ(q);
        counts[p]++;
      };
      add(a, b); add(b, a);
      add(b, c); add(c, b);
      add(c, a); add(a, c);
    }
    for (let i = 0; i < count; i++) {
      const n = counts[i];
      if (n === 0) continue;
      const ox = pos.getX(i);
      const oy = pos.getY(i);
      const oz = pos.getZ(i);
      pos.setXYZ(
        i,
        ox + (sums[i * 3] / n - ox) * factor,
        oy + (sums[i * 3 + 1] / n - oy) * factor,
        oz + (sums[i * 3 + 2] / n - oz) * factor
      );
    }
  };

  for (let it = 0; it < iterations; it++) {
    stepPass(lambda);
    stepPass(mu);
  }
  pos.needsUpdate = true;
}

/** Assigns clean continuous cylindrical/spherical/box-projected UVs for artifact-free PBR maps */
export function assignProjectedUVs(
  geometry: THREE.BufferGeometry,
  mode: 'spherical' | 'cylindrical' | 'triplanar' = 'cylindrical'
): void {
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const norm = geometry.attributes.normal as THREE.BufferAttribute | undefined;
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox!;
  const cx = (bb.min.x + bb.max.x) * 0.5;
  const cy = (bb.min.y + bb.max.y) * 0.5;
  const cz = (bb.min.z + bb.max.z) * 0.5;
  const h = Math.max(1e-4, bb.max.y - bb.min.y);

  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (mode === 'triplanar' && norm) {
      // Soft normalized scale so fabric weave stays physical (~0.55m tile) instead of loud zoomed stripes
      const scale = 1.65;
      const ax = Math.abs(norm.getX(i));
      const ay = Math.abs(norm.getY(i));
      const az = Math.abs(norm.getZ(i));
      if (ax >= ay && ax >= az) {
        uvs[i * 2] = z * scale;
        uvs[i * 2 + 1] = y * scale;
      } else if (ay >= ax && ay >= az) {
        uvs[i * 2] = x * scale;
        uvs[i * 2 + 1] = z * scale;
      } else {
        uvs[i * 2] = x * scale;
        uvs[i * 2 + 1] = y * scale;
      }
    } else if (mode === 'spherical') {
      const dx = x - cx;
      const dy = y - cy;
      const dz = z - cz;
      const r = Math.hypot(dx, dy, dz) || 1;
      uvs[i * 2] = Math.atan2(dx, dz) / (Math.PI * 2) + 0.5;
      uvs[i * 2 + 1] = Math.acos(THREE.MathUtils.clamp(dy / r, -1, 1)) / Math.PI;
    } else {
      // Seamless cylindrical angular wrap around torso/garments (eliminates hard 45° triplanar seams!)
      const dx = x - cx;
      const dz = z - cz;
      uvs[i * 2] = Math.atan2(dx, dz) / (Math.PI * 2) + 0.5;
      uvs[i * 2 + 1] = ((y - bb.min.y) / h) * 1.65;
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/**
 * Solidifies an open garment loft geometry into a real double-sided thick shell
 * with closed beveled rims at top and bottom (collar, cuffs, waist, hems).
 */
export function solidifyOpenShell(
  outerGeo: THREE.BufferGeometry,
  thickness: number
): THREE.BufferGeometry {
  if (!outerGeo.attributes.normal) outerGeo.computeVertexNormals();
  const outer = outerGeo.clone();
  const inner = outerGeo.clone();

  const iPos = inner.attributes.position as THREE.BufferAttribute;
  const iNorm = inner.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < iPos.count; i++) {
    iPos.setXYZ(
      i,
      iPos.getX(i) - iNorm.getX(i) * thickness,
      iPos.getY(i) - iNorm.getY(i) * thickness,
      iPos.getZ(i) - iNorm.getZ(i) * thickness
    );
  }
  iPos.needsUpdate = true;

  // Invert inner winding so normals point inward inside the garment
  if (inner.index) {
    const arr = inner.index.array as Uint16Array | Uint32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    inner.index.needsUpdate = true;
  }
  inner.computeVertexNormals();

  // Stitch outer/inner boundary edges (simple rim cap by finding boundary edges)
  const rim = buildShellRim(outerGeo, inner);
  const parts = rim ? [outer, inner, rim] : [outer, inner];
  const merged = mergeNormalizedGeometries(parts);
  outer.dispose();
  inner.dispose();
  rim?.dispose();
  return merged;
}

function buildShellRim(outer: THREE.BufferGeometry, inner: THREE.BufferGeometry): THREE.BufferGeometry | null {
  const idx = outer.index;
  if (!idx) return null;
  const oPos = outer.attributes.position as THREE.BufferAttribute;
  const iPos = inner.attributes.position as THREE.BufferAttribute;

  // Quantize vertex positions so UV seam duplicates share a single topological key
  const vKey = (i: number) =>
    `${Math.round(oPos.getX(i) * 2000)}_${Math.round(oPos.getY(i) * 2000)}_${Math.round(oPos.getZ(i) * 2000)}`;

  const edgeMap = new Map<string, { a: number; b: number; count: number }>();
  const record = (a: number, b: number) => {
    const ka = vKey(a);
    const kb = vKey(b);
    if (ka === kb) return;
    const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
    const existing = edgeMap.get(k);
    if (existing) existing.count++;
    else edgeMap.set(k, { a, b, count: 1 });
  };
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i);
    const b = idx.getX(i + 1);
    const c = idx.getX(i + 2);
    record(a, b);
    record(b, c);
    record(c, a);
  }

  const pos: number[] = [];
  const uvs: number[] = [];
  for (const e of edgeMap.values()) {
    if (e.count !== 1) continue;
    const ax = oPos.getX(e.a), ay = oPos.getY(e.a), az = oPos.getZ(e.a);
    const bx = oPos.getX(e.b), by = oPos.getY(e.b), bz = oPos.getZ(e.b);
    const iax = iPos.getX(e.a), iay = iPos.getY(e.a), iaz = iPos.getZ(e.a);
    const ibx = iPos.getX(e.b), iby = iPos.getY(e.b), ibz = iPos.getZ(e.b);
    // Emit outward-facing bevel strip between outer edge [a->b] and inner edge [ia->ib]
    pos.push(
      ax, ay, az, ibx, iby, ibz, bx, by, bz,
      ax, ay, az, iax, iay, iaz, ibx, iby, ibz
    );
    uvs.push(0, 0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1);
  }
  if (pos.length === 0) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

export interface HairRibbonOptions {
  /** Width factor right at root attachment (default 0.78) */
  rootTaper?: number;
  /** Cross-sectional arch depth for soft fiber-clump shading (default 1.0) */
  archBias?: number;
  /** Optional outward scalp hint normal so ribbons orient flat against the skull */
  upHint?: THREE.Vector3;
  /** Subtle longitudinal micro-groove depth mimicking individual hair fibers (default 0.22) */
  subGroove?: number;
  /** Optional subtle edge curl bias */
  tipCurl?: number;
}

/**
 * Twist-free Parallel-Transport (Bishop) frame along a 3D curve.
 * Eliminates Frenet 180° flips at S-wave inflection points, preventing pinched ribbons & zigzags!
 */
export function computeParallelTransportFrames(
  curve: THREE.Curve<THREE.Vector3>,
  segments: number,
  initialUp?: THREE.Vector3
): { tangents: THREE.Vector3[]; normals: THREE.Vector3[]; binormals: THREE.Vector3[] } {
  const tangents: THREE.Vector3[] = [];
  const normals: THREE.Vector3[] = [];
  const binormals: THREE.Vector3[] = [];

  for (let i = 0; i <= segments; i++) {
    tangents.push(curve.getTangentAt(i / segments).normalize());
  }

  // Pick a stable initial normal orthogonal to tangents[0] and aligned with scalp outward upHint
  let n0 = new THREE.Vector3();
  if (initialUp && initialUp.lengthSq() > 1e-6) {
    // Binormal points outward (upHint projected perpendicular to tangent)
    const bHint = initialUp.clone().addScaledVector(tangents[0], -initialUp.dot(tangents[0]));
    if (bHint.lengthSq() > 1e-5) {
      bHint.normalize();
      n0.crossVectors(bHint, tangents[0]).normalize();
    }
  }
  if (n0.lengthSq() < 1e-5) {
    const ref = Math.abs(tangents[0].x) < 0.85 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    n0.crossVectors(tangents[0], ref).normalize();
  }
  const b0 = new THREE.Vector3().crossVectors(tangents[0], n0).normalize();
  normals.push(n0);
  binormals.push(b0);

  const q = new THREE.Quaternion();
  for (let i = 1; i <= segments; i++) {
    const tPrev = tangents[i - 1];
    const tCurr = tangents[i];
    const prevN = normals[i - 1].clone();
    q.setFromUnitVectors(tPrev, tCurr);
    prevN.applyQuaternion(q);
    // Re-orthonormalize strictly against tCurr
    prevN.addScaledVector(tCurr, -prevN.dot(tCurr));
    if (prevN.lengthSq() < 1e-6) prevN.copy(normals[i - 1]);
    else prevN.normalize();
    const currB = new THREE.Vector3().crossVectors(tCurr, prevN).normalize();
    normals.push(prevN);
    binormals.push(currB);
  }

  return { tangents, normals, binormals };
}

/** Ensures no degenerate zero-length or non-unit vertex normals remain on sculpted surfaces */
export function sanitizeGeometryNormals(geo: THREE.BufferGeometry, fallbackDir = new THREE.Vector3(0, 1, 0)): void {
  geo.computeVertexNormals();
  const n = geo.attributes.normal as THREE.BufferAttribute | undefined;
  if (!n) return;
  const fb = fallbackDir.clone();
  if (fb.lengthSq() < 1e-6) fb.set(0, 1, 0);
  else fb.normalize();
  for (let i = 0; i < n.count; i++) {
    const x = n.getX(i);
    const y = n.getY(i);
    const z = n.getZ(i);
    const lenSq = x * x + y * y + z * z;
    if (lenSq < 1e-8 || !Number.isFinite(lenSq)) {
      n.setXYZ(i, fb.x, fb.y, fb.z);
    } else {
      const inv = 1 / Math.sqrt(lenSq);
      n.setXYZ(i, x * inv, y * inv, z * inv);
    }
  }
  n.needsUpdate = true;
}

/**
 * Creates a fine, silky, twist-free hair strand clump ribbon along a 3D spline.
 * Uses a parallel-transport frame (zero Frenet flips), smoothly beveled dual-groove
 * cross-section (eliminating hard plate creases & flipped normals), gentle root taper,
 * and gracefully feathered tip taper.
 */
export function createHairRibbonGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  segments: number,
  widthBase: number,
  thicknessBase: number,
  twistTurns = 0.18,
  taperTip = 0.08,
  options: HairRibbonOptions = {}
): THREE.BufferGeometry {
  const safeSegs = Math.max(4, Math.round(segments));
  const frames = computeParallelTransportFrames(curve, safeSegs, options.upHint);
  const rootTaper = options.rootTaper ?? 0.78;
  const archBias = options.archBias ?? 1.0;
  const groove = THREE.MathUtils.clamp(options.subGroove ?? 0.22, 0, 0.4);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Smoothly rounded 11-point dual-ridge fiber bundle (gentle shoulder transitions, zero hairpin creases!)
  const profile: Array<[number, number, number]> = [
    [-0.98, 0.02 * archBias, 0.0],
    [-0.76, 0.58 * archBias, 0.11],
    [-0.38, (0.88 + groove * 0.2) * archBias, 0.22],
    [0.0, (0.76 - groove * 0.28) * archBias, 0.34],
    [0.38, (0.88 + groove * 0.2) * archBias, 0.46],
    [0.76, 0.58 * archBias, 0.57],
    [0.98, 0.02 * archBias, 0.68],
    [0.64, -0.4 * archBias, 0.77],
    [0.0, -0.52 * archBias, 0.85],
    [-0.64, -0.4 * archBias, 0.93],
    [-0.98, 0.02 * archBias, 1.0],
  ];
  const cols = profile.length;
  const p = new THREE.Vector3();
  const v = new THREE.Vector3();
  // Non-zero floor avoids microscopic needle slivers on feathered tips
  const safeMinW = Math.max(0.0006, widthBase * 0.14);
  const safeMinT = Math.max(0.00045, thicknessBase * 0.18);

  for (let i = 0; i <= safeSegs; i++) {
    const t = i / safeSegs;
    curve.getPointAt(t, p);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    const rootEase = t < 0.14 ? THREE.MathUtils.lerp(rootTaper, 1.0, Math.sin((t / 0.14) * Math.PI * 0.5)) : 1.0;
    const tipCurve = Math.pow(t, 1.45);
    const midSwell = 1.0 + Math.sin(t * Math.PI) * 0.12;
    const width = Math.max(
      safeMinW,
      widthBase * rootEase * midSwell * THREE.MathUtils.lerp(1.0, Math.max(0.16, taperTip), tipCurve)
    );
    const thick = Math.max(
      safeMinT,
      thicknessBase * rootEase * THREE.MathUtils.lerp(1.0, Math.max(0.22, taperTip * 0.9), Math.pow(t, 1.25))
    );
    const twist = twistTurns * Math.PI * 2 * Math.pow(t, 1.15);
    const ct = Math.cos(twist);
    const st = Math.sin(twist);

    for (let j = 0; j < cols; j++) {
      const [px, py, u] = profile[j];
      const lx = px * width;
      const ly = py * thick;
      const rx = lx * ct - ly * st;
      const ry = lx * st + ly * ct;
      v.copy(p).addScaledVector(N, rx).addScaledVector(B, ry);
      positions.push(v.x, v.y, v.z);
      uvs.push(u, t);
    }
  }

  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const e3 = new THREE.Vector3();
  const cr = new THREE.Vector3();
  const pushTri = (i0: number, i1: number, i2: number) => {
    va.set(positions[i0 * 3], positions[i0 * 3 + 1], positions[i0 * 3 + 2]);
    vb.set(positions[i1 * 3], positions[i1 * 3 + 1], positions[i1 * 3 + 2]);
    vc.set(positions[i2 * 3], positions[i2 * 3 + 1], positions[i2 * 3 + 2]);
    e1.subVectors(vb, va);
    e2.subVectors(vc, va);
    e3.subVectors(vc, vb);
    cr.crossVectors(e1, e2);
    const lsq = cr.lengthSq();
    const maxE2 = Math.max(e1.lengthSq(), e2.lengthSq(), e3.lengthSq());
    if (lsq >= 1e-16 && maxE2 > 1e-16 && Math.sqrt(lsq) / maxE2 >= 0.012) {
      indices.push(i0, i1, i2);
    }
  };

  for (let i = 0; i < safeSegs; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      pushTri(a, b, d);
      pushTri(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  sanitizeGeometryNormals(geo, options.upHint);
  smoothCylindricalSeamNormals(geo, safeSegs + 1, cols);
  return geo;
}

/**
 * True 3-strand interlaced braid geometry woven along a parent spine curve!
 * Three distinct rounded fiber sub-strands weave in a classic braided figure-8 locus.
 */
export function createBraidedStrandGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  segments: number,
  totalRadius: number,
  braidCycles = 8,
  radialSegments = 5,
  upHint?: THREE.Vector3
): THREE.BufferGeometry {
  const safeSegs = Math.max(12, Math.round(segments));
  const safeRad = Math.max(4, Math.round(radialSegments));
  const frames = computeParallelTransportFrames(curve, safeSegs, upHint);
  const subParts: THREE.BufferGeometry[] = [];
  const p = new THREE.Vector3();

  for (let s = 0; s < 3; s++) {
    const phase = (s * Math.PI * 2) / 3;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= safeSegs; i++) {
      const t = i / safeSegs;
      curve.getPointAt(t, p);
      // Taper gently toward tail tie-off
      const env = THREE.MathUtils.lerp(1.04, 0.72, Math.pow(t, 1.3));
      const ang = t * braidCycles * Math.PI * 2 + phase;
      // Classic 3-strand figure-8 braid cross-section locus
      const offN = Math.sin(ang) * totalRadius * 0.62 * env;
      const offB = Math.sin(ang * 2) * totalRadius * 0.34 * env;
      pts.push(
        p.clone()
          .addScaledVector(frames.normals[i], offN)
          .addScaledVector(frames.binormals[i], offB)
      );
    }
    const subCurve = new THREE.CatmullRomCurve3(pts);
    const subGeo = createVariableTube(
      subCurve,
      safeSegs,
      safeRad,
      (t) => Math.max(0.0005, totalRadius * 0.48 * THREE.MathUtils.lerp(1.04, 0.62, Math.pow(t, 1.35))),
      true
    );
    sanitizeGeometryNormals(subGeo, upHint);
    subParts.push(subGeo);
  }

  const merged = mergeNormalizedGeometries(subParts);
  subParts.forEach((g) => g.dispose());
  sanitizeGeometryNormals(merged, upHint);
  return merged;
}

/**
 * Organic variable-diameter dreadlock geometry with non-uniform natural swelling,
 * gentle helical fiber ribs, and softly rounded blunted tip (zero uniform sine sausage!).
 */
export function createDreadlockGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  segments: number,
  baseRadius: number,
  radialSegments = 6,
  seed = 1,
  upHint?: THREE.Vector3
): THREE.BufferGeometry {
  const safeSegs = Math.max(10, Math.round(segments));
  const safeRad = Math.max(5, Math.round(radialSegments));
  const frames = computeParallelTransportFrames(curve, safeSegs, upHint);
  const cols = safeRad + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= safeSegs; i++) {
    const t = i / safeSegs;
    curve.getPointAt(t, p);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    // Organic multi-frequency pinching/bulging unique per lock (deterministic seed)
    const n1 = Math.sin(t * 11.3 + seed * 3.17) * 0.14;
    const n2 = Math.cos(t * 23.7 + seed * 7.43) * 0.08;
    const n3 = Math.sin(t * 4.9 + seed * 1.91) * 0.1;
    const rootPinch = t < 0.08 ? THREE.MathUtils.lerp(0.72, 1.0, t / 0.08) : 1.0;
    const tipRound = t > 0.88 ? Math.max(0.36, Math.cos(((t - 0.88) / 0.12) * Math.PI * 0.45)) : 1.0;
    const rMain = Math.max(0.0011, baseRadius * rootPinch * tipRound * (1.0 + n1 + n2 + n3));

    for (let j = 0; j <= safeRad; j++) {
      const u = j / safeRad;
      const theta = u * Math.PI * 2;
      // Subtle twisted fiber ribbing along the dreadlock surface
      const rib = 1.0 + Math.sin(theta * 3 + t * 28 + seed * 2.1) * 0.08;
      const r = rMain * rib;
      v.copy(p).addScaledVector(N, r * Math.cos(theta)).addScaledVector(B, r * Math.sin(theta));
      positions.push(v.x, v.y, v.z);
      uvs.push(u, t);
    }
  }

  for (let i = 0; i < safeSegs; i++) {
    for (let j = 0; j < safeRad; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const endCenter = positions.length / 3;
  const pe = curve.getPointAt(1);
  const rowStart = safeSegs * cols;
  positions.push(pe.x, pe.y, pe.z);
  uvs.push(0.5, 1);
  for (let j = 0; j < safeRad; j++) indices.push(endCenter, rowStart + j + 1, rowStart + j);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  sanitizeGeometryNormals(geo, upHint);
  return geo;
}

/**
 * Fine multi-filament micro-coil cluster oriented along local +Y for organic afro InstancedMesh.
 * Uses 4 organic coiled filaments with 5-sided smooth cross-sections & soft rounded tips.
 */
export function createMicroCoilClusterGeometry(
  height: number,
  clusterRadius: number,
  fiberRadius: number,
  turns = 1.85,
  seed = 1
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const filaments = 4;
  for (let f = 0; f < filaments; f++) {
    const fPhase = (f * Math.PI * 2) / filaments + seed * 1.37;
    const fTurns = turns * (0.82 + ((f + seed) % 3) * 0.16);
    const fSpread = clusterRadius * (0.42 + (f % 2) * 0.34);
    const fHeight = height * (0.7 + (f === 1 ? 0.28 : f === 3 ? 0.16 : 0.08));
    const pts: THREE.Vector3[] = [];
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const ang = fPhase + t * fTurns * Math.PI * 2 + Math.sin(t * 7.2 + seed + f) * 0.32;
      const puff = 0.3 + Math.sin(t * Math.PI * 0.92) * 0.72;
      const r = fSpread * puff * (1.0 + Math.cos(t * 9.4 + f * 2.1) * 0.18);
      pts.push(
        new THREE.Vector3(
          Math.cos(ang) * r + Math.cos(fPhase) * clusterRadius * 0.24,
          t * fHeight,
          Math.sin(ang) * r + Math.sin(fPhase) * clusterRadius * 0.24
        )
      );
    }
    const g = createVariableTube(
      new THREE.CatmullRomCurve3(pts),
      11,
      5,
      (t) => Math.max(0.00025, fiberRadius * THREE.MathUtils.lerp(1.06, 0.52, Math.pow(t, 1.25))),
      true
    );
    parts.push(g);
  }
  const merged = mergeNormalizedGeometries(parts);
  parts.forEach((g) => g.dispose());
  sanitizeGeometryNormals(merged);
  return merged;
}

/** Creates a springy helical hair coil strand oriented along local +Y */
export function createHelicalCoilGeometry(
  length: number,
  coilRadius: number,
  strandRadius: number,
  turns: number,
  segments = 16
): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const ang = t * turns * Math.PI * 2;
    const taper = 1 - t * 0.42;
    pts.push(
      new THREE.Vector3(
        Math.cos(ang) * coilRadius * taper,
        t * length,
        Math.sin(ang) * coilRadius * taper
      )
    );
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = createVariableTube(
    curve,
    segments,
    5,
    (t) => Math.max(0.0006, strandRadius * THREE.MathUtils.lerp(1.05, 0.45, t)),
    false
  );
  sanitizeGeometryNormals(geo);
  return geo;
}

/* ---------------- Noise, Splines, Loft & Deform Helpers ---------------- */

export function hashNoise3D(x: number, y: number, z: number, seed = 1): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed * 53.17) * 43758.5453;
  return (n - Math.floor(n)) * 2 - 1;
}

export function smoothNoise3D(x: number, y: number, z: number, freq = 6, seed = 1): number {
  const px = x * freq;
  const py = y * freq;
  const pz = z * freq;
  return (
    Math.sin(px + seed) * Math.cos(py * 1.13 + seed * 0.7) * 0.5 +
    Math.sin(pz * 1.37 - py * 0.8 + seed * 1.3) * 0.35 +
    Math.cos(px * 2.1 + pz * 1.9 + seed) * 0.15
  );
}

export function sampleCubicBezier(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  p3: THREE.Vector3,
  segments = 24
): THREE.Vector3[] {
  return new THREE.CubicBezierCurve3(p0, p1, p2, p3).getPoints(segments);
}

export function sampleSpline(points: THREE.Vector3[], segments = 24, closed = false): THREE.Vector3[] {
  return new THREE.CatmullRomCurve3(points, closed, 'catmullrom', 0.5).getPoints(segments);
}

function spow(v: number, p: number): number {
  return Math.sign(v) * Math.pow(Math.abs(v), p);
}

export function createLoftGeometry(rings: LoftRing[], options: LoftOptions = {}): THREE.BufferGeometry {
  const radialSegments = Math.max(6, options.radialSegments ?? 24);
  const capStart = options.capStart ?? true;
  const capEnd = options.capEnd ?? true;
  const uvScaleV = options.uvScaleV ?? 1;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const ringCount = rings.length;
  if (ringCount < 2) throw new Error('createLoftGeometry requires at least 2 rings');

  const arcLengths: number[] = [0];
  let totalLen = 0;
  for (let r = 1; r < ringCount; r++) {
    totalLen += rings[r].center.distanceTo(rings[r - 1].center);
    arcLengths.push(totalLen);
  }
  if (totalLen < 1e-6) totalLen = 1;

  const cols = radialSegments + 1;
  const tmp = new THREE.Vector3();
  const euler = new THREE.Euler();

  for (let r = 0; r < ringCount; r++) {
    const ring = rings[r];
    const sq = ring.squareness ?? 2;
    const exp = 2 / Math.max(0.4, sq);
    const v = (arcLengths[r] / totalLen) * uvScaleV;
    euler.set(ring.tiltX ?? 0, ring.twist ?? 0, ring.tiltZ ?? 0, 'XYZ');

    for (let s = 0; s <= radialSegments; s++) {
      const u = s / radialSegments;
      const theta = u * Math.PI * 2;
      const lx = spow(Math.sin(theta), exp) * ring.rx;
      const lz = spow(Math.cos(theta), exp) * ring.rz;
      tmp.set(lx, 0, lz);
      if (ring.modulate) ring.modulate(theta, tmp);
      if (euler.x !== 0 || euler.y !== 0 || euler.z !== 0) tmp.applyEuler(euler);
      tmp.add(ring.center);
      positions.push(tmp.x, tmp.y, tmp.z);
      uvs.push(u, v);
    }
  }

  for (let r = 0; r < ringCount - 1; r++) {
    const rowA = r * cols;
    const rowB = (r + 1) * cols;
    for (let s = 0; s < radialSegments; s++) {
      const a = rowA + s;
      const b = rowA + s + 1;
      const c = rowB + s;
      const d = rowB + s + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  if (capStart) {
    const first = rings[0];
    const centerIdx = positions.length / 3;
    positions.push(first.center.x, first.center.y, first.center.z);
    uvs.push(0.5, 0);
    for (let s = 0; s < radialSegments; s++) indices.push(centerIdx, s + 1, s);
  }
  if (capEnd) {
    const last = rings[ringCount - 1];
    const rowStart = (ringCount - 1) * cols;
    const centerIdx = positions.length / 3;
    positions.push(last.center.x, last.center.y, last.center.z);
    uvs.push(0.5, uvScaleV);
    for (let s = 0; s < radialSegments; s++) indices.push(centerIdx, rowStart + s, rowStart + s + 1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  sanitizeGeometryNormals(geometry);
  smoothCylindricalSeamNormals(geometry, ringCount, cols);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function smoothCylindricalSeamNormals(geometry: THREE.BufferGeometry, ringCount: number, cols: number): void {
  const normal = geometry.attributes.normal as THREE.BufferAttribute;
  if (!normal) return;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (let r = 0; r < ringCount; r++) {
    const i0 = r * cols;
    const i1 = r * cols + (cols - 1);
    if (i1 >= normal.count) break;
    a.fromBufferAttribute(normal, i0);
    b.fromBufferAttribute(normal, i1);
    a.add(b);
    if (a.lengthSq() > 1e-8) a.normalize();
    else a.set(0, 1, 0);
    normal.setXYZ(i0, a.x, a.y, a.z);
    normal.setXYZ(i1, a.x, a.y, a.z);
  }
  normal.needsUpdate = true;
}

export function createVariableTube(
  curve: THREE.Curve<THREE.Vector3>,
  tubularSegments: number,
  radialSegments: number,
  radiusAt: (t: number, theta: number) => number,
  capEnds = true
): THREE.BufferGeometry {
  const frames = computeParallelTransportFrames(curve, tubularSegments);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const cols = radialSegments + 1;
  const p = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, p);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const r = Math.max(1e-4, radiusAt(t, theta));
      v.copy(p).addScaledVector(N, r * Math.cos(theta)).addScaledVector(B, r * Math.sin(theta));
      positions.push(v.x, v.y, v.z);
      uvs.push(u, t);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  if (capEnds) {
    const ps = curve.getPointAt(0);
    const tStart = frames.tangents[0];
    const startR = Math.max(1e-4, radiusAt(0, 0));
    const startCenter = positions.length / 3;
    // Slight dome bulge avoids coplanar cap sliver & guarantees non-zero cap normal
    const psDome = ps.clone().addScaledVector(tStart, -startR * 0.25);
    positions.push(psDome.x, psDome.y, psDome.z);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegments; j++) indices.push(startCenter, j + 1, j);

    const pe = curve.getPointAt(1);
    const tEnd = frames.tangents[tubularSegments];
    const endR = Math.max(1e-4, radiusAt(1, 0));
    const endCenter = positions.length / 3;
    const rowStart = tubularSegments * cols;
    const peDome = pe.clone().addScaledVector(tEnd, endR * 0.25);
    positions.push(peDome.x, peDome.y, peDome.z);
    uvs.push(0.5, 1);
    for (let j = 0; j < radialSegments; j++) indices.push(endCenter, rowStart + j, rowStart + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  sanitizeGeometryNormals(geo);
  smoothCylindricalSeamNormals(geo, tubularSegments + 1, cols);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function createSculptedLathe(
  profile: Array<[number, number]>,
  segments = 28,
  sculpt?: (vertex: THREE.Vector3, u: number, v: number) => void
): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r), y));
  const geo = new THREE.LatheGeometry(pts, segments);
  if (sculpt) {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      sculpt(v, uv.getX(i), uv.getY(i));
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
  }
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function createBeveledExtrusion(
  shape: THREE.Shape,
  depth: number,
  bevelSize = 0.015,
  bevelThickness = 0.015,
  bevelSegments = 3
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize,
    bevelThickness,
    bevelSegments,
    curveSegments: 16,
  });
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function deformGeometry(geometry: THREE.BufferGeometry, options: DeformOptions): THREE.BufferGeometry {
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox!;
  const height = Math.max(1e-5, bb.max.y - bb.min.y);
  const midY = (bb.min.y + bb.max.y) * 0.5;
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const t = THREE.MathUtils.clamp((v.y - bb.min.y) / height, 0, 1);
    if (options.taper) {
      const s = 1 + options.taper * (t - 0.5);
      v.x *= s; v.z *= s;
    }
    if (options.bulge) {
      const b = 1 + options.bulge * Math.sin(t * Math.PI);
      v.x *= b; v.z *= b;
    }
    if (options.twist) {
      const a = options.twist * (t - 0.5);
      const c = Math.cos(a), s = Math.sin(a);
      const nx = v.x * c - v.z * s;
      v.z = v.x * s + v.z * c; v.x = nx;
    }
    if (options.bend) {
      const yRel = v.y - midY;
      const a = options.bend * (yRel / height);
      const c = Math.cos(a), s = Math.sin(a);
      const nz = v.z * c - yRel * s;
      v.y = v.z * s + yRel * c + midY; v.z = nz;
    }
    if (options.noiseAmount) {
      v.x += smoothNoise3D(v.x, v.y, v.z, options.noiseFreq ?? 8, options.seed ?? 1) * options.noiseAmount;
      v.z += smoothNoise3D(v.z, v.x, v.y, options.noiseFreq ?? 8, (options.seed ?? 1) + 7) * options.noiseAmount;
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function weldVertices(geometry: THREE.BufferGeometry, tolerance = 1e-4): THREE.BufferGeometry {
  const clone = geometry.clone();
  clone.deleteAttribute('normal');
  const merged = BufferGeometryUtils.mergeVertices(clone, tolerance);
  clone.dispose();
  merged.computeVertexNormals();
  return merged;
}

export function mergeNormalizedGeometries(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const hasColor = geometries.some((g) => Boolean(g.attributes.color));
  const normalized = geometries.map((g) => {
    const c = g.index ? g.toNonIndexed() : g.clone();
    if (!c.attributes.normal) c.computeVertexNormals();
    if (!c.attributes.uv) {
      c.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(c.attributes.position.count * 2), 2));
    }
    if (hasColor && !c.attributes.color) {
      const ones = new Float32Array(c.attributes.position.count * 3);
      ones.fill(1.0);
      c.setAttribute('color', new THREE.BufferAttribute(ones, 3));
    }
    for (const key of Object.keys(c.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv' && !(hasColor && key === 'color')) {
        c.deleteAttribute(key);
      }
    }
    return c;
  });
  const merged = BufferGeometryUtils.mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  if (!merged) throw new Error('mergeNormalizedGeometries failed');
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

export function sliceGeometryByPlane(
  geometry: THREE.BufferGeometry,
  normal: THREE.Vector3,
  offset = 0
): THREE.BufferGeometry {
  const plane = new THREE.Plane(normal.clone().normalize(), -offset);
  const src = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const pos = src.attributes.position as THREE.BufferAttribute;
  const uv = src.attributes.uv as THREE.BufferAttribute | undefined;
  const outPos: number[] = [];
  const outUv: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    if (plane.distanceToPoint(a) >= -1e-5 || plane.distanceToPoint(b) >= -1e-5 || plane.distanceToPoint(c) >= -1e-5) {
      outPos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      if (uv) outUv.push(uv.getX(i), uv.getY(i), uv.getX(i + 1), uv.getY(i + 1), uv.getX(i + 2), uv.getY(i + 2));
    }
  }
  src.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  if (outUv.length > 0) out.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

export function recomputeNormalsAndTangents(geometry: THREE.BufferGeometry): void {
  geometry.computeVertexNormals();
  if (geometry.attributes.uv && geometry.index) {
    try { geometry.computeTangents(); } catch { /* ignore */ }
  }
}

function inferProbableTopologyOrigin(
  meshName: string,
  degCount: number,
  zeroN: number,
  nonUnitN: number,
  invertedN: number
): string {
  if (degCount === 0 && zeroN === 0 && nonUnitN === 0 && invertedN === 0) {
    return 'Topologie et normales conformes';
  }
  const n = meshName.toLowerCase();
  if (zeroN > 0 && n.includes('tongue')) return 'Pôle de sphère écrasé / normale singulière sur la langue';
  if (zeroN > 0) return 'Sommet coïncident ou triangle d’aire nulle lors du calcul des normales';
  if (invertedN > 0 && (n.includes('hair') || n.includes('ribbon'))) return 'Torsion excessive ou arête vive de ruban capillaire';
  if (invertedN > 0 && n.includes('teeth')) return 'Repli des anneaux d’incisives / cuspides après déformation sphérique';
  if (invertedN > 0 && (n.includes('head') || n.includes('body') || n.includes('hand') || n.includes('garment') || n.includes('collar'))) {
    return 'Divergence entre gradient SDF et normale lissée (pli serré ou paroi fine)';
  }
  if (degCount > 0 && (n.includes('lash') || n.includes('lip') || n.includes('brow') || n.includes('gum'))) {
    return 'Extrémité de tube à rayon nul ou capuchon coplanaire';
  }
  if (degCount > 0 && (n.includes('head') || n.includes('hand') || n.includes('body'))) {
    return 'Quad SurfaceNets pincé ou diagonale repliée après lissage Taubin';
  }
  if (degCount > 0 && n.includes('glasses')) return 'Prisme de monture très allongé (rapport d’aspect extrême)';
  if (degCount > 0) return 'Triangle dégénéré (indices dupliqués, aire nulle ou aiguille extrême)';
  return 'Normale non unitaire ou orientation incohérente';
}

/**
 * Full scale-invariant geometry & normal diagnostic for any mesh in Moonmotor.
 * Flags TRUE topological degeneracy (duplicate indices, NaN/Inf, near-zero area < 5e-10 m²,
 * or extreme needle slivers sinRatio < 0.008) separately from healthy sub-millimeter anatomical detail.
 */
export function analyzeGeometryTopology(
  geometry: THREE.BufferGeometry,
  meshName = 'Mesh'
): MeshTopologyDiagnostic {
  const pos = geometry.attributes.position as THREE.BufferAttribute | undefined;
  const norm = geometry.attributes.normal as THREE.BufferAttribute | undefined;
  const idx = geometry.index;
  const vertices = pos ? pos.count : 0;
  const triangles = pos ? (idx ? Math.floor(idx.count / 3) : Math.floor(vertices / 3)) : 0;

  let degenerateTriangles = 0;
  let microTriangles = 0;
  let invertedNormals = 0;
  const degenerateIndices: number[] = [];
  const degeneratePositions: Array<[number, number, number]> = [];
  const badNormalIndices: number[] = [];
  const badNormalPositions: Array<[number, number, number]> = [];

  if (pos && triangles > 0) {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const bc = new THREE.Vector3();
    const cross = new THREE.Vector3();
    const vn = new THREE.Vector3();

    for (let i = 0; i < triangles; i++) {
      const i0 = idx ? idx.getX(i * 3) : i * 3;
      const i1 = idx ? idx.getX(i * 3 + 1) : i * 3 + 1;
      const i2 = idx ? idx.getX(i * 3 + 2) : i * 3 + 2;

      a.fromBufferAttribute(pos, i0);
      b.fromBufferAttribute(pos, i1);
      c.fromBufferAttribute(pos, i2);

      const badCoord =
        !Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(a.z) ||
        !Number.isFinite(b.x) || !Number.isFinite(b.y) || !Number.isFinite(b.z) ||
        !Number.isFinite(c.x) || !Number.isFinite(c.y) || !Number.isFinite(c.z);

      let isDeg = false;
      if (i0 === i1 || i1 === i2 || i0 === i2 || badCoord) {
        isDeg = true;
      } else {
        ab.subVectors(b, a);
        ac.subVectors(c, a);
        bc.subVectors(c, b);
        cross.crossVectors(ab, ac);
        const lsq = cross.lengthSq();
        if (lsq < 1e-18) {
          isDeg = true;
        } else {
          const maxE2 = Math.max(ab.lengthSq(), ac.lengthSq(), bc.lengthSq());
          const sinRatio = Math.sqrt(lsq) / Math.max(1e-24, maxE2);
          if (sinRatio < 0.008) isDeg = true;
          if (lsq < 1e-12) microTriangles++;

          if (norm) {
            const fNorm = cross.clone().normalize();
            let dotSum = 0;
            let nCount = 0;
            for (const vi of [i0, i1, i2]) {
              vn.fromBufferAttribute(norm, vi);
              if (vn.lengthSq() > 1e-8) {
                dotSum += fNorm.dot(vn.normalize());
                nCount++;
              }
            }
            if (nCount > 0 && dotSum / nCount < -0.35) {
              invertedNormals++;
              if (badNormalIndices.length < 64) {
                badNormalIndices.push(i);
                badNormalPositions.push([
                  Number(((a.x + b.x + c.x) / 3).toFixed(4)),
                  Number(((a.y + b.y + c.y) / 3).toFixed(4)),
                  Number(((a.z + b.z + c.z) / 3).toFixed(4)),
                ]);
              }
            }
          }
        }
      }

      if (isDeg) {
        degenerateTriangles++;
        if (degenerateIndices.length < 64) {
          degenerateIndices.push(i);
          degeneratePositions.push([
            Number(((a.x + b.x + c.x) / 3).toFixed(4)),
            Number(((a.y + b.y + c.y) / 3).toFixed(4)),
            Number(((a.z + b.z + c.z) / 3).toFixed(4)),
          ]);
        }
      }
    }
  }

  let zeroLengthNormals = 0;
  let nonUnitNormals = 0;
  if (norm) {
    for (let i = 0; i < norm.count; i++) {
      const x = norm.getX(i);
      const y = norm.getY(i);
      const z = norm.getZ(i);
      const l2 = x * x + y * y + z * z;
      if (!Number.isFinite(l2) || l2 < 1e-6) {
        zeroLengthNormals++;
        if (pos && badNormalIndices.length < 64 && i < pos.count) {
          badNormalIndices.push(i);
          badNormalPositions.push([
            Number(pos.getX(i).toFixed(4)),
            Number(pos.getY(i).toFixed(4)),
            Number(pos.getZ(i).toFixed(4)),
          ]);
        }
      } else if (Math.abs(Math.sqrt(l2) - 1.0) > 0.025) {
        nonUnitNormals++;
      }
    }
  }

  geometry.computeBoundingBox();
  return {
    meshName,
    vertices,
    triangles,
    degenerateTriangles,
    zeroLengthNormals,
    nonUnitNormals,
    invertedNormals,
    microTriangles,
    boundingBox: geometry.boundingBox ? geometry.boundingBox.clone() : new THREE.Box3(),
    degenerateIndices,
    degeneratePositions,
    badNormalIndices,
    badNormalPositions,
    probableOrigin: inferProbableTopologyOrigin(
      meshName,
      degenerateTriangles,
      zeroLengthNormals,
      nonUnitNormals,
      invertedNormals
    ),
  };
}

export function computeTopologyStats(geometry: THREE.BufferGeometry): TopologyStats {
  const full = analyzeGeometryTopology(geometry);
  return {
    vertices: full.vertices,
    triangles: full.triangles,
    degenerateTriangles: full.degenerateTriangles,
    zeroLengthNormals: full.zeroLengthNormals,
    nonUnitNormals: full.nonUnitNormals,
    invertedNormals: full.invertedNormals,
    microTriangles: full.microTriangles,
    boundingBox: full.boundingBox,
  };
}
