/**
 * Moonbloc 3D Engine — Character Modeling Engine (V3 Unified SDF Anatomy)
 * Seamless organic human anatomy driven by Smooth-Minimum (smin) SDFs:
 * - Classical 7.45-head adult proportions with graceful S-curve posture
 * - Sculpted face with balanced mid-head eye placement, warm hugging eyelids,
 *   soft integrated vermilion lips, gentle jawline, cheeks, and natural nose
 * - Single-SDF continuous anatomical 5-finger hands (zero separate floating
 *   knuckle spheres or detached finger tubes!) aligned 1:1 with forearm & bones
 * - Single-SDF unified 5-toe feet resting flush at y = 0
 * - Seamless torso/shoulder/arm/leg bodySDF exported directly to ClothingEngine
 */

import * as THREE from 'three';
import {
  createLoftGeometry,
  createVariableTube,
  extractSurfaceNetsSDF,
  mergeNormalizedGeometries,
  sanitizeGeometryNormals,
  sdCapsule,
  sdEllipsoid,
  sdRoundCone,
  smax,
  smin,
} from './GeometryEngine';
import {
  MaterialEngine,
  applyBodySkinVertexColors,
  applyHeadSkinVertexColors,
} from './MaterialEngine';
import {
  computeMorphologyProfile,
  resolveBodyGender,
  type MorphologyProfile,
} from './MorphologyEngine';
import {
  DEFAULT_QUALITY_CONFIG,
  computeAdaptiveResolution,
  computeAdaptiveSegments,
  computeAdaptiveSmoothIterations,
  type QualityConfig,
} from './QualityProfile';
import { buildHairGroup } from './HairEngine';
import { buildClothingParts, type BodySdfFn } from './ClothingEngine';
import {
  bindProceduralSkinWeights,
  createHumanoidSkeleton,
  type HumanoidLandmarks,
  type RigBuildResult,
} from './SkeletonEngine';
import { generateFaceMorphTargets } from './FacialEngine';
import type {
  CharacterSpec,
  FacialTargetName,
  LipSyncArticulation,
  MouthDiagnosticMetrics,
} from './types';

export { resolveBodyGender };

export interface BuiltCharacter {
  root: THREE.Group;
  rig: RigBuildResult;
  headMesh: THREE.SkinnedMesh;
  bodyMesh: THREE.SkinnedMesh;
  eyeLeftGroup: THREE.Group;
  eyeRightGroup: THREE.Group;
  eyelidTopLeft: THREE.Mesh;
  eyelidTopRight: THREE.Mesh;
  eyelidBotLeft: THREE.Mesh;
  eyelidBotRight: THREE.Mesh;
  browLeft: THREE.Mesh;
  browRight: THREE.Mesh;
  lowerTeethGroup: THREE.Group;
  tongueMesh: THREE.Mesh;
  jawPivot?: THREE.Group;
  hairGroup: THREE.Group;
  clothingGroup: THREE.Group;
  skinnedMeshes: THREE.SkinnedMesh[];
  morphMeshes: THREE.Mesh[];
  landmarks: HumanoidLandmarks;
  headWidth: number;
  headHeight: number;
  headDepth: number;
  dispose: () => void;
}

/** Age- & sex-dimorphic human proportions driven continuously by MorphologyEngine */
export function computeLandmarks(spec: CharacterSpec): HumanoidLandmarks {
  const H = spec.body.height;
  const morph = computeMorphologyProfile(spec);
  const d = morph.dimorphismFactor;
  const isMale = morph.gender === 'male';
  const isFemale = morph.gender === 'female';

  const buildMul =
    spec.body.build === 'slim' ? 0.89
    : spec.body.build === 'athletic' ? 1.04
    : spec.body.build === 'broad' ? 1.1
    : spec.body.build === 'curvy' ? 1.01
    : 1.0;

  const legFactor = spec.body.limbLength;
  const headUnit = (H / morph.headDivisor) * spec.body.headScale;
  const headH = headUnit * spec.head.height;
  const headW = headUnit * THREE.MathUtils.lerp(0.73, isMale ? 0.74 : 0.71, d) * morph.craniumScaleX * spec.head.width;
  const headD = headUnit * THREE.MathUtils.lerp(0.84, isMale ? 0.86 : 0.82, d) * morph.craniumScaleZ * spec.head.depth;

  const headTopY = H;
  const headBaseY = H - headH;
  const neckLen = headH * (isMale ? 0.36 : 0.4) * morph.neckLenMul;
  const neckY = headBaseY - neckLen * 0.38;
  const headY = headBaseY + headH * 0.12;
  const shoulderY = headBaseY - neckLen * 0.94;
  const spine2Y = shoulderY - H * 0.082;
  const spine1Y = shoulderY - H * 0.172;
  const spineY = shoulderY - H * 0.258;
  const hipsY = H * (morph.hipsYFrac + (legFactor - 1) * 0.075);
  const kneeY = hipsY * 0.54;
  const ankleY = H * 0.044;

  // Dimorphism fades smoothly toward zero in infants/children
  const shoulderX = H * morph.baseShoulderFrac * spec.body.shoulderWidth * THREE.MathUtils.lerp(1.0, buildMul, Math.max(0.35, d));
  const upperArmLen = H * 0.17 * legFactor;
  const foreArmLen = H * 0.146 * legFactor;
  const handLen = H * THREE.MathUtils.lerp(0.097, isMale ? 0.102 : 0.092, d) * morph.handScaleMul * Math.sqrt(spec.body.headScale * 0.45 + 0.55);

  const armAngle = isMale ? 0.23 : 0.21;
  const elbowX = shoulderX + Math.sin(armAngle) * upperArmLen;
  const elbowY = shoulderY - Math.cos(armAngle) * upperArmLen;
  const wristAngle = isMale ? 0.19 : 0.17;
  const wristX = elbowX + Math.sin(wristAngle) * foreArmLen;
  const wristY = elbowY - Math.cos(wristAngle) * foreArmLen;

  const curvyHipBoost = isFemale && spec.body.build === 'curvy' ? THREE.MathUtils.lerp(1.0, 1.05, d) : 1.0;
  const hipX = H * morph.baseHipFrac * spec.body.hipWidth * curvyHipBoost;
  const footLen = H * THREE.MathUtils.lerp(0.128, isMale ? 0.132 : 0.122, d) * morph.footScaleMul;

  return {
    hipsY, spineY, spine1Y, spine2Y, neckY, headY, headTopY,
    jawY: headBaseY + headH * 0.23,
    jawZ: headD * 0.08,
    eyeY: headBaseY + headH * morph.eyeYRatio + spec.eyes.verticalOffset,
    eyeZ: headD * 0.345,
    eyeX: headW * 0.192 * spec.eyes.spacing,
    shoulderX, shoulderY, elbowX, elbowY, wristX, wristY, handLen,
    hipX, kneeY, ankleY, footLen, totalHeight: H,
  };
}

/* ============================================================================
 * 1. REFINED ANATOMICAL CRANIUM & FACIAL SKELETON SDF
 *    Builds a genuine human skull + facial skeleton readable from every angle
 *    (front, profile, 3/4, back, top) even completely bald and featureless:
 *    - Narrower frontal/temporal breadth -> wider posterior parietal bosses
 *    - Sloped or infant-bossed forehead -> sculpted supraorbital brow ridge
 *    - Projecting occiput curving inward cleanly into suboccipital nuchal shelf
 *    - Bilateral temporal fossae & submalar/buccal planes (age/sex adaptive)
 *    - Crisp zygomatic arch, mandibular ramus, gonial angle, chin & submental cut
 * ============================================================================ */

function sdfSmoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

interface HeadSurfaceAnchors {
  eyeZ: number;
  browZ: number;
  earX: number;
  earY: number;
  earZ: number;
  mouthZ: number;
  chinY: number;
  chinZ: number;
  jawPivotY: number;
  jawPivotZ: number;
}

interface HeadSculptResult {
  geometry: THREE.BufferGeometry;
  headSdf: (ax: number, y: number, z: number) => number;
  craniumSdf: (ax: number, y: number, z: number) => number;
  anchors: HeadSurfaceAnchors;
}

/** Bisects outward along +X at fixed (y, z) to find exact SDF = 0 lateral surface */
function bisectSurfaceX(
  sdf: (ax: number, y: number, z: number) => number,
  y: number,
  z: number,
  xMin: number,
  xMax: number
): number {
  let lo = xMin;
  let hi = xMax;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) * 0.5;
    if (sdf(mid, y, z) <= 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) * 0.5;
}

/** Bisects outward along +Z at fixed (ax, y) to find exact SDF = 0 anterior surface */
function bisectSurfaceZ(
  sdf: (ax: number, y: number, z: number) => number,
  ax: number,
  y: number,
  zMin: number,
  zMax: number
): number {
  let lo = zMin;
  let hi = zMax;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) * 0.5;
    if (sdf(ax, y, mid) <= 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) * 0.5;
}

function buildSculptedHeadSDF(
  spec: CharacterSpec,
  headW: number,
  headH: number,
  headD: number,
  quality: QualityConfig,
  morph: MorphologyProfile
): HeadSculptResult {
  const isMale = morph.gender === 'male';
  const dim = morph.dimorphismFactor;
  const skull = spec.head.skullShape;
  const jawMul = THREE.MathUtils.clamp(spec.head.jawWidth, 0.72, 1.3);
  const chinMul = THREE.MathUtils.clamp(spec.head.chinLength, 0.72, 1.3);
  const cheek = THREE.MathUtils.clamp(spec.head.cheekboneFullness, 0, 1);
  const forehead = THREE.MathUtils.clamp(spec.head.foreheadHeight, 0.78, 1.24);
  const foreheadSlope = THREE.MathUtils.clamp(
    spec.head.foreheadSlope ?? morph.foreheadSlopeDefault,
    -0.55,
    0.85
  );
  const earPos = THREE.MathUtils.clamp(spec.head.earPosition ?? 0, -1, 1);

  // Distinct skull shape anthropometric modifiers (never subtle ±2% tweaks)
  const skullFrontalNarrow =
    skull === 'square' ? 0.12
    : skull === 'round' ? 0.14
    : skull === 'heart' ? 0.13
    : skull === 'long' ? 0.24
    : 0.2;
  const skullParietalMul =
    skull === 'round' ? 1.045
    : skull === 'long' ? 0.925
    : skull === 'heart' ? 1.035
    : skull === 'square' ? 1.01
    : 1.0;
  const skullHeightMul =
    skull === 'long' ? 1.035
    : skull === 'round' ? 0.968
    : 1.0;
  const skullJawShapeMul =
    skull === 'square' ? 1.11
    : skull === 'round' ? 1.04
    : skull === 'heart' ? 0.85
    : skull === 'long' ? 0.91
    : 0.96;
  const skullChinWidthMul =
    skull === 'square' ? 1.22
    : skull === 'heart' ? 0.78
    : skull === 'round' ? 1.05
    : skull === 'long' ? 0.9
    : 0.96;
  const skullCheekBonus =
    skull === 'heart' ? 0.08
    : skull === 'round' ? 0.05
    : skull === 'square' ? -0.02
    : 0.0;
  const skullChinHeightDelta =
    skull === 'long' ? -0.012
    : skull === 'round' ? 0.01
    : skull === 'heart' ? -0.005
    : 0.0;
  const skullChinProjMul =
    skull === 'long' ? 1.035
    : skull === 'heart' ? 1.045
    : skull === 'round' ? 0.955
    : skull === 'square' ? 0.99
    : 1.0;

  const eyeX = headW * 0.192 * spec.eyes.spacing;
  const eyeY = headH * morph.eyeYRatio + spec.eyes.verticalOffset;

  const n = spec.nose;
  const noseW = headW * THREE.MathUtils.lerp(0.082, isMale ? 0.088 : 0.076, dim) * morph.noseWidthMul * n.width;
  const noseTopY = headH * (morph.eyeYRatio - 0.005) + (n.length - 1) * headH * 0.02;
  const noseSpan = headH * 0.145 * morph.noseLengthMul * n.length;
  const noseTipY = Math.max(headH * 0.305, noseTopY - noseSpan) + n.tipLift * headH * 0.015;
  const noseRootZ = headD * THREE.MathUtils.lerp(0.365, isMale ? 0.386 : 0.368, dim);
  const noseTipZ = headD * (THREE.MathUtils.lerp(0.43, isMale ? 0.486 : 0.456, morph.noseBridgeMul) + 0.036 * (n.bridgeHeight - 1));

  const m = spec.mouth;
  const mouthY = headH * THREE.MathUtils.lerp(0.215, 0.242, morph.faceCompactness) + m.verticalOffset;
  const mouthHalfW = headW * (isMale ? 0.158 : 0.146) * m.width * (m.shape === 'wide' ? 1.1 : 1.0);
  const lipT = headH * (isMale ? 0.016 : 0.018) * m.lipThickness * (m.shape === 'full' ? 1.16 : m.shape === 'thin' ? 0.74 : 1.0);

  // Neurocranium dimensions: asymmetric ovoid wider posteriorly at parietal bosses, narrower at temples
  const craniumRX = headW * 0.482 * morph.parietalBroadness * skullParietalMul;
  const craniumRY = headH * 0.394 * morph.craniumScaleY * skullHeightMul * (0.96 + (forehead - 1.0) * 0.22);
  const craniumRZ = headD * 0.478 * morph.occipitalProj * (skull === 'long' ? 1.03 : skull === 'round' ? 1.01 : 1.0);
  const craniumCY = headH * (0.594 + (forehead - 1.0) * 0.045);
  const craniumCZ = -headD * 0.085;

  // Age- & dimorphism-aware gonial jaw angle and chin geometry
  const jawDef = morph.jawDefinition;
  const gonialX =
    headW *
    THREE.MathUtils.lerp(0.298, isMale ? 0.342 : 0.308, jawDef) *
    jawMul *
    skullJawShapeMul;
  const gonialY = headH * THREE.MathUtils.lerp(0.285, isMale ? 0.262 : 0.286, jawDef);
  const gonialZ = -headD * THREE.MathUtils.lerp(0.018, 0.042, jawDef);

  const chinY = headH * THREE.MathUtils.clamp(
    THREE.MathUtils.lerp(0.142, isMale ? 0.104 : 0.126, jawDef) - (chinMul - 1.0) * 0.055 + skullChinHeightDelta,
    0.068,
    0.165
  );
  const chinZ =
    headD *
    THREE.MathUtils.lerp(0.308, isMale ? 0.354 : 0.326, dim) *
    morph.chinProjMul *
    skullChinProjMul *
    THREE.MathUtils.lerp(0.92, 1.12, (chinMul - 0.75) / 0.5);
  const cheekPad = morph.cheekPadBonus;
  const temporalHollow = morph.temporalHollow;
  const buccalHollow = morph.buccalHollow;
  const nuchalCut = morph.nuchalUndercut;

  // Pure Neurocranium SDF (used both as head base and for exact Hair/Scalp fitting!)
  const craniumSdf = (ax: number, y: number, z: number): number => {
    // 1. Top-down ovoid taper: narrower temples (+Z) -> peak parietal breadth (z ~ -0.13D) -> rounded occiput (-Z)
    const zRef = z + headD * 0.13;
    const frontT = Math.max(0, zRef / (headD * 0.54));
    const backT = Math.max(0, -zRef / (headD * 0.44));
    const vaultHeightMask = sdfSmoothstep(headH * 0.34, headH * 0.64, y);
    const latScale = Math.max(
      0.66,
      1.0 - vaultHeightMask * (frontT * frontT * (skullFrontalNarrow + temporalHollow * 0.06) + backT * backT * 0.12)
    );

    // 2. Forehead slope & suboccipital inward nuchal curve (without distorting neck)
    const browRefY = eyeY + headH * 0.065;
    const fhAbove = Math.max(0, (y - browRefY) / (headH * 0.36));
    const fhFrontMask = sdfSmoothstep(-headD * 0.02, headD * 0.28, z);
    // Negative foreheadSlope (infants/babies) pushes upper frontal dome forward; positive slopes forehead back cleanly
    const zForeheadWarp = fhAbove * foreheadSlope * headD * (foreheadSlope < 0 ? 0.25 : 0.19) * fhFrontMask;

    // Below occipital pole (y < 0.45H, z < -0.08D), pull inward cleanly into suboccipital/nuchal base
    const nuchalMask = sdfSmoothstep(headH * 0.47, headH * 0.21, y) * sdfSmoothstep(-headD * 0.06, -headD * 0.32, z);
    const zNuchalWarp = -nuchalMask * headD * 0.145 * nuchalCut;

    // Slightly flatten mastoid / inferior cranial base so occiput reads crisp in profile & back view
    let d = sdEllipsoid(
      ax / latScale,
      y,
      z + zForeheadWarp + zNuchalWarp,
      0,
      craniumCY,
      craniumCZ,
      craniumRX,
      craniumRY,
      craniumRZ
    ) * Math.min(0.92, latScale);

    // 3. Dedicated occipital lobe prominence (rounded cranial back around inion, clear of nape!)
    const occiput = sdEllipsoid(
      ax,
      y,
      z + zNuchalWarp * 0.85,
      0,
      headH * 0.545,
      -headD * (0.205 + (morph.occipitalProj - 1.0) * 0.18),
      craniumRX * 0.82,
      headH * 0.245,
      headD * 0.315 * morph.occipitalProj
    );
    d = smin(d, occiput, headW * 0.085);

    // 4. Frontal bone dome & eminence (foreheadHeight tunes frontal height/fullness gently)
    const frontalZShift = -foreheadSlope * headD * (foreheadSlope < 0 ? 0.095 : 0.055);
    const frontal = sdEllipsoid(
      ax,
      y,
      z,
      0,
      headH * (0.695 + (forehead - 1.0) * 0.075),
      headD * (0.145 + frontalZShift),
      craniumRX * (0.76 - skullFrontalNarrow * 0.18),
      headH * 0.185 * THREE.MathUtils.lerp(0.9, 1.12, (forehead - 0.8) / 0.4),
      headD * 0.265
    );
    d = smin(d, frontal, headW * 0.072);

    // 5. Bilateral temporal fossa concavity above zygomatic arch & behind orbital outer rim
    if (temporalHollow > 0.05) {
      const templeDepth = THREE.MathUtils.lerp(0.052, 0.086, temporalHollow);
      const templeFossa = sdRoundCone(
        ax,
        y,
        z,
        headW * 0.485,
        headH * 0.515,
        headD * 0.155,
        headW * 0.505,
        headH * 0.655,
        headD * 0.065,
        headW * templeDepth,
        headW * (templeDepth * 1.08)
      );
      d = smax(d, -templeFossa, headW * 0.058);
    }

    // 6. Supraorbital brow ridge / glabella arch (strong in males, subtle/smooth in children & females)
    const bs = morph.browRidgeStrength;
    if (bs > 0.1) {
      const browRidge = sdRoundCone(
        ax,
        y,
        z,
        0,
        eyeY + headH * 0.068,
        headD * THREE.MathUtils.lerp(0.365, 0.415, bs),
        headW * THREE.MathUtils.lerp(0.24, 0.285, bs),
        eyeY + headH * 0.064,
        headD * THREE.MathUtils.lerp(0.255, 0.288, bs),
        headW * THREE.MathUtils.lerp(0.032, 0.052, bs),
        headW * THREE.MathUtils.lerp(0.028, 0.044, bs)
      );
      d = smin(d, browRidge, headW * 0.048);
    }

    return d;
  };

  // Full anatomical head SDF = Neurocranium + Anterior Facial Skeleton + Mandible + Neck Stem
  const headSdf = (ax: number, y: number, z: number): number => {
    let d = craniumSdf(ax, y, z);

    // 1. Anterior Facial Block / Maxilla (narrower & flatter anteriorly than cranium -> preserves temples!)
    const maxilla = sdEllipsoid(
      ax,
      y,
      z,
      0,
      headH * THREE.MathUtils.lerp(0.355, 0.382, morph.faceCompactness),
      headD * 0.145,
      headW * THREE.MathUtils.lerp(0.345, isMale ? 0.338 : 0.325, dim),
      headH * 0.235 * THREE.MathUtils.lerp(0.9, 1.0, morph.faceCompactness),
      headD * 0.265
    );
    d = smin(d, maxilla, headW * 0.072);

    // 2. Zygomatic Bone (Malar prominence under eye) -> Zygomatic Arch running cleanly to pre-auricular root
    const zygomaAmt = THREE.MathUtils.clamp(cheek + skullCheekBonus, 0, 1.15);
    const malarProm = sdEllipsoid(
      ax,
      y,
      z,
      headW * THREE.MathUtils.lerp(0.235, 0.255, zygomaAmt),
      headH * 0.408,
      headD * THREE.MathUtils.lerp(0.288, 0.322, zygomaAmt),
      headW * (0.092 + zygomaAmt * 0.018),
      headH * 0.068,
      headD * (0.09 + zygomaAmt * 0.016)
    );
    const zygomaticArch = sdRoundCone(
      ax,
      y,
      z,
      headW * 0.25,
      headH * 0.415,
      headD * 0.275,
      headW * (isMale ? 0.405 : 0.385),
      headH * 0.445,
      headD * 0.018,
      headW * (0.074 + zygomaAmt * 0.016),
      headW * 0.056
    );
    d = smin(d, malarProm, headW * 0.062);
    d = smin(d, zygomaticArch, headW * 0.056);

    // 3. Submalar / Buccal Plane: plump Bichat cheek pads in babies/infants vs subtle sculpted cheek hollow in adults
    if (cheekPad > 0.12) {
      const bichat = sdEllipsoid(
        ax,
        y,
        z,
        headW * (0.195 + cheekPad * 0.036),
        headH * (0.312 - cheekPad * 0.025),
        headD * (0.205 + cheekPad * 0.034),
        headW * (0.142 + cheekPad * 0.044),
        headH * (0.128 + cheekPad * 0.026),
        headD * (0.148 + cheekPad * 0.036)
      );
      d = smin(d, bichat, headW * 0.08);
    } else if (buccalHollow > 0.08) {
      const hollowStrength = THREE.MathUtils.clamp(buccalHollow * (1.0 - cheekPad), 0, 1.0);
      const submalarHollow = sdEllipsoid(
        ax,
        y,
        z,
        headW * 0.345,
        headH * 0.288,
        headD * 0.185,
        headW * (0.082 + hollowStrength * 0.032),
        headH * 0.068,
        headD * 0.105
      );
      d = smax(d, -submalarHollow, headW * 0.056);
    }

    // 4. Anatomical Mandible: Pre-auricular Ramus -> Gonial Angle -> Mandibular Body -> Mental Chin
    const jawRamus = sdRoundCone(
      ax,
      y,
      z,
      headW * (isMale ? 0.382 : 0.355),
      headH * 0.425,
      -headD * 0.008,
      gonialX,
      gonialY,
      gonialZ,
      headW * (isMale ? 0.072 : 0.064),
      headW * (isMale ? 0.07 : 0.062)
    );
    d = smin(d, jawRamus, headW * THREE.MathUtils.lerp(0.088, 0.052, jawDef));

    const chinCornerX = headW * (isMale ? 0.106 : 0.078) * skullChinWidthMul;
    const jawBody = sdRoundCone(
      ax,
      y,
      z,
      gonialX,
      gonialY,
      gonialZ,
      chinCornerX,
      chinY + headH * 0.015,
      chinZ - headD * 0.03,
      headW * (isMale ? 0.068 : 0.06),
      headW * (isMale ? 0.064 : 0.054)
    );
    d = smin(d, jawBody, headW * THREE.MathUtils.lerp(0.084, 0.05, jawDef));

    // Subtle elder jowl softening strictly below posterior mandibular rim
    if (morph.jowlSoftness > 0.08) {
      const jowl = sdEllipsoid(
        ax,
        y,
        z,
        headW * 0.215,
        headH * 0.195,
        headD * 0.145,
        headW * 0.086,
        headH * 0.058,
        headD * 0.09
      );
      d = smin(d, jowl, headW * (0.064 + morph.jowlSoftness * 0.018));
    }

    // Sculpted Mental Protuberance (Chin)
    const chin = sdEllipsoid(
      ax,
      y,
      z,
      0,
      chinY,
      chinZ,
      headW * (isMale ? 0.114 : 0.104) * skullChinWidthMul * THREE.MathUtils.lerp(0.92, 1.0, jawDef),
      headH * (isMale ? 0.058 : 0.056),
      headD * (isMale ? 0.088 : 0.082)
    );
    d = smin(d, chin, headW * 0.054);

    // 5. Integrated Maxillary / Mandibular Oral Barrel (Alveolar Muzzle)
    const muzzle = sdEllipsoid(
      ax,
      y,
      z,
      0,
      mouthY + headH * 0.016,
      headD * 0.258,
      headW * 0.196,
      headH * 0.108,
      headD * 0.165
    );
    d = smin(d, muzzle, headW * 0.062);

    // 6. Clean Recessed Orbital Sockets under Brow Overhang
    const socket = sdEllipsoid(
      ax,
      y,
      z,
      eyeX,
      eyeY,
      headD * (isMale ? 0.412 : 0.404),
      headW * 0.112 * morph.eyeRadiusMul * 0.96,
      headH * 0.056 * morph.eyeRadiusMul * 0.97,
      headD * 0.108
    );
    d = smax(d, -socket, headW * 0.036);

    // 7. Structured Anatomical Nose (Nasion hollow -> Dorsum Bridge -> Tip -> Alar Wings -> Nostrils)
    const nasionCut = sdEllipsoid(ax, y, z, 0, noseTopY + headH * 0.024, headD * 0.452, headW * 0.076, headH * 0.022, headD * 0.044);
    d = smax(d, -nasionCut, headW * 0.026);

    const midY = (noseTopY + noseTipY) * 0.5;
    const hump = n.shape === 'aquiline' ? headD * 0.014 : n.shape === 'button' ? -headD * 0.012 : 0;
    const bridgeR = headW * THREE.MathUtils.lerp(0.034, isMale ? 0.043 : 0.035, dim) * (n.shape === 'broad' ? 1.15 : 1.0);
    const noseBridge = sdRoundCone(
      ax, y, z,
      0, noseTopY, noseRootZ - headD * 0.008,
      0, midY, (noseRootZ + noseTipZ) * 0.5 + hump - headD * 0.006,
      bridgeR * 0.85, bridgeR * 1.0
    );
    const noseLower = sdRoundCone(
      ax, y, z,
      0, midY, (noseRootZ + noseTipZ) * 0.5 + hump - headD * 0.006,
      0, noseTipY, noseTipZ,
      bridgeR * 1.0, bridgeR * 1.12
    );
    const noseTip = sdEllipsoid(ax, y, z, 0, noseTipY, noseTipZ, noseW * 0.58, headH * 0.027, headD * 0.042);
    const alar = sdEllipsoid(ax, y, z, noseW * 0.56, noseTipY - headH * 0.011, noseTipZ - headD * 0.044, noseW * 0.45, headH * 0.024, headD * 0.038);
    let noseD = smin(noseBridge, noseLower, headW * 0.028);
    noseD = smin(noseD, noseTip, headW * 0.028);
    noseD = smin(noseD, alar, headW * 0.026);
    d = smin(d, noseD, headW * 0.036);

    const alarCrease = sdCapsule(
      ax, y, z,
      noseW * 0.92, noseTipY + headH * 0.008, noseTipZ - headD * 0.056,
      noseW * 0.78, noseTipY - headH * 0.022, noseTipZ - headD * 0.034,
      headW * 0.009
    );
    d = smax(d, -alarCrease, headW * 0.018);

    const nostril = sdEllipsoid(ax, y, z, noseW * 0.36, noseTipY - headH * 0.026, noseTipZ - headD * 0.042, noseW * 0.175, headH * 0.013, headD * 0.028);
    d = smax(d, -nostril, headW * 0.01);

    if (morph.nasolabialDepth > 0.22) {
      const nlDepth = (morph.nasolabialDepth - 0.22) * 0.0092;
      const naso = sdCapsule(
        ax, y, z,
        noseW * 0.9, noseTipY - headH * 0.012, noseTipZ - headD * 0.056,
        mouthHalfW * 1.1, mouthY - headH * 0.01, headD * 0.36,
        headW * Math.max(0.005, nlDepth)
      );
      d = smax(d, -naso, headW * 0.024);
    }

    // 8. Soft Philtrum, Upper/Lower Lip Mounds & Recessed Oral Vestibule
    const philtrum = sdCapsule(ax, y, z, 0, noseTipY - headH * 0.032, headD * 0.438, 0, mouthY + lipT * 1.25, headD * 0.432, headW * 0.012);
    d = smax(d, -philtrum, headW * 0.02);

    const upperLip = sdRoundCone(
      ax, y, z,
      0, mouthY + lipT * 0.72, headD * 0.408,
      mouthHalfW, mouthY + lipT * 0.04, headD * 0.334,
      lipT * 0.78, lipT * 0.34
    );
    const lowerLip = sdRoundCone(
      ax, y, z,
      0, mouthY - lipT * 0.86, headD * 0.404,
      mouthHalfW * 0.92, mouthY - lipT * 0.14, headD * 0.332,
      lipT * 0.86, lipT * 0.32
    );
    d = smin(d, upperLip, headW * 0.022);
    d = smin(d, lowerLip, headW * 0.022);

    const mouthSlot = sdRoundCone(
      ax, y, z,
      0, mouthY - lipT * 0.04, headD * 0.464,
      mouthHalfW * 0.92, mouthY - lipT * 0.08, headD * 0.344,
      lipT * 0.56, lipT * 0.2
    );
    const oralPocket = sdEllipsoid(
      ax, y, z,
      0, mouthY - headH * 0.004, headD * 0.312,
      mouthHalfW * 1.06, headH * 0.038, headD * 0.145
    );
    d = smax(d, -mouthSlot, headW * 0.012);
    d = smax(d, -oralPocket, headW * 0.018);

    const chinFold = sdCapsule(ax, y, z, 0, mouthY - lipT * 2.05, headD * 0.418, headW * 0.08, mouthY - lipT * 1.98, headD * 0.382, headH * 0.014);
    d = smax(d, -chinFold, headW * 0.024);

    // 9. Clean Sloped Submental / Submandibular Undercut & Upright Cervical Stem
    // Carves a sharp anatomical floor of mouth sloping up-and-back toward anterior throat (preserves jawline in profile!)
    const submentalCutSlope = THREE.MathUtils.lerp(0.055, 0.135, nuchalCut * jawDef);
    const submentalZProg = THREE.MathUtils.clamp((headD * 0.32 - z) / (headD * 0.36), 0, 1);
    const submentalFloorY = Math.max(headH * 0.05, chinY - headH * 0.042) + submentalZProg * headH * submentalCutSlope;
    const jawFrontMask = sdfSmoothstep(-headD * 0.045, headD * 0.14, z);
    if (jawFrontMask > 0.01) {
      d = smax(
        d,
        submentalFloorY - y - (1 - jawFrontMask) * headH * 0.15,
        headW * THREE.MathUtils.lerp(0.064, 0.038, jawDef)
      );
    }

    const cranialStem = sdRoundCone(
      ax, y, z,
      0, -headH * 0.085, -headD * 0.072,
      0, headH * 0.215, -headD * 0.066,
      headW * THREE.MathUtils.lerp(0.242, isMale ? 0.264 : 0.22, dim) * Math.min(1.18, morph.neckRadiusMul),
      headW * THREE.MathUtils.lerp(0.252, isMale ? 0.274 : 0.232, dim) * Math.min(1.18, morph.neckRadiusMul)
    );
    d = smin(d, cranialStem, headW * 0.042);

    return d;
  };

  const minPt: [number, number, number] = [-headW * 0.62, -headH * 0.085, -headD * 0.64];
  const maxPt: [number, number, number] = [headW * 0.62, headH * 1.06, headD * 0.62];
  const geometry = extractSurfaceNetsSDF(headSdf, {
    min: minPt,
    max: maxPt,
    resolution: computeAdaptiveResolution({
      boundsSize: [maxPt[0] - minPt[0], maxPt[1] - minPt[1], maxPt[2] - minPt[2]],
      baseResolution: [46, 52, 44],
      complexity: 1.12,
      region: 'face',
      config: quality,
      minAxis: 30,
      maxAxis: 70,
      aspectBlend: 0.22,
    }),
    mirrorX: true,
    smoothIterations: computeAdaptiveSmoothIterations(3, quality),
    uvMode: 'spherical',
  });

  // Solve exact flush surface anchors directly from the SDF so features NEVER float or sink!
  const eyeRadiusApprox =
    headW *
    THREE.MathUtils.lerp(0.065, isMale ? 0.062 : 0.067, dim) *
    morph.eyeRadiusMul *
    THREE.MathUtils.clamp(spec.eyes.size, 0.88, 1.08);
  const earYLocal = headH * (0.438 + earPos * 0.036);
  const earZLocal = -headD * (0.062 + earPos * 0.01);
  const earSurfaceX = bisectSurfaceX(headSdf, earYLocal, earZLocal, headW * 0.2, headW * 0.58);

  const socketBackZ = bisectSurfaceZ(headSdf, eyeX, eyeY, headD * 0.16, headD * 0.54);
  const eyeZApprox = THREE.MathUtils.clamp(socketBackZ + eyeRadiusApprox * 0.48, headD * 0.315, headD * 0.376);

  const browRidgeZ = bisectSurfaceZ(
    headSdf,
    eyeX,
    eyeY + headH * 0.072,
    headD * 0.22,
    headD * 0.56
  );

  const upperMouthZ = bisectSurfaceZ(headSdf, 0, mouthY + lipT * 0.72, headD * 0.24, headD * 0.52);

  return {
    geometry,
    headSdf,
    craniumSdf,
    anchors: {
      eyeZ: eyeZApprox,
      browZ: Math.max(eyeZApprox + eyeRadiusApprox * 1.04, browRidgeZ),
      earX: earSurfaceX,
      earY: earYLocal,
      earZ: earZLocal,
      mouthZ: THREE.MathUtils.clamp(upperMouthZ, headD * 0.38, headD * 0.45),
      chinY,
      chinZ,
      jawPivotY: mouthY + headH * 0.085,
      jawPivotZ: headD * 0.015,
    },
  };
}

/* ============================================================================
 * 2. SEX-DIMORPHIC ANATOMICAL BODY & UPRIGHT NECK SDF
 *    Male: Upright cylindrical neck + SCM tendons + Adam's apple + low traps
 *          + broad planar pecs + sternum/ab contour + V-taper + lean hips.
 *    Female: Slender neck + soft sloped traps + delicate bust + higher narrow
 *            waist + rounded iliac pelvis & glutes.
 * ============================================================================ */

function createBodySdf(spec: CharacterSpec, lm: HumanoidLandmarks, morph: MorphologyProfile): BodySdfFn {
  const H = lm.totalHeight;
  const isMale = morph.gender === 'male';
  const dim = morph.dimorphismFactor;
  const limbSoft = morph.limbSoftness;
  const isAthletic = (spec.body.build === 'athletic' || spec.body.build === 'broad') && dim > 0.35;

  const buildMul =
    spec.body.build === 'slim' ? 0.89
    : spec.body.build === 'athletic' ? 1.04
    : spec.body.build === 'broad' ? 1.1
    : spec.body.build === 'curvy' ? 1.02
    : 1.0;

  const sX = lm.shoulderX;
  const sY = lm.shoulderY;
  const hX = lm.hipX;
  const chestD = H * THREE.MathUtils.lerp(0.058, isMale ? 0.06 : 0.055, dim) * spec.body.chestDepth * buildMul;
  const ribW = sX * THREE.MathUtils.lerp(0.77, isMale ? 0.78 : 0.73, dim);
  const waistW = H * THREE.MathUtils.lerp(0.068, isMale ? 0.069 : 0.06, dim) * spec.body.waistWidth * (isMale ? (isAthletic ? 0.97 : 1.0) : 0.96) * (1 + morph.bellySoftness * 0.14);
  const pelvisW = hX * THREE.MathUtils.lerp(1.4, isMale ? 1.38 : 1.44, dim);

  const neckR = H * THREE.MathUtils.lerp(0.029, isMale ? 0.0325 : 0.0255, dim) * morph.neckRadiusMul * (spec.body.build === 'broad' ? 1.05 : 1.0);
  const neckZBase = -H * 0.01;
  const neckZTop = -H * 0.002;

  const armRSh = H * THREE.MathUtils.lerp(0.031, isMale ? 0.0345 : 0.027, dim) * buildMul * limbSoft;
  const armRBic = H * THREE.MathUtils.lerp(0.027, isMale ? 0.0295 : 0.0238, dim) * buildMul * limbSoft;
  const armRElb = H * THREE.MathUtils.lerp(0.022, isMale ? 0.0235 : 0.02, dim) * buildMul * limbSoft;
  const armRFor = H * THREE.MathUtils.lerp(0.023, isMale ? 0.0258 : 0.021, dim) * buildMul * limbSoft;
  const armRWr = H * THREE.MathUtils.lerp(0.0185, isMale ? 0.0195 : 0.0165, dim) * buildMul * limbSoft;

  const thighR = H * THREE.MathUtils.lerp(0.052, isMale ? 0.051 : 0.053, dim) * limbSoft * (isMale && isAthletic ? 1.04 : 1.0);
  const kneeR = H * THREE.MathUtils.lerp(0.031, isMale ? 0.032 : 0.0305, dim) * buildMul * limbSoft;
  const calfR = H * THREE.MathUtils.lerp(0.034, isMale ? 0.0355 : 0.033, dim) * buildMul * limbSoft;
  const ankleR = H * THREE.MathUtils.lerp(0.0205, isMale ? 0.0215 : 0.0192, dim) * buildMul * limbSoft;

  const eX = lm.elbowX;
  const eY = lm.elbowY;
  const wX = lm.wristX;
  const wY = lm.wristY;
  const kY = lm.kneeY;
  const aY = lm.ankleY;

  return (ax: number, y: number, z: number): number => {
    // 1. Pelvis / Hips / Glutes
    let d = sdEllipsoid(ax, y, z, 0, lm.hipsY + H * 0.006, -H * 0.008, pelvisW, H * THREE.MathUtils.lerp(0.071, isMale ? 0.068 : 0.075, dim), chestD * THREE.MathUtils.lerp(0.9, isMale ? 0.86 : 0.94, dim));
    const iliac = sdEllipsoid(ax, y, z, hX * 0.88, lm.hipsY + H * 0.034, -H * 0.002, hX * THREE.MathUtils.lerp(0.64, isMale ? 0.6 : 0.68, dim), H * 0.042, chestD * 0.78);
    d = smin(d, iliac, H * 0.034);

    const glute = sdEllipsoid(
      ax, y, z,
      hX * 0.66, lm.hipsY - H * 0.01, -chestD * THREE.MathUtils.lerp(0.48, isMale ? 0.44 : 0.56, dim),
      hX * THREE.MathUtils.lerp(0.76, isMale ? 0.72 : 0.82, dim),
      H * THREE.MathUtils.lerp(0.059, isMale ? 0.056 : 0.064, dim),
      chestD * THREE.MathUtils.lerp(0.62, isMale ? 0.58 : 0.74, dim)
    );
    d = smin(d, glute, H * 0.026);
    const gluteCleft = sdCapsule(ax, y, z, 0, lm.hipsY - H * 0.052, -chestD * 0.96, 0, lm.hipsY + H * 0.028, -chestD * 0.96, H * 0.01);
    d = smax(d, -gluteCleft, H * 0.016);

    // 2. Waist / Abdomen (rounded baby tummy & gentle elder softness)
    const waistY = lm.spineY + H * (isMale ? 0.012 : 0.022);
    const bellyZ = H * (0.004 + morph.bellySoftness * 0.022);
    const bellyD = chestD * (0.79 + morph.bellySoftness * 0.24);
    const waist = sdEllipsoid(ax, y, z, 0, waistY, bellyZ, waistW * 1.02, H * 0.084, bellyD);
    d = smin(d, waist, H * (isMale ? 0.048 : 0.046));

    const oblique = sdRoundCone(
      ax, y, z,
      hX * 0.82, lm.hipsY + H * 0.03, 0,
      ribW * 0.84, lm.spine1Y + H * 0.035, -H * 0.002,
      waistW * (isMale ? 0.54 : 0.6), waistW * 0.58
    );
    d = smin(d, oblique, H * 0.048);

    // 3. Ribcage / Upper Torso
    const ribcage = sdEllipsoid(ax, y, z, 0, lm.spine1Y + H * 0.046, -H * 0.004, ribW, H * 0.112, chestD * 0.93);
    d = smin(d, ribcage, H * 0.048);

    // Puberty-gated chest sexual dimorphism (neutral soft torso for babies/children!)
    if (dim > 0.22) {
      if (isMale) {
        const pecMain = sdEllipsoid(
          ax, y, z,
          sX * 0.36, lm.spine2Y + H * 0.016, chestD * 0.44 * dim,
          sX * 0.33, H * 0.046 * dim, chestD * 0.42 * dim
        );
        const pecBridge = sdRoundCone(
          ax, y, z,
          sX * 0.24, lm.spine2Y + H * 0.012, chestD * 0.42 * dim,
          sX * 0.78, sY - H * 0.022, chestD * 0.14 * dim,
          H * 0.026 * dim, H * 0.022 * dim
        );
        d = smin(d, pecMain, H * 0.036);
        d = smin(d, pecBridge, H * 0.032);

        if (dim > 0.45 && morph.bellySoftness < 0.25) {
          const sternum = sdCapsule(ax, y, z, 0, lm.spine1Y + H * 0.018, chestD * 0.98, 0, lm.spine2Y + H * 0.03, chestD * 0.96, H * 0.006);
          d = smax(d, -sternum, H * 0.024);
          const lineaAlba = sdCapsule(ax, y, z, 0, lm.hipsY + H * 0.055, chestD * 0.88, 0, lm.spine1Y + H * 0.02, chestD * 0.92, H * 0.005);
          d = smax(d, -lineaAlba, H * 0.026);
          if (isAthletic) {
            const abUpper = sdEllipsoid(ax, y, z, H * 0.024, lm.spine1Y - H * 0.006, chestD * 0.5, H * 0.024, H * 0.032, chestD * 0.22);
            const abLower = sdEllipsoid(ax, y, z, H * 0.022, lm.spineY + H * 0.004, chestD * 0.47, H * 0.024, H * 0.038, chestD * 0.2);
            d = smin(d, abUpper, H * 0.028);
            d = smin(d, abLower, H * 0.028);
          }
        }
      } else {
        const bust = sdEllipsoid(
          ax, y, z,
          sX * 0.34, lm.spine2Y + H * 0.008, chestD * 0.68 * dim,
          sX * 0.34 * (0.7 + dim * 0.3), H * 0.052 * (0.65 + dim * 0.35), chestD * 0.58 * dim
        );
        d = smin(d, bust, H * 0.036);
      }
    }

    const lats = sdRoundCone(
      ax, y, z,
      ribW * 0.48, lm.spine1Y + H * 0.025, -chestD * 0.2,
      sX * 0.72, sY - H * 0.026, -chestD * 0.14,
      H * THREE.MathUtils.lerp(0.033, isMale ? 0.038 : 0.03, dim) * buildMul,
      H * THREE.MathUtils.lerp(0.035, isMale ? 0.042 : 0.032, dim) * buildMul
    );
    d = smin(d, lats, H * 0.042);

    const spineGroove = sdCapsule(ax, y, z, 0, lm.hipsY + H * 0.04, -chestD * 0.96, 0, sY - H * 0.01, -chestD * 0.96, H * 0.01);
    d = smax(d, -spineGroove, H * 0.022);

    // 4. Clavicles & trapezius
    const clavicle = sdRoundCone(
      ax, y, z,
      H * 0.016, sY + H * 0.002, chestD * 0.28,
      sX * 0.88, sY - H * 0.006, -H * 0.002,
      H * (isMale ? 0.023 : 0.018),
      H * (isMale ? 0.024 : 0.019)
    );
    d = smin(d, clavicle, H * 0.028);

    const trapBaseY = sY + H * THREE.MathUtils.lerp(0.025, isMale ? 0.034 : 0.022, dim);
    const trap = sdRoundCone(
      ax, y, z,
      neckR * 0.9, trapBaseY, -H * 0.014,
      sX * 0.76, sY - H * 0.006, -H * 0.01,
      H * (isMale ? 0.018 : 0.014),
      H * (isMale ? 0.028 : 0.02)
    );
    d = smin(d, trap, H * 0.026);

    // 5. Upright cylindrical neck + subtle SCM & Adam's apple (gated by puberty)
    const neck = sdRoundCone(
      ax, y, z,
      0, sY - H * 0.006, neckZBase,
      0, lm.headY + H * 0.038, neckZTop,
      neckR * 1.05, neckR * 0.95
    );
    d = smin(d, neck, H * 0.022);

    if (dim > 0.25) {
      const scm = sdRoundCone(
        ax, y, z,
        neckR * 0.26, sY + H * 0.008, neckR * 0.78,
        neckR * 0.8, lm.headY + H * 0.02, -H * 0.012,
        H * (isMale ? 0.0065 : 0.0048) * dim,
        H * (isMale ? 0.0074 : 0.0054) * dim
      );
      d = smin(d, scm, H * 0.014);
    }

    if (isMale && dim > 0.55) {
      const adamsApple = sdEllipsoid(
        ax, y, z,
        0, THREE.MathUtils.lerp(sY, lm.headY, 0.56), neckR * 0.82,
        H * 0.006, H * 0.0085, H * 0.0065 * dim
      );
      d = smin(d, adamsApple, H * 0.014);
    }

    const sternalNotch = sdEllipsoid(ax, y, z, 0, sY + H * 0.006, chestD * 0.56, H * 0.011, H * 0.01, H * 0.012);
    d = smax(d, -sternalNotch, H * 0.018);

    // 6. Arms
    const deltoid = sdEllipsoid(ax, y, z, sX * 0.94, sY - H * 0.016, -H * 0.005, armRSh * 1.02, armRSh * 1.15, armRSh * 1.02);
    d = smin(d, deltoid, H * 0.028);

    const upperArm = sdRoundCone(ax, y, z, sX * 0.94, sY - H * 0.018, -H * 0.005, eX, eY, -H * 0.006, armRBic, armRElb);
    d = smin(d, upperArm, H * 0.022);

    const midUAX = (sX * 0.94 + eX) * 0.5;
    const midUAY = (sY + eY) * 0.5;
    const bicep = sdEllipsoid(ax, y, z, midUAX, midUAY, H * 0.005, armRBic * 0.86, H * 0.05, armRBic * 0.9);
    d = smin(d, bicep, H * 0.02);

    const forearm = sdRoundCone(ax, y, z, eX, eY, -H * 0.006, wX, wY, H * 0.005, armRFor, armRWr);
    d = smin(d, forearm, H * 0.016);
    const fMidX = THREE.MathUtils.lerp(eX, wX, 0.28);
    const fMidY = THREE.MathUtils.lerp(eY, wY, 0.28);
    const brachio = sdEllipsoid(ax, y, z, fMidX, fMidY, H * 0.003, armRFor * 0.92, H * 0.036, armRFor * 0.96);
    d = smin(d, brachio, H * 0.016);

    // 7. Legs
    const thighUpper = sdRoundCone(ax, y, z, hX * 0.94, lm.hipsY - H * 0.016, 0, hX, kY, H * 0.005, thighR, kneeR);
    d = smin(d, thighUpper, H * 0.028);

    const quad = sdEllipsoid(ax, y, z, hX, THREE.MathUtils.lerp(kY, lm.hipsY, 0.54), H * 0.012, thighR * 0.86, H * 0.114, thighR * 0.88);
    d = smin(d, quad, H * 0.02);

    const knee = sdEllipsoid(ax, y, z, hX, kY, H * 0.008, kneeR * 0.92, kneeR * 1.05, kneeR * 0.92);
    d = smin(d, knee, H * 0.016);

    const calfTopY = THREE.MathUtils.lerp(aY, kY, 0.68);
    const lowerLeg = sdRoundCone(ax, y, z, hX, kY, H * 0.004, hX, aY - H * 0.01, -H * 0.002, kneeR * 0.9, ankleR);
    d = smin(d, lowerLeg, H * 0.018);

    const gastroc = sdEllipsoid(ax, y, z, hX, calfTopY, -H * 0.013, calfR * 0.88, H * 0.072, calfR * 0.98);
    d = smin(d, gastroc, H * 0.02);

    const ankleBall = sdEllipsoid(ax, y, z, hX, aY + H * 0.004, 0, ankleR * 1.08, H * 0.015, ankleR * 1.0);
    d = smin(d, ankleBall, H * 0.01);

    return d;
  };
}

/* ============================================================================
 * 3. UNIFIED SINGLE-SDF ANATOMICAL 5-FINGER HAND
 *    Aligned 1:1 with SkeletonEngine FINGER_SPECS and forearm vector.
 *    ZERO floating knuckle spheres, ZERO separate finger cylinders!
 * ============================================================================ */

const HAND_FINGER_DEFS: ReadonlyArray<{
  offsetX: number;
  offsetZ: number;
  lengths: [number, number, number];
  angleZ: number;
  angleY: number;
  r: number;
}> = [
  { offsetX: 0.22, offsetZ: 0.22, lengths: [0.22, 0.19, 0.14], angleZ: -0.26, angleY: 0.56, r: 0.066 },
  { offsetX: 0.54, offsetZ: 0.175, lengths: [0.25, 0.175, 0.135], angleZ: -0.04, angleY: 0.08, r: 0.054 },
  { offsetX: 0.565, offsetZ: 0.045, lengths: [0.28, 0.195, 0.145], angleZ: 0.0, angleY: 0.0, r: 0.056 },
  { offsetX: 0.54, offsetZ: -0.09, lengths: [0.255, 0.18, 0.135], angleZ: 0.03, angleY: -0.07, r: 0.052 },
  { offsetX: 0.495, offsetZ: -0.215, lengths: [0.2, 0.145, 0.115], angleZ: 0.06, angleY: -0.14, r: 0.044 },
];

function buildHandGeometry(
  lm: HumanoidLandmarks,
  side: 1 | -1,
  quality: QualityConfig
): { skin: THREE.BufferGeometry; nails: THREE.BufferGeometry } {
  const L = lm.handLen;
  const wrist = new THREE.Vector3(lm.wristX * side, lm.wristY, 0.005);
  const handAxis = new THREE.Vector3((lm.wristX - lm.elbowX) * side, lm.wristY - lm.elbowY, 0.01).normalize();
  const baseDir = new THREE.Vector3(side, 0, 0);
  const alignQ = new THREE.Quaternion().setFromUnitVectors(baseDir, handAxis);

  // Precompute canonical (+X = toward fingertips, +Y = dorsal back, +Z = thumb side) finger chains
  const fingerChains = HAND_FINGER_DEFS.map((fd, idx) => {
    const p0 = new THREE.Vector3(fd.offsetX * L, -0.008 * L, fd.offsetZ * L);
    const dir = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(0, fd.angleY, fd.angleZ, 'XYZ')).normalize();
    const isThumb = idx === 0;
    const curl1 = isThumb ? -0.01 : -0.022;
    const curl2 = isThumb ? -0.018 : -0.038;
    const curl3 = isThumb ? -0.02 : -0.044;
    const p1 = p0.clone().addScaledVector(dir, fd.lengths[0] * L).add(new THREE.Vector3(0, curl1 * L, 0));
    const p2 = p1.clone().addScaledVector(dir, fd.lengths[1] * L).add(new THREE.Vector3(0, curl2 * L, 0));
    const p3 = p2.clone().addScaledVector(dir, fd.lengths[2] * L).add(new THREE.Vector3(0, curl3 * L, 0));
    const r0 = fd.r * L;
    return { fd, p0, p1, p2, p3, r0, isThumb };
  });

  // Single continuous watertight SDF blending wrist -> palm -> thenar/hypothenar pads ->
  // subtle metacarpal domes -> interdigital webbing -> 5 smoothly tapered curved fingers!
  const handSdf = (wx: number, y: number, z: number): number => {
    const x = wx * side;

    // Smooth tapered wrist bridge deeply overlapping forearm (eliminates visible wrist step crease!)
    let d = sdRoundCone(x, y, z, -L * 0.22, 0, 0, L * 0.14, -L * 0.004, 0, L * 0.132, L * 0.126);

    // Flattened organic palm slab with slight natural arch
    const palmCore = sdEllipsoid(x, y, z, L * 0.29, -L * 0.006, L * 0.004, L * 0.265, L * 0.068, L * 0.2);
    const palmMid = sdEllipsoid(x, y, z, L * 0.45, -L * 0.01, -L * 0.006, L * 0.155, L * 0.062, L * 0.226);
    d = smin(d, palmCore, L * 0.105);
    d = smin(d, palmMid, L * 0.09);

    // Soft palmar muscle cushions (balanced thumb base)
    const thenar = sdEllipsoid(x, y, z, L * 0.21, -L * 0.03, L * 0.105, L * 0.12, L * 0.042, L * 0.072);
    const hypothenar = sdEllipsoid(x, y, z, L * 0.29, -L * 0.028, -L * 0.12, L * 0.145, L * 0.038, L * 0.064);
    d = smin(d, thenar, L * 0.065);
    d = smin(d, hypothenar, L * 0.068);

    // Soft thumb web space (first dorsal interosseous muscle)
    const thumbWeb = sdRoundCone(x, y, z, L * 0.16, -L * 0.015, L * 0.13, L * 0.31, -L * 0.016, L * 0.205, L * 0.056, L * 0.044);
    d = smin(d, thumbWeb, L * 0.05);

    // Subtle cupped palm hollow on underside
    const palmHollow = sdEllipsoid(x, y, z, L * 0.34, -L * 0.095, -L * 0.01, L * 0.13, L * 0.04, L * 0.1);
    d = smax(d, -palmHollow, L * 0.042);

    // 5 continuous 3-phalange fingers smoothly blended into palm with soft interdigital webbing
    for (let i = 0; i < fingerChains.length; i++) {
      const fc = fingerChains[i];
      if (!fc.isThumb) {
        const meta = sdRoundCone(
          x, y, z,
          L * 0.24, L * 0.008, fc.p0.z * 0.72,
          fc.p0.x, L * 0.002, fc.p0.z,
          fc.r0 * 0.85, fc.r0 * 0.96
        );
        d = smin(d, meta, L * 0.042);
      }

      const s0 = sdRoundCone(x, y, z, fc.p0.x, fc.p0.y, fc.p0.z, fc.p1.x, fc.p1.y, fc.p1.z, fc.r0 * 0.98, fc.r0 * 0.86);
      const s1 = sdRoundCone(x, y, z, fc.p1.x, fc.p1.y, fc.p1.z, fc.p2.x, fc.p2.y, fc.p2.z, fc.r0 * 0.86, fc.r0 * 0.76);
      const s2 = sdRoundCone(x, y, z, fc.p2.x, fc.p2.y, fc.p2.z, fc.p3.x, fc.p3.y, fc.p3.z, fc.r0 * 0.76, fc.r0 * 0.62);

      let fdDist = smin(s0, s1, L * 0.016);
      fdDist = smin(fdDist, s2, L * 0.014);
      d = smin(d, fdDist, fc.isThumb ? L * 0.032 : L * 0.02);
    }

    return d;
  };

  const minX = side === 1 ? -L * 0.24 : -L * 1.24;
  const maxX = side === 1 ? L * 1.24 : L * 0.24;
  const handMin: [number, number, number] = [minX, -L * 0.24, -L * 0.34];
  const handMax: [number, number, number] = [maxX, L * 0.14, L * 0.42];
  const skin = extractSurfaceNetsSDF(handSdf, {
    min: handMin,
    max: handMax,
    resolution: computeAdaptiveResolution({
      boundsSize: [handMax[0] - handMin[0], handMax[1] - handMin[1], handMax[2] - handMin[2]],
      baseResolution: [26, 18, 22],
      complexity: 1.12,
      region: 'hands',
      config: quality,
      minAxis: 14,
      maxAxis: 42,
      aspectBlend: 0.18,
    }),
    smoothIterations: computeAdaptiveSmoothIterations(3, quality),
    uvMode: 'cylindrical',
  });
  skin.applyQuaternion(alignQ);
  skin.translate(wrist.x, wrist.y, wrist.z);

  // Subtle curved dorsal fingernails seated flush on each distal tip
  const nailW = computeAdaptiveSegments(8, 'hands', quality, 5);
  const nailH = computeAdaptiveSegments(6, 'hands', quality, 4);
  const nailParts: THREE.BufferGeometry[] = [];
  for (const fc of fingerChains) {
    const nailGeo = new THREE.SphereGeometry(fc.r0 * 0.48, nailW, nailH);
    nailGeo.scale(1.18, 0.22, 0.82);
    const localPos = fc.p2.clone().lerp(fc.p3, 0.65).add(new THREE.Vector3(0, fc.r0 * 0.56, 0));
    const localDir = fc.p3.clone().sub(fc.p2).normalize();
    const nq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), localDir);
    nailGeo.applyQuaternion(nq);
    nailGeo.translate(localPos.x, localPos.y, localPos.z);
    if (side === -1) {
      nailGeo.scale(-1, 1, 1);
      // Reverse winding on mirrored X nail geometry
      const idx = nailGeo.index;
      if (idx) {
        for (let i = 0; i < idx.count; i += 3) {
          const b = idx.getX(i + 1);
          idx.setX(i + 1, idx.getX(i + 2));
          idx.setX(i + 2, b);
        }
        idx.needsUpdate = true;
      }
      nailGeo.computeVertexNormals();
    }
    nailGeo.applyQuaternion(alignQ);
    nailGeo.translate(wrist.x, wrist.y, wrist.z);
    nailParts.push(nailGeo);
  }
  const nails = mergeNormalizedGeometries(nailParts);
  nailParts.forEach((g) => g.dispose());
  return { skin, nails };
}

/* ============================================================================
 * 4. UNIFIED SINGLE-SDF 5-TOE ANATOMICAL FEET (Flush at y = 0)
 * ============================================================================ */

function buildFootGeometry(
  lm: HumanoidLandmarks,
  side: 1 | -1,
  quality: QualityConfig
): { skin: THREE.BufferGeometry; nails: THREE.BufferGeometry } {
  const footLen = lm.footLen;
  const footW = footLen * 0.4;
  const hx = lm.hipX * side;
  const aY = lm.ankleY;

  const toeDefs = [
    { xOff: -0.26, len: 0.18, r: 0.145 },
    { xOff: -0.07, len: 0.17, r: 0.12 },
    { xOff: 0.1, len: 0.155, r: 0.112 },
    { xOff: 0.25, len: 0.135, r: 0.104 },
    { xOff: 0.38, len: 0.115, r: 0.095 },
  ];

  // Sleek anatomical foot (natural sloping instep, solid rounded toes with zero razor fins!)
  const footSdf = (x: number, y: number, z: number): number => {
    const heel = sdEllipsoid(x, y, z, 0, aY * 0.34, -footLen * 0.1, footW * 0.34, aY * 0.36, footLen * 0.15);
    const ankleStem = sdRoundCone(x, y, z, 0, aY * 1.15, 0, 0, aY * 0.42, 0.005, footW * 0.27, footW * 0.32);
    const instep = sdRoundCone(x, y, z, 0, aY * 0.62, footLen * 0.02, 0, aY * 0.26, footLen * 0.38, footW * 0.28, footW * 0.4);
    const midfoot = sdRoundCone(x, y, z, 0, aY * 0.22, -footLen * 0.05, 0, aY * 0.2, footLen * 0.36, footW * 0.31, footW * 0.43);
    const ball = sdEllipsoid(x, y, z, 0, aY * 0.2, footLen * 0.38, footW * 0.45, aY * 0.2, footLen * 0.16);
    const toePad = sdEllipsoid(x, y, z, 0, aY * 0.18, footLen * 0.5, footW * 0.42, aY * 0.15, footLen * 0.1);
    let d = smin(heel, ankleStem, footW * 0.16);
    d = smin(d, instep, footW * 0.15);
    d = smin(d, midfoot, footW * 0.14);
    d = smin(d, ball, footW * 0.13);
    d = smin(d, toePad, footW * 0.1);

    for (const t of toeDefs) {
      const tx = -t.xOff * footW * side;
      const tr = Math.max(footW * t.r, 0.011);
      const td = sdRoundCone(
        x, y, z,
        tx, tr * 1.08, footLen * 0.44,
        tx, tr * 1.02, footLen * (0.44 + t.len),
        tr * 1.05, tr * 0.94
      );
      d = smin(d, td, footW * 0.045);
    }

    const archCut = sdEllipsoid(x, y, z, -side * footW * 0.2, -0.002, footLen * 0.1, footW * 0.24, aY * 0.09, footLen * 0.15);
    d = smax(d, -archCut, footW * 0.06);
    d = smax(d, -y, 0.002);
    return d;
  };

  const footMin: [number, number, number] = [-footW * 0.62, -0.004, -footLen * 0.32];
  const footMax: [number, number, number] = [footW * 0.62, aY * 1.24, footLen * 0.72];
  const skin = extractSurfaceNetsSDF(footSdf, {
    min: footMin,
    max: footMax,
    resolution: computeAdaptiveResolution({
      boundsSize: [footMax[0] - footMin[0], footMax[1] - footMin[1], footMax[2] - footMin[2]],
      baseResolution: [24, 20, 34],
      complexity: 0.98,
      region: 'secondary',
      config: quality,
      minAxis: 12,
      maxAxis: 40,
      aspectBlend: 0.2,
    }),
    smoothIterations: computeAdaptiveSmoothIterations(2, quality),
    uvMode: 'cylindrical',
  });
  skin.translate(hx, 0, 0);

  const toeNailW = computeAdaptiveSegments(8, 'secondary', quality, 4);
  const toeNailH = computeAdaptiveSegments(6, 'secondary', quality, 3);
  const nailParts: THREE.BufferGeometry[] = [];
  for (const t of toeDefs) {
    const tx = hx - t.xOff * footW * side;
    const tr = footW * t.r;
    const nail = new THREE.SphereGeometry(tr * 0.54, toeNailW, toeNailH);
    nail.scale(0.95, 0.22, 0.88);
    nail.translate(tx, tr * 1.35, footLen * (0.44 + t.len) - tr * 0.6);
    nailParts.push(nail);
  }
  const nails = mergeNormalizedGeometries(nailParts);
  nailParts.forEach((g) => g.dispose());
  return { skin, nails };
}

/* ============================================================================
 * 5. SCULPTED EAR, SOFT INTEGRATED LIPS, DENTAL ARCH & FEATHERED EYEBROWS
 * ============================================================================ */

function buildSculptedEarGeometry(size: number, quality: QualityConfig): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const earSeg = (n: number, min = 5) => computeAdaptiveSegments(n, 'secondary', quality, min);
  // Sculpted concha bowl with natural thickness
  const shell = new THREE.SphereGeometry(size * 0.34, earSeg(14, 8), earSeg(12, 6));
  shell.scale(0.5, 1.3, 0.32);
  parts.push(shell);

  const concha = new THREE.SphereGeometry(size * 0.14, earSeg(10, 6), earSeg(8, 5));
  concha.scale(0.42, 1.05, 0.55);
  concha.translate(-size * 0.01, -size * 0.04, size * 0.02);
  parts.push(concha);

  const helixCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-size * 0.08, size * 0.36, size * 0.04),
    new THREE.Vector3(size * 0.14, size * 0.46, 0.0),
    new THREE.Vector3(size * 0.25, size * 0.22, -size * 0.04),
    new THREE.Vector3(size * 0.23, -size * 0.14, -size * 0.04),
    new THREE.Vector3(size * 0.1, -size * 0.42, 0.0),
    new THREE.Vector3(-size * 0.04, -size * 0.38, size * 0.04),
  ]);
  parts.push(createVariableTube(helixCurve, earSeg(18, 10), earSeg(8, 5), (t) => Math.max(0.002, size * THREE.MathUtils.lerp(0.07, 0.098, t > 0.72 ? (t - 0.72) / 0.28 : 0.2)), true));

  const antiCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-size * 0.02, size * 0.23, size * 0.075),
    new THREE.Vector3(size * 0.11, size * 0.16, size * 0.055),
    new THREE.Vector3(size * 0.08, -size * 0.12, size * 0.052),
  ]);
  parts.push(createVariableTube(antiCurve, earSeg(10, 6), earSeg(6, 4), () => Math.max(0.002, size * 0.048), true));

  const lobe = new THREE.SphereGeometry(size * 0.135, earSeg(10, 6), earSeg(8, 5));
  lobe.scale(0.82, 1.05, 0.65);
  lobe.translate(size * 0.04, -size * 0.36, size * 0.02);
  parts.push(lobe);

  const tragus = new THREE.SphereGeometry(size * 0.068, earSeg(8, 5), earSeg(8, 5));
  tragus.scale(0.7, 1.15, 0.85);
  tragus.translate(-size * 0.095, -size * 0.06, size * 0.105);
  parts.push(tragus);

  const merged = mergeNormalizedGeometries(parts);
  parts.forEach((p) => p.dispose());
  sanitizeGeometryNormals(merged);
  return merged;
}

/** Independently modeled vermilion upper lip, lower lip, and flexible corner commissures */
function buildLipsGeometry(
  spec: CharacterSpec,
  headW: number,
  headH: number,
  headD: number,
  quality: QualityConfig
): { upper: THREE.BufferGeometry; lower: THREE.BufferGeometry; corner: THREE.BufferGeometry; mouthHalfW: number; thickBase: number } {
  const m = spec.mouth;
  const mouthHalfW = headW * 0.158 * m.width * (m.shape === 'wide' ? 1.12 : 1.0);
  const thickBase = headH * 0.0185 * m.lipThickness * (m.shape === 'full' ? 1.18 : m.shape === 'thin' ? 0.74 : 1.0);

  // Curved labial arc hugging maxillary contour right in front of the upper dental arch
  const upperCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-mouthHalfW * 0.96, -thickBase * 0.34, -headD * 0.068),
    new THREE.Vector3(-mouthHalfW * 0.48, thickBase * 0.34, -headD * 0.016),
    new THREE.Vector3(-mouthHalfW * 0.14, thickBase * (m.shape === 'cupid' ? 0.7 : 0.48), headD * 0.008),
    new THREE.Vector3(0, thickBase * (m.shape === 'cupid' ? 0.38 : 0.44), headD * 0.012),
    new THREE.Vector3(mouthHalfW * 0.14, thickBase * (m.shape === 'cupid' ? 0.7 : 0.48), headD * 0.008),
    new THREE.Vector3(mouthHalfW * 0.48, thickBase * 0.34, -headD * 0.016),
    new THREE.Vector3(mouthHalfW * 0.96, -thickBase * 0.34, -headD * 0.068),
  ]);

  const lowerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-mouthHalfW * 0.94, -thickBase * 0.32, -headD * 0.068),
    new THREE.Vector3(-mouthHalfW * 0.44, -thickBase * 0.56, -headD * 0.012),
    new THREE.Vector3(0, -thickBase * 0.68, headD * 0.008),
    new THREE.Vector3(mouthHalfW * 0.44, -thickBase * 0.56, -headD * 0.012),
    new THREE.Vector3(mouthHalfW * 0.94, -thickBase * 0.32, -headD * 0.068),
  ]);

  const rMin = thickBase * 0.26;
  const lipTubSegs = computeAdaptiveSegments(26, 'face', quality, 16);
  const lipRadSegs = computeAdaptiveSegments(12, 'face', quality, 8);
  const upper = createVariableTube(
    upperCurve, lipTubSegs, lipRadSegs,
    (t) => Math.max(rMin, thickBase * 0.66 * Math.pow(Math.sin(t * Math.PI), 0.54)),
    true
  );
  const lower = createVariableTube(
    lowerCurve, lipTubSegs, lipRadSegs,
    (t) => Math.max(rMin, thickBase * 0.78 * Math.pow(Math.sin(t * Math.PI), 0.48)),
    true
  );
  // Subtle rounded commissure bead joining upper & lower lips seamlessly when mouth stretches wide
  const corner = new THREE.SphereGeometry(thickBase * 0.34, 10, 8);
  corner.scale(0.86, 0.92, 0.78);
  return { upper, lower, corner, mouthHalfW, thickBase };
}

type DentitionStage = MouthDiagnosticMetrics['dentitionStage'];

function resolveDentitionStage(age: number): {
  stage: DentitionStage;
  toothCount: number;
  crownScale: number;
  spacingMul: number;
  enamelHex: string;
  enamelRough: number;
  gumRecede: number;
} {
  if (age < 0.85) {
    return { stage: 'infant_gums', toothCount: age > 0.62 ? 2 : 0, crownScale: 0.42, spacingMul: 1.1, enamelHex: '#f6f3ec', enamelRough: 0.22, gumRecede: 0 };
  }
  if (age < 2.6) {
    return { stage: 'baby_primary', toothCount: 8, crownScale: 0.7, spacingMul: 1.04, enamelHex: '#f6f2e8', enamelRough: 0.2, gumRecede: 0 };
  }
  if (age < 10.5) {
    return { stage: 'child_mixed', toothCount: 10, crownScale: 0.84, spacingMul: 1.02, enamelHex: '#f3eee2', enamelRough: 0.19, gumRecede: 0 };
  }
  if (age < 60) {
    return { stage: 'adult_full', toothCount: 14, crownScale: 1.0, spacingMul: 0.96, enamelHex: '#f0eadb', enamelRough: 0.18, gumRecede: 0 };
  }
  return { stage: 'elder_full', toothCount: 14, crownScale: 0.98, spacingMul: 0.98, enamelHex: '#dfd3bc', enamelRough: 0.28, gumRecede: 0.22 };
}

/** Sculpted individual tooth geometry (chisel incisor, pointed canine, oval premolar, wide molar) */
function createSingleToothGeometry(
  kind: 'central' | 'lateral' | 'canine' | 'premolar' | 'molar',
  w: number,
  h: number,
  d: number,
  isUpper: boolean,
  seg: number
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.5, seg, Math.max(6, seg - 2));
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const dir = isUpper ? -1 : 1; // incisal edge faces down for upper arch, up for lower arch
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i); // -0.5..0.5
    let y = pos.getY(i); // -0.5..0.5
    let z = pos.getZ(i); // -0.5..0.5

    // Vertical factor from gum neck (0) to biting edge (1)
    const towardEdge = THREE.MathUtils.clamp((y * dir + 0.5), 0, 1);

    // Sculpted anatomical labial convexity + flattened lingual surface
    if (z < 0) z *= kind === 'molar' || kind === 'premolar' ? 0.85 : 0.45;
    else z *= 1.0 - towardEdge * (kind === 'central' || kind === 'lateral' ? 0.42 : 0.22);

    // Taper width slightly into the gum neck
    const neckTaper = THREE.MathUtils.lerp(0.76, 1.0, Math.pow(towardEdge, 0.55));
    x *= neckTaper;

    // Shape distinct biting edge per tooth type smoothly without folding sphere latitude rings
    const edgeBlend = THREE.MathUtils.smoothstep(towardEdge, 0.64, 1.0);
    if (kind === 'central' || kind === 'lateral') {
      if (edgeBlend > 0) {
        const sq = Math.pow(Math.abs(x) * 2, 2.0) * 0.095;
        y = THREE.MathUtils.lerp(y, dir * (0.47 - sq), edgeBlend * 0.52);
      }
      x = Math.sign(x) * Math.pow(Math.abs(x) * 2, 0.84) * 0.5 * neckTaper;
    } else if (kind === 'canine') {
      if (edgeBlend > 0) {
        const cusp = Math.pow(Math.max(0, 1 - Math.abs(x) * 2.0), 1.35) * 0.065;
        y = THREE.MathUtils.lerp(y, dir * (0.44 + cusp), edgeBlend * 0.52);
      }
    } else if (kind === 'premolar') {
      if (edgeBlend > 0) {
        y = THREE.MathUtils.lerp(y, dir * (0.45 + (Math.abs(z) > 0.12 ? 0.032 : -0.014)), edgeBlend * 0.48);
      }
    } else {
      x = Math.sign(x) * Math.pow(Math.abs(x) * 2, 0.72) * 0.5 * neckTaper;
      z = Math.sign(z) * Math.pow(Math.abs(z) * 2, 0.76) * 0.5;
      if (edgeBlend > 0) {
        const cuspRipple = Math.cos(x * Math.PI * 3.8) * Math.cos(z * Math.PI * 3.2) * 0.04;
        y = THREE.MathUtils.lerp(y, dir * (0.45 + cuspRipple), edgeBlend * 0.48);
      }
    }

    pos.setXYZ(i, x * w, y * h, z * d);
  }
  sanitizeGeometryNormals(geo);
  return geo;
}

/**
 * Full anatomical dental arch + scalloped pink gingiva (gums) + curved hard palate.
 * Positioned in local head coordinates so apex sits right behind the closed lips!
 */
function buildDentalSystem(
  headW: number,
  headH: number,
  headD: number,
  age: number,
  quality: QualityConfig
): {
  upperTeeth: THREE.BufferGeometry | null;
  lowerTeeth: THREE.BufferGeometry | null;
  upperGums: THREE.BufferGeometry;
  lowerGums: THREE.BufferGeometry;
  palate: THREE.BufferGeometry;
  cavity: THREE.BufferGeometry;
  info: ReturnType<typeof resolveDentitionStage>;
} {
  const info = resolveDentitionStage(age);
  const seg = computeAdaptiveSegments(12, 'face', quality, 8);

  const archWUpper = headW * 0.146;
  const archDUpper = headD * 0.132;
  const archWLower = archWUpper * 0.91;
  const archDLower = archDUpper * 0.9;

  const makeArchPoint = (ang: number, rX: number, rZ: number) =>
    new THREE.Vector3(Math.sin(ang) * rX, 0, (Math.cos(ang) - 1) * rZ);

  const buildArch = (isUpper: boolean) => {
    const rX = isUpper ? archWUpper : archWLower;
    const rZ = isUpper ? archDUpper : archDLower;
    const dir = isUpper ? -1 : 1;

    // 1. Curved scalloped horseshoe gums (gingiva)
    const gumPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const u = (i / 14) * 2 - 1;
      const ang = u * 1.18;
      const pt = makeArchPoint(ang, rX * 0.98, rZ * 0.98);
      pt.y = -dir * headH * 0.011;
      gumPts.push(pt);
    }
    const gumCurve = new THREE.CatmullRomCurve3(gumPts);
    const gumGeo = createVariableTube(
      gumCurve,
      computeAdaptiveSegments(22, 'face', quality, 12),
      computeAdaptiveSegments(10, 'face', quality, 6),
      (t) => headH * THREE.MathUtils.lerp(0.017, 0.022, Math.sin(t * Math.PI)) * (1 - info.gumRecede * 0.15),
      true
    );

    // 2. Individual anatomical teeth arranged along the parabolic arch
    const toothParts: THREE.BufferGeometry[] = [];
    const n = info.toothCount;
    if (n > 0) {
      const maxAng = n <= 2 ? 0.12 : n <= 8 ? 0.62 : n <= 10 ? 0.84 : 1.08;
      for (let i = 0; i < n; i++) {
        const u = n === 1 ? 0 : (i / (n - 1)) * 2 - 1; // -1..1
        const absIdx = Math.abs((i + 0.5) - n * 0.5); // 0.5 = central incisors, increasing outward
        let kind: 'central' | 'lateral' | 'canine' | 'premolar' | 'molar' = 'molar';
        let wMul = 1.0;
        let hMul = 1.0;
        let dMul = 1.0;

        if (absIdx < 1.0) {
          kind = 'central'; wMul = isUpper ? 1.24 : 0.94; hMul = isUpper ? 1.08 : 0.94; dMul = 0.88;
        } else if (absIdx < 2.0) {
          kind = 'lateral'; wMul = isUpper ? 1.02 : 0.9; hMul = isUpper ? 1.0 : 0.92; dMul = 0.84;
        } else if (absIdx < 3.0) {
          kind = n <= 8 ? 'lateral' : 'canine'; wMul = 1.0; hMul = 1.02; dMul = 0.96;
        } else if (absIdx < 5.0) {
          kind = 'premolar'; wMul = 1.06; hMul = 0.92; dMul = 1.12;
        } else {
          kind = 'molar'; wMul = 1.26; hMul = 0.84; dMul = 1.28;
        }

        const baseW = headW * 0.034 * info.crownScale * (1 / Math.max(0.92, info.spacingMul));
        const baseH = headH * (isUpper ? 0.031 : 0.028) * info.crownScale * (1 + info.gumRecede * 0.3);
        const baseD = headW * 0.021 * info.crownScale;

        const tGeo = createSingleToothGeometry(kind, baseW * wMul, baseH * hMul, baseD * dMul, isUpper, seg);
        const ang = u * maxAng;
        const p = makeArchPoint(ang, rX, rZ);
        // Subtle natural curve of Spee + labial tilt for realistic smile sparkle
        const speeY = Math.pow(Math.abs(u), 2) * headH * 0.004 * -dir;
        tGeo.rotateX(isUpper ? 0.08 : -0.06);
        tGeo.rotateY(ang * 0.92);
        tGeo.translate(p.x, dir * baseH * 0.24 + speeY, p.z);
        toothParts.push(tGeo);
      }
    }

    const teeth = toothParts.length > 0 ? mergeNormalizedGeometries(toothParts) : null;
    toothParts.forEach((g) => g.dispose());
    return { teeth, gums: gumGeo };
  };

  const upper = buildArch(true);
  const lower = buildArch(false);

  // 3. Domed hard palate tucked strictly INSIDE the upper dental arch roof
  const palate = new THREE.SphereGeometry(
    archWUpper * 0.9,
    computeAdaptiveSegments(18, 'face', quality, 10),
    computeAdaptiveSegments(12, 'face', quality, 6),
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.56
  );
  palate.scale(0.96, 0.3 * (headH / headW), 0.92);
  palate.translate(0, headH * 0.012, -archDUpper * 0.92);

  // 4. Deep dark oral cavity backdrop cup seated in the exact safe zone between:
  //    - LowerTeeth front edge at max 24° jaw open (~0.275 * headD)
  //    - Internal Neck cylinder front wall (~0.210 * headD)
  //    Centering at archApexZ - 0.124*headD (= 0.252*headD) with shallow Z depth guarantees
  //    ZERO coverage of lower teeth/tongue AND ZERO visible brown neck wall!
  const cavity = new THREE.SphereGeometry(
    archWUpper * 1.08,
    computeAdaptiveSegments(18, 'secondary', quality, 10),
    computeAdaptiveSegments(14, 'secondary', quality, 8),
    0,
    Math.PI * 2,
    Math.PI * 0.5,
    Math.PI * 0.5
  );
  cavity.rotateX(Math.PI * 0.5);
  cavity.scale(1.04, 0.88 * (headH / headW), 0.24);
  cavity.translate(0, -headH * 0.022, -headD * 0.118);

  return {
    upperTeeth: upper.teeth,
    lowerTeeth: lower.teeth,
    upperGums: upper.gums,
    lowerGums: lower.gums,
    palate,
    cavity,
    info,
  };
}

/** Articulated anatomical tongue blade with subtle dorsal median groove (non-singular loft, zero pinched poles) */
function buildTongueGeometry(headW: number, headH: number, headD: number, quality: QualityConfig): THREE.BufferGeometry {
  const radSegs = computeAdaptiveSegments(16, 'face', quality, 10);
  const slices = 10;
  const maxHalfW = headW * 0.088;
  const maxHalfH = headH * 0.028;
  const rings = [];

  for (let i = 0; i < slices; i++) {
    const t = i / (slices - 1);
    const u = (t * 2 - 1) * 0.92; // stays non-zero at ends so caps never collapse to zero area
    const endRound = Math.sqrt(Math.max(0.14, 1 - u * u));
    const wProfile = THREE.MathUtils.lerp(1.08, 0.58, Math.pow(t, 1.45)) * endRound;
    const hProfile = THREE.MathUtils.lerp(1.0, 0.42, Math.pow(t, 1.3)) * endRound;
    const zPos = THREE.MathUtils.lerp(-0.0336, 0.2064, t) * headD;
    rings.push({
      center: new THREE.Vector3(0, zPos, 0),
      rx: Math.max(0.001, maxHalfW * wProfile),
      rz: Math.max(0.0008, maxHalfH * hProfile),
      squareness: 2.0,
    });
  }

  const geo = createLoftGeometry(rings, { radialSegments: radSegs, capStart: true, capEnd: true });
  geo.rotateX(Math.PI * 0.5);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    if (y > 0) {
      const tipT = THREE.MathUtils.clamp((z / (headD * 0.24)) + 0.14, 0, 1);
      const xn = x / Math.max(1e-4, maxHalfW);
      const env = Math.sin(tipT * Math.PI);
      y *= 1 - Math.exp(-(xn * xn) * 14) * 0.26 * env;
      pos.setY(i, y);
    }
  }
  pos.needsUpdate = true;
  sanitizeGeometryNormals(geo);
  return geo;
}

/** Layered feathered eyebrow strands hugging the sculpted supraorbital brow ridge */
function buildSculptedBrowGeometry(
  side: 1 | -1,
  eyeX: number,
  eyeYLocal: number,
  eyeZLocal: number,
  eyeRadius: number,
  headH: number,
  headD: number,
  spec: CharacterSpec,
  quality: QualityConfig,
  morph: MorphologyProfile,
  solvedBrowZ?: number
): THREE.BufferGeometry {
  const male = morph.gender === 'male';
  const arch = male ? Math.min(0.24, spec.eyes.browArch) : spec.eyes.browArch;
  const ageThin = morph.age < 6 ? 0.68 : morph.age > 65 ? 0.88 : 1.0;
  const bThick = headH * (male ? 0.0155 : 0.0115) * spec.eyes.browThickness * ageThin;
  const browZ = Math.max(eyeZLocal + eyeRadius * 1.02, solvedBrowZ ?? headD * (male ? 0.422 : 0.408));

  const layers: THREE.BufferGeometry[] = [];
  const layerOffsets = [
    { dy: -0.04, dz: 0.002, mul: 0.85, tail: 0.34 },
    { dy: 0.0, dz: 0.005, mul: 1.0, tail: 0.36 },
    { dy: 0.05, dz: 0.001, mul: 0.72, tail: 0.28 },
  ];
  const tubSegs = computeAdaptiveSegments(16, 'face', quality, 10);
  const radSegs = computeAdaptiveSegments(8, 'face', quality, 5);

  for (let l = 0; l < layerOffsets.length; l++) {
    const lo = layerOffsets[l];
    const startShift = l === 2 ? -0.96 : -1.14 + l * 0.08;
    const endShift = l === 2 ? 1.38 : 1.48;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(
        side * (eyeX + eyeRadius * startShift),
        eyeYLocal + eyeRadius * ((male ? 1.12 : 1.3) + lo.dy),
        browZ + headD * lo.dz
      ),
      new THREE.Vector3(
        side * (eyeX - eyeRadius * 0.14),
        eyeYLocal + eyeRadius * ((male ? 1.24 : 1.56) + arch * 0.22 + lo.dy * 1.4),
        browZ + headD * lo.dz
      ),
      new THREE.Vector3(
        side * (eyeX + eyeRadius * 0.62),
        eyeYLocal + eyeRadius * ((male ? 1.24 : 1.62) + arch * 0.3 + lo.dy * 1.1),
        browZ - headD * 0.032 + headD * lo.dz
      ),
      new THREE.Vector3(
        side * (eyeX + eyeRadius * endShift),
        eyeYLocal + eyeRadius * ((male ? 1.0 : 1.28) + arch * 0.08 + lo.dy * 0.6),
        browZ - headD * 0.095
      ),
    ]);
    layers.push(
      createVariableTube(
        curve,
        tubSegs,
        radSegs,
        (t) => Math.max(0.0014, bThick * lo.mul * THREE.MathUtils.lerp(1.0, lo.tail, Math.pow(t, 1.35))),
        true
      )
    );
  }

  const geo = mergeNormalizedGeometries(layers);
  layers.forEach((g) => g.dispose());
  const yCenter = eyeYLocal + eyeRadius * 1.26;
  geo.translate(0, -yCenter, -browZ);
  geo.scale(1, 0.56, 0.42);
  geo.translate(0, yCenter, browZ);
  sanitizeGeometryNormals(geo);
  return geo;
}

/** Builds a curved fan of tapered individual upper eyelashes in lidTop local space */
function buildUpperEyelashFanGeometry(
  eyeRadius: number,
  lidScale: number,
  isFemale: boolean,
  isYoungChild: boolean,
  quality: QualityConfig
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const baseR = eyeRadius * 1.125;

  // Continuous soft tapered lash-line ribbon hugging the upper lid margin
  const bandSegs = computeAdaptiveSegments(14, 'face', quality, 8);
  const bandPts: THREE.Vector3[] = [];
  for (let i = 0; i <= bandSegs; i++) {
    const u = i / bandSegs;
    const phi = THREE.MathUtils.lerp(Math.PI * 0.14, Math.PI * 0.86, u);
    bandPts.push(new THREE.Vector3(-Math.cos(phi) * baseR * lidScale, 0.0, Math.sin(phi) * baseR * 1.05));
  }
  parts.push(
    createVariableTube(
      new THREE.CatmullRomCurve3(bandPts),
      bandSegs,
      5,
      (t) => Math.max(eyeRadius * 0.016, eyeRadius * (isFemale && !isYoungChild ? 0.048 : 0.036) * Math.sin(t * Math.PI * 0.9 + 0.15)),
      true
    )
  );

  // Delicate closely-spaced lash tufts curving forward & softly outward (never vertical spikes!)
  const count = quality.profile === 'mobile' ? 12 : 18;
  const lashLenBase = eyeRadius * (isYoungChild ? 0.14 : isFemale ? 0.24 : 0.16);
  for (let i = 0; i < count; i++) {
    const u = i / Math.max(1, count - 1);
    const phi = THREE.MathUtils.lerp(Math.PI * 0.16, Math.PI * 0.84, u);
    const archLen = Math.sin(u * Math.PI) * 0.45 + u * 0.3 + 0.4;
    const len = lashLenBase * archLen;

    const px = -Math.cos(phi) * baseR * lidScale;
    const pz = Math.sin(phi) * baseR * 1.055;
    const outX = -Math.cos(phi) * 0.38;
    const outZ = Math.sin(phi) * 0.92;
    const p0 = new THREE.Vector3(px, 0.0, pz);
    const p1 = new THREE.Vector3(px + outX * len * 0.58, len * 0.08, pz + outZ * len * 0.58);
    const p2 = new THREE.Vector3(px + outX * len, len * 0.24, pz + outZ * len * 0.96);

    parts.push(
      createVariableTube(
        new THREE.CatmullRomCurve3([p0, p1, p2]),
        3,
        4,
        (t) => Math.max(eyeRadius * 0.008, eyeRadius * (isFemale ? 0.028 : 0.022) * (1 - t * 0.86)),
        true
      )
    );
  }
  const merged = mergeNormalizedGeometries(parts);
  parts.forEach((g) => g.dispose());
  return merged;
}

/** Subtle thin lower eyelash rim sitting flush on the lower eyelid edge */
function buildLowerLashRimGeometry(
  eyeRadius: number,
  lidScale: number,
  quality: QualityConfig
): THREE.BufferGeometry {
  const segs = computeAdaptiveSegments(14, 'face', quality, 8);
  const pts: THREE.Vector3[] = [];
  const baseR = eyeRadius * 1.1;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const phi = THREE.MathUtils.lerp(Math.PI * 0.2, Math.PI * 0.8, u);
    pts.push(new THREE.Vector3(-Math.cos(phi) * baseR * lidScale, 0, Math.sin(phi) * baseR * 1.04));
  }
  return createVariableTube(
    new THREE.CatmullRomCurve3(pts),
    segs,
    5,
    (t) => Math.max(eyeRadius * 0.01, eyeRadius * 0.024 * Math.sin(t * Math.PI)),
    true
  );
}

/* ============================================================================
 * 6. ACCESSORIES
 * ============================================================================ */

function attachAccessories(
  spec: CharacterSpec,
  rig: RigBuildResult,
  headW: number,
  headH: number,
  headD: number,
  matEngine: MaterialEngine,
  headLocalOffset: number,
  quality: QualityConfig,
  morph: MorphologyProfile,
  anchors?: HeadSurfaceAnchors
): THREE.Group[] {
  const created: THREE.Group[] = [];
  const headBone = rig.bonesByName.get('Head')!;
  const spine2Bone = rig.bonesByName.get('Spine2')!;
  const eyeYLocal = headLocalOffset + headH * morph.eyeYRatio + spec.eyes.verticalOffset;
  const eyeZLocal = anchors ? Math.max(headD * 0.415, anchors.eyeZ + headD * 0.068) : headD * 0.422;
  const eyeX = headW * 0.194 * spec.eyes.spacing;
  const accSeg = (n: number, min = 8) => computeAdaptiveSegments(n, 'secondary', quality, min);

  if (spec.clothing.accessories.includes('glasses')) {
    const g = new THREE.Group();
    g.name = 'AccessoryGlasses';
    const frameMat = matEngine.createMaterial('metal', spec.clothing.accessoryColor, { roughness: 0.22, metalness: 0.9, textureSize: quality.textureSize });
    const lensMat = matEngine.createMaterial('glass', '#dbeafe', {
      roughness: 0.06,
      metalness: 0.05,
      textureSize: quality.textureSize,
    });
    lensMat.transparent = true;
    lensMat.opacity = 0.18;
    lensMat.depthWrite = false;
    for (const s of [-1, 1]) {
      const sideLabel = s > 0 ? 'Left' : 'Right';
      const ring = new THREE.Mesh(new THREE.TorusGeometry(headW * 0.118, headW * 0.01, accSeg(10, 6), accSeg(24, 14)), frameMat);
      ring.name = `GlassesRim${sideLabel}`;
      ring.position.set(s * eyeX, eyeYLocal, eyeZLocal + headD * 0.045);
      g.add(ring);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(headW * 0.112, accSeg(24, 12)), lensMat);
      lens.name = `GlassesLens${sideLabel}`;
      lens.position.set(s * eyeX, eyeYLocal, eyeZLocal + headD * 0.045);
      g.add(lens);
      const temple = new THREE.Mesh(new THREE.BoxGeometry(headW * 0.01, headW * 0.014, headD * 0.5, 1, 1, 4), frameMat);
      temple.name = `GlassesTemple${sideLabel}`;
      temple.position.set(s * Math.max(eyeX + headW * 0.118, (anchors?.earX ?? headW * 0.44) - headW * 0.02), eyeYLocal, eyeZLocal - headD * 0.19);
      g.add(temple);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(eyeX * 0.85, headW * 0.012, headW * 0.012, 2, 1, 1), frameMat);
    bridge.name = 'GlassesBridge';
    bridge.position.set(0, eyeYLocal + headH * 0.012, eyeZLocal + headD * 0.05);
    g.add(bridge);
    headBone.add(g);
    created.push(g);
  }

  if (spec.clothing.accessories.includes('cap')) {
    const g = new THREE.Group();
    g.name = 'AccessoryCap';
    const capMat = matEngine.createMaterial('fabric', spec.clothing.accessoryColor, { textureSize: quality.textureSize });
    const crown = new THREE.Mesh(new THREE.SphereGeometry(headW * 0.545, accSeg(24, 14), accSeg(16, 8), 0, Math.PI * 2, 0, Math.PI * 0.52), capMat);
    crown.name = 'CapCrown';
    crown.scale.set(1.02, (headH / headW) * 0.68, (headD / headW) * 1.06);
    crown.position.set(0, headLocalOffset + headH * 0.64, -headD * 0.078);
    crown.castShadow = true;
    g.add(crown);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(headW * 0.44, headW * 0.48, headH * 0.025, accSeg(20, 10), 1, false, -Math.PI * 0.42, Math.PI * 0.84), capMat);
    visor.name = 'CapVisor';
    visor.position.set(0, headLocalOffset + headH * 0.67, headD * 0.23);
    visor.rotation.x = 0.08;
    visor.castShadow = true;
    g.add(visor);
    headBone.add(g);
    created.push(g);
  }

  if (spec.clothing.accessories.includes('necklace')) {
    const g = new THREE.Group();
    g.name = 'AccessoryNecklace';
    const chainMat = matEngine.createMaterial('metal', '#d4af37', { roughness: 0.2, metalness: 0.96, textureSize: quality.textureSize });
    const torus = new THREE.Mesh(new THREE.TorusGeometry(headW * 0.42, headW * 0.013, accSeg(10, 6), accSeg(28, 16)), chainMat);
    torus.name = 'NecklaceChain';
    torus.rotation.x = Math.PI * 0.42;
    torus.position.set(0, headH * 0.34, headD * 0.14);
    g.add(torus);
    spine2Bone.add(g);
    created.push(g);
  }

  return created;
}

/* ============================================================================
 * 7. MAIN CHARACTER ASSEMBLY
 * ============================================================================ */

export function buildCharacterModel(
  spec: CharacterSpec,
  matEngine: MaterialEngine,
  quality: QualityConfig = DEFAULT_QUALITY_CONFIG
): BuiltCharacter {
  const root = new THREE.Group();
  root.name = `Character_${spec.name.replace(/\s+/g, '_')}`;

  const lm = computeLandmarks(spec);
  const H = lm.totalHeight;
  const rig = createHumanoidSkeleton(lm);
  root.add(rig.rootBone);

  const morph = computeMorphologyProfile(spec);
  const dim = morph.dimorphismFactor;
  const maleChar = morph.gender === 'male';
  const headUnit = (H / morph.headDivisor) * spec.body.headScale;
  const headH = headUnit * spec.head.height;
  const headW = headUnit * THREE.MathUtils.lerp(0.73, maleChar ? 0.74 : 0.71, dim) * morph.craniumScaleX * spec.head.width;
  const headD = headUnit * THREE.MathUtils.lerp(0.84, maleChar ? 0.86 : 0.82, dim) * morph.craniumScaleZ * spec.head.depth;
  const texSize = quality.textureSize;

  // Matte-velvet realistic human skin with chromatic vertex zoning & age-tuned SSS
  const sssStrength = morph.age < 12 ? 0.3 : morph.age > 60 ? 0.18 : 0.24;
  const skinMat = matEngine.createMaterial('skin', spec.body.skinColor, {
    roughness: THREE.MathUtils.clamp(Math.max(0.66, spec.body.skinRoughness) + morph.skinRoughnessDelta, 0.58, 0.84),
    clearcoat: 0.0,
    sheen: 0.16,
    textureSize: texSize,
    vertexColors: true,
    sssStrength,
  });
  // Separate non-vertex-colored ear material so ear meshes never read black COLOR_0
  const earSkinMat = matEngine.createMaterial('skin', spec.body.skinColor, {
    roughness: THREE.MathUtils.clamp(Math.max(0.66, spec.body.skinRoughness) + morph.skinRoughnessDelta, 0.58, 0.84),
    clearcoat: 0.0,
    sheen: 0.18,
    textureSize: texSize,
    sssStrength: sssStrength + 0.06,
  });
  const baseSkinCol = new THREE.Color(spec.body.skinColor);
  const naturalLipTarget = baseSkinCol.clone().multiplyScalar(0.76).lerp(new THREE.Color(spec.mouth.lipColor), maleChar ? 0.38 : 0.62);
  const naturalLipHex = `#${naturalLipTarget.getHexString()}`;
  const lipMat = matEngine.createMaterial('skin', naturalLipHex, {
    roughness: maleChar ? 0.56 : 0.44,
    clearcoat: maleChar ? 0.05 : 0.14,
    normalScale: 0.05,
    textureSize: texSize,
    sssStrength: 0.2,
  });
  const lidMat = matEngine.createMaterial('skin', `#${new THREE.Color(spec.body.skinColor).multiplyScalar(0.9).getHexString()}`, {
    roughness: 0.68,
    clearcoat: 0.0,
    normalScale: 0.04,
    textureSize: texSize,
    sssStrength: 0.16,
  });
  const caruncleMat = new THREE.MeshPhysicalMaterial({
    color: '#c26f6c',
    roughness: 0.36,
    metalness: 0.0,
    clearcoat: 0.45,
    clearcoatRoughness: 0.25,
  });
  const nailColor = new THREE.Color(spec.body.skinColor).lerp(new THREE.Color('#f4dfd6'), 0.36);
  const nailMat = matEngine.createMaterial('skin', `#${nailColor.getHexString()}`, { roughness: 0.32, clearcoat: 0.35, normalScale: 0.03, textureSize: texSize });
  const browBaseCol = new THREE.Color(spec.eyes.browColor);
  if (morph.naturalGraying > 0.2 && (browBaseCol.r + browBaseCol.g + browBaseCol.b) < 1.2) {
    browBaseCol.lerp(new THREE.Color('#b0b5bc'), morph.naturalGraying * 0.4);
  }
  const browMat = matEngine.createMaterial('hair', `#${browBaseCol.getHexString()}`, {
    roughness: 0.94,
    metalness: 0.0,
    clearcoat: 0.0,
    sheen: 0.0,
    normalScale: 0.12,
    textureSize: texSize,
  });
  const irisTex = matEngine.getIrisTexture(spec.eyes.color, texSize);
  const eyeMat = new THREE.MeshStandardMaterial({ map: irisTex, roughness: 0.14, metalness: 0.0 });
  const corneaMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff', transparent: true, opacity: 0.15, roughness: 0.03, clearcoat: 1.0, clearcoatRoughness: 0.03, depthWrite: false,
  });

  // --- 1. SEAMLESS BODY SDF (Shared with ClothingEngine) ---
  const bodySdf = createBodySdf(spec, lm, morph);
  const maxBodyX = Math.max(lm.wristX + H * 0.055, lm.shoulderX + H * 0.095);
  const bodyMin: [number, number, number] = [-maxBodyX, lm.ankleY - H * 0.02, -H * 0.16];
  const bodyMax: [number, number, number] = [maxBodyX, lm.headY + H * 0.03, H * 0.16];
  const coreBodyGeo = extractSurfaceNetsSDF(bodySdf, {
    min: bodyMin,
    max: bodyMax,
    resolution: computeAdaptiveResolution({
      boundsSize: [bodyMax[0] - bodyMin[0], bodyMax[1] - bodyMin[1], bodyMax[2] - bodyMin[2]],
      baseResolution: [42, 60, 22],
      complexity: spec.body.build === 'athletic' || spec.body.build === 'curvy' ? 1.04 : 0.96,
      region: 'body',
      config: quality,
      minAxis: 14,
      maxAxis: 72,
      aspectBlend: 0.12,
    }),
    mirrorX: true,
    smoothIterations: computeAdaptiveSmoothIterations(4, quality),
    uvMode: 'cylindrical',
  });

  const handL = buildHandGeometry(lm, 1, quality);
  const handR = buildHandGeometry(lm, -1, quality);
  const footL = buildFootGeometry(lm, 1, quality);
  const footR = buildFootGeometry(lm, -1, quality);

  // Paint anatomical vertex colors on every mesh sharing skinMat (vertexColors: true)
  applyBodySkinVertexColors(coreBodyGeo, H, 'body');
  applyBodySkinVertexColors(handL.skin, H, 'hand');
  applyBodySkinVertexColors(handR.skin, H, 'hand');
  applyBodySkinVertexColors(footL.skin, H, 'foot');
  applyBodySkinVertexColors(footR.skin, H, 'foot');

  const nonFingerBones = Array.from(rig.bonesByName.keys()).filter(
    (n) => !n.includes('HandThumb') && !n.includes('HandIndex') && !n.includes('HandMiddle') && !n.includes('HandRing') && !n.includes('HandPinky')
  );
  bindProceduralSkinWeights(coreBodyGeo, rig.segments, new THREE.Vector3(), nonFingerBones, 3.3);

  const leftHandBones = ['LeftForeArm', 'LeftHand', ...['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].flatMap((f) => [`LeftHand${f}1`, `LeftHand${f}2`, `LeftHand${f}3`])];
  const rightHandBones = ['RightForeArm', 'RightHand', ...['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].flatMap((f) => [`RightHand${f}1`, `RightHand${f}2`, `RightHand${f}3`])];
  bindProceduralSkinWeights(handL.skin, rig.segments, new THREE.Vector3(), leftHandBones, 4.0);
  bindProceduralSkinWeights(handR.skin, rig.segments, new THREE.Vector3(), rightHandBones, 4.0);
  bindProceduralSkinWeights(handL.nails, rig.segments, new THREE.Vector3(), leftHandBones, 4.2);
  bindProceduralSkinWeights(handR.nails, rig.segments, new THREE.Vector3(), rightHandBones, 4.2);
  bindProceduralSkinWeights(footL.skin, rig.segments, new THREE.Vector3(), ['LeftLeg', 'LeftFoot', 'LeftToeBase'], 3.8);
  bindProceduralSkinWeights(footR.skin, rig.segments, new THREE.Vector3(), ['RightLeg', 'RightFoot', 'RightToeBase'], 3.8);
  bindProceduralSkinWeights(footL.nails, rig.segments, new THREE.Vector3(), ['LeftFoot', 'LeftToeBase'], 4.0);
  bindProceduralSkinWeights(footR.nails, rig.segments, new THREE.Vector3(), ['RightFoot', 'RightToeBase'], 4.0);

  const bodyMesh = new THREE.SkinnedMesh(coreBodyGeo, skinMat);
  bodyMesh.name = 'BodyMesh';
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyMesh.bind(rig.skeleton);
  root.add(bodyMesh);

  const extremitySkinned: THREE.SkinnedMesh[] = [];
  const addSkinnedPart = (name: string, geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.SkinnedMesh(geo, mat);
    m.name = name; m.castShadow = true; m.receiveShadow = true; m.bind(rig.skeleton);
    root.add(m); extremitySkinned.push(m);
  };
  addSkinnedPart('LeftHandMesh', handL.skin, skinMat);
  addSkinnedPart('RightHandMesh', handR.skin, skinMat);
  addSkinnedPart('LeftFootMesh', footL.skin, skinMat);
  addSkinnedPart('RightFootMesh', footR.skin, skinMat);
  addSkinnedPart('LeftFingerNails', handL.nails, nailMat);
  addSkinnedPart('RightFingerNails', handR.nails, nailMat);
  addSkinnedPart('LeftToeNails', footL.nails, nailMat);
  addSkinnedPart('RightToeNails', footR.nails, nailMat);

  // --- 2. REFINED ANATOMICAL CRANIUM & HEAD SDF + 21 MORPH TARGETS ---
  const headBaseY = H - headH;
  const { geometry: headGeo, craniumSdf, anchors } = buildSculptedHeadSDF(spec, headW, headH, headD, quality, morph);
  headGeo.translate(0, headBaseY, 0);

  const mouthYLocal = headH * THREE.MathUtils.lerp(0.215, 0.242, morph.faceCompactness) + spec.mouth.verticalOffset;
  const mouthY = headBaseY + mouthYLocal;
  const eyeYHeadLocal = headH * morph.eyeYRatio + spec.eyes.verticalOffset;
  applyHeadSkinVertexColors(headGeo, {
    headBaseY,
    headW,
    headH,
    headD,
    eyeYLocal: eyeYHeadLocal,
    eyeX: lm.eyeX,
    mouthYLocal,
    variation: spec.body.skinToneVariation ?? 0.28,
    age: morph.age,
    isFemale: morph.gender === 'female',
  });

  const mouthJawPivotLocalY = anchors.jawPivotY;
  const mouthJawPivotLocalZ = anchors.jawPivotZ;
  const morphInfo = generateFaceMorphTargets(headGeo, {
    headWidth: headW,
    headHeight: headH,
    headDepth: headD,
    mouthY,
    mouthZ: anchors.mouthZ,
    eyeY: lm.eyeY,
    eyeX: lm.eyeX,
    browY: lm.eyeY + headH * 0.075,
    cheekY: headBaseY + headH * 0.38,
    jawPivotY: headBaseY + mouthJawPivotLocalY,
    jawPivotZ: mouthJawPivotLocalZ,
  });

  bindProceduralSkinWeights(headGeo, rig.segments, new THREE.Vector3(), ['Neck', 'Head'], 4.0);
  const headMesh = new THREE.SkinnedMesh(headGeo, skinMat);
  headMesh.name = 'HeadMesh';
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headMesh.morphTargetDictionary = morphInfo.dictionary;
  headMesh.morphTargetInfluences = new Array(morphInfo.names.length).fill(0);
  headMesh.bind(rig.skeleton);
  root.add(headMesh);

  const headBone = rig.bonesByName.get('Head')!;
  const headLocalOffset = headBaseY - lm.headY;

  // --- INDEPENDENT ARTICULATED MOUTH: UPPER/LOWER LIPS, CORNERS, TMJ JAW PIVOT, GUMS, TEETH, PALATE, CAVITY & TONGUE ---
  const { upper: uLipGeo, lower: lLipGeo, corner: cornerGeo, mouthHalfW, thickBase: lipThick } =
    buildLipsGeometry(spec, headW, headH, headD, quality);

  const lipRefZ = anchors.mouthZ;
  const upperLip = new THREE.Mesh(uLipGeo, lipMat);
  upperLip.name = 'UpperLip';
  const upperLipBaseY = headLocalOffset + mouthYLocal + lipThick * 0.38;
  const upperLipBaseZ = lipRefZ + headD * 0.004;
  upperLip.position.set(0, upperLipBaseY, upperLipBaseZ);
  headBone.add(upperLip);

  const lowerLip = new THREE.Mesh(lLipGeo, lipMat);
  lowerLip.name = 'LowerLip';
  const lowerLipBaseY = headLocalOffset + mouthYLocal - lipThick * 0.34;
  const lowerLipBaseZ = lipRefZ - headD * 0.002;
  lowerLip.position.set(0, lowerLipBaseY, lowerLipBaseZ);
  headBone.add(lowerLip);

  const cornerZ = lipRefZ - headD * 0.066;
  const lipCornerLeft = new THREE.Mesh(cornerGeo, lipMat);
  lipCornerLeft.name = 'LipCornerLeft';
  lipCornerLeft.position.set(mouthHalfW * 0.94, headLocalOffset + mouthYLocal - lipThick * 0.16, cornerZ);
  headBone.add(lipCornerLeft);

  const lipCornerRight = new THREE.Mesh(cornerGeo, lipMat);
  lipCornerRight.name = 'LipCornerRight';
  lipCornerRight.position.set(-mouthHalfW * 0.94, headLocalOffset + mouthYLocal - lipThick * 0.16, cornerZ);
  headBone.add(lipCornerRight);

  // Full age-adaptive dental system seated directly BEHIND closed lips (zero clipping at rest, gleaming when open!)
  const dental = buildDentalSystem(headW, headH, headD, morph.age, quality);
  const archApexZ = lipRefZ - headD * 0.046; // Safely behind lip back surface (~0.398), instantly visible when parted!
  const mouthCenterY = headLocalOffset + mouthYLocal;

  // Distinct realistic PBR materials for oral anatomy
  const cavityMat = new THREE.MeshStandardMaterial({
    color: '#0b0204',
    roughness: 1.0,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const palateMat = new THREE.MeshPhysicalMaterial({
    color: '#732934',
    roughness: 0.56,
    metalness: 0.0,
    clearcoat: 0.18,
    clearcoatRoughness: 0.42,
    side: THREE.DoubleSide,
  });
  const gumMat = new THREE.MeshPhysicalMaterial({
    color: '#bc646d',
    roughness: 0.32,
    metalness: 0.0,
    clearcoat: 0.42,
    clearcoatRoughness: 0.28,
  });
  const enamelMat = new THREE.MeshPhysicalMaterial({
    color: dental.info.enamelHex,
    roughness: dental.info.enamelRough,
    metalness: 0.0,
    clearcoat: 0.55,
    clearcoatRoughness: 0.16,
  });
  const tongueMat = new THREE.MeshPhysicalMaterial({
    color: '#b54f5d',
    roughness: 0.36,
    metalness: 0.0,
    clearcoat: 0.34,
    clearcoatRoughness: 0.34,
    sheen: 0.14,
  });

  // Upper fixed oral anatomy under headBone
  const cavity = new THREE.Mesh(dental.cavity, cavityMat);
  cavity.name = 'OralCavity';
  cavity.position.set(0, mouthCenterY, archApexZ);
  headBone.add(cavity);

  const palate = new THREE.Mesh(dental.palate, palateMat);
  palate.name = 'Palate';
  palate.position.set(0, mouthCenterY + headH * 0.014, archApexZ - headD * 0.01);
  headBone.add(palate);

  const upperGums = new THREE.Mesh(dental.upperGums, gumMat);
  upperGums.name = 'UpperGums';
  upperGums.position.set(0, mouthCenterY + headH * 0.025, archApexZ);
  headBone.add(upperGums);

  if (dental.upperTeeth) {
    const upperTeeth = new THREE.Mesh(dental.upperTeeth, enamelMat);
    upperTeeth.name = 'UpperTeeth';
    upperTeeth.position.set(0, mouthCenterY + headH * 0.023, archApexZ);
    headBone.add(upperTeeth);
  }

  // Articulated TMJ/condyle jaw pivot carrying lower gums, lower teeth & tongue smoothly downward!
  const jawPivot = new THREE.Group();
  jawPivot.name = 'JawPivot';
  const jawPivotLocalY = headLocalOffset + mouthJawPivotLocalY;
  jawPivot.position.set(0, jawPivotLocalY, mouthJawPivotLocalZ);
  headBone.add(jawPivot);

  const lowerArchRelY = mouthCenterY - headH * 0.018 - jawPivotLocalY;
  const lowerArchRelZ = archApexZ - headD * 0.014 - mouthJawPivotLocalZ;

  const lowerTeethGroup = new THREE.Group();
  lowerTeethGroup.name = 'LowerTeeth';
  lowerTeethGroup.position.set(0, lowerArchRelY, lowerArchRelZ);

  const lowerGums = new THREE.Mesh(dental.lowerGums, gumMat);
  lowerGums.name = 'LowerGums';
  lowerGums.position.set(0, -headH * 0.008, 0);
  lowerTeethGroup.add(lowerGums);

  if (dental.lowerTeeth) {
    const lowerTeethMesh = new THREE.Mesh(dental.lowerTeeth, enamelMat);
    lowerTeethMesh.name = 'LowerTeethArch';
    lowerTeethGroup.add(lowerTeethMesh);
  }
  jawPivot.add(lowerTeethGroup);

  const tonguePivot = new THREE.Group();
  tonguePivot.name = 'TonguePivot';
  const tongueBaseY = mouthCenterY - headH * 0.024 - jawPivotLocalY;
  const tongueBaseZ = headD * 0.2 - mouthJawPivotLocalZ;
  tonguePivot.position.set(0, tongueBaseY, tongueBaseZ);

  const tongueMesh = new THREE.Mesh(buildTongueGeometry(headW, headH, headD, quality), tongueMat);
  tongueMesh.name = 'Tongue';
  tonguePivot.add(tongueMesh);
  jawPivot.add(tonguePivot);

  // Sculpted ears seated flush against solved temporal/mastoid skull surface (non-vertex-colored earSkinMat!)
  const earGeo = buildSculptedEarGeometry(headH * 0.205 * morph.earScaleMul * spec.head.earSize, quality);
  const earFlushX = Math.max(headW * 0.36, anchors.earX - headW * 0.008);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, earSkinMat);
    ear.name = s > 0 ? 'LeftEar' : 'RightEar';
    ear.position.set(s * earFlushX, headLocalOffset + anchors.earY, anchors.earZ);
    ear.rotation.y = s * (0.28 + spec.head.earAngle * 0.34);
    ear.rotation.z = s * -0.06;
    ear.castShadow = true;
    headBone.add(ear);
  }

  // Realistic recessed eyes with caruncle/tear duct, fanned upper eyelashes & lower lash rim
  const eyeRadius =
    headW *
    THREE.MathUtils.lerp(0.065, maleChar ? 0.062 : 0.067, dim) *
    morph.eyeRadiusMul *
    THREE.MathUtils.clamp(spec.eyes.size, 0.88, 1.08) *
    (spec.eyes.shape === 'wide' ? 1.04 : spec.eyes.shape === 'narrow' ? 0.92 : 1.0);
  const eyeYLocal = headLocalOffset + eyeYHeadLocal;
  const eyeZLocal = anchors.eyeZ;
  const eyeX = lm.eyeX;

  const baseLidX = maleChar
    ? (spec.eyes.shape === 'hooded' ? -0.26 : -0.34)
    : (spec.eyes.shape === 'hooded' ? -0.32 : -0.4);
  const lashMat = new THREE.MeshStandardMaterial({ color: '#141110', roughness: 0.92 });
  const isFemaleFace = morph.gender === 'female';
  const isYoungChild = morph.age < 9;

  const makeEye = (side: 1 | -1) => {
    const grp = new THREE.Group();
    grp.name = side === 1 ? 'EyeLeft' : 'EyeRight';
    grp.position.set(side * eyeX, eyeYLocal, eyeZLocal);

    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(eyeRadius, computeAdaptiveSegments(24, 'face', quality, 16), computeAdaptiveSegments(18, 'face', quality, 12)),
      eyeMat
    );
    ball.name = side === 1 ? 'EyeballLeft' : 'EyeballRight';
    ball.rotation.y = -Math.PI / 2;
    grp.add(ball);

    const cornea = new THREE.Mesh(
      new THREE.SphereGeometry(eyeRadius * 1.04, computeAdaptiveSegments(20, 'face', quality, 12), computeAdaptiveSegments(14, 'face', quality, 10)),
      corneaMat
    );
    cornea.name = side === 1 ? 'CorneaLeft' : 'CorneaRight';
    cornea.renderOrder = 2;
    grp.add(cornea);
    headBone.add(grp);

    const lidScale = spec.eyes.shape === 'almond' ? 1.15 : spec.eyes.shape === 'hooded' ? 1.16 : 1.08;
    const lidTop = new THREE.Mesh(
      new THREE.SphereGeometry(eyeRadius * 1.13, computeAdaptiveSegments(20, 'face', quality, 12), computeAdaptiveSegments(12, 'face', quality, 8), 0, Math.PI * 2, 0, Math.PI * 0.5),
      lidMat
    );
    lidTop.name = side === 1 ? 'LidTopLeft' : 'LidTopRight';
    lidTop.position.set(side * eyeX, eyeYLocal, eyeZLocal);
    lidTop.rotation.x = baseLidX;
    lidTop.scale.set(lidScale, 1, 1.06);

    // Attach upper lash band & tuft fan directly onto lidTop so lashes blink seamlessly with eyelid!
    const upperLashes = new THREE.Mesh(
      buildUpperEyelashFanGeometry(eyeRadius, 1.0, isFemaleFace, isYoungChild, quality),
      lashMat
    );
    upperLashes.name = side === 1 ? 'UpperLashesLeft' : 'UpperLashesRight';
    lidTop.add(upperLashes);
    headBone.add(lidTop);

    // Lower lid uses lidMat (no vertexColors!) so it matches face cleanly without turning black
    const lidBot = new THREE.Mesh(
      new THREE.SphereGeometry(eyeRadius * 1.11, computeAdaptiveSegments(20, 'face', quality, 12), computeAdaptiveSegments(12, 'face', quality, 8), 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48),
      lidMat
    );
    lidBot.name = side === 1 ? 'LidBotLeft' : 'LidBotRight';
    lidBot.position.set(side * eyeX, eyeYLocal, eyeZLocal);
    lidBot.rotation.x = 0.22;
    lidBot.scale.set(lidScale, 1, 1.05);

    const lowerLash = new THREE.Mesh(
      buildLowerLashRimGeometry(eyeRadius, 1.0, quality),
      lashMat
    );
    lowerLash.name = side === 1 ? 'LowerLashLeft' : 'LowerLashRight';
    lidBot.add(lowerLash);
    headBone.add(lidBot);

    // Delicate pink medial caruncle (tear duct) nestled at inner eye corner
    const caruncle = new THREE.Mesh(
      new THREE.SphereGeometry(eyeRadius * 0.145, 8, 6),
      caruncleMat
    );
    caruncle.name = side === 1 ? 'CaruncleLeft' : 'CaruncleRight';
    caruncle.scale.set(1.25, 0.85, 0.72);
    caruncle.position.set(
      side * (eyeX - eyeRadius * 0.92),
      eyeYLocal - eyeRadius * 0.05,
      eyeZLocal + eyeRadius * 0.6
    );
    headBone.add(caruncle);

    const browMesh = new THREE.Mesh(
      buildSculptedBrowGeometry(side, eyeX, eyeYLocal, eyeZLocal, eyeRadius, headH, headD, spec, quality, morph, anchors.browZ),
      browMat
    );
    browMesh.name = side === 1 ? 'BrowLeft' : 'BrowRight';
    headBone.add(browMesh);
    return { grp, lidTop, lidBot, browMesh };
  };

  const eyeL = makeEye(1);
  const eyeR = makeEye(-1);

  // --- 3. VOLUMETRIC HAIR ENGINE (snapped cleanly to reconstructed craniumSdf) ---
  const hairGroup = buildHairGroup(spec, headW, headH, headD, matEngine, quality, craniumSdf);
  hairGroup.position.set(0, headLocalOffset, 0);
  headBone.add(hairGroup);

  // --- 4. GRAVITY-DRAPED CLOTHING ENGINE & ACCESSORIES ---
  const { group: clothingGroup, skinned: clothSkinned } = buildClothingParts(spec, lm, rig, matEngine, bodySdf, quality);
  root.add(clothingGroup);
  const accGroups = attachAccessories(spec, rig, headW, headH, headD, matEngine, headLocalOffset, quality, morph, anchors);

  const skinnedMeshes: THREE.SkinnedMesh[] = [bodyMesh, headMesh, ...extremitySkinned, ...clothSkinned];
  const morphMeshes: THREE.Mesh[] = [headMesh];

  headBone.userData.lowerLipBaseY = lowerLipBaseY;
  headBone.userData.lowerLipBaseZ = lowerLipBaseZ;
  headBone.userData.upperLipBaseY = upperLipBaseY;
  headBone.userData.upperLipBaseZ = upperLipBaseZ;
  headBone.userData.mouthHalfW = mouthHalfW;
  headBone.userData.lipThick = lipThick;
  headBone.userData.lowerLip = lowerLip;
  headBone.userData.upperLip = upperLip;
  headBone.userData.lipCornerLeft = lipCornerLeft;
  headBone.userData.lipCornerRight = lipCornerRight;
  headBone.userData.cornerBaseZ = cornerZ;
  headBone.userData.jawPivot = jawPivot;
  headBone.userData.jawPivotBaseY = jawPivotLocalY;
  headBone.userData.jawPivotBaseZ = mouthJawPivotLocalZ;
  headBone.userData.tonguePivot = tonguePivot;
  headBone.userData.tongueBaseY = tongueBaseY;
  headBone.userData.tongueBaseZ = tongueBaseZ;
  headBone.userData.lowerTeethBaseY = lowerTeethGroup.position.y;
  headBone.userData.lidTopBaseX = baseLidX;
  headBone.userData.lidBotBaseX = 0.22;
  headBone.userData.browLeftBaseY = eyeL.browMesh.position.y;
  headBone.userData.browRightBaseY = eyeR.browMesh.position.y;
  headBone.userData.headH = headH;
  headBone.userData.headD = headD;
  headBone.userData.headW = headW;
  headBone.userData.archApexZ = archApexZ;
  headBone.userData.dentitionStage = dental.info.stage;
  headBone.userData.toothCountPerArch = dental.info.toothCount;
  headBone.userData.mouthDiagnostics = {
    jawAngleDeg: 0,
    lipOpeningMm: 0,
    upperTeethVisiblePct: 0,
    lowerTeethVisiblePct: 0,
    tongueState: 'repos',
    activePhoneme: '—',
    teethLipClearanceOk: true,
    tongueTeethClearanceOk: true,
    dentitionStage: dental.info.stage,
    toothCountPerArch: dental.info.toothCount,
  } as MouthDiagnosticMetrics;

  root.updateMatrixWorld(true);

  const dispose = () => {
    const mats = new Set<THREE.Material>();
    const geos = new Set<THREE.BufferGeometry>();
    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) geos.add(m.geometry);
      if (Array.isArray(m.material)) m.material.forEach((x) => mats.add(x));
      else if (m.material) mats.add(m.material);
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    accGroups.forEach((g) => g.removeFromParent());
  };

  return {
    root, rig, headMesh, bodyMesh,
    eyeLeftGroup: eyeL.grp, eyeRightGroup: eyeR.grp,
    eyelidTopLeft: eyeL.lidTop, eyelidTopRight: eyeR.lidTop,
    eyelidBotLeft: eyeL.lidBot, eyelidBotRight: eyeR.lidBot,
    browLeft: eyeL.browMesh, browRight: eyeR.browMesh,
    lowerTeethGroup, tongueMesh, jawPivot, hairGroup, clothingGroup,
    skinnedMeshes, morphMeshes, landmarks: lm,
    headWidth: headW, headHeight: headH, headDepth: headD, dispose,
  };
}

export function applyFacialInfluences(
  built: BuiltCharacter,
  influences: Record<FacialTargetName, number>,
  eyeLookX = 0,
  eyeLookY = 0,
  articulation?: Partial<Omit<LipSyncArticulation, 'visemes'>>
): void {
  const dict = built.headMesh.morphTargetDictionary;
  const inf = built.headMesh.morphTargetInfluences;
  if (dict && inf) {
    for (const [key, val] of Object.entries(influences)) {
      const idx = dict[key];
      if (idx !== undefined) inf[idx] = THREE.MathUtils.clamp(val, 0, 1);
    }
  }

  const headBone = built.rig.bonesByName.get('Head')!;
  const headH = (headBone.userData.headH as number) || 0.22;
  const headD = (headBone.userData.headD as number) || 0.19;
  const mouthHalfW = (headBone.userData.mouthHalfW as number) || 0.026;
  const archApexZ = (headBone.userData.archApexZ as number) || headD * 0.376;

  // Derived jaw opening combining morph weights + explicit phonetic articulation
  const lipPress = THREE.MathUtils.clamp(
    articulation?.lipPress ??
      Math.max(influences.viseme_M ?? 0, influences.viseme_P ?? 0, influences.viseme_B ?? 0),
    0, 1
  );
  const derivedJaw = THREE.MathUtils.clamp(
    (influences.jawOpen ?? 0) +
      (influences.mouthOpen ?? 0) * 0.68 +
      (influences.viseme_A ?? 0) * 0.9 +
      (influences.viseme_O ?? 0) * 0.72 +
      (influences.viseme_E ?? 0) * 0.44 +
      (influences.viseme_I ?? 0) * 0.22 +
      (influences.viseme_U ?? 0) * 0.28 +
      (influences.viseme_V ?? 0) * 0.12,
    0, 1.0
  );
  const rawJaw = articulation?.jawOpen !== undefined
    ? THREE.MathUtils.lerp(derivedJaw, articulation.jawOpen, 0.65)
    : derivedJaw;
  // Bilabial closure cleanly seals jaw shut for M/P/B
  const jawSum = THREE.MathUtils.clamp(rawJaw * (1 - lipPress * 0.88), 0, 1.0);

  const spread = THREE.MathUtils.clamp(
    articulation?.lipSpread !== undefined
      ? articulation.lipSpread * 0.34
      : (influences.mouthSmile ?? 0) * 0.26 +
        (influences.mouthWide ?? 0) * 0.3 +
        (influences.viseme_I ?? 0) * 0.26 +
        (influences.viseme_E ?? 0) * 0.14 -
        (influences.mouthPucker ?? 0) * 0.36 -
        (influences.viseme_U ?? 0) * 0.4 -
        (influences.viseme_O ?? 0) * 0.26,
    -0.44, 0.42
  );

  const upperLipLift = THREE.MathUtils.clamp(
    (articulation?.upperLipLift ?? 0) * 0.75 +
      (influences.mouthSmile ?? 0) * 0.62 +
      (influences.mouthOpen ?? 0) * 0.32 +
      (influences.viseme_F ?? 0) * 0.48 +
      (influences.viseme_V ?? 0) * 0.44 +
      jawSum * 0.45,
    0, 1.0
  ) * (1 - lipPress * 0.9);

  const lowerLipTuck = THREE.MathUtils.clamp(
    articulation?.lowerLipTuck ?? Math.max(influences.viseme_F ?? 0, influences.viseme_V ?? 0),
    0, 1.0
  );

  const pucker = THREE.MathUtils.clamp(
    (influences.mouthPucker ?? 0) * 0.9 +
      (influences.viseme_U ?? 0) * 0.75 +
      (influences.viseme_O ?? 0) * 0.48 +
      Math.max(0, -spread * 1.4),
    0, 1.0
  );

  // Rotate articulated TMJ JawPivot (carries lower gums, lower teeth & tongue!)
  const jawAngleRad = jawSum * 0.42; // 0° .. ~24° realistic opening
  const jawPivot = headBone.userData.jawPivot as THREE.Group | undefined;
  const jawPivotBaseZ = (headBone.userData.jawPivotBaseZ as number) ?? headD * 0.015;
  if (jawPivot) {
    jawPivot.rotation.x = jawAngleRad;
    jawPivot.position.z = jawPivotBaseZ - jawSum * headD * 0.012;
  }
  const jawBone = built.rig.bonesByName.get('Jaw');
  if (jawBone) jawBone.rotation.x = jawAngleRad;

  // Move independent UpperLip, LowerLip, and flexible LipCornerLeft/Right
  const lowerLip = headBone.userData.lowerLip as THREE.Mesh | undefined;
  const upperLip = headBone.userData.upperLip as THREE.Mesh | undefined;
  const cLeft = headBone.userData.lipCornerLeft as THREE.Mesh | undefined;
  const cRight = headBone.userData.lipCornerRight as THREE.Mesh | undefined;

  let upperYNow = 0;
  let lowerYNow = 0;
  let upperZNow = archApexZ + 0.02;
  let lowerZNow = archApexZ + 0.02;

  if (lowerLip && upperLip) {
    const uBaseY = headBone.userData.upperLipBaseY as number;
    const uBaseZ = headBone.userData.upperLipBaseZ as number;
    const lBaseY = headBone.userData.lowerLipBaseY as number;
    const lBaseZ = headBone.userData.lowerLipBaseZ as number;
    const smileAmt = (influences.mouthSmile ?? 0) - (influences.mouthFrown ?? 0);

    // Upper lip lifts smoothly to expose upper incisors cleanly
    upperYNow = uBaseY + upperLipLift * headH * 0.036 - lipPress * headH * 0.008;
    upperZNow = uBaseZ + pucker * headD * 0.036 - upperLipLift * headD * 0.008;
    upperLip.position.set(0, upperYNow, upperZNow);

    // Lower lip tracks jaw hinge arc + labiodental tuck (F/V) + bilabial seal (M/P/B)
    const jawDropY = Math.sin(jawAngleRad) * headD * 0.34;
    const jawPullZ = (1 - Math.cos(jawAngleRad)) * headD * 0.14;
    lowerYNow =
      lBaseY -
      jawDropY * 0.84 -
      jawSum * headH * 0.028 +
      lowerLipTuck * headH * 0.028 +
      lipPress * headH * 0.008;
    lowerZNow =
      lBaseZ -
      jawPullZ * 0.65 -
      lowerLipTuck * headD * 0.034 +
      pucker * headD * 0.038;
    lowerLip.position.set(0, lowerYNow, lowerZNow);

    upperLip.scale.set(1 + spread * 0.62, 1 + lipPress * 0.16, 1 + pucker * 0.38);
    lowerLip.scale.set(1 + spread * 0.62, 1 + (influences.viseme_O ?? 0) * 0.2 + lipPress * 0.16, 1 + pucker * 0.38);
    upperLip.rotation.x = -smileAmt * 0.16 - upperLipLift * 0.18;
    lowerLip.rotation.x = smileAmt * 0.14 + jawSum * 0.24 - lowerLipTuck * 0.2;

    if (cLeft && cRight) {
      const cBaseZ = (headBone.userData.cornerBaseZ as number) ?? headD * 0.355;
      const cornerX = mouthHalfW * (0.94 + spread * 0.56);
      const cornerY = (upperYNow + lowerYNow) * 0.5 + smileAmt * headH * 0.022;
      const cornerZ = cBaseZ + pucker * headD * 0.026 - jawPullZ * 0.45 - Math.max(0, smileAmt) * headD * 0.012;
      cLeft.position.set(cornerX, cornerY, cornerZ);
      cRight.position.set(-cornerX, cornerY, cornerZ);
      const stretchY = 1 + jawSum * 0.48;
      cLeft.scale.set(0.86, stretchY, 0.78);
      cRight.scale.set(0.86, stretchY, 0.78);
    }
  }

  // Articulated tongue inside lower arch (stays strictly clear of teeth!)
  const tonguePivot = headBone.userData.tonguePivot as THREE.Group | undefined;
  const tongueLift = THREE.MathUtils.clamp(
    articulation?.tongueLift ?? ((influences.viseme_I ?? 0) * 0.28 + (influences.viseme_E ?? 0) * 0.14),
    0, 1.0
  );
  const tongueProtrude = THREE.MathUtils.clamp(articulation?.tongueProtrude ?? 0, 0, 0.6);
  if (tonguePivot) {
    const tBaseY = (headBone.userData.tongueBaseY as number) ?? 0;
    const tBaseZ = (headBone.userData.tongueBaseZ as number) ?? 0;
    tonguePivot.position.y = tBaseY + tongueLift * headH * 0.024 - jawSum * headH * 0.008;
    // Strict forward clamp so tongue tip never clips through lower teeth arch!
    const safeProtrude = Math.min(tongueProtrude, 0.42);
    tonguePivot.position.z = tBaseZ + safeProtrude * headD * 0.055;
    tonguePivot.rotation.x = -tongueLift * 0.36 + jawSum * 0.08;
  }

  // Coordinated eyelids (blink + warm smile squint + anger tension)
  const baseLidX = (headBone.userData.lidTopBaseX as number) ?? -0.34;
  const baseLidBotX = (headBone.userData.lidBotBaseX as number) ?? 0.22;
  const smileSquint = (influences.mouthSmile ?? 0) * 0.14;
  built.eyelidTopLeft.rotation.x = THREE.MathUtils.lerp(baseLidX, 0.18, influences.eyeBlinkLeft ?? 0) + (influences.browFurrow ?? 0) * 0.06;
  built.eyelidTopRight.rotation.x = THREE.MathUtils.lerp(baseLidX, 0.18, influences.eyeBlinkRight ?? 0) + (influences.browFurrow ?? 0) * 0.06;
  built.eyelidBotLeft.rotation.x = baseLidBotX - smileSquint - (influences.browFurrow ?? 0) * 0.06;
  built.eyelidBotRight.rotation.x = baseLidBotX - smileSquint - (influences.browFurrow ?? 0) * 0.06;

  // Expressive eyebrows
  const browLift = ((influences.browUp ?? 0) - (influences.browFurrow ?? 0) * 0.72) * headH * 0.036;
  const browTilt = (influences.browFurrow ?? 0) * 0.2 - (influences.browUp ?? 0) * 0.09;
  built.browLeft.position.y = ((headBone.userData.browLeftBaseY as number) ?? 0) + browLift;
  built.browRight.position.y = ((headBone.userData.browRightBaseY as number) ?? 0) + browLift;
  built.browLeft.rotation.z = -browTilt;
  built.browRight.rotation.z = browTilt;

  // Eye gaze
  built.eyeLeftGroup.rotation.y = eyeLookX * 0.28;
  built.eyeRightGroup.rotation.y = eyeLookX * 0.28;
  built.eyeLeftGroup.rotation.x = -eyeLookY * 0.2;
  built.eyeRightGroup.rotation.x = -eyeLookY * 0.2;

  // Live mouth diagnostics for RigFacePanel & offline verification
  const lipOpeningMm = Math.max(0, (upperYNow - lowerYNow - headH * 0.022) * 1000);
  const teethLipClearanceOk = upperZNow > archApexZ + headD * 0.01 && lowerZNow > archApexZ - headD * 0.015;
  const tongueTeethClearanceOk = tongueProtrude <= 0.45;
  const upperTeethVisiblePct = Math.round(
    THREE.MathUtils.clamp((upperLipLift * 0.75 + jawSum * 0.55) * (1 - lipPress) * 100, 0, 100)
  );
  const lowerTeethVisiblePct = Math.round(
    THREE.MathUtils.clamp((jawSum * 0.9 - lowerLipTuck * 0.65) * (1 - lipPress) * 100, 0, 100)
  );
  const tongueState: MouthDiagnosticMetrics['tongueState'] =
    tongueLift > 0.35 ? 'élevée' : tongueProtrude > 0.2 ? 'avant' : jawSum > 0.55 ? 'basse' : 'repos';

  headBone.userData.mouthDiagnostics = {
    jawAngleDeg: Number(THREE.MathUtils.radToDeg(jawAngleRad).toFixed(1)),
    lipOpeningMm: Number(lipOpeningMm.toFixed(1)),
    upperTeethVisiblePct,
    lowerTeethVisiblePct,
    tongueState,
    activePhoneme: articulation?.phoneme ?? '—',
    teethLipClearanceOk,
    tongueTeethClearanceOk,
    dentitionStage: (headBone.userData.dentitionStage as MouthDiagnosticMetrics['dentitionStage']) ?? 'adult_full',
    toothCountPerArch: (headBone.userData.toothCountPerArch as number) ?? 14,
  } as MouthDiagnosticMetrics;
}
