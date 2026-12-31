/**
 * Moonbloc 3D Engine — Age & Human Morphology Engine
 * Continuous anatomical interpolation across all human life stages:
 * infant -> baby -> toddler -> child -> preteen -> teen -> young_adult -> adult -> elder.
 * Pure TypeScript, zero React/DOM dependency.
 *
 * Never performs naive uniform scaling: adapts neurocranium-to-body ratio, eye vertical
 * position & size, cheek fullness, jaw/chin growth, brow ridge, nose bridge/length,
 * ear growth, neck length/thickness, sexual dimorphism onset through puberty,
 * abdomen softness, limb/hand/foot ratios, spine stoop/kyphosis, skin maturity,
 * and natural hair graying.
 */

import * as THREE from 'three';
import type { AgeGroup, BodyGender, CharacterSpec } from './types';

export interface AgeGroupMeta {
  id: AgeGroup;
  label: string;
  defaultAge: number;
  defaultHeightM: number;
  range: [number, number];
}

export const AGE_GROUPS: AgeGroupMeta[] = [
  { id: 'infant', label: 'Nourrisson (0–1 an)', defaultAge: 0.5, defaultHeightM: 0.72, range: [0, 1] },
  { id: 'baby', label: 'Bébé (1–2 ans)', defaultAge: 1.5, defaultHeightM: 0.84, range: [1, 2.5] },
  { id: 'toddler', label: 'Tout-petit (3–5 ans)', defaultAge: 4, defaultHeightM: 1.04, range: [2.5, 5.5] },
  { id: 'child', label: 'Enfant (6–9 ans)', defaultAge: 7.5, defaultHeightM: 1.26, range: [5.5, 9.5] },
  { id: 'preteen', label: 'Pré-ado (10–12 ans)', defaultAge: 11, defaultHeightM: 1.46, range: [9.5, 12.5] },
  { id: 'teen', label: 'Adolescent (13–17 ans)', defaultAge: 15, defaultHeightM: 1.66, range: [12.5, 17.5] },
  { id: 'young_adult', label: 'Jeune adulte (18–25)', defaultAge: 22, defaultHeightM: 1.76, range: [17.5, 25.5] },
  { id: 'adult', label: 'Adulte (26–59 ans)', defaultAge: 34, defaultHeightM: 1.78, range: [25.5, 59.5] },
  { id: 'elder', label: 'Senior (60–95 ans)', defaultAge: 72, defaultHeightM: 1.71, range: [59.5, 95] },
];

export interface MorphologyProfile {
  age: number;
  ageGroup: AgeGroup;
  gender: BodyGender;
  /** Number of head heights fitting into total stature (~4.0 infant .. ~7.4 adult .. ~7.1 elder) */
  headDivisor: number;
  /** Neurocranium width & depth exaggeration (larger rounded skull on babies/children) */
  craniumScaleX: number;
  craniumScaleY: number;
  craniumScaleZ: number;
  /** Midface/lower-face vertical compactness (smaller jaw relative to cranium on young ages) */
  faceCompactness: number;
  /** Eye radius scale relative to head width */
  eyeRadiusMul: number;
  /** Eye vertical fraction inside head box (lower on infants ~0.43 .. higher on adults ~0.51) */
  eyeYRatio: number;
  /** Cheek fat pad fullness bonus (0..1) */
  cheekPadBonus: number;
  /** Jaw & gonial angle definition (0.45 baby .. 1.0 adult .. 0.88 elder) */
  jawDefinition: number;
  /** Chin projection multiplier */
  chinProjMul: number;
  /** Supraorbital brow ridge strength (0.15 infant .. 1.0 adult male) */
  browRidgeStrength: number;
  /** Nose length multiplier */
  noseLengthMul: number;
  /** Nose bridge projection multiplier */
  noseBridgeMul: number;
  /** Nose width multiplier */
  noseWidthMul: number;
  /** Ear size multiplier (slightly larger in children relative to face & elders due to growth) */
  earScaleMul: number;
  /** Neck length fraction relative to head height */
  neckLenMul: number;
  /** Neck thickness multiplier relative to stature */
  neckRadiusMul: number;
  /** Onset of sexual dimorphism (shoulders/hips/chest/bust/Adam's apple) 0..1 */
  dimorphismFactor: number;
  /** Shoulder half-width base fraction of H */
  baseShoulderFrac: number;
  /** Hip half-width base fraction of H */
  baseHipFrac: number;
  /** Hips vertical center as fraction of H (~0.45 infant .. ~0.515 adult) */
  hipsYFrac: number;
  /** Abdomen softness / rounded belly volume (babies & older adults) */
  bellySoftness: number;
  /** Limb softness/chubbiness multiplier */
  limbSoftness: number;
  /** Hand size multiplier relative to stature */
  handScaleMul: number;
  /** Foot size multiplier relative to stature */
  footScaleMul: number;
  /** Slight forward thoracic/cervical stoop in radians (elders) */
  spineStoopRad: number;
  /** Additional skin roughness shift (-0.04 baby soft .. +0.07 elder matte dry) */
  skinRoughnessDelta: number;
  /** Subtle elder/mature nasolabial depth (0..1) */
  nasolabialDepth: number;
  /** Subtle cheek/jowl gravity softening in elders (0..1) */
  jowlSoftness: number;
  /** Natural forehead inclination default (-0.3 infant bossing .. +0.35 adult male) */
  foreheadSlopeDefault: number;
  /** Posterior occipital cranial projection multiplier */
  occipitalProj: number;
  /** Parietal cranial bossing relative to frontal width */
  parietalBroadness: number;
  /** Temporal fossa concavity strength (0 infant .. 0.85 elder) */
  temporalHollow: number;
  /** Submalar/buccal hollow contrast (-0.35 infant Bichat .. +0.75 elder) */
  buccalHollow: number;
  /** Suboccipital & submental undercut crispness (0.45 infant .. 1.0 adult) */
  nuchalUndercut: number;
  /** Suggested natural hair graying blend (0..1, mostly >52 years) */
  naturalGraying: number;
  /** Animation energy multiplier (1.18 child .. 1.0 adult .. 0.68 elder) */
  motionEnergy: number;
}

interface AnchorRow {
  age: number;
  headDivisor: number;
  craniumScaleX: number;
  craniumScaleY: number;
  craniumScaleZ: number;
  faceCompactness: number;
  eyeRadiusMul: number;
  eyeYRatio: number;
  cheekPadBonus: number;
  jawDefinition: number;
  chinProjMul: number;
  browRidgeStrength: number;
  noseLengthMul: number;
  noseBridgeMul: number;
  noseWidthMul: number;
  earScaleMul: number;
  neckLenMul: number;
  neckRadiusMul: number;
  dimorphismFactor: number;
  hipsYFrac: number;
  bellySoftness: number;
  limbSoftness: number;
  handScaleMul: number;
  footScaleMul: number;
  spineStoopRad: number;
  skinRoughnessDelta: number;
  nasolabialDepth: number;
  jowlSoftness: number;
  foreheadSlopeDefault: number;
  occipitalProj: number;
  parietalBroadness: number;
  temporalHollow: number;
  buccalHollow: number;
  nuchalUndercut: number;
  naturalGraying: number;
  motionEnergy: number;
}

const ANCHORS: AnchorRow[] = [
  {
    age: 0.5, // Infant
    headDivisor: 4.15,
    craniumScaleX: 1.12, craniumScaleY: 1.08, craniumScaleZ: 1.1,
    faceCompactness: 0.68,
    eyeRadiusMul: 1.24, eyeYRatio: 0.445,
    cheekPadBonus: 0.92, jawDefinition: 0.35, chinProjMul: 0.72, browRidgeStrength: 0.14,
    noseLengthMul: 0.68, noseBridgeMul: 0.64, noseWidthMul: 1.12,
    earScaleMul: 0.92,
    neckLenMul: 0.46, neckRadiusMul: 1.32,
    dimorphismFactor: 0.04,
    hipsYFrac: 0.445, bellySoftness: 0.85, limbSoftness: 1.24,
    handScaleMul: 1.06, footScaleMul: 1.04,
    spineStoopRad: 0.0, skinRoughnessDelta: -0.04,
    nasolabialDepth: 0.0, jowlSoftness: 0.0,
    foreheadSlopeDefault: -0.28, occipitalProj: 1.14, parietalBroadness: 1.12, temporalHollow: 0.04, buccalHollow: -0.4, nuchalUndercut: 0.42,
    naturalGraying: 0.0, motionEnergy: 0.85,
  },
  {
    age: 2, // Baby
    headDivisor: 4.7,
    craniumScaleX: 1.09, craniumScaleY: 1.06, craniumScaleZ: 1.07,
    faceCompactness: 0.74,
    eyeRadiusMul: 1.19, eyeYRatio: 0.46,
    cheekPadBonus: 0.78, jawDefinition: 0.44, chinProjMul: 0.78, browRidgeStrength: 0.2,
    noseLengthMul: 0.74, noseBridgeMul: 0.7, noseWidthMul: 1.08,
    earScaleMul: 0.95,
    neckLenMul: 0.56, neckRadiusMul: 1.22,
    dimorphismFactor: 0.06,
    hipsYFrac: 0.462, bellySoftness: 0.66, limbSoftness: 1.16,
    handScaleMul: 1.04, footScaleMul: 1.03,
    spineStoopRad: 0.0, skinRoughnessDelta: -0.03,
    nasolabialDepth: 0.0, jowlSoftness: 0.0,
    foreheadSlopeDefault: -0.18, occipitalProj: 1.1, parietalBroadness: 1.09, temporalHollow: 0.08, buccalHollow: -0.32, nuchalUndercut: 0.52,
    naturalGraying: 0.0, motionEnergy: 1.12,
  },
  {
    age: 4.5, // Toddler
    headDivisor: 5.35,
    craniumScaleX: 1.06, craniumScaleY: 1.04, craniumScaleZ: 1.04,
    faceCompactness: 0.81,
    eyeRadiusMul: 1.14, eyeYRatio: 0.474,
    cheekPadBonus: 0.56, jawDefinition: 0.56, chinProjMul: 0.84, browRidgeStrength: 0.3,
    noseLengthMul: 0.82, noseBridgeMul: 0.78, noseWidthMul: 1.04,
    earScaleMul: 0.98,
    neckLenMul: 0.68, neckRadiusMul: 1.12,
    dimorphismFactor: 0.1,
    hipsYFrac: 0.48, bellySoftness: 0.38, limbSoftness: 1.07,
    handScaleMul: 1.02, footScaleMul: 1.02,
    spineStoopRad: 0.0, skinRoughnessDelta: -0.02,
    nasolabialDepth: 0.0, jowlSoftness: 0.0,
    foreheadSlopeDefault: -0.06, occipitalProj: 1.07, parietalBroadness: 1.06, temporalHollow: 0.15, buccalHollow: -0.18, nuchalUndercut: 0.64,
    naturalGraying: 0.0, motionEnergy: 1.2,
  },
  {
    age: 8, // Child
    headDivisor: 6.0,
    craniumScaleX: 1.03, craniumScaleY: 1.02, craniumScaleZ: 1.02,
    faceCompactness: 0.88,
    eyeRadiusMul: 1.09, eyeYRatio: 0.488,
    cheekPadBonus: 0.34, jawDefinition: 0.68, chinProjMul: 0.9, browRidgeStrength: 0.44,
    noseLengthMul: 0.88, noseBridgeMul: 0.86, noseWidthMul: 1.02,
    earScaleMul: 1.0,
    neckLenMul: 0.8, neckRadiusMul: 1.04,
    dimorphismFactor: 0.16,
    hipsYFrac: 0.498, bellySoftness: 0.16, limbSoftness: 1.0,
    handScaleMul: 1.0, footScaleMul: 1.02,
    spineStoopRad: 0.0, skinRoughnessDelta: -0.01,
    nasolabialDepth: 0.05, jowlSoftness: 0.0,
    foreheadSlopeDefault: 0.04, occipitalProj: 1.04, parietalBroadness: 1.03, temporalHollow: 0.24, buccalHollow: 0.0, nuchalUndercut: 0.76,
    naturalGraying: 0.0, motionEnergy: 1.18,
  },
  {
    age: 12, // Preteen
    headDivisor: 6.55,
    craniumScaleX: 1.01, craniumScaleY: 1.01, craniumScaleZ: 1.01,
    faceCompactness: 0.94,
    eyeRadiusMul: 1.05, eyeYRatio: 0.498,
    cheekPadBonus: 0.18, jawDefinition: 0.78, chinProjMul: 0.95, browRidgeStrength: 0.6,
    noseLengthMul: 0.94, noseBridgeMul: 0.92, noseWidthMul: 1.0,
    earScaleMul: 1.0,
    neckLenMul: 0.9, neckRadiusMul: 0.98,
    dimorphismFactor: 0.38,
    hipsYFrac: 0.506, bellySoftness: 0.06, limbSoftness: 0.96,
    handScaleMul: 1.0, footScaleMul: 1.02,
    spineStoopRad: 0.0, skinRoughnessDelta: 0.0,
    nasolabialDepth: 0.08, jowlSoftness: 0.0,
    foreheadSlopeDefault: 0.14, occipitalProj: 1.02, parietalBroadness: 1.01, temporalHollow: 0.36, buccalHollow: 0.16, nuchalUndercut: 0.86,
    naturalGraying: 0.0, motionEnergy: 1.1,
  },
  {
    age: 16, // Teen
    headDivisor: 7.05,
    craniumScaleX: 1.0, craniumScaleY: 1.0, craniumScaleZ: 1.0,
    faceCompactness: 0.98,
    eyeRadiusMul: 1.02, eyeYRatio: 0.506,
    cheekPadBonus: 0.08, jawDefinition: 0.9, chinProjMul: 0.98, browRidgeStrength: 0.82,
    noseLengthMul: 0.98, noseBridgeMul: 0.97, noseWidthMul: 1.0,
    earScaleMul: 1.0,
    neckLenMul: 0.97, neckRadiusMul: 0.97,
    dimorphismFactor: 0.76,
    hipsYFrac: 0.512, bellySoftness: 0.0, limbSoftness: 0.97,
    handScaleMul: 1.0, footScaleMul: 1.01,
    spineStoopRad: 0.0, skinRoughnessDelta: 0.0,
    nasolabialDepth: 0.12, jowlSoftness: 0.0,
    foreheadSlopeDefault: 0.22, occipitalProj: 1.0, parietalBroadness: 1.0, temporalHollow: 0.48, buccalHollow: 0.34, nuchalUndercut: 0.95,
    naturalGraying: 0.0, motionEnergy: 1.06,
  },
  {
    age: 24, // Young adult
    headDivisor: 7.35,
    craniumScaleX: 1.0, craniumScaleY: 1.0, craniumScaleZ: 1.0,
    faceCompactness: 1.0,
    eyeRadiusMul: 1.0, eyeYRatio: 0.512,
    cheekPadBonus: 0.0, jawDefinition: 1.0, chinProjMul: 1.0, browRidgeStrength: 1.0,
    noseLengthMul: 1.0, noseBridgeMul: 1.0, noseWidthMul: 1.0,
    earScaleMul: 1.0,
    neckLenMul: 1.0, neckRadiusMul: 1.0,
    dimorphismFactor: 1.0,
    hipsYFrac: 0.513, bellySoftness: 0.0, limbSoftness: 1.0,
    handScaleMul: 1.0, footScaleMul: 1.0,
    spineStoopRad: 0.0, skinRoughnessDelta: 0.0,
    nasolabialDepth: 0.18, jowlSoftness: 0.0,
    foreheadSlopeDefault: 0.28, occipitalProj: 1.0, parietalBroadness: 1.0, temporalHollow: 0.58, buccalHollow: 0.48, nuchalUndercut: 1.0,
    naturalGraying: 0.0, motionEnergy: 1.0,
  },
  {
    age: 42, // Adult
    headDivisor: 7.35,
    craniumScaleX: 1.0, craniumScaleY: 1.0, craniumScaleZ: 1.0,
    faceCompactness: 1.0,
    eyeRadiusMul: 0.97, eyeYRatio: 0.512,
    cheekPadBonus: 0.0, jawDefinition: 0.99, chinProjMul: 1.0, browRidgeStrength: 1.04,
    noseLengthMul: 1.02, noseBridgeMul: 1.02, noseWidthMul: 1.02,
    earScaleMul: 1.04,
    neckLenMul: 0.97, neckRadiusMul: 1.03,
    dimorphismFactor: 1.0,
    hipsYFrac: 0.51, bellySoftness: 0.12, limbSoftness: 1.01,
    handScaleMul: 1.0, footScaleMul: 1.0,
    spineStoopRad: 0.015, skinRoughnessDelta: 0.025,
    nasolabialDepth: 0.42, jowlSoftness: 0.16,
    foreheadSlopeDefault: 0.3, occipitalProj: 1.0, parietalBroadness: 1.0, temporalHollow: 0.64, buccalHollow: 0.52, nuchalUndercut: 0.98,
    naturalGraying: 0.08, motionEnergy: 0.94,
  },
  {
    age: 62, // Early elder
    headDivisor: 7.22,
    craniumScaleX: 1.0, craniumScaleY: 0.99, craniumScaleZ: 1.0,
    faceCompactness: 0.99,
    eyeRadiusMul: 0.93, eyeYRatio: 0.51,
    cheekPadBonus: 0.0, jawDefinition: 0.92, chinProjMul: 0.98, browRidgeStrength: 1.06,
    noseLengthMul: 1.06, noseBridgeMul: 1.04, noseWidthMul: 1.05,
    earScaleMul: 1.1,
    neckLenMul: 0.91, neckRadiusMul: 1.05,
    dimorphismFactor: 0.9,
    hipsYFrac: 0.505, bellySoftness: 0.26, limbSoftness: 0.97,
    handScaleMul: 1.01, footScaleMul: 1.0,
    spineStoopRad: 0.065, skinRoughnessDelta: 0.055,
    nasolabialDepth: 0.72, jowlSoftness: 0.48,
    foreheadSlopeDefault: 0.32, occipitalProj: 0.99, parietalBroadness: 0.99, temporalHollow: 0.76, buccalHollow: 0.68, nuchalUndercut: 0.88,
    naturalGraying: 0.52, motionEnergy: 0.78,
  },
  {
    age: 82, // Elder
    headDivisor: 7.05,
    craniumScaleX: 1.0, craniumScaleY: 0.98, craniumScaleZ: 1.0,
    faceCompactness: 0.97,
    eyeRadiusMul: 0.89, eyeYRatio: 0.508,
    cheekPadBonus: 0.0, jawDefinition: 0.84, chinProjMul: 0.95, browRidgeStrength: 1.08,
    noseLengthMul: 1.09, noseBridgeMul: 1.06, noseWidthMul: 1.08,
    earScaleMul: 1.16,
    neckLenMul: 0.85, neckRadiusMul: 1.03,
    dimorphismFactor: 0.78,
    hipsYFrac: 0.5, bellySoftness: 0.34, limbSoftness: 0.93,
    handScaleMul: 1.02, footScaleMul: 1.0,
    spineStoopRad: 0.135, skinRoughnessDelta: 0.08,
    nasolabialDepth: 0.96, jowlSoftness: 0.78,
    foreheadSlopeDefault: 0.34, occipitalProj: 0.98, parietalBroadness: 0.99, temporalHollow: 0.88, buccalHollow: 0.82, nuchalUndercut: 0.8,
    naturalGraying: 0.88, motionEnergy: 0.64,
  },
];

export function ageToAgeGroup(age: number): AgeGroup {
  if (age < 1) return 'infant';
  if (age < 2.5) return 'baby';
  if (age < 5.5) return 'toddler';
  if (age < 9.5) return 'child';
  if (age < 12.5) return 'preteen';
  if (age < 17.5) return 'teen';
  if (age < 25.5) return 'young_adult';
  if (age < 59.5) return 'adult';
  return 'elder';
}

export function getAgeGroupDefaultAge(group: AgeGroup): number {
  return AGE_GROUPS.find((g) => g.id === group)?.defaultAge ?? 28;
}

export function getAgeGroupDefaultHeight(group: AgeGroup, gender: BodyGender = 'male'): number {
  const base = AGE_GROUPS.find((g) => g.id === group)?.defaultHeightM ?? 1.76;
  if (group === 'infant' || group === 'baby' || group === 'toddler' || group === 'child' || group === 'preteen') {
    return base;
  }
  if (gender === 'female') return Number((base - 0.11).toFixed(2));
  if (gender === 'neutral') return Number((base - 0.05).toFixed(2));
  return base;
}

export function resolveBodyGender(spec: CharacterSpec): BodyGender {
  if (spec.body.gender) return spec.body.gender;
  if (spec.body.build === 'curvy') return 'female';
  return 'male';
}

export function resolveAge(spec: CharacterSpec): { age: number; ageGroup: AgeGroup } {
  if (typeof spec.body.age === 'number' && Number.isFinite(spec.body.age)) {
    const clamped = THREE.MathUtils.clamp(spec.body.age, 0.25, 95);
    return { age: clamped, ageGroup: spec.body.ageGroup ?? ageToAgeGroup(clamped) };
  }
  if (spec.body.ageGroup) {
    return { age: getAgeGroupDefaultAge(spec.body.ageGroup), ageGroup: spec.body.ageGroup };
  }
  // Backwards compatibility for pre-existing JSON presets without age fields
  if (spec.archetype === 'youth') {
    return { age: 12.5, ageGroup: 'preteen' };
  }
  return { age: 28, ageGroup: 'adult' };
}

function interpolateAnchors(age: number): AnchorRow {
  if (age <= ANCHORS[0].age) return { ...ANCHORS[0], age };
  const last = ANCHORS[ANCHORS.length - 1];
  if (age >= last.age) return { ...last, age };

  for (let i = 0; i < ANCHORS.length - 1; i++) {
    const a = ANCHORS[i];
    const b = ANCHORS[i + 1];
    if (age >= a.age && age <= b.age) {
      const t = (age - a.age) / Math.max(1e-5, b.age - a.age);
      const s = t * t * (3 - 2 * t); // smoothstep for organic anatomical curve
      const out = {} as AnchorRow;
      (Object.keys(a) as Array<keyof AnchorRow>).forEach((k) => {
        out[k] = THREE.MathUtils.lerp(a[k], b[k], s);
      });
      out.age = age;
      return out;
    }
  }
  return { ...ANCHORS[6], age };
}

export function computeMorphologyProfile(spec: CharacterSpec): MorphologyProfile {
  const gender = resolveBodyGender(spec);
  const { age, ageGroup } = resolveAge(spec);
  const row = interpolateAnchors(age);

  const isMale = gender === 'male';
  const isFemale = gender === 'female';
  const d = row.dimorphismFactor;

  // Sexual dimorphism fades smoothly to near-zero in infants/children!
  const neutralShoulder = 0.098;
  const adultShoulder = isMale ? 0.108 : isFemale ? 0.091 : 0.099;
  const baseShoulderFrac = THREE.MathUtils.lerp(neutralShoulder, adultShoulder, d);

  const neutralHip = 0.061;
  const adultHip = isMale ? 0.056 : isFemale ? 0.067 : 0.061;
  const baseHipFrac = THREE.MathUtils.lerp(neutralHip, adultHip, d);

  // Subtle sex adjustment to head-to-body ratio after puberty
  const headSexAdj = (isMale ? 0.06 : isFemale ? -0.06 : 0) * d;
  const eyeYRatio = row.eyeYRatio + (isMale ? 0.004 : isFemale ? -0.004 : 0) * d;

  return {
    age,
    ageGroup,
    gender,
    headDivisor: row.headDivisor + headSexAdj,
    craniumScaleX: row.craniumScaleX,
    craniumScaleY: row.craniumScaleY,
    craniumScaleZ: row.craniumScaleZ,
    faceCompactness: row.faceCompactness,
    eyeRadiusMul: row.eyeRadiusMul * (isFemale ? 1.0 + 0.05 * d : 1.0),
    eyeYRatio,
    cheekPadBonus: row.cheekPadBonus,
    jawDefinition: row.jawDefinition * (isMale ? 1.0 + 0.06 * d : isFemale ? 1.0 - 0.08 * d : 1.0),
    chinProjMul: row.chinProjMul * (isMale ? 1.0 + 0.04 * d : isFemale ? 1.0 - 0.03 * d : 1.0),
    browRidgeStrength: row.browRidgeStrength * (isMale ? 1.0 : isFemale ? 0.56 : 0.78),
    noseLengthMul: row.noseLengthMul,
    noseBridgeMul: row.noseBridgeMul * (isMale ? 1.0 + 0.05 * d : isFemale ? 1.0 - 0.06 * d : 1.0),
    noseWidthMul: row.noseWidthMul,
    earScaleMul: row.earScaleMul,
    neckLenMul: row.neckLenMul * (isMale ? 0.96 : isFemale ? 1.05 : 1.0),
    neckRadiusMul: row.neckRadiusMul * (isMale ? 1.0 + 0.08 * d : isFemale ? 1.0 - 0.1 * d : 1.0),
    dimorphismFactor: d,
    baseShoulderFrac,
    baseHipFrac,
    hipsYFrac: row.hipsYFrac + (isMale ? 0.004 : isFemale ? -0.005 : 0) * d,
    bellySoftness: row.bellySoftness,
    limbSoftness: row.limbSoftness,
    handScaleMul: row.handScaleMul,
    footScaleMul: row.footScaleMul,
    spineStoopRad: row.spineStoopRad,
    skinRoughnessDelta: row.skinRoughnessDelta,
    nasolabialDepth: row.nasolabialDepth,
    jowlSoftness: row.jowlSoftness,
    foreheadSlopeDefault: row.foreheadSlopeDefault + (isMale ? 0.1 : isFemale ? -0.09 : 0) * d,
    occipitalProj: row.occipitalProj,
    parietalBroadness: row.parietalBroadness,
    temporalHollow: row.temporalHollow,
    buccalHollow: row.buccalHollow + (isMale ? 0.08 : isFemale ? -0.08 : 0) * d,
    nuchalUndercut: row.nuchalUndercut,
    naturalGraying: row.naturalGraying,
    motionEnergy: row.motionEnergy,
  };
}
