/**
 * Moonbloc 3D Engine — Stratified Follicle Hair & Fiber Engine (V5)
 *
 * Key architectural upgrades over V4:
 * - Single authoritative scalp coordinate frame + organized 6-zone follicle field
 *   (forehead, parting, crown, temples, occipital, nape) with natural jitter
 * - Zero floating roots: every strand root embeds precisely at the scalp surface
 * - Fine, twist-free parallel-transport ribbons with fiber micro-grooves & feathered tips
 * - Continuous smooth S-waves for wavy hair (no Frenet flips, no zigzags)
 * - Varied multi-diameter, alternating-handedness curls for curly hair
 * - Lush matte afro via tight under-volume + 3 InstancedMesh layers of 3-filament micro-coils
 *   (thousands of visible coiled fibers with only 3 draw calls — Android friendly!)
 * - True 3-strand interlaced braids (figure-8 weave) & organic variable-diameter dreadlocks
 * - Exports real follicle & root-attachment metadata in HairGroup.userData for diagnostics
 */

import * as THREE from 'three';
import {
  createBraidedStrandGeometry,
  createDreadlockGeometry,
  createHairRibbonGeometry,
  createMicroCoilClusterGeometry,
  extractSurfaceNetsSDF,
  mergeNormalizedGeometries,
  sdEllipsoid,
  smax,
  smin,
} from './GeometryEngine';
import type { MaterialEngine } from './MaterialEngine';
import { computeMorphologyProfile } from './MorphologyEngine';
import {
  DEFAULT_QUALITY_CONFIG,
  computeAdaptiveResolution,
  computeAdaptiveSegments,
  computeAdaptiveSmoothIterations,
  computeHairComplexity,
  type QualityConfig,
} from './QualityProfile';
import type { CharacterSpec } from './types';

export type ScalpZone = 'forehead' | 'parting' | 'crown' | 'temples' | 'occipital' | 'nape';

export interface HairFollicle {
  zone: ScalpZone;
  dir: THREE.Vector3;
  rootPos: THREE.Vector3;
  normal: THREE.Vector3;
}

export interface HairGroupMetadata {
  style: string;
  follicleCount: number;
  strandCount: number;
  instancedCoilCount: number;
  zoneCounts: Record<ScalpZone, number>;
  scalpCenterYFrac: number;
  scalpCenterZFrac: number;
  scalpRadiiFrac: [number, number, number];
  /** Measured distance from each strand root to the theoretical scalp surface (in meters) */
  rootErrorsM: number[];
  /** Direction vectors of all placed strands/instanced coils for 6-zone coverage audit */
  coverageDirs: Array<[number, number, number]>;
  /** Local head-bone relative 3D positions of all follicle roots for Validation Lab visualization */
  folliclePositions: Array<[number, number, number]>;
}

export type CraniumSdfFn = (ax: number, y: number, z: number) => number;

const SCALP_CY_FRAC = 0.578;
const SCALP_CZ_FRAC = -0.048;
const SCALP_RX_FRAC = 0.494;
const SCALP_RY_FRAC = 0.428;
const SCALP_RZ_FRAC = 0.498;

/** Snaps any local head-space scalp point radially from skull interior center onto craniumSdf = clearanceM */
function snapToCraniumSurface(
  pt: THREE.Vector3,
  headW: number,
  headH: number,
  headD: number,
  craniumSdf: CraniumSdfFn,
  clearanceM = -0.001
): THREE.Vector3 {
  const ox = 0;
  const oy = headH * 0.56;
  const oz = -headD * 0.085;
  const dir = new THREE.Vector3(pt.x - ox, pt.y - oy, pt.z - oz);
  const len = dir.length();
  if (len < 1e-5) return pt.clone();
  dir.multiplyScalar(1 / len);

  let lo = Math.max(headW, headH, headD) * 0.05;
  let hi = Math.max(headW, headH, headD) * 0.92;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) * 0.5;
    const d = craniumSdf(Math.abs(ox + dir.x * mid), oy + dir.y * mid, oz + dir.z * mid);
    if (d <= 0) lo = mid;
    else hi = mid;
  }
  const t = (lo + hi) * 0.5 + clearanceM;
  return new THREE.Vector3(ox + dir.x * t, oy + dir.y * t, oz + dir.z * t);
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hash3(ix: number, iy: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1;
}

function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);
  const x00 = hash3(ix, iy, iz) + (hash3(ix + 1, iy, iz) - hash3(ix, iy, iz)) * ux;
  const x10 = hash3(ix, iy + 1, iz) + (hash3(ix + 1, iy + 1, iz) - hash3(ix, iy + 1, iz)) * ux;
  const x01 = hash3(ix, iy, iz + 1) + (hash3(ix + 1, iy, iz + 1) - hash3(ix, iy, iz + 1)) * ux;
  const x11 = hash3(ix, iy + 1, iz + 1) + (hash3(ix + 1, iy + 1, iz + 1) - hash3(ix, iy + 1, iz + 1)) * ux;
  const y0 = x00 + (x10 - x00) * uy;
  const y1 = x01 + (x11 - x01) * uy;
  return y0 + (y1 - y0) * uz;
}

function curlTuftField(x: number, y: number, z: number, freq: number): number {
  const c1 = Math.abs(noise3(x * freq, y * freq, z * freq));
  const c2 = Math.abs(noise3(x * freq * 2.15 + 3.7, y * freq * 2.15 - 1.9, z * freq * 2.15 + 5.1));
  return (1 - c1) * 0.62 + (1 - c2) * 0.38;
}

/**
 * Natural anatomical hairline boundary on the unit sphere centered at the skull:
 * (+Z = face front, +Y = crown up, -Z = nape/back)
 */
export function isOnScalp(nx: number, ny: number, nz: number, recede = 0): boolean {
  if (ny > 0.56 + recede * 0.12) return true;
  if (nz > 0.12) {
    const centerArch = Math.max(0, 1 - Math.abs(nx) * 2.0) * 0.08;
    const templeDip = Math.abs(nx) > 0.44 ? -0.14 + recede * 0.16 : 0.0;
    const minY = 0.34 + centerArch + (nz - 0.12) * 0.24 + templeDip + recede * 0.12;
    return ny > minY;
  }
  if (nz > -0.26) {
    // Sideburn / behind-ear transition dipping smoothly toward nape
    return ny > -0.02 + Math.max(0, nz + 0.12) * 0.34;
  }
  return ny > -0.48;
}

function classifyScalpZone(nx: number, ny: number, nz: number): ScalpZone {
  if (ny > 0.66) return Math.abs(nx) < 0.24 ? 'parting' : 'crown';
  if (nz > 0.22) return Math.abs(nx) > 0.48 ? 'temples' : 'forehead';
  if (nz > -0.24) return 'temples';
  return ny < -0.12 ? 'nape' : 'occipital';
}

/** Projects a normalized skull direction precisely onto the sculpted scalp ellipsoid */
export function scalpPoint(
  nx: number,
  ny: number,
  nz: number,
  headW: number,
  headH: number,
  headD: number,
  inset = 0.996
): THREE.Vector3 {
  const len = Math.hypot(nx, ny, nz) || 1;
  const dx = nx / len;
  const dy = ny / len;
  const dz = nz / len;
  return new THREE.Vector3(
    dx * headW * SCALP_RX_FRAC * inset,
    headH * SCALP_CY_FRAC + dy * headH * SCALP_RY_FRAC * inset,
    headD * SCALP_CZ_FRAC + dz * headD * SCALP_RZ_FRAC * inset
  );
}

/** Computes exact outward normal of the scalp ellipsoid at a given normalized direction */
export function scalpNormal(
  nx: number,
  ny: number,
  nz: number,
  headW: number,
  headH: number,
  headD: number
): THREE.Vector3 {
  const rx = headW * SCALP_RX_FRAC;
  const ry = headH * SCALP_RY_FRAC;
  const rz = headD * SCALP_RZ_FRAC;
  return new THREE.Vector3(nx / (rx * rx), ny / (ry * ry), nz / (rz * rz)).normalize();
}

/** Computes signed normalized radial distance from a world-local point to the authoritative scalp surface */
export function measureScalpRootErrorM(
  pt: THREE.Vector3,
  headW: number,
  headH: number,
  headD: number
): number {
  const rx = headW * SCALP_RX_FRAC;
  const ry = headH * SCALP_RY_FRAC;
  const rz = headD * SCALP_RZ_FRAC;
  const dx = pt.x / rx;
  const dy = (pt.y - headH * SCALP_CY_FRAC) / ry;
  const dz = (pt.z - headD * SCALP_CZ_FRAC) / rz;
  const rNorm = Math.hypot(dx, dy, dz);
  const avgR = (rx + ry + rz) / 3;
  return Math.abs(rNorm - 1.0) * avgR;
}

/**
 * Generates an organized, stratified anatomical follicle distribution across the skull
 * (latitude rings from crown down to nape + forehead hairline contour, with controlled natural jitter).
 * Never leaves accidental random bald clusters!
 */
export function generateFollicleField(
  targetCount: number,
  headW: number,
  headH: number,
  headD: number,
  recede: number,
  rand: () => number,
  opts: { allowLowerBack?: boolean; jitter?: number; rootInset?: number; craniumSdf?: CraniumSdfFn } = {}
): HairFollicle[] {
  const follicles: HairFollicle[] = [];
  const jitter = opts.jitter ?? 0.045;
  const rootInset = opts.rootInset ?? 0.996;
  const minY = opts.allowLowerBack === false ? -0.3 : -0.46;

  // Estimate ring count proportional to sqrt(targetCount) for isotropic follicle spacing
  const latRings = Math.max(7, Math.round(Math.sqrt(targetCount * 0.62)));
  const maxTheta = Math.acos(THREE.MathUtils.clamp(minY, -0.95, 0.95));

  // Estimate total surface weight so each ring receives exact area-weighted count
  const ringWeights: number[] = [];
  let sumWeight = 0;
  for (let r = 0; r < latRings; r++) {
    const theta = ((r + 0.5) / latRings) * maxTheta;
    const w = Math.max(0.22, Math.sin(theta));
    ringWeights.push(w);
    sumWeight += w;
  }

  for (let r = 0; r < latRings; r++) {
    const thetaBase = ((r + 0.5) / latRings) * maxTheta;
    const ringTarget = Math.max(6, Math.round((ringWeights[r] / sumWeight) * targetCount * 1.38));
    const phaseOffset = r % 2 === 0 ? 0 : Math.PI / ringTarget; // brick-like staggered rows prevent straight seams!

    for (let k = 0; k < ringTarget; k++) {
      const phi = (k / ringTarget) * Math.PI * 2 + phaseOffset + (rand() - 0.5) * jitter * 1.4;
      const theta = THREE.MathUtils.clamp(thetaBase + (rand() - 0.5) * jitter * 0.9, 0.03, Math.PI - 0.05);
      const ny = Math.cos(theta);
      const sinT = Math.sin(theta);
      const nx = Math.sin(phi) * sinT;
      const nz = Math.cos(phi) * sinT;

      if (!isOnScalp(nx, ny, nz, recede)) continue;
      const dir = new THREE.Vector3(nx, ny, nz).normalize();
      let rootPos = scalpPoint(dir.x, dir.y, dir.z, headW, headH, headD, rootInset);
      if (opts.craniumSdf && rootPos.y >= headH * 0.16) {
        const clearance = (rootInset - 1.0) * headW * 0.48;
        rootPos = snapToCraniumSurface(rootPos, headW, headH, headD, opts.craniumSdf, clearance);
      }
      follicles.push({
        zone: classifyScalpZone(dir.x, dir.y, dir.z),
        dir,
        rootPos,
        normal: scalpNormal(dir.x, dir.y, dir.z, headW, headH, headD),
      });
    }
  }

  return follicles;
}

/** Root-to-tip vertex color shading with gentle fiber highlight ridge & strand tone jitter */
function paintStrandVertexColors(
  geo: THREE.BufferGeometry,
  brightnessJitter: number,
  highlightBlend: number,
  rootDarkness = 0.62,
  tipLift = 1.2
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  const tipTintR = 1.0 + highlightBlend * 0.14;
  const tipTintG = 1.0 + highlightBlend * 0.08;
  const tipTintB = 1.0 + highlightBlend * 0.02;

  for (let i = 0; i < count; i++) {
    const t = uv ? THREE.MathUtils.clamp(uv.getY(i), 0, 1) : 0.5;
    const u = uv ? uv.getX(i) : 0.5;
    const grad = THREE.MathUtils.lerp(rootDarkness, tipLift, Math.pow(t, 0.72));
    // Soft anisotropic crest shading mirroring the grooved fiber-clump cross-section
    const ridge = 0.9 + 0.16 * Math.sin(u * Math.PI * 2);
    const val = grad * brightnessJitter * ridge;
    colors[i * 3] = THREE.MathUtils.clamp(val * tipTintR, 0.36, 1.32);
    colors[i * 3 + 1] = THREE.MathUtils.clamp(val * tipTintG, 0.36, 1.32);
    colors[i * 3 + 2] = THREE.MathUtils.clamp(val * tipTintB, 0.36, 1.32);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function compactIndexedGeometry(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  const idx = geo.index;
  if (!idx) return geo;

  const remap = new Int32Array(pos.count);
  remap.fill(-1);
  const newPos: number[] = [];
  const newUv: number[] = [];
  const newIdx: number[] = [];

  for (let i = 0; i < idx.count; i++) {
    const oldI = idx.getX(i);
    let ni = remap[oldI];
    if (ni === -1) {
      ni = newPos.length / 3;
      remap[oldI] = ni;
      newPos.push(pos.getX(oldI), pos.getY(oldI), pos.getZ(oldI));
      if (uv) newUv.push(uv.getX(oldI), uv.getY(oldI));
    }
    newIdx.push(ni);
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(newPos, 3));
  if (uv) out.setAttribute('uv', new THREE.Float32BufferAttribute(newUv, 2));
  out.setIndex(newIdx);
  out.computeVertexNormals();
  geo.dispose();
  return out;
}

/** Tight contoured scalp under-cap matched to skullShape so sides/occiput never poke through while keeping forehead clean */
function buildHairlineCap(
  headW: number,
  headH: number,
  headD: number,
  mat: THREE.Material,
  quality: QualityConfig,
  recede = 0,
  opts: { skullShape?: string; radiusPad?: number; frontLift?: number; backDrop?: number; centerZShift?: number; craniumSdf?: CraniumSdfFn } = {}
): THREE.Mesh {
  const skull = opts.skullShape ?? 'oval';
  const sx = skull === 'round' ? 1.03 : skull === 'long' ? 0.94 : skull === 'heart' ? 1.04 : 1.0;
  const sy = skull === 'long' ? 1.02 : skull === 'round' ? 0.98 : 1.0;
  const sz = skull === 'round' ? 1.02 : 1.0;
  const pad = opts.radiusPad ?? 0.0;
  const rx = headW * (SCALP_RX_FRAC * sx + pad);
  const ry = headH * (SCALP_RY_FRAC * sy + pad * 0.7);
  const rz = headD * (SCALP_RZ_FRAC * sz + pad);
  const frontLift = opts.frontLift ?? 0.0;
  const backDrop = opts.backDrop ?? 0.0;
  const meshY = headH * SCALP_CY_FRAC;
  const meshZ = headD * (SCALP_CZ_FRAC + (opts.centerZShift ?? -0.008));

  const wSegs = computeAdaptiveSegments(28, 'secondary', quality, 14);
  const hSegs = computeAdaptiveSegments(20, 'secondary', quality, 10);
  let geo: THREE.BufferGeometry = new THREE.SphereGeometry(1, wSegs, hSegs);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const idx = geo.index!;
  const keepIndices: number[] = [];

  for (let t = 0; t < idx.count / 3; t++) {
    const a = idx.getX(t * 3);
    const b = idx.getX(t * 3 + 1);
    const c = idx.getX(t * 3 + 2);
    const mx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
    const my = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
    const mz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    const len = Math.hypot(mx, my, mz) || 1;
    const dx = mx / len;
    const dy = my / len;
    const dz = mz / len;
    // Slightly pull back the forehead rim to prevent a dark smooth band above the eyebrows
    const frontKeep = dz > 0.14 ? dy > 0.42 + frontLift + (dz - 0.14) * 0.34 + recede * 0.14 : true;
    const napeKeep = dz < -0.22 ? dy > -0.48 - backDrop : true;
    if (isOnScalp(dx, dy, dz, recede) && frontKeep && napeKeep) {
      keepIndices.push(a, b, c);
    }
  }
  geo.setIndex(keepIndices);
  const tmpPt = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i) * rx;
    const vy = pos.getY(i) * ry;
    const vz = pos.getZ(i) * rz;
    if (opts.craniumSdf) {
      tmpPt.set(vx, vy + meshY, vz + meshZ);
      const snapped = snapToCraniumSurface(
        tmpPt,
        headW,
        headH,
        headD,
        opts.craniumSdf,
        vz > headD * 0.1 ? -0.0005 : 0.0016 + Math.max(0, pad) * headW * 0.5
      );
      pos.setXYZ(i, snapped.x, snapped.y - meshY, snapped.z - meshZ);
    } else {
      pos.setXYZ(i, vx, vy, vz);
    }
  }
  pos.needsUpdate = true;
  geo = compactIndexedGeometry(geo);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'HairScalpCap';
  mesh.position.set(0, meshY, meshZ);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Tight matte under-volume strictly tucked inside visible strands/coils (prevents accidental scalp flashes) */
function buildSculptedCrownVolume(
  headW: number,
  headH: number,
  headD: number,
  opts: {
    inflateX: number;
    inflateY: number;
    inflateZ: number;
    centerYOffset: number;
    centerZOffset: number;
    tuftAmp: number;
    tuftFreq: number;
    baseResolution: [number, number, number];
    complexity: number;
    quality: QualityConfig;
    smoothIterations: number;
    recede?: number;
    frontHairlineLift?: number;
    craniumSdf?: CraniumSdfFn;
  }
): THREE.BufferGeometry {
  const cy = headH * (SCALP_CY_FRAC + 0.04 + opts.centerYOffset);
  const cz = headD * (SCALP_CZ_FRAC - 0.03 + opts.centerZOffset);
  const rx = headW * SCALP_RX_FRAC * opts.inflateX;
  const ry = headH * SCALP_RY_FRAC * opts.inflateY;
  const rz = headD * SCALP_RZ_FRAC * opts.inflateZ;
  const rec = opts.recede ?? 0;
  const frontLift = opts.frontHairlineLift ?? 0.0;

  const faceClear = (x: number, y: number, z: number) =>
    sdEllipsoid(x, y, z, 0, headH * 0.42, headD * 0.3, headW * 0.46, headH * 0.33, headD * 0.41);
  const earClear = (x: number, y: number, z: number) =>
    sdEllipsoid(Math.abs(x), y, z, headW * 0.54, headH * 0.44, -headD * 0.04, headW * 0.145, headH * 0.15, headD * 0.17);

  const sdf = (x: number, y: number, z: number): number => {
    const main = sdEllipsoid(x, y, z, 0, cy, cz, rx, ry, rz);
    const back = sdEllipsoid(x, y, z, 0, cy - headH * 0.12, cz - headD * 0.025, rx * 0.84, ry * 0.64, rz * 0.78);
    let d = smin(main, back, headW * 0.1);

    if (opts.craniumSdf && y > headH * 0.44 && z < headD * 0.28) {
      d = Math.min(d, opts.craniumSdf(Math.abs(x), y, z) - headW * 0.008);
    }

    if (opts.tuftAmp > 0) {
      const tuft = curlTuftField(x / headW, y / headH, z / headD, opts.tuftFreq);
      d -= (tuft - 0.4) * opts.tuftAmp * (z > headD * 0.2 ? 0.55 : 1.0);
    }

    d = smax(d, -faceClear(x, y, z), headW * 0.068);
    const frontHairlineY =
      headH * (0.68 + frontLift + rec * 0.055 + Math.max(0, (z - headD * 0.06) / headD) * 0.14 - Math.abs(x / headW) * 0.14);
    if (z > headD * 0.04) {
      d = smax(d, frontHairlineY - y, headW * 0.048);
    } else {
      const napeY = headH * (0.34 + Math.abs(x / headW) * 0.12);
      d = smax(d, napeY - y, headW * 0.056);
    }
    d = smax(d, -earClear(x, y, z), headW * 0.055);
    return d;
  };

  const pad = Math.max(rx, ry, rz) * 0.22 + opts.tuftAmp * 2.0;
  const minPt: [number, number, number] = [-(rx + pad), Math.max(headH * 0.18, cy - ry - pad), cz - rz - pad];
  const maxPt: [number, number, number] = [rx + pad, cy + ry + pad, cz + rz + pad];
  const adaptiveRes = computeAdaptiveResolution({
    boundsSize: [maxPt[0] - minPt[0], maxPt[1] - minPt[1], maxPt[2] - minPt[2]],
    baseResolution: opts.baseResolution,
    complexity: opts.complexity,
    region: 'hair',
    config: opts.quality,
    minAxis: 14,
    maxAxis: 44,
    aspectBlend: 0.28,
  });
  return extractSurfaceNetsSDF(sdf, {
    min: minPt,
    max: maxPt,
    resolution: adaptiveRes,
    mirrorX: false,
    smoothIterations: computeAdaptiveSmoothIterations(opts.smoothIterations, opts.quality),
    uvMode: 'spherical',
  });
}

/**
 * Generates a full procedural hair group anchored to the Head bone using
 * organized follicle implantation, twist-free fiber ribbons, real 3-strand braids,
 * organic dreadlocks, and instanced multi-filament afro micro-coils.
 */
export function buildHairGroup(
  spec: CharacterSpec,
  headW: number,
  headH: number,
  headD: number,
  matEngine: MaterialEngine,
  quality: QualityConfig = DEFAULT_QUALITY_CONFIG,
  craniumSdf?: CraniumSdfFn
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'HairGroup';
  const h = spec.hair;
  if (h.style === 'none') {
    group.userData.hairMeta = {
      style: 'none',
      follicleCount: 0,
      strandCount: 0,
      instancedCoilCount: 0,
      zoneCounts: { forehead: 0, parting: 0, crown: 0, temples: 0, occipital: 0, nape: 0 },
      scalpCenterYFrac: SCALP_CY_FRAC,
      scalpCenterZFrac: SCALP_CZ_FRAC,
      scalpRadiiFrac: [SCALP_RX_FRAC, SCALP_RY_FRAC, SCALP_RZ_FRAC],
      rootErrorsM: [],
      coverageDirs: [],
      folliclePositions: [],
    } satisfies HairGroupMetadata;
    return group;
  }

  const morph = computeMorphologyProfile(spec);
  const recede =
    morph.age > 50
      ? THREE.MathUtils.clamp((morph.age - 50) / 55, 0, 0.65) * (morph.gender === 'male' ? 1.0 : 0.25)
      : 0;

  const baseCol = new THREE.Color(h.color);
  if (h.secondaryColor && h.secondaryColor !== h.color) {
    baseCol.lerp(new THREE.Color(h.secondaryColor), 0.14);
  }
  const hasLightHair = baseCol.r + baseCol.g + baseCol.b > 1.3;
  const grayMix = !hasLightHair ? morph.naturalGraying * 0.45 : 0;
  if (grayMix > 0.02) baseCol.lerp(new THREE.Color('#c8cbd0'), grayMix);
  const mainHex = `#${baseCol.getHexString()}`;

  const isCoily = h.style === 'afro' || h.style === 'curly';
  const primaryMat = matEngine.createMaterial('hair', mainHex, {
    roughness: isCoily ? 0.86 : 0.66,
    metalness: 0.0,
    clearcoat: 0.0,
    normalScale: isCoily ? 0.3 : 0.38,
    sheen: isCoily ? 0.28 : 0.44,
    sheenRoughness: isCoily ? 0.86 : 0.72,
    envMapIntensity: 0.34,
    textureSize: quality.textureSize,
    vertexColors: true,
  });

  const deepColor = baseCol.clone().multiplyScalar(0.64);
  const rootMat = matEngine.createMaterial('hair', `#${deepColor.getHexString()}`, {
    roughness: 0.94,
    metalness: 0.0,
    clearcoat: 0.0,
    normalScale: 0.2,
    sheen: 0.16,
    sheenRoughness: 0.92,
    envMapIntensity: 0.2,
    textureSize: quality.textureSize,
  });

  const vol = h.volume;
  const len = h.length;
  const dens = h.density;
  const curlScale = h.curlSize;
  const hairComplexity = computeHairComplexity(h.style, vol, dens, len, curlScale);
  const tuftScale = quality.hairTuftScale;

  const rand = makeRng(
    h.style.length * 211 + Math.round(dens * 120) + Math.round(curlScale * 63) + Math.round(vol * 41)
  );

  // Tracking metadata for automated diagnostics in InspectionEngine
  const meta: HairGroupMetadata = {
    style: h.style,
    follicleCount: 0,
    strandCount: 0,
    instancedCoilCount: 0,
    zoneCounts: { forehead: 0, parting: 0, crown: 0, temples: 0, occipital: 0, nape: 0 },
    scalpCenterYFrac: SCALP_CY_FRAC,
    scalpCenterZFrac: SCALP_CZ_FRAC,
    scalpRadiiFrac: [SCALP_RX_FRAC, SCALP_RY_FRAC, SCALP_RZ_FRAC],
    rootErrorsM: [],
    coverageDirs: [],
    folliclePositions: [],
  };
  const resolveScalpPt = (nx: number, ny: number, nz: number, inset = 0.996): THREE.Vector3 => {
    const raw = scalpPoint(nx, ny, nz, headW, headH, headD, inset);
    if (craniumSdf && raw.y >= headH * 0.16) {
      return snapToCraniumSurface(raw, headW, headH, headD, craniumSdf, (inset - 1.0) * headW * 0.48);
    }
    return raw;
  };
  const clearCranium = (pt: THREE.Vector3, minClearFrac = 0.015): THREE.Vector3 => {
    if (!craniumSdf) return pt;
    const minClear = headW * minClearFrac;
    if (craniumSdf(Math.abs(pt.x), pt.y, pt.z) < minClear) {
      return snapToCraniumSurface(pt, headW, headH, headD, craniumSdf, minClear);
    }
    return pt;
  };

  const recordStrand = (rootPos: THREE.Vector3, dir: THREE.Vector3, zone?: ScalpZone) => {
    const z = zone ?? classifyScalpZone(dir.x, dir.y, dir.z);
    meta.zoneCounts[z]++;
    meta.strandCount++;
    const errM = craniumSdf
      ? Math.abs(craniumSdf(Math.abs(rootPos.x), rootPos.y, rootPos.z))
      : measureScalpRootErrorM(rootPos, headW, headH, headD);
    meta.rootErrorsM.push(errM);
    meta.coverageDirs.push([dir.x, dir.y, dir.z]);
    meta.folliclePositions.push([
      Number(rootPos.x.toFixed(4)),
      Number(rootPos.y.toFixed(4)),
      Number(rootPos.z.toFixed(4)),
    ]);
  };

  // Tight tucked scalp root base cap matched to sculpted cranium with clean forehead edge
  const capFrontLift =
    h.style === 'braids' || h.style === 'dreadlocks'
      ? 0.24
      : h.style === 'afro'
        ? 0.22
        : h.style === 'short_straight' || h.style === 'messy'
          ? 0.14
          : 0.08;
  const capPad = h.style === 'short_straight' || h.style === 'messy' ? 0.004 : -0.003;
  group.add(
    buildHairlineCap(headW, headH, headD, rootMat, quality, recede, {
      skullShape: spec.head.skullShape,
      radiusPad: capPad,
      frontLift: capFrontLift,
      backDrop: h.style === 'short_straight' || h.style === 'messy' ? 0.02 : 0.0,
      centerZShift: -0.01,
      craniumSdf,
    })
  );

  /**
   * Builds fine, silky, multi-layered flowing hair strands (long_straight, wavy, bangs)
   * emerging from an organized parting line + dense occipital/crown follicle field.
   */
  const buildFlowingHair = (opts: {
    name: string;
    count: number;
    segs: number;
    widthFrac: number;
    thickFrac: number;
    waveAmpFrac: number;
    waveFreq: number;
    waveCoherence?: number;
    dropMul: number;
    flareMul: number;
    spreadStart: number;
    withFringe: boolean;
    partOffset: number;
    softFrontWisps: boolean;
    twistMax: number;
    taperTip: number;
  }) => {
    const lockGeos: THREE.BufferGeometry[] = [];
    const count = opts.count;
    const partShift = opts.partOffset;
    const coherence = opts.waveCoherence ?? 0;

    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const tier = i % 5; // 5 staggered depth/thickness tiers for rich realistic fullness
      const sideIdx = Math.floor(i / 2);
      const sideTotal = Math.max(1, Math.floor(count / 2) - 1);
      const u = sideIdx / sideTotal; // 0 = front hairline, 1 = rear crown whorl

      // Organized parting follicle row sweeping from forehead (z=+0.58) to crown whorl (z=-0.42)
      const partZ = THREE.MathUtils.lerp(0.58, -0.42, u) + (rand() - 0.5) * 0.045;
      const partX = THREE.MathUtils.clamp(partShift + side * (0.008 + tier * 0.016 + rand() * 0.014), -0.38, 0.38);
      const partY = Math.sqrt(Math.max(0.28, 1 - partX * partX - partZ * partZ * 0.72));
      const rootDir = new THREE.Vector3(partX, partY, partZ).normalize();
      const rootPos = resolveScalpPt(rootDir.x, rootDir.y, rootDir.z, 0.996);
      const outN = scalpNormal(rootDir.x, rootDir.y, rootDir.z, headW, headH, headD);

      const ang = THREE.MathUtils.lerp(opts.spreadStart, 0.995, u) * Math.PI * side;
      const sx = Math.sin(ang);
      const cz = Math.cos(ang);
      const layer = tier * 0.011 + (rand() - 0.5) * 0.008;
      const drop = headH * opts.dropMul * (0.86 + 0.28 * Math.sin(u * Math.PI)) * len * (0.82 + rand() * 0.32);
      const waveAmp = headW * opts.waveAmpFrac * (0.72 + rand() * 0.56);
      const waveFreq = opts.waveFreq * (0.92 + rand() * 0.16);
      const phase =
        coherence > 0
          ? (ang * 1.15 + Math.floor(u * 6) * 0.55) * coherence + rand() * Math.PI * 2 * (1 - coherence)
          : rand() * Math.PI * 2;
      const crownLift = Math.sin(u * Math.PI) * 0.018 + 0.008 + (tier === 0 ? 0.012 : tier * 0.004);

      // Build smooth 9-point continuous S-wave curve (zero polygonal zigzags!)
      const ctrlPts: THREE.Vector3[] = [];
      const p1 = resolveScalpPt(
        sx * 0.62 + partX * 0.34,
        Math.max(0.54, partY * 0.85 - Math.abs(sx) * 0.07),
        cz * 0.64 + partZ * 0.36,
        1.032 + crownLift + layer
      );
      const p2 = resolveScalpPt(sx * 0.96, 0.16 + (tier === 0 ? 0.02 : 0), cz * 0.95, 1.095 + layer);
      const pEnd = new THREE.Vector3(
        sx * headW * (opts.flareMul * vol * 0.94 + (rand() - 0.5) * 0.11),
        headH * 0.74 - drop,
        headD * SCALP_CZ_FRAC - headD * 0.11 + cz * headD * 0.53
      );
      const baseCurve = new THREE.CatmullRomCurve3([
        rootPos,
        p1,
        p2,
        new THREE.Vector3(
          sx * headW * (opts.flareMul * vol + layer),
          headH * 0.56 - drop * 0.52,
          headD * SCALP_CZ_FRAC - headD * 0.08 + cz * headD * 0.56
        ),
        pEnd,
      ]);

      const sideVec = new THREE.Vector3(cz, 0, -sx).normalize();
      const outVec = new THREE.Vector3(sx, 0, cz).normalize();
      for (let k = 0; k <= 8; k++) {
        const t = k / 8;
        const pt = baseCurve.getPointAt(t);
        // Smooth damped wave envelope: zero right at root (stays attached!), grows naturally down shaft
        const env = Math.pow(Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.5), 1.45) * (0.25 + 0.75 * t);
        if (waveAmp > 1e-4) {
          const s = Math.sin(phase + t * waveFreq * Math.PI * 2);
          const c = Math.cos(phase + t * waveFreq * Math.PI * 2);
          pt.addScaledVector(sideVec, s * waveAmp * env * 1.05);
          pt.addScaledVector(outVec, c * waveAmp * env * 0.58);
        }
        ctrlPts.push(pt);
      }

      const wScale = tier === 4 ? 0.62 : 0.76 + rand() * 0.46; // mix fine flyaways into base layer!
      const g = createHairRibbonGeometry(
        new THREE.CatmullRomCurve3(ctrlPts),
        opts.segs,
        headW * opts.widthFrac * wScale,
        headW * opts.thickFrac * (0.8 + rand() * 0.36),
        (rand() - 0.5) * opts.twistMax,
        opts.taperTip,
        { upHint: outN, rootTaper: 0.76, subGroove: 0.28 }
      );
      paintStrandVertexColors(g, 0.8 + rand() * 0.36, 0.2 + rand() * 0.68, 0.56, 1.2 + tier * 0.03);
      lockGeos.push(g);
      recordStrand(rootPos, rootDir, 'parting');
    }

    // Organized occipital + nape follicle fan (ensures dense silky back & side coverage from ALL angles!)
    const backCount = Math.max(72, Math.round(count * 0.68));
    const backRows = 3;
    for (let r = 0; r < backRows; r++) {
      const rowN = Math.round(backCount / backRows);
      const yLat = THREE.MathUtils.lerp(0.68, 0.14, r / (backRows - 1));
      const rad = Math.sqrt(Math.max(0.15, 1 - yLat * yLat));
      for (let i = 0; i < rowN; i++) {
        const u = i / Math.max(1, rowN - 1);
        const ang = THREE.MathUtils.lerp(Math.PI * 0.38, Math.PI * 1.62, u) + (rand() - 0.5) * 0.06;
        const sx = Math.sin(ang);
        const cz = Math.cos(ang);
        const dir = new THREE.Vector3(sx * rad, yLat, cz * rad).normalize();
        if (!isOnScalp(dir.x, dir.y, dir.z, recede)) continue;
        const rootPos = resolveScalpPt(dir.x, dir.y, dir.z, 0.996);
        const outN = scalpNormal(dir.x, dir.y, dir.z, headW, headH, headD);
        const layer = r * 0.012 + (rand() - 0.5) * 0.008;
        const drop = headH * opts.dropMul * THREE.MathUtils.lerp(1.02, 0.72, r / (backRows - 1)) * len * (0.86 + rand() * 0.24);
        const waveAmp = headW * opts.waveAmpFrac * (0.72 + rand() * 0.48);
        const phase =
          coherence > 0
            ? (ang * 1.2 + r * 0.35) * coherence + rand() * Math.PI * 2 * (1 - coherence)
            : rand() * Math.PI * 2;
        const sideVec = new THREE.Vector3(cz, 0, -sx).normalize();
        const outVec = new THREE.Vector3(sx, 0, cz).normalize();

        const baseCurve = new THREE.CatmullRomCurve3([
          rootPos,
          resolveScalpPt(dir.x, Math.max(0.08, yLat - 0.24), dir.z, 1.07 + layer),
          new THREE.Vector3(
            sx * headW * (opts.flareMul * vol * 0.92 + layer),
            headH * 0.58 - drop * 0.5,
            headD * SCALP_CZ_FRAC - headD * 0.09 + cz * headD * 0.56
          ),
          new THREE.Vector3(
            sx * headW * (opts.flareMul * 0.88 + (rand() - 0.5) * 0.1),
            headH * 0.72 - drop,
            headD * SCALP_CZ_FRAC - headD * 0.12 + cz * headD * 0.53
          ),
        ]);

        const ctrlPts: THREE.Vector3[] = [];
        for (let k = 0; k <= 7; k++) {
          const t = k / 7;
          const pt = baseCurve.getPointAt(t);
          const env = Math.pow(t, 1.15);
          if (waveAmp > 1e-4) {
            pt.addScaledVector(sideVec, Math.sin(phase + t * opts.waveFreq * Math.PI * 2) * waveAmp * env * 1.02);
            pt.addScaledVector(outVec, Math.cos(phase + t * opts.waveFreq * Math.PI * 2) * waveAmp * env * 0.56);
          }
          ctrlPts.push(pt);
        }

        const bg = createHairRibbonGeometry(
          new THREE.CatmullRomCurve3(ctrlPts),
          opts.segs,
          headW * opts.widthFrac * (0.82 + rand() * 0.44),
          headW * opts.thickFrac * 0.92,
          (rand() - 0.5) * opts.twistMax * 0.8,
          opts.taperTip,
          { upHint: outN, rootTaper: 0.78, subGroove: 0.26 }
        );
        paintStrandVertexColors(bg, 0.78 + rand() * 0.34, 0.18 + rand() * 0.6, 0.54, 1.16);
        lockGeos.push(bg);
        recordStrand(rootPos, dir, r === 2 ? 'nape' : 'occipital');
      }
    }

    // Fine crown parting bridge wisps covering scalp parting transition seamlessly from TOP view
    const bridgeCount = Math.max(46, Math.round(count * 0.32));
    for (let i = 0; i < bridgeCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const u = Math.floor(i / 2) / Math.max(1, Math.floor(bridgeCount / 2) - 1);
      const pz = THREE.MathUtils.lerp(0.6, -0.44, u);
      const px = THREE.MathUtils.clamp(partShift + side * (0.004 + rand() * 0.02), -0.35, 0.35);
      const py = Math.sqrt(Math.max(0.32, 1 - px * px - pz * pz * 0.7));
      const dir = new THREE.Vector3(px, py, pz).normalize();
      const p0 = resolveScalpPt(dir.x, dir.y, dir.z, 0.996);
      const outN = scalpNormal(dir.x, dir.y, dir.z, headW, headH, headD);
      const p1 = resolveScalpPt(dir.x + side * 0.3, Math.max(0.45, dir.y * 0.94), dir.z - 0.03, 1.032);
      const p2 = resolveScalpPt(dir.x + side * 0.64, Math.max(0.18, dir.y * 0.66), dir.z - 0.09, 1.062);
      const wisp = createHairRibbonGeometry(
        new THREE.CatmullRomCurve3([p0, p1, p2]),
        Math.max(6, Math.round(opts.segs * 0.55)),
        headW * opts.widthFrac * (0.64 + rand() * 0.32),
        headW * opts.thickFrac * 0.72,
        (rand() - 0.5) * 0.14,
        0.06,
        { upHint: outN, rootTaper: 0.72, subGroove: 0.2 }
      );
      paintStrandVertexColors(wisp, 0.85 + rand() * 0.32, 0.28 + rand() * 0.56, 0.58, 1.24);
      lockGeos.push(wisp);
      recordStrand(p0, dir, 'crown');
    }

    // Soft temple/side-ear framing wisps for seamless profile & 3/4 silhouette
    const templeCount = Math.max(18, Math.round(30 * dens * tuftScale));
    for (let i = 0; i < templeCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const u = Math.floor(i / 2) / Math.max(1, Math.floor(templeCount / 2) - 1);
      const nz = THREE.MathUtils.lerp(0.28, -0.14, u);
      const dir = new THREE.Vector3(side * 0.78, THREE.MathUtils.lerp(0.32, 0.46, u), nz).normalize();
      if (!isOnScalp(dir.x, dir.y, dir.z, recede)) continue;
      const p0 = resolveScalpPt(dir.x, dir.y, dir.z, 0.996);
      const outN = scalpNormal(dir.x, dir.y, dir.z, headW, headH, headD);
      const drop = headH * opts.dropMul * (0.48 + u * 0.25) * len * (0.8 + rand() * 0.24);
      const waveAmp = headW * opts.waveAmpFrac * 0.45;
      const wOff = Math.sin(u * Math.PI * 2 + rand()) * waveAmp;
      const p1 = resolveScalpPt(dir.x * 1.05, Math.max(0.02, dir.y - 0.26), dir.z - 0.05, 1.06);
      const p2 = new THREE.Vector3(
        side * headW * (0.52 + vol * 0.08 + rand() * 0.03) + wOff * 0.5,
        headH * 0.64 - drop * 0.52,
        headD * (SCALP_CZ_FRAC + nz * 0.46) - headD * 0.04 + wOff * 0.35
      );
      const p3 = new THREE.Vector3(
        side * headW * (0.5 + vol * 0.09 + (rand() - 0.5) * 0.04) - wOff * 0.6,
        headH * 0.66 - drop,
        headD * (SCALP_CZ_FRAC + nz * 0.44) - headD * 0.06 - wOff * 0.3
      );
      const tw = createHairRibbonGeometry(
        new THREE.CatmullRomCurve3([p0, p1, p2, p3]),
        Math.max(8, Math.round(opts.segs * 0.72)),
        headW * opts.widthFrac * (0.72 + rand() * 0.34),
        headW * opts.thickFrac * 0.78,
        (rand() - 0.5) * opts.twistMax * 0.6,
        0.06,
        { upHint: outN, rootTaper: 0.72, subGroove: 0.24 }
      );
      paintStrandVertexColors(tw, 0.84 + rand() * 0.3, 0.26 + rand() * 0.54, 0.56, 1.2);
      lockGeos.push(tw);
      recordStrand(p0, dir, 'temples');
    }

    // Fine tapered forehead bangs OR subtle face-framing front baby-hair wisps
    if (opts.withFringe || opts.softFrontWisps) {
      const fCount = Math.max(opts.withFringe ? 60 : 20, Math.round((opts.withFringe ? 108 : 32) * dens * tuftScale));
      const fSegs = computeAdaptiveSegments(12, 'hair', quality, 7, hairComplexity);
      for (let i = 0; i < fCount; i++) {
        const u = (i / Math.max(1, fCount - 1)) * 2 - 1;
        // Soft face-framing wisps sweep outward toward temples (keep center brow open!)
        if (!opts.withFringe && Math.abs(u) < 0.28) continue;
        const tier = i % 3;
        const xSpread = u * headW * (opts.withFringe ? 0.42 : 0.38);
        const dir = new THREE.Vector3(u * 0.58, 0.74, 0.46 + (1 - Math.abs(u)) * 0.18).normalize();
        const p0 = resolveScalpPt(dir.x, dir.y, dir.z, 0.996);
        const outN = scalpNormal(dir.x, dir.y, dir.z, headW, headH, headD);
        const sideLift = Math.abs(u) * headH * 0.05;
        const layer = tier * headD * 0.011;
        const fringeDropDelta = opts.withFringe ? (tier - 1) * 0.022 : 0;
        const sway = (rand() - 0.5) * headW * 0.022 + u * headW * (opts.withFringe ? 0.026 : 0.072);
        const p1 = clearCranium(
          new THREE.Vector3(xSpread * 0.88 + sway * 0.25, headH * 0.795, headD * (opts.withFringe ? 0.39 + layer : 0.375 + layer)),
          0.022
        );
        const p2 = new THREE.Vector3(
          xSpread * 0.97 + sway * 0.55,
          headH * (opts.withFringe ? 0.625 + sideLift * 0.32 : 0.67 + sideLift * 0.5),
          headD * (opts.withFringe ? 0.472 + layer : 0.445 + layer)
        );
        const p3 = new THREE.Vector3(
          xSpread + sway,
          headH * (opts.withFringe ? 0.558 + fringeDropDelta + sideLift * 0.85 - rand() * 0.028 : 0.53 + sideLift * 0.4 - rand() * 0.05),
          headD * (opts.withFringe ? 0.452 + layer * 0.8 : 0.425 + layer * 0.8)
        );
        const fg = createHairRibbonGeometry(
          new THREE.CatmullRomCurve3([p0, p1, p2, p3]),
          fSegs,
          headW * opts.widthFrac * (opts.withFringe ? 0.86 + rand() * 0.34 : 0.68 + rand() * 0.32),
          headW * opts.thickFrac * (opts.withFringe ? 0.86 : 0.78),
          (rand() - 0.5) * 0.12,
          0.07,
          { upHint: outN, rootTaper: 0.72, subGroove: 0.24 }
        );
        paintStrandVertexColors(fg, 0.88 + rand() * 0.28, 0.35 + rand() * 0.55, 0.6, 1.24);
        lockGeos.push(fg);
        recordStrand(p0, dir, 'forehead');
      }
    }

    meta.follicleCount = meta.strandCount;
    const merged = mergeNormalizedGeometries(lockGeos);
    lockGeos.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(merged, primaryMat);
    mesh.name = opts.name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  if (h.style === 'afro') {
    const crownScale = 1.0 + (vol - 0.5) * 0.28;
    const crownGeo = buildSculptedCrownVolume(headW, headH, headD, {
      inflateX: 0.935 * crownScale,
      inflateY: 0.94 * crownScale * (0.94 + len * 0.12),
      inflateZ: 0.92 * crownScale,
      centerYOffset: 0.055,
      centerZOffset: -0.028,
      tuftAmp: headW * 0.036 * (0.85 + curlScale * 0.25),
      tuftFreq: 5.2 / Math.max(0.65, curlScale * 0.85),
      baseResolution: [26, 24, 24],
      complexity: hairComplexity,
      quality,
      smoothIterations: 1,
      recede,
      frontHairlineLift: 0.085,
      craniumSdf,
    });
    const crownMesh = new THREE.Mesh(crownGeo, rootMat);
    crownMesh.name = 'HairAfroCrownVolume';
    crownMesh.castShadow = true;
    crownMesh.receiveShadow = true;
    group.add(crownMesh);

    // Organized stratified follicle field covering 100% of crown, forehead rim, temples, back & nape
    const targetFollicles = Math.max(220, Math.round(525 * dens * tuftScale));
    const follicles = generateFollicleField(targetFollicles, headW, headH, headD, recede, rand, {
      allowLowerBack: true,
      jitter: 0.068,
      rootInset: 0.996,
      craniumSdf,
    });
    // Add dense forehead & occipital hairline ring so ZERO smooth under-volume band peeks out!
    const rimCount = Math.max(52, Math.round(92 * dens * tuftScale));
    for (let r = 0; r < rimCount; r++) {
      const ang = (r / rimCount) * Math.PI * 2;
      const nx = Math.sin(ang);
      const nz = Math.cos(ang);
      const isFront = nz > 0.08;
      const ny = isFront ? THREE.MathUtils.lerp(0.32, 0.56, nz) : THREE.MathUtils.lerp(-0.14, -0.44, -nz);
      const dir = new THREE.Vector3(nx, ny, nz).normalize();
      follicles.push({
        zone: isFront ? 'forehead' : 'nape',
        dir,
        rootPos: resolveScalpPt(dir.x, dir.y, dir.z, 0.996),
        normal: scalpNormal(dir.x, dir.y, dir.z, headW, headH, headD),
      });
    }
    meta.follicleCount = follicles.length;

    // 3 fine multi-filament micro-coil cluster archetypes (each cluster = 4 intertwined soft coiled filaments!)
    const baseFiberR = headW * 0.0092 * Math.max(0.74, Math.min(1.18, curlScale * 0.92));
    const coilGeoA = createMicroCoilClusterGeometry(headH * 0.128 * (0.85 + vol * 0.28), headW * 0.038, baseFiberR, 2.15, 1);
    const coilGeoB = createMicroCoilClusterGeometry(headH * 0.104 * (0.82 + vol * 0.24), headW * 0.044, baseFiberR * 1.08, 1.85, 2);
    const coilGeoC = createMicroCoilClusterGeometry(headH * 0.152 * (0.88 + vol * 0.26), headW * 0.032, baseFiberR * 0.82, 2.5, 3);
    paintStrandVertexColors(coilGeoA, 1.0, 0.28, 0.64, 1.2);
    paintStrandVertexColors(coilGeoB, 0.88, 0.16, 0.58, 1.12);
    paintStrandVertexColors(coilGeoC, 1.08, 0.42, 0.66, 1.28);

    const capPerMesh = Math.ceil(follicles.length / 3) + 4;
    const meshA = new THREE.InstancedMesh(coilGeoA, primaryMat, capPerMesh);
    const meshB = new THREE.InstancedMesh(coilGeoB, primaryMat, capPerMesh);
    const meshC = new THREE.InstancedMesh(coilGeoC, primaryMat, capPerMesh);
    meshA.name = 'HairAfroMicroCoilsMid';
    meshB.name = 'HairAfroMicroCoilsBase';
    meshC.name = 'HairAfroMicroCoilsHalo';
    meshA.castShadow = meshB.castShadow = meshC.castShadow = true;
    meshA.receiveShadow = meshB.receiveShadow = meshC.receiveShadow = true;

    const up = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion();
    const qSpin = new THREE.Quaternion();
    const dummy = new THREE.Object3D();
    const gravity = new THREE.Vector3(0, -0.1, -0.03);
    const instColor = new THREE.Color();

    let ia = 0;
    let ib = 0;
    let ic = 0;
    const rx = headW * SCALP_RX_FRAC * 1.01 * crownScale;
    const ry = headH * SCALP_RY_FRAC * 1.01 * crownScale;
    const rz = headD * SCALP_RZ_FRAC * 1.01 * crownScale;
    const center = new THREE.Vector3(0, headH * (SCALP_CY_FRAC + 0.052), headD * (SCALP_CZ_FRAC - 0.012));

    for (let i = 0; i < follicles.length; i++) {
      const f = follicles[i];
      const n = f.dir;
      const layerOffset = i % 3 === 2 ? 0.06 : i % 3 === 1 ? -0.02 : 0.02;
      const pos = new THREE.Vector3(
        center.x + n.x * rx * (0.98 + layerOffset + (rand() - 0.5) * 0.06),
        center.y + n.y * ry * (0.98 + layerOffset + (rand() - 0.5) * 0.05),
        center.z + n.z * rz * (0.98 + layerOffset + (rand() - 0.5) * 0.06)
      );
      if (pos.z > headD * 0.42 && pos.y < headH * 0.58) continue;

      const outDir = n.clone().addScaledVector(gravity, 1 - Math.max(0, n.y)).normalize();
      q.setFromUnitVectors(up, outDir);
      qSpin.setFromAxisAngle(outDir, rand() * Math.PI * 2);
      q.premultiply(qSpin);

      dummy.position.copy(pos);
      dummy.quaternion.copy(q);
      const sBase = i % 3 === 2 ? 0.85 + rand() * 0.42 : 0.92 + rand() * 0.48;
      dummy.scale.set(sBase, 0.8 + rand() * 0.45, sBase);
      dummy.updateMatrix();
      const tone = 0.82 + rand() * 0.34;
      instColor.setRGB(tone, tone * 0.98, tone * 0.95);

      const bucket = i % 3;
      if (bucket === 0 && ia < capPerMesh) {
        meshA.setMatrixAt(ia, dummy.matrix);
        meshA.setColorAt(ia++, instColor);
      } else if (bucket === 1 && ib < capPerMesh) {
        meshB.setMatrixAt(ib, dummy.matrix);
        meshB.setColorAt(ib++, instColor);
      } else if (ic < capPerMesh) {
        meshC.setMatrixAt(ic, dummy.matrix);
        meshC.setColorAt(ic++, instColor);
      }
      recordStrand(f.rootPos, f.dir, f.zone);
      meta.instancedCoilCount++;
    }
    meshA.count = ia;
    meshB.count = ib;
    meshC.count = ic;
    for (const m of [meshA, meshB, meshC]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
    group.add(meshA, meshB, meshC);
  } else if (h.style === 'curly') {
    const crownGeo = buildSculptedCrownVolume(headW, headH, headD, {
      inflateX: 0.945 + vol * 0.018,
      inflateY: 0.945 + vol * 0.018,
      inflateZ: 0.945 + vol * 0.018,
      centerYOffset: -0.018,
      centerZOffset: -0.02,
      tuftAmp: headW * 0.02,
      tuftFreq: 5.0,
      baseResolution: [24, 22, 22],
      complexity: hairComplexity,
      quality,
      smoothIterations: 2,
      recede,
      frontHairlineLift: 0.06,
      craniumSdf,
    });
    const crownMesh = new THREE.Mesh(crownGeo, rootMat);
    crownMesh.name = 'HairCurlyCrownBase';
    crownMesh.castShadow = true;
    crownMesh.receiveShadow = true;
    group.add(crownMesh);

    const follicles = generateFollicleField(
      Math.max(185, Math.round(415 * dens * tuftScale)),
      headW, headH, headD, recede, rand,
      { allowLowerBack: true, jitter: 0.055, rootInset: 0.996, craniumSdf }
    );
    meta.follicleCount = follicles.length;

    const curlySegs = computeAdaptiveSegments(18, 'hair', quality, 10, hairComplexity);
    const lockGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < follicles.length; i++) {
      const f = follicles[i];
      const n = f.dir;
      const isFront = n.z > 0.35;
      const isCrown = n.y > 0.45;
      const handedness = i % 2 === 0 ? 1 : -1;
      const lockLen = headH * (isFront ? 0.29 : isCrown ? 0.44 : 0.5) * len * (0.8 + rand() * 0.4);
      const turns = Math.min(1.85, (1.25 + rand() * 0.95) / Math.max(0.7, Math.min(1.4, curlScale)));
      const ribbonHalfW = headW * (0.02 + rand() * 0.009) * Math.max(0.82, Math.min(1.14, curlScale * 0.9));
      const coilRadius = Math.max(ribbonHalfW * 1.9, headW * (0.026 + rand() * 0.02) * curlScale);
      const phase = rand() * Math.PI * 2;
      const sideAxis = new THREE.Vector3(-n.z, 0, n.x).normalize();
      if (sideAxis.lengthSq() < 0.01) sideAxis.set(1, 0, 0);
      const outAxis = new THREE.Vector3(n.x, 0, n.z).normalize();

      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 16; k++) {
        const t = k / 16;
        const drop = t * lockLen;
        const archOut = headW * (0.056 * Math.sin(t * Math.PI * 0.85) * vol + 0.024 * Math.min(1, t * 3.5));
        const helixEnv = Math.pow(Math.min(1, t * 2.1), 1.35) * THREE.MathUtils.lerp(1.0, 0.72, t);
        const ang = phase + handedness * t * turns * Math.PI * 2;
        const outBob = (0.48 + Math.cos(ang) * 0.52) * coilRadius * helixEnv;
        const yLift = isCrown ? headH * 0.068 * Math.sin(Math.min(1, t * 1.8) * Math.PI) * vol : headH * 0.024 * (1 - t);
        pts.push(
          new THREE.Vector3(
            f.rootPos.x + f.normal.x * archOut + outAxis.x * outBob + sideAxis.x * Math.sin(ang) * coilRadius * helixEnv,
            f.rootPos.y + yLift - drop,
            f.rootPos.z + f.normal.z * archOut + outAxis.z * outBob + sideAxis.z * Math.sin(ang) * coilRadius * helixEnv
          )
        );
      }
      const g = createHairRibbonGeometry(
        new THREE.CatmullRomCurve3(pts),
        curlySegs,
        ribbonHalfW,
        headW * 0.0085,
        handedness * (0.16 + rand() * 0.2),
        0.14,
        { upHint: f.normal, rootTaper: 0.72, subGroove: 0.24 }
      );
      paintStrandVertexColors(g, 0.84 + rand() * 0.34, 0.26 + rand() * 0.62, 0.58, 1.22);
      lockGeos.push(g);
      recordStrand(f.rootPos, f.dir, f.zone);
    }
    const merged = mergeNormalizedGeometries(lockGeos);
    lockGeos.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(merged, primaryMat);
    mesh.name = 'HairCurlySoftLocks';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  } else if (h.style === 'wavy') {
    const crownGeo = buildSculptedCrownVolume(headW, headH, headD, {
      inflateX: 0.96,
      inflateY: 0.96,
      inflateZ: 0.96,
      centerYOffset: -0.025,
      centerZOffset: -0.01,
      tuftAmp: headW * 0.008,
      tuftFreq: 4.5,
      baseResolution: [22, 20, 20],
      complexity: hairComplexity,
      quality,
      smoothIterations: 2,
      recede,
      craniumSdf,
    });
    const crownMesh = new THREE.Mesh(crownGeo, rootMat);
    crownMesh.name = 'HairWavyCrownBase';
    crownMesh.castShadow = true;
    group.add(crownMesh);

    const count = Math.max(135, Math.round(310 * dens * tuftScale));
    const segs = computeAdaptiveSegments(20, 'hair', quality, 12, hairComplexity);
    buildFlowingHair({
      name: 'HairWavyLayeredStrands',
      count,
      segs,
      widthFrac: 0.016,
      thickFrac: 0.0062,
      waveAmpFrac: 0.054 * curlScale,
      waveFreq: 2.35,
      waveCoherence: 0.85,
      dropMul: 1.18,
      flareMul: 0.62,
      spreadStart: 0.14,
      withFringe: false,
      softFrontWisps: true,
      partOffset: 0.03,
      twistMax: 0.16,
      taperTip: 0.06,
    });
  } else if (h.style === 'bangs') {
    const crownGeo = buildSculptedCrownVolume(headW, headH, headD, {
      inflateX: 0.96,
      inflateY: 0.96,
      inflateZ: 0.96,
      centerYOffset: -0.025,
      centerZOffset: -0.01,
      tuftAmp: headW * 0.007,
      tuftFreq: 4.6,
      baseResolution: [22, 20, 20],
      complexity: hairComplexity,
      quality,
      smoothIterations: 2,
      recede: 0,
      craniumSdf,
    });
    const crownMesh = new THREE.Mesh(crownGeo, rootMat);
    crownMesh.name = 'HairBangsCrownBase';
    crownMesh.castShadow = true;
    group.add(crownMesh);

    const count = Math.max(125, Math.round(285 * dens * tuftScale));
    const segs = computeAdaptiveSegments(18, 'hair', quality, 10, hairComplexity);
    buildFlowingHair({
      name: 'HairBangsLayeredStrands',
      count,
      segs,
      widthFrac: 0.015,
      thickFrac: 0.0058,
      waveAmpFrac: 0.015,
      waveFreq: 1.1,
      dropMul: 1.12,
      flareMul: 0.59,
      spreadStart: 0.18,
      withFringe: true,
      softFrontWisps: false,
      partOffset: 0.0,
      twistMax: 0.11,
      taperTip: 0.05,
    });
  } else if (h.style === 'long_straight') {
    const crownGeo = buildSculptedCrownVolume(headW, headH, headD, {
      inflateX: 0.96,
      inflateY: 0.96,
      inflateZ: 0.96,
      centerYOffset: -0.025,
      centerZOffset: -0.01,
      tuftAmp: headW * 0.006,
      tuftFreq: 4.4,
      baseResolution: [22, 20, 20],
      complexity: hairComplexity,
      quality,
      smoothIterations: 2,
      recede: recede * 0.5,
      craniumSdf,
    });
    const crownMesh = new THREE.Mesh(crownGeo, rootMat);
    crownMesh.name = 'HairLongCrownBase';
    crownMesh.castShadow = true;
    group.add(crownMesh);

    const count = Math.max(145, Math.round(330 * dens * tuftScale));
    const segs = computeAdaptiveSegments(18, 'hair', quality, 11, hairComplexity);
    buildFlowingHair({
      name: 'HairLongLayeredRibbons',
      count,
      segs,
      widthFrac: 0.0155,
      thickFrac: 0.0056,
      waveAmpFrac: 0.008,
      waveFreq: 0.8,
      dropMul: 1.32,
      flareMul: 0.6,
      spreadStart: 0.15,
      withFringe: false,
      softFrontWisps: true,
      partOffset: 0.02,
      twistMax: 0.09,
      taperTip: 0.05,
    });
  } else if (h.style === 'messy' || h.style === 'short_straight') {
    const isMessy = h.style === 'messy';
    const crownGeo = buildSculptedCrownVolume(headW, headH, headD, {
      inflateX: 0.965,
      inflateY: 0.965,
      inflateZ: 0.965,
      centerYOffset: -0.044,
      centerZOffset: -0.028,
      tuftAmp: headW * (isMessy ? 0.008 : 0.005),
      tuftFreq: 5.0,
      baseResolution: [22, 20, 20],
      complexity: hairComplexity,
      quality,
      smoothIterations: 2,
      recede,
      frontHairlineLift: 0.09,
      craniumSdf,
    });
    const crownMesh = new THREE.Mesh(crownGeo, rootMat);
    crownMesh.name = isMessy ? 'HairMessyCrownBase' : 'HairShortCrownBase';
    crownMesh.castShadow = true;
    group.add(crownMesh);

    // Unified continuous follicle field from rear crown whorl all the way down to nape (ZERO horizontal seam!)
    const follicles = generateFollicleField(
      Math.max(280, Math.round((isMessy ? 610 : 590) * dens * tuftScale)),
      headW, headH, headD, recede, rand,
      { allowLowerBack: true, jitter: isMessy ? 0.072 : 0.044, rootInset: 0.996, craniumSdf }
    );
    meta.follicleCount = follicles.length;

    const shortSegs = computeAdaptiveSegments(11, 'hair', quality, 7, hairComplexity);
    const lockGeos: THREE.BufferGeometry[] = [];
    const whorlCenter = new THREE.Vector3(0.05, 0.86, -0.28).normalize();
    const scalpOrigin = new THREE.Vector3(0, headH * SCALP_CY_FRAC, headD * SCALP_CZ_FRAC);

    for (let i = 0; i < follicles.length; i++) {
      const f = follicles[i];
      const n = f.dir;
      if (n.z > 0.68 && n.y < 0.34) continue;

      const isCrown = n.y > 0.4;
      const isNape = n.z < -0.22 && n.y < 0.06;
      const fromWhorl = new THREE.Vector3(n.x - whorlCenter.x, 0.08, n.z - whorlCenter.z);

      // Continuous directional flow field: sweeps forward/sideways from whorl, smoothly blends downward toward temples & nape!
      const crownBlend = THREE.MathUtils.smoothstep(n.y, 0.05, 0.56);
      const crownDir = isMessy
        ? new THREE.Vector3(0.3 + fromWhorl.x * 0.48, 0.14, 0.32 + fromWhorl.z * 0.36)
        : new THREE.Vector3(0.22 + fromWhorl.x * 0.28, 0.05, 0.36 + fromWhorl.z * 0.32);
      const downDir = new THREE.Vector3(n.x * 0.12, -0.96, n.z * 0.12);
      const growthBase = downDir.lerp(crownDir, crownBlend);

      const jitterDir = isMessy
        ? new THREE.Vector3((rand() - 0.5) * 0.42, (rand() - 0.22) * 0.2, (rand() - 0.5) * 0.36)
        : new THREE.Vector3((rand() - 0.5) * 0.14, 0, (rand() - 0.5) * 0.12);
      const desired = growthBase.add(jitterDir).normalize();
      const tangent = desired.clone().addScaledVector(n, -desired.dot(n)).normalize();
      if (tangent.lengthSq() < 0.01) tangent.set(0, 0, 1);

      const length =
        headH *
        (isCrown ? (isMessy ? 0.25 : 0.215) : isNape ? 0.18 : 0.24) *
        Math.min(1.22, len) *
        (0.84 + rand() * 0.38);
      // 4-point contour-hugging curve so short locks bend organically around the skull without boxy planes
      const lift = headW * (isMessy ? 0.032 + rand() * 0.016 : 0.022 + rand() * 0.008) * vol * (isNape ? 0.9 : 1.0);
      const p1 = f.rootPos.clone().addScaledVector(f.normal, lift * 0.85).addScaledVector(tangent, length * 0.32);
      const n2 = p1.clone().sub(scalpOrigin).normalize();
      const tangent2 = tangent.clone().addScaledVector(n2, -tangent.dot(n2)).normalize();
      const p2 = p1.clone().addScaledVector(n2, lift * 0.28).addScaledVector(tangent2, length * 0.35);
      const n3 = p2.clone().sub(scalpOrigin).normalize();
      const tangent3 = tangent2.clone().addScaledVector(n3, -tangent2.dot(n3)).normalize();
      const p3 = p2.clone().addScaledVector(n3, isMessy ? lift * 0.12 : -lift * 0.04).addScaledVector(tangent3, length * 0.33);

      const widthMul = i % 4 === 3 ? 0.64 : 0.78 + rand() * 0.44;
      const g = createHairRibbonGeometry(
        new THREE.CatmullRomCurve3([f.rootPos, p1, p2, p3]),
        shortSegs,
        headW * (isMessy ? 0.022 : 0.024) * widthMul,
        headW * 0.0085,
        (rand() - 0.5) * (isMessy ? 0.16 : 0.08),
        0.07,
        { upHint: f.normal, rootTaper: 0.8, subGroove: 0.26 }
      );
      paintStrandVertexColors(g, 0.82 + rand() * 0.34, 0.24 + rand() * 0.58, 0.54, isMessy ? 1.24 : 1.18);
      lockGeos.push(g);
      recordStrand(f.rootPos, f.dir, f.zone);
    }

    // Fine textured forehead fringe wisps blended seamlessly into the front hairline
    const frontCount = Math.max(26, Math.round((isMessy ? 56 : 42) * dens * tuftScale));
    for (let i = 0; i < frontCount; i++) {
      const u = (i / Math.max(1, frontCount - 1)) * 2 - 1;
      const dir = new THREE.Vector3(u * 0.56, 0.74, 0.48 + (1 - Math.abs(u)) * 0.16).normalize();
      const p0 = resolveScalpPt(dir.x, dir.y, dir.z, 0.996);
      const outN = scalpNormal(dir.x, dir.y, dir.z, headW, headH, headD);
      const fx = u * headW * 0.36;
      const sideSweep = (isMessy ? 0.04 : 0.06) * headW;
      const p1 = clearCranium(
        new THREE.Vector3(fx * 0.88 + sideSweep * 0.4, headH * (0.81 + recede * 0.03), headD * 0.34),
        0.02
      );
      const p2 = new THREE.Vector3(
        fx + sideSweep + (rand() - 0.5) * headW * 0.03,
        headH * (isMessy ? 0.675 : 0.715) + Math.abs(u) * headH * 0.025,
        headD * (isMessy ? 0.425 : 0.4)
      );
      const fg = createHairRibbonGeometry(
        new THREE.CatmullRomCurve3([p0, p1, p2]),
        shortSegs,
        headW * (0.0135 + rand() * 0.007),
        headW * 0.0054,
        (rand() - 0.5) * 0.14,
        0.05,
        { upHint: outN, rootTaper: 0.72, subGroove: 0.24 }
      );
      paintStrandVertexColors(fg, 0.86 + rand() * 0.3, 0.34 + rand() * 0.54, 0.6, 1.24);
      lockGeos.push(fg);
      recordStrand(p0, dir, 'forehead');
    }

    const merged = mergeNormalizedGeometries(lockGeos);
    lockGeos.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(merged, primaryMat);
    mesh.name = isMessy ? 'HairMessyLayeredStrands' : 'HairShortLayeredRibbons';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  } else if (h.style === 'braids' || h.style === 'dreadlocks') {
    const isBraid = h.style === 'braids';
    const crownGeo = buildSculptedCrownVolume(headW, headH, headD, {
      inflateX: 0.935,
      inflateY: 0.935,
      inflateZ: 0.93,
      centerYOffset: -0.052,
      centerZOffset: -0.032,
      tuftAmp: headW * 0.005,
      tuftFreq: 6.2,
      baseResolution: [22, 20, 20],
      complexity: hairComplexity,
      quality,
      smoothIterations: 2,
      recede,
      frontHairlineLift: 0.095,
      craniumSdf,
    });
    const crownMesh = new THREE.Mesh(crownGeo, rootMat);
    crownMesh.name = isBraid ? 'HairBraidsCrownBase' : 'HairDreadsCrownBase';
    crownMesh.castShadow = true;
    group.add(crownMesh);

    const strandGeos: THREE.BufferGeometry[] = [];
    const cuffGeos: THREE.BufferGeometry[] = [];
    const count = Math.max(46, Math.round((isBraid ? 64 : 54) * dens * tuftScale));
    const strandTubSegs = computeAdaptiveSegments(isBraid ? 22 : 18, 'hair', quality, isBraid ? 14 : 10, hairComplexity);
    const strandRadSegs = computeAdaptiveSegments(isBraid ? 5 : 7, 'hair', quality, 4, hairComplexity);
    const cuffRadSegs = computeAdaptiveSegments(10, 'secondary', quality, 6);

    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const u = Math.floor(i / 2) / Math.max(1, Math.floor(count / 2) - 1);
      // Fan cornrow parting tracks gently across top dome (eliminates triangular crown peak!)
      const partZ = THREE.MathUtils.lerp(0.56, -0.4, u);
      const partX = side * (0.048 + (i % 4) * 0.034);
      const partY = Math.sqrt(Math.max(0.28, 1 - partX * partX - partZ * partZ * 0.76));
      const rootDir = new THREE.Vector3(partX, partY, partZ).normalize();
      const rootPos = resolveScalpPt(rootDir.x, rootDir.y, rootDir.z, 0.996);
      const outN = scalpNormal(rootDir.x, rootDir.y, rootDir.z, headW, headH, headD);

      // Keep front braids framing the cheeks/temples without crossing over the eyes
      const ang = THREE.MathUtils.lerp(Math.PI * 0.24, Math.PI * 0.99, u) * side;
      const sx = Math.sin(ang);
      const cz = Math.cos(ang);
      const drop = headH * (isBraid ? 1.15 : 0.94 + (rand() - 0.5) * 0.24) * len * (0.86 + rand() * 0.24);
      const rBase = headW * (isBraid ? 0.026 : 0.032 * (0.78 + rand() * 0.44)) * curlScale;

      // Smooth rounded dome midpoint prevents pointy ridge at crown center
      const p0a = resolveScalpPt(
        sx * 0.36 + partX * 0.45,
        Math.max(0.76, partY * 0.94),
        cz * 0.36 + partZ * 0.55,
        1.022
      );
      const p1 = resolveScalpPt(sx * 0.84, 0.54, cz * 0.86, 1.05);
      const p2 = new THREE.Vector3(
        sx * headW * 0.565 * vol + (isBraid ? 0 : (rand() - 0.5) * headW * 0.024),
        headH * 0.22,
        headD * SCALP_CZ_FRAC - headD * 0.05 + cz * headD * 0.555
      );
      const p3 = new THREE.Vector3(
        sx * headW * (0.55 + (rand() - 0.5) * (isBraid ? 0.08 : 0.14)),
        headH * 0.78 - drop,
        headD * SCALP_CZ_FRAC - headD * 0.1 + cz * headD * 0.52 + (isBraid ? 0 : (rand() - 0.5) * headD * 0.04)
      );
      const curve = new THREE.CatmullRomCurve3([rootPos, p0a, p1, p2, p3]);

      const g = isBraid
        ? createBraidedStrandGeometry(curve, strandTubSegs, rBase, Math.round(7 + len * 5), strandRadSegs, outN)
        : createDreadlockGeometry(curve, strandTubSegs, rBase, strandRadSegs, i + 1, outN);

      paintStrandVertexColors(g, 0.84 + rand() * 0.3, 0.22 + rand() * 0.48, 0.58, 1.18);
      strandGeos.push(g);
      // Record root for exact attachment check + swept drape direction for accurate angular coverage
      recordStrand(rootPos, rootDir, 'parting');
      meta.coverageDirs.push([sx * 0.88, -0.1, cz * 0.88]);

      if (isBraid && i % 4 === 1) {
        const cp = curve.getPointAt(0.84);
        const cuff = new THREE.CylinderGeometry(rBase * 1.18, rBase * 1.18, headW * 0.036, cuffRadSegs);
        cuff.translate(cp.x, cp.y, cp.z);
        cuffGeos.push(cuff);
      }
    }

    meta.follicleCount = meta.strandCount;
    const merged = mergeNormalizedGeometries(strandGeos);
    strandGeos.forEach((g) => g.dispose());
    const strandsMesh = new THREE.Mesh(merged, primaryMat);
    strandsMesh.name = isBraid ? 'HairBraids' : 'HairDreadlocks';
    strandsMesh.castShadow = true;
    strandsMesh.receiveShadow = true;
    group.add(strandsMesh);

    if (cuffGeos.length > 0) {
      const cuffMat = matEngine.createMaterial('metal', '#d4af37', {
        roughness: 0.28,
        metalness: 0.92,
        textureSize: quality.textureSize,
      });
      const mergedCuffs = mergeNormalizedGeometries(cuffGeos);
      cuffGeos.forEach((g) => g.dispose());
      const cuffMesh = new THREE.Mesh(mergedCuffs, cuffMat);
      cuffMesh.name = 'HairBraidCuffs';
      group.add(cuffMesh);
    }
  }

  group.userData.hairMeta = meta;
  return group;
}
