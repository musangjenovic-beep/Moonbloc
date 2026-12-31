import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type {
  CharacterConfig,
  ExpressionType,
  GlassesType,
  HairStyle,
  HatType,
  MouthViseme,
  PropType,
  ScenePresetId,
} from '../types/studio';
import { createMoonmotorCharacterRig, type MoonmotorRigHandle } from './moonmotorAdapter';
import {
  createAwningTexture,
  createBarkBumpTexture,
  createBarkTexture,
  createContactShadowTexture,
  createCrosswalkTexture,
  createDenimTexture,
  createFabricBumpTexture,
  createFadeHairTexture,
  createFaceTexture,
  createGrassTexture,
  createIrisTexture,
  createLeafCanopyTexture,
  createMouthVisemeTexture,
  createPalmBarkTexture,
  createPalmFrondTexture,
  createRibbedFabricBumpTexture,
  createRoadTexture,
  createShirtTexture,
  createSidewalkTexture,
  createSignTexture,
  createSkinBumpTexture,
  createWaterTexture,
  type FaceTraitProfile,
} from './textures';

export interface CharacterEyeRig {
  leftUpperLid: THREE.Mesh;
  rightUpperLid: THREE.Mesh;
  leftLowerLid: THREE.Mesh;
  rightLowerLid: THREE.Mesh;
  leftBrow: THREE.Group;
  rightBrow: THREE.Group;
  leftBrowBaseY: number;
  rightBrowBaseY: number;
  leftEyeCap: THREE.Mesh;
  rightEyeCap: THREE.Mesh;
  openLidRotX: number;
  closedLidRotX: number;
}

export interface CharacterRig {
  id: string;
  config: CharacterConfig;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  selectionRing: THREE.Mesh;
  faceMaterial: THREE.MeshStandardMaterial;
  mouthMaterial: THREE.MeshStandardMaterial;
  mouthDecal: THREE.Mesh;
  eyeRig?: CharacterEyeRig;
  faceTextures: Partial<Record<ExpressionType, { open: THREE.CanvasTexture; blink: THREE.CanvasTexture }>>;
  eyesOnlyTextures: Partial<Record<ExpressionType, { open: THREE.CanvasTexture; blink: THREE.CanvasTexture }>>;
  mouthTextures: Partial<Record<MouthViseme, THREE.CanvasTexture>>;
  getFaceTexture: (expr: ExpressionType, blink: boolean) => THREE.CanvasTexture;
  getEyesOnlyTexture: (expr: ExpressionType, blink: boolean) => THREE.CanvasTexture;
  getMouthTexture: (viseme: MouthViseme) => THREE.CanvasTexture;
  hitbox: THREE.Mesh;
  phaseOffset: number;
  bounceVelocity: number;
  bounceHeight: number;
  waveBoost: number;
  moonmotor?: MoonmotorRigHandle;
}

export interface MinibusRig {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  headlights: THREE.MeshStandardMaterial;
  hornFlash: number;
  angle: number;
}

export interface VehicleRig {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  angle: number;
}

export interface EnvironmentRig {
  root: THREE.Group;
  fountainWater?: THREE.Mesh;
  fountainJets: THREE.Mesh[];
  lampLights: THREE.MeshStandardMaterial[];
  palmCrowns: THREE.Object3D[];
  update?: (time: number, dt: number) => void;
  dispose: () => void;
}

const sharedContactShadowTex = createContactShadowTexture();
const sharedSkinBumpTex = createSkinBumpTexture(4);
const sharedFabricBumpTex = createFabricBumpTexture(4);
const sharedRibbedBumpTex = createRibbedFabricBumpTexture(4);

type BodyBuildId = 'pixar' | 'slim_tall' | 'athletic' | 'slender' | 'curvy' | 'broad' | 'average';

interface CharacterMorphProfile {
  seed: number;
  isFeminine: boolean;
  build: BodyBuildId;
  headShape: 'oval' | 'round' | 'angular' | 'heart';
  // Unique head bone geometry
  headRx: number;
  headRy: number;
  headRz: number;
  jawWidth: number;
  chinDrop: number;
  cheekProminence: number;
  browRidge: number;
  noseLength: number;
  noseWidth: number;
  noseBridge: number;
  noseShape: 'button' | 'straight' | 'wide';
  earScale: number;
  eyeScale: number;
  // Unique body proportions
  shoulderHalf: number;
  chestRx: number;
  chestRz: number;
  waistRx: number;
  waistRz: number;
  hipRx: number;
  hipRz: number;
  bustBoost: number;
  armScale: number;
  legScale: number;
  legLengthMult: number;
  neckLengthMult: number;
  legOffsetX: number;
  neckRadius: number;
  // Unique face appearance
  faceTraits: FaceTraitProfile;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function seededUnit(seed: number, salt: number): number {
  const x = Math.sin(seed * 0.001 + salt * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function hexLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return 0.5;
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const FEMININE_NAME_HINTS = [
  'lina', 'maya', 'emma', 'sofia', 'nadia', 'sarah', 'chloe', 'chloé', 'lea', 'léa',
  'zoe', 'zoé', 'claire', 'amina', 'fatima', 'marie', 'julie', 'anna', 'nina', 'rose',
  'belle', 'reine', 'princesse', 'maman', 'dame', 'eva', 'ines', 'inès', 'yasmine',
  'salma', 'lola', 'iris', 'jade', 'manon', 'camille', 'alice', 'lara', 'elena', 'mariam',
  'aicha', 'aïcha', 'grace', 'grâce', 'diana', 'fleur', 'mimi', 'lisa', 'sara', 'kadi',
];

const IRIS_PALETTES = [
  { core: '#3b2112', mid: '#623a1d', outer: '#1d1008' }, // rich espresso brown
  { core: '#5a3a18', mid: '#9c6b2f', outer: '#2a1a09' }, // warm honey amber
  { core: '#3f4a22', mid: '#788844', outer: '#1f240f' }, // hazel olive
  { core: '#1f4f42', mid: '#3a8470', outer: '#0f2822' }, // emerald teal
  { core: '#274363', mid: '#4e79a8', outer: '#132234' }, // slate blue
  { core: '#1e1612', mid: '#3d2c22', outer: '#0e0907' }, // deep obsidian
];

function deriveCharacterMorph(config: CharacterConfig): CharacterMorphProfile {
  const seed = hashSeed(`${config.id}|${config.name}`);
  const r = (salt: number) => seededUnit(seed, salt);
  const nameLower = config.name.toLowerCase();

  const femOutfit =
    config.bottomStyle === 'dress' ||
    config.bottomStyle === 'wedding_dress' ||
    config.bottomStyle === 'skirt' ||
    config.shirtPattern === 'dress' ||
    config.shirtPattern === 'wedding_dress' ||
    config.hat === 'tiara' ||
    config.hat === 'veil' ||
    config.hat === 'headband' ||
    config.glasses === 'cat_eye' ||
    config.glasses === 'heart';
  const femName = FEMININE_NAME_HINTS.some((hint) => nameLower.includes(hint));
  const isFeminine = femOutfit || femName;

  const userMorph = config.morph;

  let build: BodyBuildId;
  if (userMorph?.bodyBuild && userMorph.bodyBuild !== 'auto') {
    build = userMorph.bodyBuild;
  } else if (isFeminine) {
    build = r(2) < 0.48 ? 'slender' : r(2) < 0.82 ? 'curvy' : 'average';
  } else if (config.shirtPattern === 'sweatshirt' && config.bottomStyle === 'denim_shorts') {
    build = 'pixar';
  } else if (config.shirtPattern === 'mayor' || config.shirtPattern === 'chef' || config.shirtPattern === 'royal') {
    build = r(3) < 0.55 ? 'broad' : 'athletic';
  } else {
    const roll = r(3);
    build = roll < 0.34 ? 'pixar' : roll < 0.62 ? 'athletic' : roll < 0.82 ? 'slender' : 'broad';
  }

  const headShape = userMorph?.headShape ?? (build === 'pixar' ? 'round' : build === 'slim_tall' ? 'angular' : 'oval');
  const noseShape = userMorph?.noseShape ?? (build === 'pixar' ? 'button' : build === 'slim_tall' ? 'wide' : 'straight');

  // Distinct skull proportions per character & chosen headShape
  let headRx = (isFeminine ? 0.272 : 0.284) + r(11) * 0.02;
  let headRy = (isFeminine ? 0.338 : 0.352) + r(12) * 0.022;
  let headRz = (isFeminine ? 0.298 : 0.312) + r(13) * 0.02;
  let jawWidth = (isFeminine ? 0.84 : 0.96) + r(14) * (isFeminine ? 0.12 : 0.18);
  let chinDrop = (r(15) - 0.5) * 0.024;
  let cheekProminence = (isFeminine ? 0.068 : 0.048) + r(16) * 0.024;

  if (headShape === 'round') {
    headRx *= 1.07;
    headRy *= 0.97;
    jawWidth *= 0.96;
    cheekProminence += 0.032;
    chinDrop -= 0.014;
  } else if (headShape === 'angular') {
    headRx *= 0.93;
    headRy *= 1.06;
    jawWidth *= 1.1;
    chinDrop += 0.032;
    cheekProminence += 0.018;
  } else if (headShape === 'heart') {
    headRx *= 1.03;
    jawWidth *= 0.82;
    cheekProminence += 0.028;
    chinDrop += 0.012;
  }

  if (userMorph?.jawWidth != null) {
    jawWidth *= userMorph.jawWidth;
  }

  const browRidge = isFeminine ? 0.0 : headShape === 'angular' ? 0.018 : 0.008 + r(17) * 0.01;
  const noseScaleUser = userMorph?.noseSize ?? 1.0;
  const noseLength = (noseShape === 'button' ? 0.88 : noseShape === 'straight' ? 1.04 : 1.08) * noseScaleUser;
  const noseWidth = (noseShape === 'wide' ? 1.24 : noseShape === 'button' ? 1.06 : 0.9) * noseScaleUser;
  const noseBridge = (noseShape === 'straight' ? 1.05 : noseShape === 'wide' ? 1.14 : 0.86) * noseScaleUser;
  const earScale = (build === 'slim_tall' ? 1.28 : 1.02) * (userMorph?.earSize ?? 1.0);
  const eyeScale = (build === 'pixar' ? 1.16 : build === 'slim_tall' ? 0.98 : 1.04) * (userMorph?.eyeSize ?? 1.0);

  // Distinct realistic/stylized body build proportions
  let shoulderHalf = 0.32;
  let chestRx = 0.305;
  let chestRz = 0.22;
  let waistRx = 0.235;
  let waistRz = 0.18;
  let hipRx = 0.275;
  let hipRz = 0.205;
  let bustBoost = 0;
  let armScale = 1.0;
  let legScale = 1.0;
  let legLengthMult = 1.0;
  let neckLengthMult = 1.0;
  let neckRadius = 0.104;

  switch (build) {
    case 'pixar':
      // Charming Pixar youth proportions (warm shoulders, slightly fuller head ratio, athletic calves)
      headRx *= 1.08;
      headRy *= 1.06;
      headRz *= 1.06;
      shoulderHalf = isFeminine ? 0.285 : 0.328;
      chestRx = isFeminine ? 0.268 : 0.306;
      chestRz = isFeminine ? 0.206 : 0.224;
      waistRx = isFeminine ? 0.214 : 0.244;
      waistRz = isFeminine ? 0.168 : 0.19;
      hipRx = isFeminine ? 0.282 : 0.268;
      hipRz = isFeminine ? 0.212 : 0.198;
      bustBoost = isFeminine ? 0.04 : 0;
      armScale = isFeminine ? 0.92 : 1.02;
      legScale = isFeminine ? 0.96 : 1.02;
      legLengthMult = 0.94;
      neckLengthMult = 0.96;
      neckRadius = isFeminine ? 0.094 : 0.104;
      break;
    case 'slim_tall':
      // Tall lean stylized turnaround silhouette (narrow waist, slim long limbs, defined neck/clavicle)
      headRx *= 0.9;
      headRy *= 0.94;
      headRz *= 0.94;
      shoulderHalf = isFeminine ? 0.275 : 0.312;
      chestRx = isFeminine ? 0.248 : 0.282;
      chestRz = isFeminine ? 0.184 : 0.198;
      waistRx = isFeminine ? 0.174 : 0.192;
      waistRz = isFeminine ? 0.142 : 0.156;
      hipRx = isFeminine ? 0.256 : 0.232;
      hipRz = isFeminine ? 0.188 : 0.176;
      bustBoost = isFeminine ? 0.036 : 0;
      armScale = 0.82;
      legScale = 0.8;
      legLengthMult = 1.15;
      neckLengthMult = 1.2;
      neckRadius = 0.088;
      break;
    case 'athletic':
      shoulderHalf = 0.352;
      chestRx = 0.336;
      chestRz = 0.238;
      waistRx = 0.232;
      waistRz = 0.182;
      hipRx = 0.268;
      hipRz = 0.202;
      armScale = 1.1;
      legScale = 1.08;
      legLengthMult = 1.04;
      neckRadius = 0.114;
      break;
    case 'slender':
      shoulderHalf = isFeminine ? 0.275 : 0.298;
      chestRx = isFeminine ? 0.258 : 0.282;
      chestRz = isFeminine ? 0.195 : 0.208;
      waistRx = isFeminine ? 0.188 : 0.214;
      waistRz = isFeminine ? 0.152 : 0.168;
      hipRx = isFeminine ? 0.276 : 0.254;
      hipRz = isFeminine ? 0.206 : 0.19;
      bustBoost = isFeminine ? 0.044 : 0;
      armScale = isFeminine ? 0.86 : 0.92;
      legScale = isFeminine ? 0.92 : 0.95;
      legLengthMult = 1.04;
      neckRadius = isFeminine ? 0.092 : 0.098;
      break;
    case 'curvy':
      shoulderHalf = 0.292;
      chestRx = 0.282;
      chestRz = 0.216;
      waistRx = 0.205;
      waistRz = 0.165;
      hipRx = 0.312;
      hipRz = 0.232;
      bustBoost = 0.058;
      armScale = 0.94;
      legScale = 1.06;
      neckRadius = 0.095;
      break;
    case 'broad':
      shoulderHalf = 0.358;
      chestRx = 0.348;
      chestRz = 0.262;
      waistRx = 0.295;
      waistRz = 0.235;
      hipRx = 0.308;
      hipRz = 0.235;
      armScale = 1.14;
      legScale = 1.14;
      neckRadius = 0.12;
      break;
    default:
      shoulderHalf = isFeminine ? 0.29 : 0.324;
      chestRx = isFeminine ? 0.272 : 0.308;
      chestRz = isFeminine ? 0.204 : 0.224;
      waistRx = isFeminine ? 0.206 : 0.242;
      waistRz = isFeminine ? 0.162 : 0.188;
      hipRx = isFeminine ? 0.288 : 0.278;
      hipRz = isFeminine ? 0.216 : 0.208;
      bustBoost = isFeminine ? 0.042 : 0;
      armScale = isFeminine ? 0.9 : 1.0;
      legScale = isFeminine ? 0.98 : 1.0;
      neckRadius = isFeminine ? 0.096 : 0.106;
      break;
  }

  // Apply user-customizable body morph sliders
  if (userMorph?.shoulderWidth != null) {
    shoulderHalf *= userMorph.shoulderWidth;
    chestRx *= THREE.MathUtils.lerp(1, userMorph.shoulderWidth, 0.72);
  }
  if (userMorph?.waistRatio != null) {
    waistRx *= userMorph.waistRatio;
    waistRz *= THREE.MathUtils.lerp(1, userMorph.waistRatio, 0.8);
  }
  if (userMorph?.hipWidth != null) {
    hipRx *= userMorph.hipWidth;
    hipRz *= THREE.MathUtils.lerp(1, userMorph.hipWidth, 0.7);
  }
  if (userMorph?.legLength != null) {
    legLengthMult = userMorph.legLength;
  }
  if (userMorph?.neckLength != null) {
    neckLengthMult = userMorph.neckLength;
  }

  // Slight organic per-character variance so auto characters stay distinct
  shoulderHalf += (r(31) - 0.5) * 0.012;
  waistRx += (r(32) - 0.5) * 0.01;
  hipRx += (r(33) - 0.5) * 0.01;

  // Skin-matched natural lip undertone palette
  const skinLum = hexLuminance(config.skinColor);
  const lipPalettes =
    skinLum < 0.28
      ? [
          ['#6f383d', '#8a4a50'],
          ['#623236', '#7d4147'],
          ['#7d3e3b', '#984f4c'],
        ]
      : skinLum < 0.55
      ? [
          ['#9c4e4f', '#b86464'],
          ['#a3514b', '#be6a61'],
          ['#8e464e', '#aa5a62'],
        ]
      : [
          ['#b86064', '#cf7b7f'],
          ['#b0595c', '#c77074'],
          ['#c06670', '#d8828b'],
        ];
  const lipPick = lipPalettes[Math.floor(r(41) * lipPalettes.length)];
  const irisPick = IRIS_PALETTES[Math.floor(r(42) * IRIS_PALETTES.length)];
  const eyeColorOverride = userMorph?.eyeColor;
  const iris = eyeColorOverride
    ? {
        core: eyeColorOverride,
        mid: `#${new THREE.Color(eyeColorOverride).offsetHSL(0.01, 0.06, 0.14).getHexString()}`,
        outer: `#${new THREE.Color(eyeColorOverride).offsetHSL(0, 0, -0.18).getHexString()}`,
      }
    : irisPick;

  let facialDetail: FaceTraitProfile['facialDetail'] = 'none';
  if (userMorph?.facialHair && userMorph.facialHair !== 'none') {
    facialDetail = userMorph.facialHair;
  } else if (userMorph?.skinDetail && userMorph.skinDetail !== 'none') {
    facialDetail = userMorph.skinDetail;
  } else if (!userMorph?.facialHair && !userMorph?.skinDetail) {
    const detailRoll = r(48);
    if (isFeminine) {
      if (detailRoll < 0.18) facialDetail = 'beauty_mark';
      else if (detailRoll < 0.34) facialDetail = 'freckles';
    } else if (build === 'slim_tall' || build === 'pixar') {
      facialDetail = 'none';
    } else {
      if (config.shirtPattern === 'royal' || config.shirtPattern === 'mayor' || config.shirtPattern === 'chef') {
        facialDetail = detailRoll < 0.4 ? 'beard_trim' : detailRoll < 0.72 ? 'mustache' : 'stubble';
      } else if (detailRoll < 0.18) {
        facialDetail = 'stubble';
      } else if (detailRoll < 0.28) {
        facialDetail = 'beard_trim';
      } else if (detailRoll < 0.38) {
        facialDetail = 'freckles';
      }
    }
  }

  const faceTraits: FaceTraitProfile = {
    irisCore: iris.core,
    irisMid: iris.mid,
    irisOuter: iris.outer,
    browColor: config.hairColor || '#1d140e',
    browThickness: (build === 'pixar' ? 1.24 : isFeminine ? 0.8 : 1.06) * (userMorph?.browThickness ?? 1.0),
    browArch: (isFeminine ? 5 : -1) + r(44) * 5,
    eyeScaleX: 0.96 * eyeScale,
    eyeScaleY: 0.98 * eyeScale,
    lashWeight: (isFeminine ? 1.16 : 0.82) + r(47) * 0.22,
    lipUpper: lipPick[0],
    lipLower: lipPick[1],
    lipFullness: (build === 'slim_tall' ? 1.18 : isFeminine ? 1.04 : 0.94) * (userMorph?.lipFullness ?? 1.0),
    blushAlpha: build === 'pixar' ? 0.32 : isFeminine ? 0.24 : 0.14,
    facialDetail,
    facialHairColor: config.hairColor || '#1c1512',
  };

  return {
    seed,
    isFeminine,
    build,
    headShape,
    headRx,
    headRy,
    headRz,
    jawWidth,
    chinDrop,
    cheekProminence,
    browRidge,
    noseLength,
    noseWidth,
    noseBridge,
    noseShape,
    earScale,
    eyeScale,
    shoulderHalf,
    chestRx,
    chestRz,
    waistRx,
    waistRz,
    hipRx,
    hipRz,
    bustBoost,
    armScale,
    legScale,
    legLengthMult,
    neckLengthMult,
    legOffsetX: Math.max(0.125, hipRx * 0.5),
    neckRadius,
    faceTraits,
  };
}

// Per-character sculpted head surface evaluator (skull, face decal, mouth decal, hair cap ALL share this!)
function evalHumanHeadPoint(
  morph: CharacterMorphProfile,
  theta: number,
  phi: number,
  offset = 0,
  out = new THREE.Vector3()
): THREE.Vector3 {
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);

  let widthScale = 1.0;
  let depthScale = 1.0;
  let zShift = 0.0;
  let yShift = 0.0;

  if (sinPhi > 0.08) {
    widthScale = 1.0 + sinPhi * 0.075 - Math.max(0, sinPhi - 0.65) * 0.1;
    if (cosT < 0) {
      depthScale = 1.0 + (-cosT) * sinPhi * 0.12;
    }
    // Subtle masculine brow ridge projection
    if (morph.browRidge > 0 && cosT > 0.35) {
      zShift += Math.exp(-Math.pow((sinPhi - 0.28) * 6.0, 2)) * cosT * morph.browRidge;
    }
  } else {
    const jawT = Math.min(1, (-sinPhi - 0.08) / 0.92);
    const cheek = Math.exp(-Math.pow((sinPhi + 0.12) * 5.2, 2)) * Math.max(0, cosT) * morph.cheekProminence;
    const jawTaper = THREE.MathUtils.lerp(0.38, 0.14, THREE.MathUtils.clamp((morph.jawWidth - 0.8) / 0.36, 0, 1));
    widthScale = 1.0 - jawT * jawT * jawTaper + cheek;
    depthScale = 1.0 - jawT * 0.13;
    if (cosT > 0.2) {
      zShift += Math.exp(-Math.pow((sinPhi + 0.78) * 4.0, 2)) * cosT * (0.02 + morph.chinDrop * 0.4);
    }
    yShift = -jawT * jawT * morph.chinDrop;
  }

  const rx = morph.headRx * widthScale + offset;
  const ry = morph.headRy + offset;
  const rz = morph.headRz * depthScale + offset;

  out.set(rx * cosPhi * sinT, ry * sinPhi + yShift, rz * cosPhi * cosT + zShift);
  return out;
}

function createHumanHeadGeometry(morph: CharacterMorphProfile): THREE.BufferGeometry {
  const segU = 36;
  const segV = 28;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const phi = -Math.PI / 2 + v * Math.PI;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const theta = -Math.PI + u * Math.PI * 2;
      evalHumanHeadPoint(morph, theta, phi, 0, p);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createHeadPatchGeometry(
  morph: CharacterMorphProfile,
  radialOffset: number,
  origin?: THREE.Vector3,
  thetaRange = 0.86,
  phiMin = -0.78,
  phiMax = 0.64,
  segU = 22,
  segV = 18
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const ox = origin?.x ?? 0;
  const oy = origin?.y ?? 0;
  const oz = origin?.z ?? 0;

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const phi = phiMin + v * (phiMax - phiMin);
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const theta = -thetaRange + u * (thetaRange * 2);
      evalHumanHeadPoint(morph, theta, phi, radialOffset, p);
      positions.push(p.x - ox, p.y - oy, p.z - oz);
      uvs.push(u, v);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createSkullCapGeometry(
  morph: CharacterMorphProfile,
  scale = 1.045,
  phiStart = 0.14,
  backDrop = 0.56
): THREE.BufferGeometry {
  const segU = 28;
  const segV = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const theta = -Math.PI + u * Math.PI * 2;
      const frontWeight = Math.max(0, Math.cos(theta));
      const lowEdge = THREE.MathUtils.lerp(-backDrop, phiStart, Math.pow(frontWeight, 0.8));
      const phi = lowEdge + v * (Math.PI / 2 - lowEdge);
      evalHumanHeadPoint(morph, theta, phi, 0.015, p);
      positions.push(p.x * scale, p.y * (scale * 0.995) + 0.012, p.z * scale);
      uvs.push(u, v);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Single source of truth for EVERY character's unique torso & fitted clothing contours!
const TORSO_Y_BASE = 0.96;
const TORSO_HEIGHT = 0.86;

function evalTorsoPoint(
  morph: CharacterMorphProfile,
  t: number,
  angle: number,
  radialOffset = 0,
  hemFlare = 0,
  out = new THREE.Vector3()
): THREE.Vector3 {
  const sinA = Math.sin(angle);
  const cosA = Math.cos(angle);
  // Smooth anatomical interpolation: hips (t=0) -> waist (t=0.28) -> chest (t=0.68) -> shoulders (t=0.86) -> neck base (t=1)
  let rx = morph.hipRx;
  let rz = morph.hipRz;
  if (t < 0.28) {
    const k = t / 0.28;
    const ease = k * k * (3 - 2 * k);
    rx = THREE.MathUtils.lerp(morph.hipRx, morph.waistRx, ease);
    rz = THREE.MathUtils.lerp(morph.hipRz, morph.waistRz, ease);
  } else if (t < 0.72) {
    const k = (t - 0.28) / 0.44;
    const ease = k * k * (3 - 2 * k);
    rx = THREE.MathUtils.lerp(morph.waistRx, morph.chestRx, ease);
    rz = THREE.MathUtils.lerp(morph.waistRz, morph.chestRz, ease);
  } else if (t < 0.88) {
    const k = (t - 0.72) / 0.16;
    rx = THREE.MathUtils.lerp(morph.chestRx, morph.chestRx * 0.94, k);
    rz = THREE.MathUtils.lerp(morph.chestRz, morph.chestRz * 0.88, k);
  } else {
    const k = (t - 0.88) / 0.12;
    const ease = k * k * (3 - 2 * k);
    rx = THREE.MathUtils.lerp(morph.chestRx * 0.94, morph.neckRadius + 0.032, ease);
    rz = THREE.MathUtils.lerp(morph.chestRz * 0.88, morph.neckRadius + 0.025, ease);
  }

  // Soft anatomical flare at lower hem if garment is untucked / coat / jacket
  const flare = Math.pow(Math.max(0, 1 - t * 2.5), 2) * hemFlare;
  rx += radialOffset + flare;
  rz += radialOffset + flare * 0.82;

  // Natural subtle front chest / bust shaping & slight lower-back curve
  let zShift = 0;
  if (cosA > 0 && morph.bustBoost > 0) {
    const chestBand = Math.exp(-Math.pow((t - 0.62) * 5.2, 2));
    zShift += chestBand * Math.pow(cosA, 1.35) * morph.bustBoost;
    // Slight twin-curve naturalness
    const sideSym = Math.abs(sinA);
    zShift += chestBand * Math.exp(-Math.pow((sideSym - 0.42) * 4.5, 2)) * cosA * morph.bustBoost * 0.35;
  } else if (cosA < 0) {
    const lumbar = Math.exp(-Math.pow((t - 0.25) * 4.5, 2));
    zShift += lumbar * (-cosA) * (morph.isFeminine ? 0.018 : 0.008);
    const glute = Math.exp(-Math.pow((t - 0.02) * 4.5, 2));
    zShift -= glute * (-cosA) * (morph.isFeminine ? 0.026 : 0.014);
  }

  out.set(rx * sinA, TORSO_Y_BASE + t * TORSO_HEIGHT, rz * cosA + zShift);
  return out;
}

function createFittedTorsoGeometry(
  morph: CharacterMorphProfile,
  tMin = 0,
  tMax = 1,
  radialOffset = 0,
  hemFlare = 0,
  angleGapFront = 0,
  segU = 32,
  segV = 18
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const aStart = angleGapFront;
  const aEnd = Math.PI * 2 - angleGapFront;

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const t = tMin + v * (tMax - tMin);
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const a = aStart + u * (aEnd - aStart);
      evalTorsoPoint(morph, t, a, radialOffset, hemFlare, p);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Front-facing spherical eyeball cap with planar distortion-free UVs for razor-sharp glossy 3D iris rendering. */
function createEyeballCapGeometry(radius: number, halfAngle = 0.96, segs = 20): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const maxSin = Math.sin(halfAngle);

  for (let iy = 0; iy <= segs; iy++) {
    const vNorm = (iy / segs) * 2 - 1;
    const phi = vNorm * halfAngle;
    const cp = Math.cos(phi);
    const sp = Math.sin(phi);
    for (let ix = 0; ix <= segs; ix++) {
      const uNorm = (ix / segs) * 2 - 1;
      const theta = uNorm * halfAngle;
      const x = radius * cp * Math.sin(theta);
      const y = radius * sp;
      const z = radius * cp * Math.cos(theta);
      positions.push(x, y, z);
      uvs.push(
        THREE.MathUtils.clamp(0.5 + x / (2 * radius * maxSin), 0, 1),
        THREE.MathUtils.clamp(0.5 + y / (2 * radius * maxSin), 0, 1)
      );
    }
  }

  const stride = segs + 1;
  for (let iy = 0; iy < segs; iy++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Sculpted 3D ear with outer helix rim, soft earlobe, and concave darker inner ear bowl. */
function buildSculptedEar(side: -1 | 1, morph: CharacterMorphProfile, skinMat: THREE.Material, skinHex: string): THREE.Group {
  const ear = new THREE.Group();
  const s = morph.earScale;
  const innerCol = new THREE.Color(skinHex).multiplyScalar(0.76).lerp(new THREE.Color('#8a4b43'), 0.25);
  const innerMat = new THREE.MeshPhysicalMaterial({
    color: innerCol,
    roughness: 0.62,
    sheen: 0.22,
    bumpMap: sharedSkinBumpTex,
    bumpScale: 0.0028,
  });

  // Main ear shell slightly flared backward for realistic 3/4 & turnaround silhouette
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.068 * s, 14, 12), skinMat);
  shell.scale.set(0.36, 1.15, 0.78);
  shell.castShadow = true;
  ear.add(shell);

  // Outer curled helix rim
  const helix = new THREE.Mesh(new THREE.TorusGeometry(0.056 * s, 0.015 * s, 8, 16, Math.PI * 1.48), skinMat);
  helix.rotation.y = side * (Math.PI / 2);
  helix.rotation.z = side > 0 ? -0.35 : 0.35;
  helix.scale.set(0.76, 1.12, 0.85);
  helix.position.set(side * 0.008 * s, 0.008 * s, -0.004 * s);
  ear.add(helix);

  // Inner concave concha bowl shadow for real sculptural depth
  const cup = new THREE.Mesh(new THREE.SphereGeometry(0.042 * s, 10, 8), innerMat);
  cup.scale.set(0.3, 1.0, 0.68);
  cup.position.set(side * 0.014 * s, -0.004 * s, 0.006 * s);
  ear.add(cup);

  // Soft rounded earlobe
  const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.024 * s, 10, 8), skinMat);
  lobe.position.set(side * 0.004 * s, -0.064 * s, 0.004 * s);
  lobe.scale.set(0.62, 0.9, 0.85);
  ear.add(lobe);

  // Slight outward flare tuned to earSize (larger expressive ears flare gently like Ref 2!)
  const flare = THREE.MathUtils.lerp(0.16, 0.34, THREE.MathUtils.clamp((s - 0.9) / 0.55, 0, 1));
  ear.rotation.y = side * -flare;
  ear.rotation.z = side * -0.08;
  return ear;
}

/** Real glossy 3D Pixar eyes, animated 3D blinking eyelids, and sculpted 3D arched eyebrows! */
function buildPixarEyeRig(
  morph: CharacterMorphProfile,
  headCenterY: number,
  skinMat: THREE.Material,
  hairColor: string,
  skinHex: string,
  maxAnisotropy: number
): { group: THREE.Group; eyeRig: CharacterEyeRig } {
  const group = new THREE.Group();
  const es = morph.eyeScale;
  const eyeRadius = 0.078 * es;
  const irisTex = createIrisTexture(
    morph.faceTraits.irisCore,
    morph.faceTraits.irisMid,
    morph.faceTraits.irisOuter,
    maxAnisotropy
  );
  const eyeMat = new THREE.MeshPhysicalMaterial({
    map: irisTex,
    roughness: 0.06,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    reflectivity: 0.95,
  });

  // Soft warm socket crease / lash dark rim
  const lashMat = new THREE.MeshStandardMaterial({
    color: '#1b110d',
    roughness: 0.45,
  });
  const lidShadeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(skinHex).multiplyScalar(0.92),
    roughness: 0.52,
    sheen: 0.25,
    bumpMap: sharedSkinBumpTex,
    bumpScale: 0.0025,
    side: THREE.DoubleSide,
  });
  const browMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hairColor || '#1e140e').multiplyScalar(0.86),
    roughness: 0.65,
    sheen: 0.25,
  });

  const openLidRotX = -0.58;
  const closedLidRotX = 0.16;

  const makeEye = (side: -1 | 1) => {
    const theta = side * 0.275;
    const phi = 0.025;
    const anchor = evalHumanHeadPoint(morph, theta, phi, -0.024);
    const eyePivot = new THREE.Group();
    eyePivot.position.set(anchor.x, headCenterY + anchor.y, anchor.z);
    eyePivot.rotation.y = side * 0.2;

    // Glossy 3D spherical cornea + planar sharp iris
    const eyeCap = new THREE.Mesh(createEyeballCapGeometry(eyeRadius, 1.04, 18), eyeMat);
    eyeCap.scale.set(1.06, 1.0, 0.9);
    eyePivot.add(eyeCap);

    // Subtle dark recessed lash rim curving along upper lid edge
    const upperLid = new THREE.Mesh(
      new THREE.SphereGeometry(eyeRadius * 1.13, 18, 12, Math.PI * 0.06, Math.PI * 0.88, 0, Math.PI * 0.48),
      lidShadeMat
    );
    upperLid.rotation.y = -Math.PI / 2;
    upperLid.scale.set(1.0, 1.0, 1.08);
    upperLid.rotation.x = openLidRotX;

    // Thick dark sculpted upper lash line hugging eyelid lip
    const lashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-eyeRadius * 0.95, 0.0, eyeRadius * 0.45),
      new THREE.Vector3(0, eyeRadius * 0.22, eyeRadius * 1.12),
      new THREE.Vector3(eyeRadius * 0.95, 0.0, eyeRadius * 0.45),
    ]);
    const lash = new THREE.Mesh(
      new THREE.TubeGeometry(lashCurve, 12, 0.0085 * morph.faceTraits.lashWeight * es, 6, false),
      lashMat
    );
    lash.rotation.x = -0.18;
    upperLid.add(lash);
    eyePivot.add(upperLid);

    // Delicate lower eyelid shelf
    const lowerLid = new THREE.Mesh(
      new THREE.SphereGeometry(eyeRadius * 1.11, 16, 10, Math.PI * 0.06, Math.PI * 0.88, Math.PI * 0.62, Math.PI * 0.36),
      skinMat
    );
    lowerLid.rotation.y = -Math.PI / 2;
    lowerLid.scale.set(1.0, 1.0, 1.08);
    lowerLid.rotation.x = 0.06;
    eyePivot.add(lowerLid);

    // Sculpted thick 3D eyebrow perched organically on brow ridge
    const browGroup = new THREE.Group();
    const browAnchor = evalHumanHeadPoint(morph, side * 0.285, 0.34, 0.012);
    const browBaseY = headCenterY + browAnchor.y + (es - 1) * 0.02;
    browGroup.position.set(browAnchor.x, browBaseY, browAnchor.z);

    const bThick = 0.02 * morph.faceTraits.browThickness;
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-side * 0.058, -0.006, 0.01),
      new THREE.Vector3(0, 0.016 + morph.faceTraits.browArch * 0.002, 0.014),
      new THREE.Vector3(side * 0.064, -0.014, -0.018),
    ]);
    const browMesh = new THREE.Mesh(new THREE.TubeGeometry(browCurve, 12, bThick, 8, false), browMat);
    browMesh.scale.set(1.0, 0.92, 0.68);
    browMesh.castShadow = true;
    browGroup.add(browMesh);

    group.add(eyePivot);
    group.add(browGroup);
    return { eyeCap, upperLid, lowerLid, browGroup, browBaseY };
  };

  const left = makeEye(-1);
  const right = makeEye(1);

  return {
    group,
    eyeRig: {
      leftUpperLid: left.upperLid,
      rightUpperLid: right.upperLid,
      leftLowerLid: left.lowerLid,
      rightLowerLid: right.lowerLid,
      leftBrow: left.browGroup,
      rightBrow: right.browGroup,
      leftBrowBaseY: left.browBaseY,
      rightBrowBaseY: right.browBaseY,
      leftEyeCap: left.eyeCap,
      rightEyeCap: right.eyeCap,
      openLidRotX,
      closedLidRotX,
    },
  };
}

function buildHairMesh(
  style: HairStyle,
  morph: CharacterMorphProfile,
  hairMat: THREE.Material,
  beadMat: THREE.Material,
  hairColor: string,
  skinColor: string,
  maxAnisotropy: number
): THREE.Group {
  const hair = new THREE.Group();
  const hScale = Math.max(morph.headRx / 0.285, morph.headRz / 0.312);

  // Close-cropped sharp clipper fade (Ref 2 iconic look!)
  if (style === 'buzzed_fade') {
    const fadeTex = createFadeHairTexture(hairColor, skinColor, maxAnisotropy);
    const fadeMat = new THREE.MeshPhysicalMaterial({
      map: fadeTex,
      roughness: 0.78,
      metalness: 0.0,
      sheen: 0.22,
      bumpMap: sharedSkinBumpTex,
      bumpScale: 0.005,
    });
    const fadeCap = new THREE.Mesh(createSkullCapGeometry(morph, 1.022, 0.38, 0.42), fadeMat);
    fadeCap.castShadow = true;
    fadeCap.receiveShadow = true;
    hair.add(fadeCap);
    return hair;
  }

  // Lush Pixar spiral curly afro with ~115 instanced coils + forehead tendrils (Ref 1 iconic look!)
  if (style === 'curly_afro' || style === 'afro') {
    const innerDarkMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(hairColor).multiplyScalar(0.55),
      roughness: 0.88,
      sheen: 0.15,
    });
    const baseCap = new THREE.Mesh(createSkullCapGeometry(morph, 1.055, 0.3, 0.56), innerDarkMat);
    baseCap.castShadow = true;
    hair.add(baseCap);

    // Tight spiral ringlet geometry rendered via InstancedMesh for high richness at tiny draw-call cost!
    const coilCount = style === 'curly_afro' ? 118 : 138;
    const coilGeo = new THREE.TorusKnotGeometry(0.044 * hScale, 0.017 * hScale, 14, 6, 2, 3);
    const coilMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.68,
      metalness: 0.0,
      sheen: 0.38,
      sheenRoughness: 0.55,
      clearcoat: 0.08,
    });
    const coils = new THREE.InstancedMesh(coilGeo, coilMat, coilCount);
    coils.castShadow = true;
    coils.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const baseCol = new THREE.Color(hairColor);
    const tint = new THREE.Color();
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const maxSpread = style === 'curly_afro' ? 0.36 : 0.43;

    for (let i = 0; i < coilCount; i++) {
      const t = i / (coilCount - 1);
      // Cover crown, temples, sides, and back while keeping face open!
      const yNorm = 1 - t * 1.24; // +1 (top) down to -0.24 (nape)
      const rad = Math.sqrt(Math.max(0, 1 - Math.min(1, yNorm * yNorm)));
      let theta = goldenAngle * i;
      // Push curls away from front face lower zone
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      if (yNorm < 0.38 && cosT > 0.4) {
        theta += Math.PI;
      }
      const jitter = (seededUnit(morph.seed, 200 + i) - 0.5) * 0.055;
      const shellR = (style === 'curly_afro' ? 0.325 : 0.375) * hScale + jitter * hScale;
      const x = Math.sin(theta) * rad * shellR * 1.06;
      const y = (yNorm * (maxSpread * 0.88) + 0.14) * hScale + jitter * 0.5 * hScale;
      const z = Math.cos(theta) * rad * shellR * 0.98 - 0.045 * hScale;

      dummy.position.set(x, y, z);
      dummy.rotation.set(
        seededUnit(morph.seed, 300 + i) * Math.PI,
        seededUnit(morph.seed, 400 + i) * Math.PI,
        seededUnit(morph.seed, 500 + i) * Math.PI
      );
      const cs = (style === 'curly_afro' ? 0.86 : 1.0) + seededUnit(morph.seed, 600 + i) * 0.42;
      dummy.scale.set(cs, cs * 0.95, cs * 1.08);
      dummy.updateMatrix();
      coils.setMatrixAt(i, dummy.matrix);

      // Natural warm highlight & deep root shade variation per curl
      const shade = 0.68 + seededUnit(morph.seed, 700 + i) * 0.5;
      tint.copy(baseCol).multiplyScalar(shade);
      coils.setColorAt(i, tint);
      // Silence unused sinT warning
      void sinT;
    }
    coils.instanceMatrix.needsUpdate = true;
    if (coils.instanceColor) coils.instanceColor.needsUpdate = true;
    coils.computeBoundingSphere();
    hair.add(coils);

    // Cute dangling forehead curl tendrils (Ref 1 signature silhouette!)
    if (style === 'curly_afro') {
      for (const [fx, fy, fz, sway] of [
        [-0.08, 0.28, 0.26, -0.02],
        [0.02, 0.3, 0.275, 0.015],
        [0.11, 0.27, 0.255, 0.025],
      ]) {
        const tendril = new THREE.CatmullRomCurve3([
          new THREE.Vector3(fx * hScale, fy * hScale, fz * hScale),
          new THREE.Vector3((fx + sway) * hScale, (fy - 0.065) * hScale, (fz + 0.025) * hScale),
          new THREE.Vector3((fx - sway * 0.6) * hScale, (fy - 0.115) * hScale, (fz + 0.018) * hScale),
        ]);
        const mesh = new THREE.Mesh(new THREE.TubeGeometry(tendril, 10, 0.018 * hScale, 6, false), hairMat);
        mesh.castShadow = true;
        hair.add(mesh);
      }
    }
    return hair;
  }

  // Contoured skull-hugging base cap fitted to THIS character's exact unique skull shape!
  const baseCap = new THREE.Mesh(
    createSkullCapGeometry(morph, 1.045, style === 'flattop' ? 0.28 : 0.26, 0.6),
    hairMat
  );
  baseCap.castShadow = true;
  baseCap.receiveShadow = true;
  hair.add(baseCap);

  if (style === 'flattop') {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * hScale, 0.265 * hScale, 0.2 * hScale, 22), hairMat);
    crown.position.set(0, 0.32 * hScale, -0.02 * hScale);
    crown.scale.set(1.0, 1.0, 1.06);
    crown.castShadow = true;
    hair.add(crown);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.28 * hScale, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), hairMat);
    dome.position.set(0, 0.415 * hScale, -0.02 * hScale);
    dome.scale.set(1.0, 0.18, 1.06);
    hair.add(dome);
  } else if (style === 'braids') {
    const beadGeo = new THREE.SphereGeometry(0.04 * hScale, 8, 8);
    // Natural curved flowing braids fitted to THIS character's skull contour
    const addBraid = (sx: number, sy: number, sz: number, dx: number, dy: number, dz: number, withBead: boolean) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * hScale, sy * hScale, sz * hScale),
        new THREE.Vector3((sx + dx * 0.45) * hScale, (sy + dy * 0.38) * hScale, (sz + dz * 0.4) * hScale),
        new THREE.Vector3((sx + dx * 0.85) * hScale, (sy + dy * 0.72) * hScale, (sz + dz * 0.7) * hScale),
        new THREE.Vector3((sx + dx) * hScale, (sy + dy) * hScale, (sz + dz) * hScale),
      ]);
      const strand = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.032 * hScale, 6, false), hairMat);
      strand.castShadow = true;
      hair.add(strand);
      if (withBead) {
        const bead = new THREE.Mesh(beadGeo, beadMat);
        bead.position.set((sx + dx * 0.92) * hScale, (sy + dy * 0.92) * hScale, (sz + dz * 0.92) * hScale);
        hair.add(bead);
      }
    };
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 4; i++) {
        const z = 0.08 - i * 0.1;
        addBraid(side * 0.25, 0.22 - i * 0.02, z, side * 0.11, -0.62, -0.04 - i * 0.02, i % 2 === 0);
      }
    }
    for (let i = -2; i <= 2; i++) {
      addBraid(i * 0.09, 0.16, -0.27, i * 0.03, -0.58, -0.1, i === 0);
    }
  } else if (style === 'dreads') {
    const addLoc = (sx: number, sy: number, sz: number, dx: number, dy: number, dz: number) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * hScale, sy * hScale, sz * hScale),
        new THREE.Vector3((sx + dx * 0.5) * hScale, (sy + dy * 0.42) * hScale, (sz + dz * 0.5) * hScale),
        new THREE.Vector3((sx + dx) * hScale, (sy + dy) * hScale, (sz + dz) * hScale),
      ]);
      const loc = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.038 * hScale, 7, false), hairMat);
      loc.castShadow = true;
      hair.add(loc);
    };
    const starts: Array<[number, number, number, number, number, number]> = [
      [-0.25, 0.2, 0.12, -0.12, -0.42, -0.02],
      [-0.28, 0.18, -0.02, -0.12, -0.46, -0.06],
      [-0.24, 0.15, -0.18, -0.1, -0.48, -0.1],
      [0.25, 0.2, 0.12, 0.12, -0.42, -0.02],
      [0.28, 0.18, -0.02, 0.12, -0.46, -0.06],
      [0.24, 0.15, -0.18, 0.1, -0.48, -0.1],
      [-0.14, 0.15, -0.27, -0.06, -0.5, -0.12],
      [0.0, 0.14, -0.3, 0.0, -0.52, -0.13],
      [0.14, 0.15, -0.27, 0.06, -0.5, -0.12],
      [-0.12, 0.32, 0.1, -0.08, -0.06, 0.16],
      [0.0, 0.35, 0.08, 0.0, -0.08, 0.17],
      [0.12, 0.32, 0.1, 0.08, -0.06, 0.16],
    ];
    for (const [sx, sy, sz, dx, dy, dz] of starts) {
      addLoc(sx, sy, sz, dx, dy, dz);
    }
  } else if (style === 'twists') {
    const puffGeo = new THREE.SphereGeometry(0.088 * hScale, 10, 8);
    for (let i = -2; i <= 2; i++) {
      for (let j = -1; j <= 1; j++) {
        const p = new THREE.Mesh(puffGeo, hairMat);
        p.position.set(
          i * 0.095 * hScale,
          (0.33 + (1 - Math.abs(i) * 0.16) * 0.04 + (j === 0 ? 0.03 : 0)) * hScale,
          (j * 0.125 - 0.02) * hScale
        );
        p.castShadow = true;
        hair.add(p);
      }
    }
    const twistGeo = new THREE.CapsuleGeometry(0.032 * hScale, 0.28 * hScale, 5, 8);
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 3; i++) {
        const t = new THREE.Mesh(twistGeo, hairMat);
        t.position.set(side * 0.295 * hScale, 0.06 * hScale, (0.02 - i * 0.11) * hScale);
        t.rotation.z = side * 0.16;
        hair.add(t);
      }
    }
  } else {
    // Soft modern natural fade with organic textured crown curls scaled to skull
    const bumpGeo = new THREE.SphereGeometry(0.09 * hScale, 10, 8);
    const bumps = [
      [-0.17, 0.3, 0.13], [-0.05, 0.34, 0.16], [0.08, 0.33, 0.15], [0.19, 0.29, 0.1],
      [-0.17, 0.34, -0.01], [0.0, 0.38, -0.01], [0.17, 0.34, -0.02],
      [-0.14, 0.31, -0.15], [0.04, 0.34, -0.16], [0.16, 0.3, -0.14],
    ];
    for (const [bx, by, bz] of bumps) {
      const b = new THREE.Mesh(bumpGeo, hairMat);
      b.position.set(bx * hScale, by * hScale, bz * hScale);
      b.scale.set(1.05, 0.78, 1.0);
      b.castShadow = true;
      hair.add(b);
    }
  }

  return hair;
}

function buildHatMesh(hat: HatType, accentColor: string): THREE.Group | null {
  if (hat === 'none') return null;
  const g = new THREE.Group();

  if (hat === 'cap') {
    const capMat = new THREE.MeshStandardMaterial({ color: accentColor || '#ef4444', roughness: 0.62 });
    const crown = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.24, 0.68, 2, 0.06), capMat);
    crown.position.set(0, 0.46, -0.01);
    crown.castShadow = true;
    g.add(crown);
    const brim = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.06, 0.42, 2, 0.02), capMat);
    brim.position.set(0, 0.36, 0.34);
    brim.rotation.x = 0.08;
    brim.castShadow = true;
    g.add(brim);
  } else if (hat === 'bucket') {
    const bucketMat = new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.78 });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.28, 16), bucketMat);
    crown.position.set(0, 0.46, 0);
    crown.castShadow = true;
    g.add(crown);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.05, 16), bucketMat);
    brim.position.set(0, 0.34, 0);
    brim.castShadow = true;
    g.add(brim);
  } else if (hat === 'crown') {
    // Classic ornate gold crown with velvet cushion & colored jewels
    const goldMat = new THREE.MeshPhysicalMaterial({ color: '#fbbf24', metalness: 0.92, roughness: 0.16, clearcoat: 0.5 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.33, 0.18, 18), goldMat);
    band.position.set(0, 0.45, 0);
    g.add(band);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.028, 8, 20), goldMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.37, 0);
    g.add(rim);
    const spikeGeo = new THREE.ConeGeometry(0.08, 0.28, 4);
    const tipGeo = new THREE.SphereGeometry(0.032, 8, 6);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(spikeGeo, goldMat);
      spike.position.set(Math.cos(a) * 0.29, 0.65, Math.sin(a) * 0.29);
      g.add(spike);
      const tip = new THREE.Mesh(tipGeo, goldMat);
      tip.position.set(Math.cos(a) * 0.29, 0.8, Math.sin(a) * 0.29);
      g.add(tip);
    }
    const jewelColors = ['#ef4444', '#3b82f6', '#10b981', '#ef4444', '#3b82f6', '#10b981'];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const gem = new THREE.Mesh(
        new THREE.SphereGeometry(0.048, 8, 8),
        new THREE.MeshStandardMaterial({ color: jewelColors[i], roughness: 0.12, emissive: jewelColors[i], emissiveIntensity: 0.35 })
      );
      gem.position.set(Math.cos(a) * 0.35, 0.45, Math.sin(a) * 0.35);
      g.add(gem);
    }
  } else if (hat === 'royal_crown') {
    // Tall imperial arched crown with crimson velvet dome, pearls & cross orb
    const goldMat = new THREE.MeshPhysicalMaterial({ color: '#f59e0b', metalness: 0.94, roughness: 0.15, clearcoat: 0.6 });
    const velvetMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.85 });
    const pearlMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2, metalness: 0.15 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.34, 0.18, 20), goldMat);
    base.position.set(0, 0.44, 0);
    g.add(base);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), velvetMat);
    dome.position.set(0, 0.5, 0);
    g.add(dome);
    for (let i = 0; i < 4; i++) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.032, 8, 20, Math.PI), goldMat);
      arch.rotation.y = (i / 4) * Math.PI;
      arch.position.set(0, 0.52, 0);
      g.add(arch);
    }
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), goldMat);
    orb.position.set(0, 0.9, 0);
    g.add(orb);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.16, 0.035), goldMat);
    crossV.position.set(0, 1.02, 0);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, 0.035), goldMat);
    crossH.position.set(0, 1.04, 0);
    g.add(crossV, crossH);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), pearlMat);
      pearl.position.set(Math.cos(a) * 0.37, 0.53, Math.sin(a) * 0.37);
      g.add(pearl);
    }
  } else if (hat === 'tiara') {
    // Sparkling silver/gold princess or bridal tiara
    const silverMat = new THREE.MeshPhysicalMaterial({ color: '#e2e8f0', metalness: 0.95, roughness: 0.12, clearcoat: 0.7 });
    const crystalMat = new THREE.MeshStandardMaterial({ color: '#e0f2fe', emissive: '#7dd3fc', emissiveIntensity: 0.45, roughness: 0.08 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.022, 8, 20, Math.PI), silverMat);
    band.position.set(0, 0.42, 0.04);
    band.rotation.x = Math.PI * 0.35;
    g.add(band);
    for (const [tx, ty, ts] of [[-0.18, 0.5, 0.09], [-0.09, 0.55, 0.12], [0, 0.62, 0.16], [0.09, 0.55, 0.12], [0.18, 0.5, 0.09]]) {
      const peak = new THREE.Mesh(new THREE.ConeGeometry(0.035, ts, 4), silverMat);
      peak.position.set(tx, ty, 0.25);
      g.add(peak);
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), crystalMat);
      gem.position.set(tx, ty + ts * 0.25, 0.28);
      g.add(gem);
    }
  } else if (hat === 'veil') {
    // Translucent flowing bridal veil + pearl headband
    const tulleMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.52,
      roughness: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const pearlMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2, metalness: 0.15 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.032, 8, 20), pearlMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.42, 0);
    g.add(band);
    // Back veil curtain draping down
    const backVeil = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.58, 1.35, 16, 1, true, Math.PI * 0.55, Math.PI * 0.9), tulleMat);
    backVeil.position.set(0, -0.22, -0.05);
    g.add(backVeil);
    // Small top puff
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), tulleMat);
    puff.position.set(0, 0.4, -0.02);
    g.add(puff);
    // Front floral pearl accents
    for (const fx of [-0.14, 0, 0.14]) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), pearlMat);
      fl.position.set(fx, 0.46, 0.31);
      g.add(fl);
    }
  } else if (hat === 'beret') {
    // Stylish tilted French beret
    const beretMat = new THREE.MeshStandardMaterial({ color: accentColor || '#be123c', roughness: 0.88 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.16, 20), beretMat);
    disc.position.set(0.06, 0.44, -0.02);
    disc.rotation.z = -0.22;
    disc.castShadow = true;
    g.add(disc);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.08, 6), beretMat);
    stem.position.set(0.08, 0.54, -0.02);
    g.add(stem);
  } else if (hat === 'fedora') {
    // Classic sharp-brim fedora
    const hatMat = new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.72 });
    const bandMat = new THREE.MeshStandardMaterial({ color: accentColor || '#fbbf24', roughness: 0.35 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.62, 0.045, 22), hatMat);
    brim.position.set(0, 0.35, 0.02);
    brim.rotation.x = 0.05;
    brim.castShadow = true;
    g.add(brim);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.36, 0.08, 18), bandMat);
    band.position.set(0, 0.41, 0);
    g.add(band);
    const crown = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.28, 0.62, 2, 0.08), hatMat);
    crown.position.set(0, 0.52, -0.01);
    crown.castShadow = true;
    g.add(crown);
  } else if (hat === 'headband') {
    // Fashion ribbon / bow headband
    const bandMat = new THREE.MeshStandardMaterial({ color: accentColor || '#ec4899', roughness: 0.5 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.042, 8, 20), bandMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.4, 0);
    g.add(band);
    for (const bx of [-0.09, 0.09]) {
      const bow = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), bandMat);
      bow.scale.set(1.2, 0.75, 0.65);
      bow.position.set(bx, 0.49, 0.28);
      g.add(bow);
    }
  } else if (hat === 'chef_hat') {
    // Pleated tall white baker's toque (matching the boulanger TikTok reference!)
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#faf8f5', roughness: 0.78 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.34, 0.24, 18), whiteMat);
    band.position.set(0, 0.44, 0);
    band.castShadow = true;
    g.add(band);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), whiteMat);
      puff.position.set(Math.cos(a) * 0.16, 0.66, Math.sin(a) * 0.16);
      puff.castShadow = true;
      g.add(puff);
    }
    const centerPuff = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), whiteMat);
    centerPuff.position.set(0, 0.72, 0);
    centerPuff.castShadow = true;
    g.add(centerPuff);
  } else if (hat === 'bowler') {
    // Classic formal bowler hat with satin band
    const hatMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.55, metalness: 0.08 });
    const ribbonMat = new THREE.MeshStandardMaterial({ color: accentColor || '#dc2626', roughness: 0.38 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.06, 20), hatMat);
    brim.position.set(0, 0.36, 0);
    brim.castShadow = true;
    g.add(brim);
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.09, 18), ribbonMat);
    ribbon.position.set(0, 0.43, 0);
    g.add(ribbon);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.35, 0.34, 18), hatMat);
    crown.position.set(0, 0.56, 0);
    crown.castShadow = true;
    g.add(crown);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.33, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), hatMat);
    dome.position.set(0, 0.72, 0);
    g.add(dome);
  }
  return g;
}

function buildGlassesMesh(glasses: GlassesType): THREE.Group | null {
  if (glasses === 'none') return null;
  const g = new THREE.Group();

  if (glasses === 'sunglasses') {
    const frameMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.18, metalness: 0.65 });
    const lensMat = new THREE.MeshPhysicalMaterial({ color: '#020617', roughness: 0.08, metalness: 0.85, clearcoat: 0.9 });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.04), frameMat);
    bridge.position.set(0, 0.36, 0.32);
    g.add(bridge);
    for (const sx of [-0.14, 0.14]) {
      const lens = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.14, 0.05, 1, 0.02), lensMat);
      lens.position.set(sx, 0.35, 0.32);
      g.add(lens);
      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.38), frameMat);
      temple.position.set(sx * 2.25, 0.36, 0.13);
      g.add(temple);
    }
  } else if (glasses === 'round') {
    const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.25, metalness: 0.85 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#bae6fd', transparent: true, opacity: 0.35, roughness: 0.1 });
    for (const sx of [-0.13, 0.13]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 8, 18), goldMat);
      rim.position.set(sx, 0.35, 0.32);
      g.add(rim);
      const pane = new THREE.Mesh(new THREE.CircleGeometry(0.085, 16), glassMat);
      pane.position.set(sx, 0.35, 0.32);
      g.add(pane);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.02), goldMat);
    bridge.position.set(0, 0.35, 0.32);
    g.add(bridge);
  } else if (glasses === 'aviator') {
    const goldMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.22, metalness: 0.9 });
    const tintMat = new THREE.MeshPhysicalMaterial({ color: '#0f172a', roughness: 0.1, metalness: 0.8, transparent: true, opacity: 0.78 });
    for (const sx of [-0.14, 0.14]) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.075, 0.03, 14), tintMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(sx, 0.34, 0.32);
      g.add(lens);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 6, 16), goldMat);
      rim.position.set(sx, 0.34, 0.33);
      g.add(rim);
      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.36), goldMat);
      temple.position.set(sx * 2.25, 0.37, 0.14);
      g.add(temple);
    }
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.018, 0.02), goldMat);
    topBar.position.set(0, 0.43, 0.33);
    const lowBridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.016, 0.02), goldMat);
    lowBridge.position.set(0, 0.36, 0.33);
    g.add(topBar, lowBridge);
  } else if (glasses === 'cat_eye') {
    const frameMat = new THREE.MeshStandardMaterial({ color: '#be123c', roughness: 0.25, metalness: 0.2 });
    const lensMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.12, metalness: 0.75 });
    for (const sx of [-1, 1]) {
      const frame = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.13, 0.045, 1, 0.02), frameMat);
      frame.position.set(sx * 0.14, 0.36, 0.32);
      frame.rotation.z = sx * 0.18;
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.08, 0.05), lensMat);
      lens.position.set(sx * 0.14, 0.35, 0.32);
      lens.rotation.z = sx * 0.16;
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.04), frameMat);
      wing.position.set(sx * 0.27, 0.41, 0.32);
      g.add(frame, lens, wing);
    }
  } else if (glasses === 'square') {
    const frameMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.3 });
    const lensMat = new THREE.MeshStandardMaterial({ color: '#bae6fd', transparent: true, opacity: 0.28, roughness: 0.08 });
    for (const sx of [-0.14, 0.14]) {
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.036, 0.04), frameMat);
      top.position.set(sx, 0.42, 0.32);
      const bot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.036, 0.04), frameMat);
      bot.position.set(sx, 0.28, 0.32);
      const out = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.16, 0.04), frameMat);
      out.position.set(sx + (sx < 0 ? -0.095 : 0.095), 0.35, 0.32);
      const inn = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.04), frameMat);
      inn.position.set(sx + (sx < 0 ? 0.095 : -0.095), 0.35, 0.32);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.12), lensMat);
      pane.position.set(sx, 0.35, 0.32);
      g.add(top, bot, out, inn, pane);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.04), frameMat);
    bridge.position.set(0, 0.38, 0.32);
    g.add(bridge);
  } else if (glasses === 'pixel') {
    const blkMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.2 });
    const glintMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2 });
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.055, 0.05), blkMat);
    topBar.position.set(0, 0.4, 0.32);
    g.add(topBar);
    for (const sx of [-0.15, 0.15]) {
      const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.05), blkMat);
      l1.position.set(sx, 0.35, 0.32);
      const l2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.05), blkMat);
      l2.position.set(sx, 0.3, 0.32);
      const gl = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.055), glintMat);
      gl.position.set(sx - 0.05, 0.36, 0.32);
      g.add(l1, l2, gl);
    }
  } else if (glasses === 'heart') {
    const pinkMat = new THREE.MeshStandardMaterial({ color: '#ec4899', roughness: 0.28, metalness: 0.15 });
    const lensMat = new THREE.MeshStandardMaterial({ color: '#fda4af', transparent: true, opacity: 0.65, roughness: 0.15 });
    for (const sx of [-0.14, 0.14]) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), pinkMat);
      l.scale.set(1, 1, 0.35);
      l.position.set(sx - 0.045, 0.39, 0.32);
      const r = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), pinkMat);
      r.scale.set(1, 1, 0.35);
      r.position.set(sx + 0.045, 0.39, 0.32);
      const b = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.12, 4), lensMat);
      b.rotation.x = Math.PI;
      b.scale.set(1.1, 1, 0.32);
      b.position.set(sx, 0.31, 0.32);
      g.add(l, r, b);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.025, 0.025), pinkMat);
    bridge.position.set(0, 0.36, 0.32);
    g.add(bridge);
  } else if (glasses === 'visor') {
    const visorMat = new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.55,
      roughness: 0.08,
      metalness: 0.8,
      transparent: true,
      opacity: 0.86,
    });
    const bandMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3 });
    const shield = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.17, 0.09, 2, 0.03), visorMat);
    shield.position.set(0, 0.36, 0.31);
    g.add(shield);
    for (const sx of [-0.33, 0.33]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.36), bandMat);
      arm.position.set(sx, 0.36, 0.14);
      g.add(arm);
    }
  }
  return g;
}

function buildHandProp(prop: PropType): THREE.Group | null {
  // Every accessory is positioned directly in the palm's local gripSocket (0,0,0) = center of gripped palm!
  if (prop === 'phone') {
    const g = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.22, metalness: 0.78 });
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.135, 0.26, 0.022, 2, 0.012), frameMat);
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.118, 0.232, 0.008),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.78, roughness: 0.12 })
    );
    screen.position.z = 0.011;
    // Camera bump on back
    const camBump = new THREE.Mesh(new RoundedBoxGeometry(0.042, 0.048, 0.01, 1, 0.006), frameMat);
    camBump.position.set(0.032, 0.088, -0.013);
    g.add(body, screen, camBump);
    // Seated cleanly in front of curled fingers with thumb along bezel
    g.position.set(-0.016, -0.022, 0.028);
    g.rotation.set(-0.28, -0.18, 0.05);
    return g;
  }
  if (prop === 'mic') {
    const g = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.022, 0.34, 12),
      new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.42, metalness: 0.5 })
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.029, 0.007, 6, 14),
      new THREE.MeshStandardMaterial({ color: '#d4af37', metalness: 0.9, roughness: 0.2 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.13;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.072, 14, 12),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.45, metalness: 0.78 })
    );
    head.position.y = 0.19;
    g.add(handle, ring, head);
    // Shaft runs straight through the wrapped fingers
    g.position.set(-0.018, -0.01, 0.012);
    g.rotation.set(0.85, 0, -0.1);
    return g;
  }
  if (prop === 'bouquet') {
    const g = new THREE.Group();
    const wrapMat = new THREE.MeshStandardMaterial({ color: '#fafaf9', roughness: 0.78 });
    const ribbonMat = new THREE.MeshStandardMaterial({ color: '#f43f5e', roughness: 0.42 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.82 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.34, 12), wrapMat);
    cone.rotation.x = Math.PI;
    cone.position.y = 0.08;
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.014, 8, 14), ribbonMat);
    tie.rotation.x = Math.PI / 2;
    tie.position.y = -0.01;
    const leaves = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.07, 10), leafMat);
    leaves.position.y = 0.22;
    g.add(cone, tie, leaves);
    const roseCols = ['#ffffff', '#fda4af', '#f43f5e', '#fef08a', '#f8fafc', '#fb7185'];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const r = new THREE.Mesh(
        new THREE.SphereGeometry(0.068, 9, 8),
        new THREE.MeshStandardMaterial({ color: roseCols[i], roughness: 0.58 })
      );
      r.position.set(Math.cos(a) * 0.095, 0.28, Math.sin(a) * 0.095);
      g.add(r);
    }
    const center = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 9, 8),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 })
    );
    center.position.y = 0.31;
    g.add(center);
    g.position.set(-0.02, -0.02, 0.018);
    g.rotation.set(0.65, 0, -0.08);
    return g;
  }
  if (prop === 'scepter') {
    const g = new THREE.Group();
    const goldMat = new THREE.MeshPhysicalMaterial({ color: '#fbbf24', metalness: 0.92, roughness: 0.18 });
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 1.02, 10), goldMat);
    rod.position.y = 0.22;
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.096, 14, 12),
      new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#b91c1c', emissiveIntensity: 0.32, roughness: 0.14 })
    );
    orb.position.y = 0.76;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.016, 8, 16), goldMat);
    ring.position.y = 0.76;
    g.add(rod, orb, ring);
    g.position.set(-0.018, -0.015, 0.012);
    g.rotation.set(0.28, 0, -0.05);
    return g;
  }
  if (prop === 'briefcase') {
    const g = new THREE.Group();
    const leatherMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.52, metalness: 0.1 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.88, roughness: 0.22 });
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 8, 14, Math.PI), leatherMat);
    handle.position.y = -0.055;
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.36, 0.13, 2, 0.028), leatherMat);
    body.position.y = -0.255;
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.036, 0.145), goldMat);
    latch.position.y = -0.15;
    g.add(body, handle, latch);
    g.position.set(-0.01, -0.025, 0.005);
    g.rotation.y = Math.PI / 2;
    return g;
  }
  if (prop === 'umbrella') {
    const g = new THREE.Group();
    const shaftMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.38, metalness: 0.55 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.65, side: THREE.DoubleSide });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.38, 8), shaftMat);
    shaft.position.y = 0.45;
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.36, 14, 1, true), canopyMat);
    canopy.position.y = 1.08;
    g.add(shaft, canopy);
    g.position.set(-0.018, -0.01, 0.01);
    return g;
  }
  if (prop === 'flower') {
    const g = new THREE.Group();
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.013, 0.012, 0.48, 8),
      new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.8 })
    );
    stem.position.y = 0.14;
    const bud = new THREE.Mesh(
      new THREE.SphereGeometry(0.082, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.55 })
    );
    bud.position.y = 0.39;
    g.add(stem, bud);
    g.position.set(-0.016, -0.012, 0.015);
    g.rotation.x = 0.42;
    return g;
  }
  return null;
}

/** Realistic 5-finger articulated human hand with 2-phalanx curled grip poses adapted to held props. */
function buildArticulatedHand(
  side: -1 | 1,
  skinMat: THREE.Material,
  handScale: number,
  gripProp: PropType | 'none'
): { group: THREE.Group; gripSocket: THREE.Group } {
  const group = new THREE.Group();
  const s = handScale;

  // Tapered anatomical wrist
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.044 * s, 0.048 * s, 0.068 * s, 12), skinMat);
  wrist.position.y = 0.048 * s;
  group.add(wrist);

  // Sculpted flattened palm wider at the knuckles
  const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.052 * s, 0.048 * s, 6, 12), skinMat);
  palm.scale.set(0.56, 1.0, 1.18);
  palm.position.set(0, -0.012 * s, 0.0);
  palm.castShadow = true;
  group.add(palm);

  // Soft thumb pad (thenar eminence) on inner front side of palm
  const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.036 * s, 10, 8), skinMat);
  thenar.position.set(-side * 0.014 * s, -0.016 * s, 0.044 * s);
  thenar.scale.set(0.75, 1.1, 0.85);
  group.add(thenar);

  // Choose realistic finger curl angles per prop type
  let f1Curl = 0.22; // index proximal
  let f2Curl = 0.34; // index distal
  let thumbCurl = 0.35;
  let thumbSpread = 0.42;
  let curlStep = 0.08;

  if (gripProp === 'mic' || gripProp === 'scepter' || gripProp === 'umbrella' || gripProp === 'flower' || gripProp === 'bouquet') {
    // Tight cylindrical power grip wrapping fully around handle
    f1Curl = 1.25;
    f2Curl = 1.18;
    thumbCurl = 0.92;
    thumbSpread = 0.72;
    curlStep = 0.05;
  } else if (gripProp === 'phone') {
    // Cradle grip: 4 fingers curl behind phone back, thumb rests along bezel
    f1Curl = 0.78;
    f2Curl = 0.72;
    thumbCurl = 0.48;
    thumbSpread = 0.62;
    curlStep = 0.04;
  } else if (gripProp === 'briefcase') {
    // Strong hook grip around leather handle
    f1Curl = 1.38;
    f2Curl = 1.32;
    thumbCurl = 0.98;
    thumbSpread = 0.55;
    curlStep = 0.03;
  }

  // Helper to build a proportional 2-phalanx finger curled inward toward palm (-side X)
  const addFinger = (zPos: number, len1: number, len2: number, radius: number, extraCurl: number) => {
    const base = new THREE.Group();
    base.position.set(-side * 0.004 * s, -0.068 * s, zPos * s);
    // Subtle natural fan splay along Z
    base.rotation.x = -zPos * 1.4;

    const knuckle = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.06 * s, 8, 8), skinMat);
    base.add(knuckle);

    const p1 = new THREE.Group();
    // Negative Z rotation for right side curls fingers inward toward -X palm (positive for left side)
    p1.rotation.z = -side * (f1Curl + extraCurl);
    const seg1 = new THREE.Mesh(new THREE.CapsuleGeometry(radius * s, len1 * s, 4, 8), skinMat);
    seg1.position.y = -(len1 * 0.5 + radius * 0.35) * s;
    seg1.castShadow = true;
    p1.add(seg1);

    const p2 = new THREE.Group();
    p2.position.y = -(len1 + radius * 0.6) * s;
    p2.rotation.z = -side * (f2Curl + extraCurl * 0.65);

    const joint = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.92 * s, 8, 8), skinMat);
    p2.add(joint);

    const seg2 = new THREE.Mesh(new THREE.CapsuleGeometry(radius * 0.84 * s, len2 * s, 4, 8), skinMat);
    seg2.position.y = -(len2 * 0.5 + radius * 0.25) * s;
    seg2.castShadow = true;
    p2.add(seg2);

    p1.add(p2);
    base.add(p1);
    group.add(base);
  };

  // Index, Middle (longest), Ring, Pinky (slimmest & shortest)
  addFinger(0.042, 0.048, 0.042, 0.0145, 0);
  addFinger(0.014, 0.056, 0.048, 0.015, curlStep);
  addFinger(-0.014, 0.05, 0.043, 0.014, curlStep * 1.8);
  addFinger(-0.041, 0.038, 0.034, 0.012, curlStep * 2.6);

  // Opposable 2-segment Thumb curving across front/side of held object
  const thumbBase = new THREE.Group();
  thumbBase.position.set(-side * 0.024 * s, -0.022 * s, 0.056 * s);
  thumbBase.rotation.set(thumbSpread, -side * 0.35, -side * thumbCurl * 0.72);
  const tSeg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0175 * s, 0.038 * s, 4, 8), skinMat);
  tSeg1.position.y = -0.022 * s;
  thumbBase.add(tSeg1);
  const tDistal = new THREE.Group();
  tDistal.position.y = -0.048 * s;
  tDistal.rotation.z = -side * thumbCurl * 0.8;
  const tSeg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.015 * s, 0.03 * s, 4, 8), skinMat);
  tSeg2.position.y = -0.018 * s;
  tDistal.add(tSeg2);
  thumbBase.add(tDistal);
  group.add(thumbBase);

  // Exact grip center tucked snugly inside the curled fingers
  const gripSocket = new THREE.Group();
  gripSocket.position.set(-side * 0.04 * s, -0.068 * s, 0.008 * s);
  group.add(gripSocket);

  return { group, gripSocket };
}

export function createCharacterRig(config: CharacterConfig, maxAnisotropy: number, index: number): CharacterRig {
  if (config.engineMode !== 'classic') {
    return createMoonmotorCharacterRig(config, index);
  }
  const morph = deriveCharacterMorph(config);
  const root = new THREE.Group();
  root.position.set(config.x, 0, config.z);
  root.rotation.y = config.rotationY;
  root.scale.setScalar(config.scale);
  root.userData.characterId = config.id;

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: config.skinColor,
    roughness: 0.54,
    metalness: 0.0,
    sheen: 0.28,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color('#ffd6c4'),
    bumpMap: sharedSkinBumpTex,
    bumpScale: 0.0038,
  });
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: config.hairColor,
    roughness: 0.62,
    metalness: 0.0,
    sheen: 0.35,
    sheenRoughness: 0.55,
    clearcoat: 0.12,
    clearcoatRoughness: 0.58,
  });
  const beadMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.22, metalness: 0.78 });

  const shirtTex = createShirtTexture(
    config.shirtPattern,
    config.shirtColor,
    config.shirtAccentColor,
    maxAnisotropy,
    config.customShirtDataUrl
  );
  const shirtMat = new THREE.MeshPhysicalMaterial({
    map: shirtTex,
    bumpMap: sharedFabricBumpTex,
    bumpScale: 0.008,
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.26,
    sheenRoughness: 0.78,
  });
  const solidGarmentMat = new THREE.MeshPhysicalMaterial({
    color: config.shirtColor,
    bumpMap: sharedFabricBumpTex,
    bumpScale: 0.009,
    roughness: 0.84,
    metalness: 0.02,
    sheen: 0.28,
    sheenRoughness: 0.74,
    side: THREE.DoubleSide,
  });
  const crispShirtMat = new THREE.MeshPhysicalMaterial({
    color: '#f8fafc',
    bumpMap: sharedFabricBumpTex,
    bumpScale: 0.005,
    roughness: 0.8,
    sheen: 0.18,
  });
  const bottomStyle = config.bottomStyle ?? 'pants';

  const isLongSleeve =
    config.shirtPattern === 'suit' ||
    config.shirtPattern === 'tuxedo' ||
    config.shirtPattern === 'blazer' ||
    config.shirtPattern === 'jacket' ||
    config.shirtPattern === 'coat' ||
    config.shirtPattern === 'hoodie' ||
    config.shirtPattern === 'vest' ||
    config.shirtPattern === 'chef' ||
    config.shirtPattern === 'mayor' ||
    config.shirtPattern === 'royal' ||
    config.shirtPattern === 'traditional' ||
    config.shirtPattern === 'uniform';
  const isPushedUpSleeve = config.shirtPattern === 'sweatshirt';
  const isSleeveless =
    config.shirtPattern === 'tank' ||
    config.shirtPattern === 'dress' ||
    config.shirtPattern === 'wedding_dress';

  const fleeceMat = new THREE.MeshPhysicalMaterial({
    color: config.shirtColor,
    bumpMap: sharedRibbedBumpTex,
    bumpScale: 0.0085,
    roughness: 0.92,
    metalness: 0.0,
    sheen: 0.4,
    sheenRoughness: 0.85,
    side: THREE.DoubleSide,
  });

  const sleeveMat =
    config.shirtPattern === 'vest'
      ? crispShirtMat
      : config.shirtPattern === 'chef'
      ? new THREE.MeshPhysicalMaterial({ color: '#faf8f5', bumpMap: sharedFabricBumpTex, bumpScale: 0.007, roughness: 0.82, sheen: 0.18 })
      : isPushedUpSleeve
      ? fleeceMat
      : isSleeveless
      ? skinMat
      : isLongSleeve
      ? solidGarmentMat
      : shirtMat;

  const isDenimBottom = bottomStyle === 'denim_shorts';
  const pantsMat = isDenimBottom
    ? new THREE.MeshPhysicalMaterial({
        map: createDenimTexture(config.pantsColor || '#5a7ea4', maxAnisotropy),
        bumpMap: sharedFabricBumpTex,
        bumpScale: 0.011,
        roughness: 0.86,
        metalness: 0.0,
        sheen: 0.25,
      })
    : new THREE.MeshPhysicalMaterial({
        color: config.pantsColor,
        bumpMap: sharedFabricBumpTex,
        bumpScale: 0.009,
        roughness: 0.9,
        metalness: 0.0,
        sheen: 0.22,
        sheenRoughness: 0.84,
      });
  const shoeMat = new THREE.MeshStandardMaterial({ color: config.shoeColor, roughness: 0.42, metalness: 0.04 });

  // Soft ground contact shadow
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.42, 1.18),
    new THREE.MeshBasicMaterial({ map: sharedContactShadowTex, transparent: true, depthWrite: false, opacity: 0.58 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.022;
  root.add(shadowPlane);

  // Selection ring
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.74, 32),
    new THREE.MeshBasicMaterial({ color: '#fbbf24', side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthWrite: false })
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.036;
  selectionRing.visible = false;
  root.add(selectionRing);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const whiteTrimMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.42, metalness: 0.02 });
  const soleRubberMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.82 });

  const legYTop = 0.98 * morph.legLengthMult;
  const torsoShiftY = legYTop - 0.98;
  const upperBodyGroup = new THREE.Group();
  upperBodyGroup.position.y = torsoShiftY;
  bodyPivot.add(upperBodyGroup);

  const makeLeg = (xOffset: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, legYTop, 0);
    const ls = morph.legScale;
    const ll = morph.legLengthMult;

    const isShortExposed = bottomStyle === 'shorts' || bottomStyle === 'denim_shorts';
    const thighMat = bottomStyle === 'skirt' ? skinMat : pantsMat;
    const calfMat = isShortExposed || bottomStyle === 'skirt' ? skinMat : pantsMat;

    const thighGeo = new THREE.CylinderGeometry(0.145 * ls, 0.112 * ls, 0.46 * ll, 18);
    const thigh = new THREE.Mesh(thighGeo, thighMat);
    thigh.position.y = -0.22 * ll;
    thigh.scale.set(1.0, 1.0, 1.08);
    thigh.castShadow = bottomStyle !== 'dress' && bottomStyle !== 'wedding_dress';
    thigh.receiveShadow = true;
    legPivot.add(thigh);

    const hipCap = new THREE.Mesh(new THREE.SphereGeometry(0.145 * ls, 14, 12), thighMat);
    hipCap.position.y = -0.02 * ll;
    hipCap.scale.set(1.0, 0.9, 1.08);
    legPivot.add(hipCap);

    // Sculpted knee & athletic calf contour (LatheGeometry so legs look genuinely sculpted!)
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.108 * ls, 14, 10), isShortExposed ? skinMat : thighMat);
    knee.position.set(0, -0.44 * ll, 0.015);
    knee.scale.set(0.95, 0.92, 1.04);
    legPivot.add(knee);

    const calfProfile = [
      new THREE.Vector2(0.068 * ls, -0.42 * ll),
      new THREE.Vector2(0.088 * ls, -0.26 * ll),
      new THREE.Vector2(0.118 * ls, -0.1 * ll),
      new THREE.Vector2(0.102 * ls, 0.0),
    ];
    const calf = new THREE.Mesh(new THREE.LatheGeometry(calfProfile, 18), calfMat);
    calf.position.set(0, -0.42 * ll, -0.008);
    calf.scale.set(0.96, 1.0, 1.08);
    calf.castShadow = bottomStyle !== 'dress' && bottomStyle !== 'wedding_dress';
    calf.receiveShadow = true;
    legPivot.add(calf);

    if (bottomStyle === 'denim_shorts') {
      // Rolled pale-indigo contrast denim cuff above knee (Ref 1 signature detail!)
      const cuffMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(config.pantsColor || '#5a7ea4').lerp(new THREE.Color('#dce3ea'), 0.42),
        bumpMap: sharedFabricBumpTex,
        bumpScale: 0.01,
        roughness: 0.88,
      });
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.129 * ls, 0.126 * ls, 0.068, 20), cuffMat);
      cuff.position.set(0, -0.365 * ll, 0.004);
      cuff.scale.set(1.02, 1.0, 1.08);
      cuff.castShadow = true;
      legPivot.add(cuff);
      const cuffLip = new THREE.Mesh(new THREE.TorusGeometry(0.128 * ls, 0.014, 8, 20), cuffMat);
      cuffLip.rotation.x = Math.PI / 2;
      cuffLip.scale.set(1.02, 1.08, 1.0);
      cuffLip.position.set(0, -0.335 * ll, 0.004);
      legPivot.add(cuffLip);
    } else if (bottomStyle === 'shorts') {
      const shortHem = new THREE.Mesh(new THREE.TorusGeometry(0.122 * ls, 0.02, 8, 16), pantsMat);
      shortHem.rotation.x = Math.PI / 2;
      shortHem.position.y = -0.35 * ll;
      legPivot.add(shortHem);
    } else if (bottomStyle === 'suit_pants') {
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.094 * ls, 0.092 * ls, 0.068, 16), pantsMat);
      cuff.position.set(0, -0.78 * ll, -0.005);
      legPivot.add(cuff);
    }

    // Ankle collar / sock peeking from low-top court sneaker
    const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.072 * ls, 0.08 * ls, 0.082, 16), isShortExposed ? whiteTrimMat : whiteTrimMat);
    ankle.position.set(0, -0.82 * ll, 0.0);
    legPivot.add(ankle);

    // Upgraded Pixar court sneakers (always grounded flush at world y = 0!)
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.9 * ll, 0.058);
    const shScale = 0.94 + morph.legScale * 0.1;

    const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.108 * shScale, 0.24 * shScale, 8, 16), whiteTrimMat);
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1.05, 1.0, 0.48);
    sole.position.set(0, -0.024, 0.0);
    sole.castShadow = true;
    shoeGroup.add(sole);

    const outsole = new THREE.Mesh(new THREE.CapsuleGeometry(0.104 * shScale, 0.23 * shScale, 6, 14), soleRubberMat);
    outsole.rotation.x = Math.PI / 2;
    outsole.scale.set(1.03, 1.0, 0.18);
    outsole.position.set(0, -0.062, 0.0);
    shoeGroup.add(outsole);

    const upper = new THREE.Mesh(new THREE.SphereGeometry(0.118 * shScale, 16, 12), shoeMat);
    upper.scale.set(0.96, 0.74, 1.58);
    upper.position.set(0, 0.02, 0.01);
    upper.castShadow = true;
    shoeGroup.add(upper);

    // Tongue & collar cushion
    const tongue = new THREE.Mesh(new RoundedBoxGeometry(0.11 * shScale, 0.08 * shScale, 0.04, 2, 0.014), shoeMat);
    tongue.position.set(0, 0.088, 0.01);
    tongue.rotation.x = -0.35;
    shoeGroup.add(tongue);

    const heel = new THREE.Mesh(new THREE.SphereGeometry(0.098 * shScale, 14, 10), shoeMat);
    heel.scale.set(0.95, 0.78, 0.75);
    heel.position.set(0, 0.028, -0.098 * shScale);
    shoeGroup.add(heel);

    // Clean recessed toe box seam + 3 criss-cross laces
    const laceMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.75 });
    for (let li = 0; li < 3; li++) {
      const lace = new THREE.Mesh(new THREE.BoxGeometry(0.102 * shScale, 0.014, 0.018), laceMat);
      lace.position.set(0, 0.075 - li * 0.014, 0.025 + li * 0.042);
      lace.rotation.x = 0.24;
      shoeGroup.add(lace);
    }

    legPivot.add(shoeGroup);
    return legPivot;
  };

  const leftLegPivot = makeLeg(-morph.legOffsetX);
  const rightLegPivot = makeLeg(morph.legOffsetX);
  bodyPivot.add(leftLegPivot, rightLegPivot);

  // Pelvis / hip smoothing bridge fitted to character's unique hip width
  if (bottomStyle !== 'dress' && bottomStyle !== 'wedding_dress') {
    const pelvis = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), pantsMat);
    pelvis.scale.set(morph.hipRx * 1.03, 0.175, morph.hipRz * 1.02);
    pelvis.position.set(0, 0.985 + torsoShiftY, 0);
    pelvis.castShadow = true;
    bodyPivot.add(pelvis);
  }

  // Body-fitted 3D skirts & dresses anchored directly to morph.waistRx / morph.hipRx
  if (bottomStyle === 'skirt') {
    const skirtProfile = [
      new THREE.Vector2(morph.waistRx * 1.08, 0.52),
      new THREE.Vector2(morph.hipRx * 1.18, 0.36),
      new THREE.Vector2(morph.hipRx * 1.48, 0.14),
      new THREE.Vector2(morph.hipRx * 1.72, 0.0),
    ];
    const skirt = new THREE.Mesh(new THREE.LatheGeometry(skirtProfile, 26), pantsMat);
    skirt.scale.set(1.0, 1.0, 0.88);
    skirt.position.set(0, 0.54, 0);
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    bodyPivot.add(skirt);
  } else if (bottomStyle === 'dress') {
    const dressColor = config.shirtPattern === 'dress' ? config.shirtColor : config.pantsColor;
    const dressMat = new THREE.MeshPhysicalMaterial({
      color: dressColor,
      bumpMap: sharedFabricBumpTex,
      bumpScale: 0.006,
      roughness: 0.74,
      sheen: 0.35,
    });
    const dressProfile = [
      new THREE.Vector2(morph.waistRx * 1.06, 1.02),
      new THREE.Vector2(morph.hipRx * 1.24, 0.74),
      new THREE.Vector2(morph.hipRx * 1.85, 0.42),
      new THREE.Vector2(morph.hipRx * 2.38, 0.12),
      new THREE.Vector2(morph.hipRx * 2.58, 0.0),
    ];
    const skirt = new THREE.Mesh(new THREE.LatheGeometry(dressProfile, 28), dressMat);
    skirt.scale.set(1.0, 1.0, 0.9);
    skirt.position.set(0, 0.06, 0);
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    bodyPivot.add(skirt);
    const waistRibbon = new THREE.Mesh(
      new THREE.TorusGeometry(morph.waistRx * 1.04, 0.028, 8, 28),
      new THREE.MeshStandardMaterial({ color: config.shirtAccentColor || '#fbbf24', roughness: 0.38 })
    );
    waistRibbon.rotation.x = Math.PI / 2;
    waistRibbon.scale.set(1.02, morph.waistRz / morph.waistRx + 0.08, 1.0);
    waistRibbon.position.set(0, 1.15, 0);
    bodyPivot.add(waistRibbon);
  } else if (bottomStyle === 'wedding_dress') {
    const gownColor = config.shirtPattern === 'wedding_dress' ? config.shirtColor : config.pantsColor;
    const gownMat = new THREE.MeshPhysicalMaterial({
      color: gownColor || '#fffdf7',
      bumpMap: sharedFabricBumpTex,
      bumpScale: 0.004,
      roughness: 0.68,
      sheen: 0.4,
    });
    const tulleMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88, transparent: true, opacity: 0.56 });
    const sashMat = new THREE.MeshStandardMaterial({ color: config.shirtAccentColor || '#e2e8f0', roughness: 0.36 });
    const innerProfile = [
      new THREE.Vector2(morph.waistRx * 1.08, 1.02),
      new THREE.Vector2(morph.hipRx * 1.48, 0.72),
      new THREE.Vector2(morph.hipRx * 2.4, 0.34),
      new THREE.Vector2(morph.hipRx * 3.05, 0.0),
    ];
    const innerBell = new THREE.Mesh(new THREE.LatheGeometry(innerProfile, 28), gownMat);
    innerBell.position.set(0, 0.04, 0);
    innerBell.castShadow = true;
    innerBell.receiveShadow = true;
    bodyPivot.add(innerBell);
    const outerProfile = [
      new THREE.Vector2(morph.waistRx * 1.18, 0.98),
      new THREE.Vector2(morph.hipRx * 1.72, 0.64),
      new THREE.Vector2(morph.hipRx * 2.8, 0.28),
      new THREE.Vector2(morph.hipRx * 3.45, 0.0),
    ];
    const outerTulle = new THREE.Mesh(new THREE.LatheGeometry(outerProfile, 28), tulleMat);
    outerTulle.position.set(0, 0.04, 0);
    bodyPivot.add(outerTulle);
    const waistBand = new THREE.Mesh(new THREE.TorusGeometry(morph.waistRx * 1.08, 0.036, 8, 26), sashMat);
    waistBand.rotation.x = Math.PI / 2;
    waistBand.scale.set(1.02, morph.waistRz / morph.waistRx + 0.06, 1.0);
    waistBand.position.set(0, 1.14, 0);
    bodyPivot.add(waistBand);
    const train = new THREE.Mesh(new RoundedBoxGeometry(1.04, 0.07, 0.72, 2, 0.03), gownMat);
    train.position.set(0, 0.04, -0.78);
    train.receiveShadow = true;
    bodyPivot.add(train);
  }

  // ===== UNIQUE BODY-FITTED TORSO & PRO-TAILORED 3D GARMENT SYSTEM =====
  const isOpenJacket =
    config.shirtPattern === 'suit' ||
    config.shirtPattern === 'tuxedo' ||
    config.shirtPattern === 'blazer' ||
    config.shirtPattern === 'jacket' ||
    config.shirtPattern === 'vest';

  // Inner anatomical torso / shirt layer fitted strictly to THIS character's body contour
  const baseTorsoMat = isOpenJacket
    ? crispShirtMat
    : isSleeveless
    ? skinMat
    : config.shirtPattern === 'sweatshirt'
    ? fleeceMat
    : config.shirtPattern === 'solid' ||
      config.shirtPattern === 'plaid' ||
      config.shirtPattern === 'stripes' ||
      config.shirtPattern === 'wax' ||
      config.shirtPattern === 'sport' ||
      config.shirtPattern === 'custom'
    ? shirtMat
    : solidGarmentMat;

  const baseTorso = new THREE.Mesh(
    createFittedTorsoGeometry(morph, 0, 1, config.shirtPattern === 'sweatshirt' ? 0.036 : 0.0, config.shirtPattern === 'sweatshirt' ? 0.026 : 0.012, 0, 32, 18),
    baseTorsoMat
  );
  baseTorso.castShadow = true;
  baseTorso.receiveShadow = true;
  upperBodyGroup.add(baseTorso);

  // Smooth rounded shoulder bridge matching THIS character's exact shoulder width
  const shoulderBridge = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.118 * morph.armScale + (config.shirtPattern === 'sweatshirt' ? 0.024 : 0), morph.shoulderHalf * 1.48, 6, 14),
    isSleeveless ? skinMat : isOpenJacket ? solidGarmentMat : sleeveMat
  );
  shoulderBridge.rotation.z = Math.PI / 2;
  shoulderBridge.scale.set(0.95, 1.0, 1.15);
  shoulderBridge.position.set(0, 1.665, 0);
  shoulderBridge.castShadow = true;
  upperBodyGroup.add(shoulderBridge);

  // Subtle sculpted collarbone/clavicle definition when sleeveless or wearing tank!
  if (isSleeveless) {
    for (const side of [-1, 1]) {
      const clavCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.025, 1.765, morph.chestRz * 0.62),
        new THREE.Vector3(side * (morph.shoulderHalf * 0.56), 1.745, morph.chestRz * 0.52),
      ]);
      const clav = new THREE.Mesh(new THREE.TubeGeometry(clavCurve, 8, 0.014, 6, false), skinMat);
      upperBodyGroup.add(clav);
    }
  }

  // Fitted hem rim so shirts never look painted onto skin
  const addFittedHem = (tVal: number, radOff: number, thickness: number, mat: THREE.Material) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      pts.push(evalTorsoPoint(morph, tVal, (i / 24) * Math.PI * 2, radOff));
    }
    const curve = new THREE.CatmullRomCurve3(pts, true);
    const rim = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, thickness, 6, true), mat);
    rim.castShadow = true;
    upperBodyGroup.add(rim);
  };

  // Tailored outer garment shell & rich 3D sartorial details per ShirtPattern
  const accentMat = new THREE.MeshStandardMaterial({
    color: config.shirtAccentColor || '#fbbf24',
    roughness: 0.42,
    metalness: 0.12,
  });
  const buttonMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.3, metalness: 0.3 });
  const goldBtnMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.22, metalness: 0.88 });

  if (config.shirtPattern === 'suit' || config.shirtPattern === 'tuxedo' || config.shirtPattern === 'blazer') {
    // Crisp tailored jacket shell hugging waist/chest with open V-front over inner white shirt
    const jacketShell = new THREE.Mesh(
      createFittedTorsoGeometry(morph, 0.0, 0.94, 0.018, 0.036, 0.24, 30, 16),
      solidGarmentMat
    );
    jacketShell.castShadow = true;
    jacketShell.receiveShadow = true;
    bodyPivot.add(jacketShell);

    // Sculpted V-notch lapels curving organically along chest contour
    const lapelMat =
      config.shirtPattern === 'tuxedo'
        ? new THREE.MeshPhysicalMaterial({ color: '#111827', roughness: 0.26, metalness: 0.15, sheen: 0.5 })
        : solidGarmentMat;
    for (const side of [-1, 1]) {
      const lapelPts = [
        evalTorsoPoint(morph, 0.92, side * 0.38, 0.026),
        evalTorsoPoint(morph, 0.68, side * 0.29, 0.034),
        evalTorsoPoint(morph, 0.38, side * 0.18, 0.032),
      ];
      const lapelCurve = new THREE.CatmullRomCurve3(lapelPts);
      const lapel = new THREE.Mesh(new THREE.TubeGeometry(lapelCurve, 12, 0.03, 7, false), lapelMat);
      lapel.scale.set(1.15, 1.0, 0.65);
      lapel.castShadow = true;
      bodyPivot.add(lapel);
    }

    // Silk necktie (or satin bow tie for tuxedo)
    const tieCol = config.shirtPattern === 'tuxedo' ? '#111827' : config.shirtAccentColor || '#dc2626';
    const tieMat = new THREE.MeshPhysicalMaterial({ color: tieCol, roughness: 0.3, sheen: 0.55 });
    const collarPos = evalTorsoPoint(morph, 0.9, 0, 0.022);
    if (config.shirtPattern === 'tuxedo') {
      for (const sx of [-0.044, 0.044]) {
        const wing = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), tieMat);
        wing.scale.set(1.25, 0.72, 0.52);
        wing.position.set(sx, collarPos.y - 0.01, collarPos.z + 0.012);
        bodyPivot.add(wing);
      }
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), tieMat);
      knot.position.set(0, collarPos.y - 0.01, collarPos.z + 0.018);
      bodyPivot.add(knot);
    } else {
      const tiePts = [
        evalTorsoPoint(morph, 0.9, 0, 0.02),
        evalTorsoPoint(morph, 0.66, 0, 0.028),
        evalTorsoPoint(morph, 0.32, 0, 0.024),
      ];
      const tie = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tiePts), 10, 0.024, 6, false), tieMat);
      tie.scale.set(1.25, 1.0, 0.45);
      bodyPivot.add(tie);
    }

    // Breast pocket square + tailored buttons
    const pocketPos = evalTorsoPoint(morph, 0.68, 0.58, 0.028);
    const pocketSq = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.032, 0.018), whiteTrimMat);
    pocketSq.position.copy(pocketPos);
    pocketSq.rotation.y = 0.55;
    bodyPivot.add(pocketSq);

    for (const bt of [0.34, 0.2]) {
      const bp = evalTorsoPoint(morph, bt, 0.0, 0.026);
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.012, 10), buttonMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.copy(bp);
      bodyPivot.add(btn);
    }
    addFittedHem(0.02, 0.036, 0.018, solidGarmentMat);
  } else if (config.shirtPattern === 'hoodie') {
    const hoodieShell = new THREE.Mesh(
      createFittedTorsoGeometry(morph, 0.02, 0.94, 0.022, 0.024, 0, 30, 16),
      solidGarmentMat
    );
    hoodieShell.castShadow = true;
    bodyPivot.add(hoodieShell);
    addFittedHem(0.02, 0.026, 0.026, solidGarmentMat);
    // Draped 3D hood resting around back of shoulders & neck
    const hood = new THREE.Mesh(
      new THREE.TorusGeometry(morph.neckRadius + 0.085, 0.056, 10, 22, Math.PI * 1.45),
      solidGarmentMat
    );
    hood.rotation.x = Math.PI / 2 + 0.22;
    hood.rotation.z = -Math.PI * 0.22;
    hood.position.set(0, 1.77, -0.05);
    hood.castShadow = true;
    bodyPivot.add(hood);
    // Kangaroo pocket & drawstrings
    const pocketPos = evalTorsoPoint(morph, 0.24, 0, 0.03);
    const kPocket = new THREE.Mesh(new RoundedBoxGeometry(morph.waistRx * 1.32, 0.19, 0.038, 2, 0.016), solidGarmentMat);
    kPocket.position.copy(pocketPos);
    bodyPivot.add(kPocket);
    for (const side of [-1, 1]) {
      const ds = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6), whiteTrimMat);
      const topP = evalTorsoPoint(morph, 0.88, side * 0.18, 0.028);
      ds.position.set(topP.x, topP.y - 0.08, topP.z + 0.012);
      bodyPivot.add(ds);
    }
  } else if (config.shirtPattern === 'jacket') {
    const jShell = new THREE.Mesh(
      createFittedTorsoGeometry(morph, 0.02, 0.94, 0.02, 0.025, 0.08, 30, 16),
      solidGarmentMat
    );
    jShell.castShadow = true;
    bodyPivot.add(jShell);
    addFittedHem(0.02, 0.026, 0.022, accentMat);
    // Central metallic zipper track
    const zipMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.9, roughness: 0.22 });
    const zipPts = [
      evalTorsoPoint(morph, 0.92, 0, 0.026),
      evalTorsoPoint(morph, 0.5, 0, 0.028),
      evalTorsoPoint(morph, 0.04, 0, 0.026),
    ];
    const zip = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(zipPts), 10, 0.011, 6, false), zipMat);
    bodyPivot.add(zip);
    addFittedHem(0.95, 0.018, 0.034, solidGarmentMat);
  } else if (config.shirtPattern === 'vest') {
    const vShell = new THREE.Mesh(
      createFittedTorsoGeometry(morph, 0.04, 0.84, 0.015, 0.012, 0.28, 28, 14),
      solidGarmentMat
    );
    vShell.castShadow = true;
    bodyPivot.add(vShell);
    for (const bt of [0.46, 0.3, 0.14]) {
      const bp = evalTorsoPoint(morph, bt, 0, 0.022);
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.012, 10), goldBtnMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.copy(bp);
      bodyPivot.add(btn);
    }
  } else if (config.shirtPattern === 'coat') {
    const coatProfile = [
      new THREE.Vector2(morph.hipRx * 1.18, 0.0),
      new THREE.Vector2(morph.hipRx * 1.12, 0.2),
      new THREE.Vector2(morph.hipRx * 1.04, 0.42),
    ];
    const coatHem = new THREE.Mesh(new THREE.LatheGeometry(coatProfile, 26), solidGarmentMat);
    coatHem.scale.set(1.0, 1.0, morph.hipRz / morph.hipRx + 0.06);
    coatHem.position.set(0, 0.64, 0);
    coatHem.castShadow = true;
    bodyPivot.add(coatHem);
    for (const side of [-1, 1]) {
      for (const bt of [0.58, 0.38, 0.18]) {
        const bp = evalTorsoPoint(morph, bt, side * 0.22, 0.024);
        const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 10), buttonMat);
        btn.rotation.x = Math.PI / 2;
        btn.position.copy(bp);
        bodyPivot.add(btn);
      }
    }
    addFittedHem(0.95, 0.024, 0.042, solidGarmentMat);
  } else if (config.shirtPattern === 'royal') {
    const ermineMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.9 });
    const collarBar = new THREE.Mesh(new THREE.TorusGeometry(morph.chestRx * 0.92, 0.072, 10, 24), ermineMat);
    collarBar.rotation.x = Math.PI / 2;
    collarBar.scale.set(1.12, 0.84, 1.0);
    collarBar.position.set(0, 1.78, 0);
    collarBar.castShadow = true;
    bodyPivot.add(collarBar);
    const spotMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.9 });
    for (const sx of [-0.24, -0.12, 0, 0.12, 0.24]) {
      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), spotMat);
      spot.position.set(sx, 1.78, morph.chestRz * 1.15);
      bodyPivot.add(spot);
    }
    const capeMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.74, side: THREE.DoubleSide });
    const cape = new THREE.Mesh(new THREE.CylinderGeometry(morph.shoulderHalf * 0.96, morph.hipRx * 1.95, 1.4, 18, 1, true, Math.PI * 0.62, Math.PI * 0.76), capeMat);
    cape.position.set(0, 1.08, -0.04);
    cape.castShadow = true;
    bodyPivot.add(cape);
  } else if (config.shirtPattern === 'mayor') {
    const sashPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const u = i / 14;
      const tVal = THREE.MathUtils.lerp(0.92, 0.06, u);
      const ang = THREE.MathUtils.lerp(-0.9, 1.05, u);
      sashPts.push(evalTorsoPoint(morph, tVal, ang, 0.026));
    }
    const sashCurve = new THREE.CatmullRomCurve3(sashPts);
    for (const [dy, col] of [[0.036, '#1d4ed8'], [0, '#f8fafc'], [-0.036, '#dc2626']] as const) {
      const stripe = new THREE.Mesh(
        new THREE.TubeGeometry(sashCurve, 18, 0.022, 6, false),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.48 })
      );
      stripe.position.y = dy;
      bodyPivot.add(stripe);
    }
    const tasselPos = evalTorsoPoint(morph, 0.05, 1.05, 0.036);
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.14, 8), goldBtnMat);
    tassel.position.copy(tasselPos);
    bodyPivot.add(tassel);
    addFittedHem(0.02, 0.024, 0.02, solidGarmentMat);
  } else if (config.shirtPattern === 'dress' || config.shirtPattern === 'wedding_dress') {
    // Fitted tailored bodice wrapping tightly around waist & bust leaving graceful skin shoulders/neck exposed
    const bodiceMat =
      config.shirtPattern === 'wedding_dress'
        ? new THREE.MeshPhysicalMaterial({ color: config.shirtColor || '#fffdf7', bumpMap: sharedFabricBumpTex, bumpScale: 0.004, roughness: 0.68, sheen: 0.42, side: THREE.DoubleSide })
        : new THREE.MeshPhysicalMaterial({ color: config.shirtColor, bumpMap: sharedFabricBumpTex, bumpScale: 0.006, roughness: 0.74, sheen: 0.35, side: THREE.DoubleSide });
    const bodice = new THREE.Mesh(
      createFittedTorsoGeometry(morph, 0.02, 0.72, 0.014, 0.01, 0, 30, 14),
      bodiceMat
    );
    bodice.castShadow = true;
    bodyPivot.add(bodice);
    addFittedHem(0.72, 0.018, 0.016, bodiceMat);
  } else if (config.shirtPattern === 'tank') {
    const tankRibMat = new THREE.MeshPhysicalMaterial({
      color: config.shirtColor,
      bumpMap: sharedRibbedBumpTex,
      bumpScale: 0.01,
      roughness: 0.88,
      sheen: 0.25,
      side: THREE.DoubleSide,
    });
    const tankShell = new THREE.Mesh(
      createFittedTorsoGeometry(morph, 0.02, 0.72, 0.012, 0.006, 0, 28, 14),
      tankRibMat
    );
    tankShell.castShadow = true;
    upperBodyGroup.add(tankShell);
    addFittedHem(0.03, 0.014, 0.015, tankRibMat);
    for (const side of [-1, 1]) {
      const strapCurve = new THREE.CatmullRomCurve3([
        evalTorsoPoint(morph, 0.7, side * 0.52, 0.015),
        evalTorsoPoint(morph, 0.9, side * 0.68, 0.015),
        evalTorsoPoint(morph, 0.7, side * 2.55, 0.015),
      ]);
      const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 12, 0.024, 6, false), tankRibMat);
      upperBodyGroup.add(strap);
    }
  } else if (config.shirtPattern === 'sweatshirt') {
    // Cozy oversized fleece crewneck sweatshirt (Ref 1 iconic look!)
    const ribMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.shirtColor).multiplyScalar(0.88),
      bumpMap: sharedRibbedBumpTex,
      bumpScale: 0.014,
      roughness: 0.92,
      sheen: 0.35,
    });
    // Thick ribbed crewneck collar & relaxed ribbed waist hem band
    addFittedHem(0.95, 0.022, 0.032, ribMat);
    addFittedHem(0.04, 0.034, 0.038, ribMat);
    // Subtle draped fold ring above ribbed hem
    addFittedHem(0.11, 0.048, 0.026, fleeceMat);
  } else {
    // Crisp ribbed collar rim & bottom hem for tees, polos, chef, wax, plaid, stripes, uniform, traditional
    addFittedHem(0.02, 0.012, 0.016, baseTorsoMat);
    addFittedHem(0.95, 0.014, config.shirtPattern === 'polo' || config.shirtPattern === 'chef' ? 0.03 : 0.02, baseTorsoMat);
    if (config.shirtPattern === 'chef') {
      for (const side of [-1, 1]) {
        for (const bt of [0.7, 0.5, 0.3, 0.14]) {
          const bp = evalTorsoPoint(morph, bt, side * 0.2, 0.018);
          const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.01, 8), buttonMat);
          btn.rotation.x = Math.PI / 2;
          btn.position.copy(bp);
          upperBodyGroup.add(btn);
        }
      }
    }
  }

  // Backpack accessory snugly fitted against the back
  if (config.prop === 'bag') {
    const bagMat = new THREE.MeshStandardMaterial({ color: '#f97316', bumpMap: sharedFabricBumpTex, bumpScale: 0.01, roughness: 0.76 });
    const pack = new THREE.Mesh(new RoundedBoxGeometry(morph.chestRx * 1.56, 0.58, 0.23, 2, 0.06), bagMat);
    pack.position.set(0, 1.4, -(morph.chestRz + 0.1));
    pack.castShadow = true;
    bodyPivot.add(pack);
    const pocket = new THREE.Mesh(
      new RoundedBoxGeometry(morph.chestRx * 1.12, 0.24, 0.08, 1, 0.03),
      new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.65 })
    );
    pocket.position.set(0, 1.25, -(morph.chestRz + 0.23));
    bodyPivot.add(pocket);
  }

  // Tapered natural neck linking torso smoothly to head (adjustable length!)
  const neckLen = 0.28 * morph.neckLengthMult;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(morph.neckRadius * 0.88, morph.neckRadius * 1.15, neckLen, 20), skinMat);
  neck.position.set(0, 1.76 + neckLen * 0.45, -0.01);
  neck.castShadow = true;
  upperBodyGroup.add(neck);

  // Fitted belt around THIS character's exact waist contour (hidden under untucked sweatshirt)
  if (bottomStyle !== 'dress' && bottomStyle !== 'wedding_dress' && config.shirtPattern !== 'sweatshirt') {
    const beltPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      beltPts.push(evalTorsoPoint(morph, 0.04, (i / 24) * Math.PI * 2, 0.02));
    }
    const belt = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(beltPts, true), 28, 0.026, 7, true),
      new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.38, metalness: 0.22 })
    );
    upperBodyGroup.add(belt);
    if (bottomStyle === 'suit_pants' || config.shirtPattern === 'suit' || config.shirtPattern === 'tuxedo') {
      const bPos = evalTorsoPoint(morph, 0.04, 0, 0.034);
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.068, 0.03), goldBtnMat);
      buckle.position.copy(bPos);
      upperBodyGroup.add(buckle);
    }
  }

  // Articulated arms with tailored sleeve lengths (sleeveless / short / pushed-up sweatshirt / long) + real 5-finger hands!
  const makeArm = (side: -1 | 1, withProp: boolean) => {
    const armPivot = new THREE.Group();
    const as = morph.armScale;
    armPivot.position.set(side * (morph.shoulderHalf + 0.065), 1.665, 0);

    const upperArmMat = isSleeveless ? skinMat : sleeveMat;
    const forearmMat = isLongSleeve ? sleeveMat : skinMat;

    // Rounded deltoid shoulder cap (slightly dropped & cozy for sweatshirt!)
    const shoulderR = isPushedUpSleeve ? 0.132 * as : 0.108 * as;
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(shoulderR, 14, 12), upperArmMat);
    shoulder.scale.set(0.96, 1.06, 0.98);
    shoulder.castShadow = true;
    armPivot.add(shoulder);

    if (isPushedUpSleeve) {
      // Relaxed bunched 3/4 pushed-up fleece sleeve with ribbed cuff showing bare warm forearm (Ref 1!)
      const slouchSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.125 * as, 0.118 * as, 0.36, 16), fleeceMat);
      slouchSleeve.position.set(side * 0.014, -0.18, 0);
      slouchSleeve.castShadow = true;
      armPivot.add(slouchSleeve);
      const fold1 = new THREE.Mesh(new THREE.TorusGeometry(0.11 * as, 0.028 * as, 8, 18), fleeceMat);
      fold1.rotation.x = Math.PI / 2;
      fold1.position.set(side * 0.014, -0.32, 0);
      armPivot.add(fold1);
      const ribCuffMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(config.shirtColor).multiplyScalar(0.86),
        bumpMap: sharedRibbedBumpTex,
        bumpScale: 0.014,
        roughness: 0.92,
      });
      const ribCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.088 * as, 0.078 * as, 0.085, 16), ribCuffMat);
      ribCuff.position.set(side * 0.016, -0.39, 0);
      armPivot.add(ribCuff);
    } else if (!isLongSleeve && !isSleeveless) {
      // Short-sleeve shirt exposes bare bicep & forearm
      const shortSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.098 * as, 0.088 * as, 0.2, 14), sleeveMat);
      shortSleeve.position.set(side * 0.01, -0.1, 0);
      shortSleeve.castShadow = true;
      armPivot.add(shortSleeve);
      const sCuff = new THREE.Mesh(new THREE.TorusGeometry(0.089 * as, 0.012, 6, 16), sleeveMat);
      sCuff.rotation.x = Math.PI / 2;
      sCuff.position.set(side * 0.01, -0.2, 0);
      armPivot.add(sCuff);
      const bareBicep = new THREE.Mesh(new THREE.CylinderGeometry(0.078 * as, 0.072 * as, 0.16, 14), skinMat);
      bareBicep.position.set(side * 0.014, -0.27, 0);
      bareBicep.castShadow = true;
      armPivot.add(bareBicep);
    } else {
      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.096 * as, 0.078 * as, 0.34, 14), upperArmMat);
      upperArm.position.set(side * 0.012, -0.18, 0);
      upperArm.castShadow = true;
      armPivot.add(upperArm);
    }

    // Elbow joint
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.075 * as, 12, 10), forearmMat);
    elbow.position.set(side * 0.016, -0.35, -0.008);
    armPivot.add(elbow);

    // Tapered forearm
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.074 * as, 0.056 * as, 0.3, 14), forearmMat);
    forearm.position.set(side * 0.018, -0.5, 0.01);
    forearm.rotation.x = -0.08;
    forearm.castShadow = true;
    armPivot.add(forearm);

    if (config.shirtPattern === 'suit' || config.shirtPattern === 'tuxedo' || config.shirtPattern === 'blazer') {
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.062 * as, 0.06 * as, 0.052, 14), crispShirtMat);
      cuff.position.set(side * 0.018, -0.62, 0.02);
      armPivot.add(cuff);
    } else if (isLongSleeve) {
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.06 * as, 0.012, 6, 16), sleeveMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(side * 0.018, -0.63, 0.02);
      armPivot.add(cuff);
    }

    // Realistic 5-finger articulated hand with real grip pose for held props!
    const gripProp = withProp && config.prop !== 'bag' ? config.prop : 'none';
    const { group: handGroup, gripSocket } = buildArticulatedHand(side, skinMat, 0.96 + morph.armScale * 0.14, gripProp);
    handGroup.position.set(side * 0.02, -0.715, 0.028);
    armPivot.add(handGroup);

    if (withProp && config.prop !== 'bag') {
      const pMesh = buildHandProp(config.prop);
      if (pMesh) gripSocket.add(pMesh);
    }
    return armPivot;
  };

  const leftArmPivot = makeArm(-1, false);
  const rightArmPivot = makeArm(1, true);
  upperBodyGroup.add(leftArmPivot, rightArmPivot);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.76 + neckLen * 0.65, 0);
  upperBodyGroup.add(headPivot);

  // Lazy-cache per-character cheek/detail/expression overlays (eyes & brows are now REAL 3D!)
  const faceTextures: Partial<Record<ExpressionType, { open: THREE.CanvasTexture; blink: THREE.CanvasTexture }>> = {};
  const eyesOnlyTextures: Partial<Record<ExpressionType, { open: THREE.CanvasTexture; blink: THREE.CanvasTexture }>> = {};
  const mouthTextures: Partial<Record<MouthViseme, THREE.CanvasTexture>> = {};

  const getFaceTexture = (ex: ExpressionType, blink: boolean): THREE.CanvasTexture => {
    let pair = faceTextures[ex];
    if (!pair) {
      pair = {
        open: createFaceTexture(config.skinColor, ex, false, maxAnisotropy, true, true, morph.faceTraits, false),
        blink: createFaceTexture(config.skinColor, ex, true, maxAnisotropy, true, true, morph.faceTraits, false),
      };
      faceTextures[ex] = pair;
    }
    return blink ? pair.blink : pair.open;
  };

  const getEyesOnlyTexture = (ex: ExpressionType, blink: boolean): THREE.CanvasTexture => {
    let pair = eyesOnlyTextures[ex];
    if (!pair) {
      pair = {
        open: createFaceTexture(config.skinColor, ex, false, maxAnisotropy, true, false, morph.faceTraits, false),
        blink: createFaceTexture(config.skinColor, ex, true, maxAnisotropy, true, false, morph.faceTraits, false),
      };
      eyesOnlyTextures[ex] = pair;
    }
    return blink ? pair.blink : pair.open;
  };

  const getMouthTexture = (viseme: MouthViseme): THREE.CanvasTexture => {
    let tex = mouthTextures[viseme];
    if (!tex) {
      tex = createMouthVisemeTexture(viseme, maxAnisotropy, morph.faceTraits);
      mouthTextures[viseme] = tex;
    }
    return tex;
  };

  const faceMaterial = new THREE.MeshStandardMaterial({
    map: getFaceTexture(config.expression, false),
    transparent: true,
    alphaTest: 0.03,
    roughness: 0.44,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const mouthMaterial = new THREE.MeshStandardMaterial({
    map: getMouthTexture('rest'),
    transparent: true,
    alphaTest: 0.03,
    roughness: 0.36,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // UNIQUE sculpted oval/round/angular/heart human head for THIS character
  const headCenterY = 0.35;
  const head = new THREE.Mesh(createHumanHeadGeometry(morph), skinMat);
  head.position.y = headCenterY;
  head.castShadow = true;
  head.receiveShadow = true;
  headPivot.add(head);

  // UNIQUE 3D sculpted nose (button / straight / wide) with warm blush tip & nostrils!
  const noseAnchor = evalHumanHeadPoint(morph, 0, -0.09, 0);
  const noseGroup = new THREE.Group();
  noseGroup.position.set(0, headCenterY + noseAnchor.y, noseAnchor.z - 0.006);
  const noseTipCol = new THREE.Color(config.skinColor).lerp(new THREE.Color('#c8685a'), 0.2);
  const noseTipMat = new THREE.MeshPhysicalMaterial({
    color: noseTipCol,
    roughness: 0.48,
    sheen: 0.32,
    sheenColor: new THREE.Color('#ffd6c4'),
    bumpMap: sharedSkinBumpTex,
    bumpScale: 0.003,
  });
  const noseBridge = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.02 * morph.noseBridge, 0.068 * morph.noseLength, 6, 12),
    skinMat
  );
  noseBridge.position.set(0, 0.028 * morph.noseLength, -0.004);
  noseBridge.rotation.x = morph.noseShape === 'straight' ? -0.26 : -0.36;
  noseBridge.scale.set(0.84 * morph.noseWidth, 1.0, 0.94);
  noseGroup.add(noseBridge);
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.032 * morph.noseWidth, 14, 12), noseTipMat);
  noseTip.position.set(0, -0.012, (morph.noseShape === 'button' ? 0.022 : 0.018) * morph.noseLength);
  noseTip.scale.set(morph.noseShape === 'wide' ? 1.24 : 1.06, 0.84, 0.98);
  noseTip.castShadow = true;
  noseGroup.add(noseTip);
  for (const sx of [-0.026 * morph.noseWidth, 0.026 * morph.noseWidth]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.019 * morph.noseWidth, 10, 8), noseTipMat);
    wing.position.set(sx, -0.022, -0.002);
    wing.scale.set(1.0, 0.8, 0.92);
    noseGroup.add(wing);
  }
  headPivot.add(noseGroup);

  // Real 3D sculpted ears with helix rim, inner concave bowl & lobe!
  for (const side of [-1, 1] as const) {
    const ear = buildSculptedEar(side, morph, skinMat, config.skinColor);
    ear.position.set(side * (morph.headRx * 0.985), headCenterY - 0.005, -0.014);
    headPivot.add(ear);
  }

  // Exact curved facial decal patch (cheek blush, freckles/beauty mark, beard/mustache, soft shadows, resting mouth)
  const faceDecal = new THREE.Mesh(createHeadPatchGeometry(morph, 0.0045), faceMaterial);
  faceDecal.position.y = headCenterY;
  headPivot.add(faceDecal);

  // Dedicated curved mouth viseme overlay centered EXACTLY on THIS character's mouth anchor!
  const mouthAnchorLocal = evalHumanHeadPoint(morph, 0, -0.38, 0.0075);
  const mouthDecal = new THREE.Mesh(createHeadPatchGeometry(morph, 0.0075, mouthAnchorLocal), mouthMaterial);
  mouthDecal.position.set(mouthAnchorLocal.x, headCenterY + mouthAnchorLocal.y, mouthAnchorLocal.z);
  mouthDecal.visible = false;
  headPivot.add(mouthDecal);

  // Real glossy 3D Pixar eyes, animated 3D eyelids & sculpted 3D arched eyebrows!
  const { group: eyeRigGroup, eyeRig } = buildPixarEyeRig(
    morph,
    headCenterY,
    skinMat,
    config.hairColor,
    config.skinColor,
    maxAnisotropy
  );
  headPivot.add(eyeRigGroup);

  // Organic contoured hair & optional hat / glasses fitted to THIS character's exact skull size
  const hairGroup = buildHairMesh(
    config.hairStyle,
    morph,
    hairMat,
    beadMat,
    config.hairColor,
    config.skinColor,
    maxAnisotropy
  );
  hairGroup.position.y = headCenterY;
  headPivot.add(hairGroup);

  const hatGroup = buildHatMesh(config.hat, config.shirtAccentColor || config.shirtColor);
  if (hatGroup) {
    hatGroup.position.y = headCenterY - 0.045;
    hatGroup.scale.set(morph.headRx / 0.285, morph.headRy / 0.355, morph.headRz / 0.312);
    headPivot.add(hatGroup);
  }

  const glassesGroup = buildGlassesMesh(config.glasses);
  if (glassesGroup) {
    const gx = morph.headRx / 0.285;
    // Keep lenses locked vertically onto the exact eye line (headCenterY = 0.35) across all skull sizes
    glassesGroup.position.set(0, headCenterY * (1 - gx) + 0.008, morph.headRz - 0.304);
    glassesGroup.scale.setScalar(gx);
    headPivot.add(glassesGroup);
  }

  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 2.72 * morph.legLengthMult, 0.86),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitbox.position.y = 1.36 * morph.legLengthMult;
  hitbox.userData.pickType = 'character';
  hitbox.userData.characterId = config.id;
  hitbox.layers.set(1);
  root.add(hitbox);

  return {
    id: config.id,
    config,
    root,
    bodyPivot,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    selectionRing,
    faceMaterial,
    mouthMaterial,
    mouthDecal,
    eyeRig,
    faceTextures,
    eyesOnlyTextures,
    mouthTextures,
    getFaceTexture,
    getEyesOnlyTexture,
    getMouthTexture,
    hitbox,
    phaseOffset: index * 1.15,
    bounceVelocity: 0,
    bounceHeight: 0,
    waveBoost: 0,
  };
}

export function disposeCharacterRig(rig: CharacterRig) {
  if (rig.moonmotor) {
    rig.moonmotor.dispose();
    return;
  }
  const texSet = new Set<THREE.Texture>();
  Object.values(rig.faceTextures).forEach((pair) => {
    if (!pair) return;
    pair.open.dispose();
    pair.blink.dispose();
    texSet.add(pair.open);
    texSet.add(pair.blink);
  });
  Object.values(rig.eyesOnlyTextures).forEach((pair) => {
    if (!pair) return;
    pair.open.dispose();
    pair.blink.dispose();
    texSet.add(pair.open);
    texSet.add(pair.blink);
  });
  Object.values(rig.mouthTextures).forEach((tex) => {
    if (!tex) return;
    tex.dispose();
    texSet.add(tex);
  });
  rig.root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (
          m instanceof THREE.MeshStandardMaterial &&
          m.map &&
          !texSet.has(m.map) &&
          m.map !== sharedContactShadowTex &&
          m.map !== sharedSkinBumpTex &&
          m.map !== sharedFabricBumpTex &&
          m.map !== sharedRibbedBumpTex
        ) {
          m.map.dispose();
        }
        m.dispose();
      }
    }
  });
}

export function createMinibus(): MinibusRig {
  const root = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.32, metalness: 0.14 });
  const blueMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.34, metalness: 0.2 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.1, metalness: 0.65 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.88, metalness: 0.05 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.2, metalness: 0.85 });
  const headlights = new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fde047', emissiveIntensity: 0.5, roughness: 0.2 });
  const taillights = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 0.4, roughness: 0.25 });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 6.2),
    new THREE.MeshBasicMaterial({ map: sharedContactShadowTex, transparent: true, depthWrite: false, opacity: 0.6 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  const lower = new THREE.Mesh(new RoundedBoxGeometry(2.35, 1.45, 4.9, 2, 0.08), yellowMat);
  lower.position.set(0, 1.25, 0);
  lower.castShadow = true;
  lower.receiveShadow = true;
  root.add(lower);

  const upper = new THREE.Mesh(new RoundedBoxGeometry(2.3, 1.15, 4.75, 2, 0.08), yellowMat);
  upper.position.set(0, 2.38, -0.05);
  upper.castShadow = true;
  root.add(upper);

  const roof = new THREE.Mesh(new RoundedBoxGeometry(2.38, 0.26, 4.86, 2, 0.06), blueMat);
  roof.position.set(0, 3.0, -0.04);
  roof.castShadow = true;
  root.add(roof);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 4.96), blueMat);
  stripe.position.set(0, 1.25, 0);
  root.add(stripe);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.92, 0.1), glassMat);
  windshield.position.set(0, 2.4, 2.34);
  root.add(windshield);

  const rearWin = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.85, 0.1), glassMat);
  rearWin.position.set(0, 2.4, -2.42);
  root.add(rearWin);

  for (let side = -1; side <= 1; side += 2) {
    for (let z = -1.4; z <= 1.2; z += 1.3) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.78, 1.05), glassMat);
      sw.position.set(side * 1.14, 2.4, z);
      root.add(sw);
    }
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.14), rubberMat);
    mirror.position.set(side * 1.28, 2.08, 1.9);
    root.add(mirror);
  }

  const bumper = new THREE.Mesh(new RoundedBoxGeometry(2.42, 0.32, 0.26, 2, 0.04), blueMat);
  bumper.position.set(0, 0.72, 2.48);
  root.add(bumper);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.36, 0.12), rubberMat);
  grille.position.set(0, 1.12, 2.45);
  root.add(grille);

  for (const sx of [-0.78, 0.78]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.12), headlights);
    hl.position.set(sx, 1.12, 2.46);
    root.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.1), taillights);
    tl.position.set(sx, 1.28, -2.46);
    root.add(tl);
  }

  const wheels: THREE.Object3D[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.32, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.35, 12);
  hubGeo.rotateZ(Math.PI / 2);

  for (const [wx, wz] of [[-1.12, 1.48], [1.12, 1.48], [-1.12, -1.42], [1.12, -1.42]]) {
    const wPivot = new THREE.Group();
    wPivot.position.set(wx, 0.48, wz);
    const tire = new THREE.Mesh(wheelGeo, rubberMat);
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, chromeMat);
    wPivot.add(tire, hub);
    root.add(wPivot);
    wheels.push(wPivot);
  }

  const busHitbox = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.2, 5.2), new THREE.MeshBasicMaterial({ visible: false }));
  busHitbox.position.y = 1.6;
  busHitbox.userData.pickType = 'bus';
  busHitbox.layers.set(1);
  root.add(busHitbox);

  return { root, wheels, headlights, hornFlash: 0, angle: 0 };
}

export function createMotoTaxi(): VehicleRig {
  const root = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.32, metalness: 0.22 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.78 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.2, metalness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#8d5836', roughness: 0.7 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.78 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.28, metalness: 0.2 });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 2.7),
    new THREE.MeshBasicMaterial({ map: sharedContactShadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  const frame = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.52, 1.55, 2, 0.06), redMat);
  frame.position.set(0, 0.72, 0);
  frame.castShadow = true;
  root.add(frame);

  const seat = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.16, 1.05, 1, 0.04), darkMat);
  seat.position.set(0, 1.02, -0.15);
  root.add(seat);

  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.08), chromeMat);
  handle.position.set(0, 1.24, 0.58);
  root.add(handle);

  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 8),
    new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fde047', emissiveIntensity: 0.9 })
  );
  lamp.position.set(0, 1.06, 0.84);
  root.add(lamp);

  // Rider silhouette
  const riderTorso = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.68, 0.36, 2, 0.05), jacketMat);
  riderTorso.position.set(0, 1.44, -0.12);
  riderTorso.rotation.x = 0.14;
  riderTorso.castShadow = true;
  root.add(riderTorso);

  const riderHead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), helmetMat);
  riderHead.position.set(0, 1.98, -0.02);
  riderHead.castShadow = true;
  root.add(riderHead);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.14), skinMat);
  visor.position.set(0, 1.96, 0.16);
  root.add(visor);

  // Wheels
  const wheels: THREE.Object3D[] = [];
  const wGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.16, 14);
  wGeo.rotateZ(Math.PI / 2);
  for (const wz of [-0.74, 0.74]) {
    const wPivot = new THREE.Group();
    wPivot.position.set(0, 0.38, wz);
    const tire = new THREE.Mesh(wGeo, darkMat);
    tire.castShadow = true;
    wPivot.add(tire);
    root.add(wPivot);
    wheels.push(wPivot);
  }

  return { root, wheels, angle: 2.3 };
}

export function createSedanCar(): VehicleRig {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.28, metalness: 0.35 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.12, metalness: 0.7 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.88 });
  const headMat = new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fde047', emissiveIntensity: 0.5 });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 4.9),
    new THREE.MeshBasicMaterial({ map: sharedContactShadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  const lower = new THREE.Mesh(new RoundedBoxGeometry(2.05, 0.82, 4.2, 2, 0.08), bodyMat);
  lower.position.set(0, 0.78, 0);
  lower.castShadow = true;
  root.add(lower);

  const cabin = new THREE.Mesh(new RoundedBoxGeometry(1.76, 0.72, 2.35, 2, 0.08), roofMat);
  cabin.position.set(0, 1.48, -0.15);
  cabin.castShadow = true;
  root.add(cabin);

  const win = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.48, 1.85), glassMat);
  win.position.set(0, 1.46, -0.15);
  root.add(win);

  for (const sx of [-0.66, 0.66]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.1), headMat);
    hl.position.set(sx, 0.82, 2.09);
    root.add(hl);
  }

  const wheels: THREE.Object3D[] = [];
  const wGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.24, 14);
  wGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-1.0, 1.28], [1.0, 1.28], [-1.0, -1.24], [1.0, -1.24]]) {
    const wPivot = new THREE.Group();
    wPivot.position.set(wx, 0.38, wz);
    const tire = new THREE.Mesh(wGeo, rubberMat);
    tire.castShadow = true;
    wPivot.add(tire);
    root.add(wPivot);
    wheels.push(wPivot);
  }

  return { root, wheels, angle: 4.1 };
}

function createTaperedBranchGeometry(
  curve: THREE.CatmullRomCurve3,
  radiusStart: number,
  radiusEnd: number,
  tubularSegments = 16,
  radialSegments = 8
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, p);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const radius = THREE.MathUtils.lerp(radiusStart, radiusEnd, t);
    // Subtle organic flare at trunk base
    const flare = radiusStart > 0.16 && t < 0.16 ? (1 - t / 0.16) * 0.08 : 0;
    const r = radius + flare;

    for (let j = 0; j <= radialSegments; j++) {
      const a = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(a);
      const cos = -Math.cos(a);
      v.x = p.x + r * (cos * N.x + sin * B.x);
      v.y = p.y + r * (cos * N.y + sin * B.y);
      v.z = p.z + r * (cos * N.z + sin * B.z);
      positions.push(v.x, v.y, v.z);
      uvs.push(j / radialSegments, t * 2.4);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createArchedFrondGeometry(length: number, width: number): THREE.BufferGeometry {
  const segL = 10;
  const segW = 2;
  const geo = new THREE.PlaneGeometry(width, length, segW, segL);
  // Shift base to origin extending outward along +Z, then curve gracefully downward like a real palm blade
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, length / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const t = THREE.MathUtils.clamp(z / length, 0, 1);
    const archY = Math.sin(t * Math.PI * 0.68) * 0.62 - t * t * 1.18;
    const vFold = Math.abs(x) * 0.24;
    pos.setY(i, archY - vFold);
  }
  geo.computeVertexNormals();
  return geo;
}

function createOrganicFoliageGeometry(radius: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const bump =
      1.0 +
      Math.sin(x * 2.9 + seed) * 0.1 +
      Math.cos(y * 3.1 + seed * 1.3) * 0.09 +
      Math.sin(z * 2.7 - seed * 0.7) * 0.1;
    pos.setXYZ(i, x * bump, y * bump * 0.88, z * bump);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildRealisticPalmTree(
  trunkMat: THREE.Material,
  frondMat: THREE.Material,
  height: number,
  seed = 1
): THREE.Group {
  const tree = new THREE.Group();
  const leanX = Math.sin(seed * 1.7) * 0.45 + 0.35;
  const leanZ = Math.cos(seed * 1.3) * 0.28;

  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.28, height * 0.32, leanZ * 0.25),
    new THREE.Vector3(leanX * 0.72, height * 0.68, leanZ * 0.68),
    new THREE.Vector3(leanX, height, leanZ),
  ]);
  const trunk = new THREE.Mesh(createTaperedBranchGeometry(trunkCurve, 0.26, 0.125, 18, 10), trunkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const crown = new THREE.Group();
  crown.position.set(leanX, height - 0.08, leanZ);

  // Small cluster of coconuts nestled beneath the fronds
  const coconutMat = new THREE.MeshStandardMaterial({ color: '#5c3a1e', roughness: 0.82 });
  const coconutGeo = new THREE.SphereGeometry(0.11, 8, 8);
  for (let c = 0; c < 4; c++) {
    const a = (c / 4) * Math.PI * 2 + seed;
    const nut = new THREE.Mesh(coconutGeo, coconutMat);
    nut.position.set(Math.cos(a) * 0.16, -0.14, Math.sin(a) * 0.16);
    crown.add(nut);
  }

  // Two layered rings of arched feathered alpha-cutout palm fronds
  const frondGeo = createArchedFrondGeometry(2.65, 1.08);
  const innerFrondGeo = createArchedFrondGeometry(2.15, 0.94);

  const outerCount = 7;
  for (let i = 0; i < outerCount; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.y = (i / outerCount) * Math.PI * 2 + (seed % 1) * 0.5;
    pivot.rotation.x = 0.08 + (i % 2) * 0.12;
    const blade = new THREE.Mesh(frondGeo, frondMat);
    blade.castShadow = true;
    pivot.add(blade);
    crown.add(pivot);
  }
  const innerCount = 4;
  for (let i = 0; i < innerCount; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.y = (i / innerCount) * Math.PI * 2 + 0.42;
    pivot.rotation.x = -0.36 - (i % 2) * 0.08;
    const blade = new THREE.Mesh(innerFrondGeo, frondMat);
    blade.castShadow = true;
    pivot.add(blade);
    crown.add(pivot);
  }

  tree.add(crown);
  tree.userData.crown = crown;
  return tree;
}

export function buildRealisticShadeTree(
  barkMat: THREE.Material,
  canopyMat: THREE.Material,
  highlightMat: THREE.Material,
  scale = 1,
  seed = 1
): THREE.Group {
  const tree = new THREE.Group();

  // Slightly curved organic trunk with flared root base
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(Math.sin(seed) * 0.08, 0.85, Math.cos(seed) * 0.06),
    new THREE.Vector3(Math.sin(seed * 1.4) * 0.14, 1.95, Math.cos(seed * 1.2) * 0.1),
  ]);
  const trunk = new THREE.Mesh(createTaperedBranchGeometry(curve, 0.25, 0.14, 12, 10), barkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  // 4 forked natural secondary branches cradling layered foliage puffs
  const branchTips: THREE.Vector3[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + seed * 0.6;
    const tx = Math.cos(a) * (0.68 + (i % 2) * 0.22);
    const tz = Math.sin(a) * (0.68 + (i % 2) * 0.18);
    const ty = 2.65 + (i % 2) * 0.28;
    const bCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.sin(seed * 1.4) * 0.08, 1.55 + (i % 2) * 0.18, Math.cos(seed * 1.2) * 0.06),
      new THREE.Vector3(tx * 0.52, 2.25, tz * 0.52),
      new THREE.Vector3(tx, ty, tz),
    ]);
    const branch = new THREE.Mesh(createTaperedBranchGeometry(bCurve, 0.11, 0.045, 8, 7), barkMat);
    branch.castShadow = true;
    tree.add(branch);
    branchTips.push(new THREE.Vector3(tx, ty, tz));
  }

  // Layered organic canopy clusters with subtle tint contrast
  const mainCluster = new THREE.Mesh(createOrganicFoliageGeometry(1.12, seed), canopyMat);
  mainCluster.position.set(0, 3.22, 0);
  mainCluster.castShadow = true;
  mainCluster.receiveShadow = true;
  tree.add(mainCluster);

  branchTips.forEach((tip, idx) => {
    const puff = new THREE.Mesh(
      createOrganicFoliageGeometry(0.76 + (idx % 2) * 0.16, seed + idx * 1.9),
      idx % 2 === 0 ? highlightMat : canopyMat
    );
    puff.position.set(tip.x * 1.08, tip.y + 0.16, tip.z * 1.08);
    puff.castShadow = true;
    puff.receiveShadow = true;
    tree.add(puff);
  });

  // Sun-kissed top crown cluster for natural volume
  const topCrown = new THREE.Mesh(createOrganicFoliageGeometry(0.84, seed + 5.1), highlightMat);
  topCrown.position.set(0.12, 3.88, -0.08);
  topCrown.castShadow = true;
  tree.add(topCrown);

  tree.scale.setScalar(scale);
  return tree;
}

function createUtilityPole(woodMat: THREE.Material, metalMat: THREE.Material, lampMat: THREE.MeshStandardMaterial): THREE.Group {
  const pole = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 7.6, 8), woodMat);
  post.position.y = 3.8;
  post.castShadow = true;
  pole.add(post);

  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.14), woodMat);
  crossbar.position.set(0, 7.1, 0);
  crossbar.castShadow = true;
  pole.add(crossbar);

  for (const ix of [-0.85, 0, 0.85]) {
    const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.22, 6), metalMat);
    ins.position.set(ix, 7.26, 0);
    pole.add(ins);
  }

  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.08), metalMat);
  arm.position.set(0.58, 6.25, 0);
  pole.add(arm);

  const bulb = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.14, 0.26, 1, 0.03), lampMat);
  bulb.position.set(1.05, 6.18, 0);
  pole.add(bulb);

  return pole;
}

export function createEnvironment(preset: ScenePresetId, maxAnisotropy: number): EnvironmentRig {
  const root = new THREE.Group();
  const disposables: (THREE.Texture | THREE.Material | THREE.BufferGeometry)[] = [];
  const palmCrowns: THREE.Object3D[] = [];
  const fountainJets: THREE.Mesh[] = [];
  const lampLights: THREE.MeshStandardMaterial[] = [];

  const track = <T extends THREE.Texture | THREE.Material | THREE.BufferGeometry>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  const roadTex = track(createRoadTexture(maxAnisotropy));
  const crosswalkTex = track(createCrosswalkTexture(maxAnisotropy));
  const sidewalkTex = track(createSidewalkTexture(maxAnisotropy));
  const grassTex = track(createGrassTexture(maxAnisotropy));
  const waterTex = track(createWaterTexture(maxAnisotropy));

  const outerGroundMat = track(
    new THREE.MeshStandardMaterial({
      color: preset === 'lagune' ? '#e7d5a8' : preset === 'marche' ? '#cbd5e1' : '#d6d3c4',
      roughness: 0.94,
    })
  );
  const outerGround = new THREE.Mesh(track(new THREE.PlaneGeometry(260, 260)), outerGroundMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.05;
  outerGround.receiveShadow = true;
  root.add(outerGround);

  const roadMat = track(new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.88, metalness: 0.04 }));
  const mainRoad = new THREE.Mesh(track(new THREE.PlaneGeometry(11.6, 120)), roadMat);
  mainRoad.rotation.x = -Math.PI / 2;
  mainRoad.position.set(0, 0, -24);
  mainRoad.receiveShadow = true;
  root.add(mainRoad);

  const crossRoad = new THREE.Mesh(track(new THREE.PlaneGeometry(110, 9.6)), roadMat);
  crossRoad.rotation.x = -Math.PI / 2;
  crossRoad.position.set(0, -0.01, -13);
  crossRoad.receiveShadow = true;
  root.add(crossRoad);

  const crosswalkMat = track(
    new THREE.MeshStandardMaterial({
      map: crosswalkTex,
      roughness: 0.84,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const crosswalk = new THREE.Mesh(track(new THREE.PlaneGeometry(11.2, 5.2)), crosswalkMat);
  crosswalk.rotation.x = -Math.PI / 2;
  crosswalk.position.set(0, 0.015, 4.9);
  crosswalk.receiveShadow = true;
  root.add(crosswalk);

  const sidewalkMat = track(new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.85 }));
  for (const sx of [-9.5, 9.5]) {
    const sw = new THREE.Mesh(track(new THREE.BoxGeometry(7.2, 0.16, 110)), sidewalkMat);
    sw.position.set(sx, 0.08, -22);
    sw.receiveShadow = true;
    root.add(sw);
  }

  let fountainWater: THREE.Mesh | undefined;
  const curbMat = track(new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.72, metalness: 0.04 }));
  const grassMat = track(new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.9 }));
  const waterMat = track(
    new THREE.MeshStandardMaterial({
      map: waterTex,
      color: '#38bdf8',
      roughness: 0.12,
      metalness: 0.15,
      emissive: '#0284c7',
      emissiveIntensity: 0.25,
    })
  );
  const goldMat = track(
    new THREE.MeshPhysicalMaterial({ color: '#f5b31a', roughness: 0.2, metalness: 0.92, clearcoat: 0.4 })
  );

  if (preset === 'lagune') {
    const lagoon = new THREE.Mesh(track(new THREE.CylinderGeometry(16, 16, 0.18, 40)), waterMat);
    lagoon.position.set(0, 0.09, -22);
    lagoon.receiveShadow = true;
    root.add(lagoon);
    fountainWater = lagoon;

    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(16, 0.45, 10, 40)), curbMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.2, -22);
    root.add(rim);
  }

  const roundabout = new THREE.Group();
  roundabout.position.set(0, 0, -13);

  const outerCurb = new THREE.Mesh(track(new THREE.CylinderGeometry(6.2, 6.4, 0.32, 36)), curbMat);
  outerCurb.position.y = 0.16;
  outerCurb.receiveShadow = true;
  roundabout.add(outerCurb);

  const lawn = new THREE.Mesh(track(new THREE.CylinderGeometry(5.65, 5.75, 0.42, 36)), grassMat);
  lawn.position.y = 0.22;
  lawn.receiveShadow = true;
  roundabout.add(lawn);

  const flowerColors = ['#fbbf24', '#fb7185', '#f472b6', '#fde047', '#fb923c', '#f8fafc'];
  const flowerGeo = track(new THREE.SphereGeometry(0.46, 14, 12));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.25;
    const r = 4.65;
    const fMat = track(new THREE.MeshStandardMaterial({ color: flowerColors[i % flowerColors.length], roughness: 0.65 }));
    const bush = new THREE.Mesh(flowerGeo, fMat);
    bush.position.set(Math.cos(a) * r, 0.52, Math.sin(a) * r);
    bush.scale.set(1.0 + (i % 3) * 0.15, 0.85, 1.0);
    bush.castShadow = true;
    roundabout.add(bush);
  }

  const basinRim = new THREE.Mesh(track(new THREE.TorusGeometry(3.45, 0.28, 10, 32)), curbMat);
  basinRim.rotation.x = Math.PI / 2;
  basinRim.position.y = 0.56;
  roundabout.add(basinRim);

  const fWater = new THREE.Mesh(track(new THREE.CylinderGeometry(3.38, 3.38, 0.22, 32)), waterMat);
  fWater.position.y = 0.5;
  roundabout.add(fWater);
  if (!fountainWater) fountainWater = fWater;

  const jetMat = track(
    new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.72,
      roughness: 0.1,
      emissive: '#7dd3fc',
      emissiveIntensity: 0.35,
    })
  );
  const jetGeo = track(new THREE.ConeGeometry(0.24, 1.6, 10));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const jet = new THREE.Mesh(jetGeo, jetMat);
    jet.position.set(Math.cos(a) * 1.9, 1.15, Math.sin(a) * 1.9);
    roundabout.add(jet);
    fountainJets.push(jet);
  }

  const pedBase = new THREE.Mesh(track(new RoundedBoxGeometry(2.5, 0.7, 2.5, 2, 0.06)), curbMat);
  pedBase.position.y = 0.85;
  pedBase.castShadow = true;
  roundabout.add(pedBase);

  const pedCol = new THREE.Mesh(track(new RoundedBoxGeometry(1.75, 2.4, 1.75, 2, 0.05)), curbMat);
  pedCol.position.y = 2.35;
  pedCol.castShadow = true;
  roundabout.add(pedCol);

  const statue = new THREE.Group();
  statue.position.y = 3.55;
  const sLegs = new THREE.Mesh(track(new RoundedBoxGeometry(0.85, 1.45, 0.55, 2, 0.04)), goldMat);
  sLegs.position.y = 0.72;
  sLegs.castShadow = true;
  statue.add(sLegs);
  const sTorso = new THREE.Mesh(track(new RoundedBoxGeometry(0.92, 1.25, 0.6, 2, 0.05)), goldMat);
  sTorso.position.y = 2.02;
  sTorso.castShadow = true;
  statue.add(sTorso);
  const sHead = new THREE.Mesh(track(new THREE.SphereGeometry(0.42, 16, 14)), goldMat);
  sHead.position.y = 3.05;
  sHead.castShadow = true;
  statue.add(sHead);
  const raisedArm = new THREE.Mesh(track(new RoundedBoxGeometry(0.32, 1.45, 0.32, 2, 0.04)), goldMat);
  raisedArm.position.set(0.68, 2.95, 0.15);
  raisedArm.rotation.z = -0.68;
  raisedArm.castShadow = true;
  statue.add(raisedArm);
  roundabout.add(statue);

  const fountainHit = new THREE.Mesh(
    track(new THREE.CylinderGeometry(3.8, 3.8, 4.5, 12)),
    track(new THREE.MeshBasicMaterial({ visible: false }))
  );
  fountainHit.position.y = 2.2;
  fountainHit.userData.pickType = 'fountain';
  fountainHit.layers.set(1);
  roundabout.add(fountainHit);

  root.add(roundabout);

  const barkTex = track(createBarkTexture(maxAnisotropy));
  const barkBumpTex = track(createBarkBumpTexture(maxAnisotropy));
  const palmBarkTex = track(createPalmBarkTexture(maxAnisotropy));
  const palmFrondTex = track(createPalmFrondTexture(maxAnisotropy));
  const canopyBaseHex = preset === 'marche' ? '#db2777' : '#2e8b57';
  const canopyHighlightHex = preset === 'marche' ? '#f472b6' : '#5cb85c';
  const canopyTex = track(createLeafCanopyTexture(canopyBaseHex, canopyHighlightHex, maxAnisotropy));

  const woodMat = track(
    new THREE.MeshStandardMaterial({
      map: barkTex,
      bumpMap: barkBumpTex,
      bumpScale: 0.045,
      roughness: 0.94,
    })
  );
  const palmTrunkMat = track(
    new THREE.MeshStandardMaterial({
      map: palmBarkTex,
      bumpMap: barkBumpTex,
      bumpScale: 0.05,
      roughness: 0.92,
    })
  );
  const metalMat = track(new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.42, metalness: 0.72 }));
  const leafMat = track(
    new THREE.MeshStandardMaterial({
      map: palmFrondTex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.74,
    })
  );
  const shadeCanopyMat = track(
    new THREE.MeshStandardMaterial({
      map: canopyTex,
      roughness: 0.86,
    })
  );
  const shadeHighlightMat = track(
    new THREE.MeshStandardMaterial({
      map: canopyTex,
      color: preset === 'marche' ? '#fbcfe8' : '#d9f99d',
      roughness: 0.82,
    })
  );
  const lampMat = track(new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#fbbf24', emissiveIntensity: 0.2, roughness: 0.3 }));
  lampLights.push(lampMat);

  for (let side = -1; side <= 1; side += 2) {
    const poleX = side * 6.55;
    for (let z = 6; z >= -52; z -= 11.5) {
      if (Math.abs(z + 13) < 4.5) continue;
      const pole = createUtilityPole(woodMat, metalMat, lampMat);
      pole.position.set(poleX, 0.16, z);
      if (side === 1) pole.rotation.y = Math.PI;
      root.add(pole);

      const shadeTree = buildRealisticShadeTree(
        woodMat,
        shadeCanopyMat,
        shadeHighlightMat,
        0.86 + (Math.abs(z) % 3) * 0.12,
        side * 1.7 + z * 0.35
      );
      shadeTree.position.set(side * 8.6, 0.16, z + 3.2);
      shadeTree.rotation.y = z * 0.7 + side;
      root.add(shadeTree);

      const palm = buildRealisticPalmTree(
        palmTrunkMat,
        leafMat,
        6.2 + (Math.abs(z) % 2) * 1.1,
        side * 2.1 + z * 0.25
      );
      palm.position.set(side * 10.6, 0.16, z - 2.4);
      palm.rotation.y = z * 0.4;
      root.add(palm);
      if (palm.userData.crown) palmCrowns.push(palm.userData.crown as THREE.Object3D);
    }

    const wireMat = track(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6, metalness: 0.4 }));
    for (const offset of [-0.75, 0.75]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(poleX + offset, 7.25, 6),
        new THREE.Vector3(poleX + offset, 6.65, -8),
        new THREE.Vector3(poleX + offset, 7.25, -26),
        new THREE.Vector3(poleX + offset, 6.7, -42),
      ]);
      root.add(new THREE.Mesh(track(new THREE.TubeGeometry(curve, 24, 0.028, 4, false)), wireMat));
    }
  }

  const bldgConfigs = [
    { x: -15.5, z: 2, w: 6.5, h: 6.4, d: 8.5, wall: '#bbf7d0', awning: ['#16a34a', '#ffffff'], sign: 'GROCERY' },
    { x: -16.0, z: -26, w: 7.2, h: 8.2, d: 9.5, wall: '#fde68a', awning: ['#f97316', '#fef3c7'], sign: 'BOULANGERIE' },
    { x: -15.2, z: -39, w: 6.8, h: 7.0, d: 8.2, wall: '#fed7aa', awning: ['#ef4444', '#ffffff'], sign: 'MARCHÉ' },
    { x: 15.5, z: 1.5, w: 6.8, h: 6.6, d: 8.5, wall: '#fecdd3', awning: ['#e11d48', '#ffffff'], sign: 'SALON' },
    { x: 16.0, z: -25.5, w: 7.2, h: 8.8, d: 9.2, wall: '#e0f2fe', awning: ['#0284c7', '#facc15'], sign: 'PHARMACIE' },
    { x: 15.4, z: -39, w: 7.0, h: 7.4, d: 8.8, wall: '#ddd6fe', awning: ['#7c3aed', '#fbbf24'], sign: 'PALAIS' },
  ];
  const windowMat = track(
    new THREE.MeshStandardMaterial({ color: '#1e293b', emissive: '#38bdf8', emissiveIntensity: 0.08, roughness: 0.2, metalness: 0.5 })
  );
  lampLights.push(windowMat);

  for (const b of bldgConfigs) {
    const g = new THREE.Group();
    g.position.set(b.x, 0, b.z);
    const faceSign = b.x < 0 ? 1 : -1;
    const body = new THREE.Mesh(
      track(new RoundedBoxGeometry(b.w, b.h, b.d, 1, 0.06)),
      track(new THREE.MeshStandardMaterial({ color: b.wall, roughness: 0.85 }))
    );
    body.position.y = b.h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    const roof = new THREE.Mesh(
      track(new THREE.BoxGeometry(b.w + 0.35, 0.38, b.d + 0.35)),
      track(new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.72 }))
    );
    roof.position.y = b.h + 0.15;
    g.add(roof);
    const awningTex = track(createAwningTexture(b.awning[0], b.awning[1], maxAnisotropy));
    const awning = new THREE.Mesh(
      track(new THREE.BoxGeometry(2.1, 0.18, b.d - 1.4)),
      track(new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.78 }))
    );
    awning.position.set(faceSign * (b.w / 2 + 0.85), 3.05, 0);
    awning.rotation.z = faceSign * -0.28;
    awning.castShadow = true;
    g.add(awning);
    const signTex = track(createSignTexture(b.sign, b.awning[0], '#ffffff', maxAnisotropy));
    const sign = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.14, 0.85, 3.8)),
      track(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5 }))
    );
    sign.position.set(faceSign * (b.w / 2 + 0.08), 4.05, 0);
    g.add(sign);
    for (const wz of [-2.2, 0, 2.2]) {
      const win = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 1.35, 1.25)), windowMat);
      win.position.set(faceSign * (b.w / 2 + 0.06), b.h - 1.65, wz);
      g.add(win);
      // White window frame border + flower planter box with colorful blooms
      const sill = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.32, 0.2, 1.42)),
        track(new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.78 }))
      );
      sill.position.set(faceSign * (b.w / 2 + 0.16), b.h - 2.38, wz);
      g.add(sill);
      const bloomColors = ['#facc15', '#fb7185', '#f472b6'];
      for (let bi = -1; bi <= 1; bi++) {
        const bloom = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.13, 8, 6)),
          track(new THREE.MeshStandardMaterial({ color: bloomColors[(bi + 1) % 3], roughness: 0.65 }))
        );
        bloom.position.set(faceSign * (b.w / 2 + 0.2), b.h - 2.22, wz + bi * 0.36);
        g.add(bloom);
      }
    }
    if (preset === 'marche') {
      const stall = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.6, 0.9, 2.4)),
        track(new THREE.MeshStandardMaterial({ color: b.awning[0], roughness: 0.72 }))
      );
      stall.position.set(faceSign * (b.w / 2 + 1.5), 0.55, 0);
      stall.castShadow = true;
      g.add(stall);
    }
    root.add(g);
  }

  // Cheerful waving flag next to roundabout (matching viral TikTok city squares!)
  const flagGroup = new THREE.Group();
  flagGroup.position.set(4.5, 0.3, -13);
  const flagPole = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.08, 0.1, 8.2, 10)),
    metalMat
  );
  flagPole.position.y = 4.1;
  flagGroup.add(flagPole);
  const flagFinial = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 10, 8)), goldMat);
  flagFinial.position.y = 8.28;
  flagGroup.add(flagFinial);
  const flagCanvas = document.createElement('canvas');
  flagCanvas.width = 256;
  flagCanvas.height = 160;
  const fctx = flagCanvas.getContext('2d')!;
  fctx.fillStyle = '#0284c7';
  fctx.fillRect(0, 0, 256, 160);
  fctx.strokeStyle = '#facc15';
  fctx.lineWidth = 34;
  fctx.beginPath();
  fctx.moveTo(0, 160);
  fctx.lineTo(256, 0);
  fctx.stroke();
  fctx.strokeStyle = '#dc2626';
  fctx.lineWidth = 20;
  fctx.beginPath();
  fctx.moveTo(0, 160);
  fctx.lineTo(256, 0);
  fctx.stroke();
  fctx.fillStyle = '#facc15';
  fctx.beginPath();
  fctx.arc(46, 44, 20, 0, Math.PI * 2);
  fctx.fill();
  const flagTex = track(new THREE.CanvasTexture(flagCanvas));
  flagTex.colorSpace = THREE.SRGBColorSpace;
  const flagBanner = new THREE.Mesh(
    track(new THREE.PlaneGeometry(3.2, 1.9, 6, 1)),
    track(new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.65 }))
  );
  flagBanner.position.set(1.6, 7.15, 0);
  flagGroup.add(flagBanner);
  root.add(flagGroup);

  // Pastel distant skyline buildings for lively depth
  const farColors = ['#bae6fd', '#fde68a', '#fecdd3', '#bbf7d0', '#ddd6fe', '#fed7aa'];
  [
    [-22, -62, 10, 14, 8], [-8, -68, 12, 18, 9], [8, -66, 11, 15, 8],
    [24, -60, 13, 19, 9], [-36, -54, 14, 11, 10], [36, -52, 15, 12, 10],
  ].forEach(([fx, fz, fw, fh, fd], idx) => {
    const tower = new THREE.Mesh(
      track(new THREE.BoxGeometry(fw, fh, fd)),
      track(new THREE.MeshStandardMaterial({ color: farColors[idx % farColors.length], roughness: 0.88 }))
    );
    tower.position.set(fx, fh / 2, fz);
    root.add(tower);
  });

  // Iconic distant snow-capped mountain peak silhouette (matching Screenshot_20261225_001507!)
  const mtnGroup = new THREE.Group();
  mtnGroup.position.set(-28, 0, -94);
  const mtnBase = new THREE.Mesh(
    track(new THREE.ConeGeometry(28, 38, 7)),
    track(new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.95 }))
  );
  mtnBase.position.y = 19;
  mtnGroup.add(mtnBase);
  const snowCap = new THREE.Mesh(
    track(new THREE.ConeGeometry(12.2, 16.5, 7)),
    track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.72 }))
  );
  snowCap.position.y = 30.2;
  mtnGroup.add(snowCap);
  root.add(mtnGroup);

  const hillRight = new THREE.Mesh(
    track(new THREE.SphereGeometry(24, 16, 12)),
    track(new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.95 }))
  );
  hillRight.scale.set(1.6, 0.45, 0.8);
  hillRight.position.set(32, -1, -86);
  root.add(hillRight);

  return {
    root,
    fountainWater,
    fountainJets,
    lampLights,
    palmCrowns,
    update: (time: number) => {
      flagBanner.rotation.y = Math.sin(time * 2.8) * 0.16;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
