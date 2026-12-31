/**
 * Moonbloc 3D Engine — Shared Type Definitions
 * Pure TypeScript, zero UI/React dependency, MCP-ready JSON serializable schemas.
 */

export type SkullShape = 'oval' | 'round' | 'square' | 'long' | 'heart';
export type EyeShape = 'almond' | 'round' | 'wide' | 'hooded' | 'narrow';
export type NoseShape = 'straight' | 'button' | 'broad' | 'aquiline' | 'upturned';
export type MouthShape = 'neutral' | 'full' | 'thin' | 'wide' | 'cupid';
export type HairStyle =
  | 'none'
  | 'short_straight'
  | 'wavy'
  | 'bangs'
  | 'messy'
  | 'long_straight'
  | 'curly'
  | 'afro'
  | 'braids'
  | 'dreadlocks';

export type AgeGroup =
  | 'infant'
  | 'baby'
  | 'toddler'
  | 'child'
  | 'preteen'
  | 'teen'
  | 'young_adult'
  | 'adult'
  | 'elder';

export type LightingEnvironment = 'studio' | 'daylight' | 'dramatic' | 'portrait';

export type BodyBuild = 'slim' | 'average' | 'athletic' | 'curvy' | 'broad';
export type BodyGender = 'male' | 'female' | 'neutral';
export type TopStyle = 'none' | 'tshirt' | 'sweater' | 'jacket';
export type BottomStyle = 'none' | 'pants' | 'shorts';
export type ShoeStyle = 'none' | 'sneakers' | 'boots' | 'loafers';
export type AccessoryType = 'glasses' | 'cap' | 'necklace';

export type MaterialCategory =
  | 'skin'
  | 'hair'
  | 'fabric'
  | 'knit'
  | 'denim'
  | 'leather'
  | 'metal'
  | 'wood'
  | 'plastic'
  | 'glass'
  | 'stone'
  | 'nature';

export type ObjectCategory =
  | 'buildings'
  | 'vehicles'
  | 'furniture'
  | 'electronics'
  | 'tools'
  | 'everyday'
  | 'animals'
  | 'creatures'
  | 'nature';

export type VisemeKey = 'A' | 'E' | 'I' | 'O' | 'U' | 'F' | 'V' | 'M' | 'P' | 'B';

export type ExpressionKey =
  | 'jawOpen'
  | 'mouthOpen'
  | 'mouthSmile'
  | 'mouthFrown'
  | 'mouthPucker'
  | 'mouthWide'
  | 'browUp'
  | 'browFurrow'
  | 'eyeBlinkLeft'
  | 'eyeBlinkRight'
  | 'cheekPuff';

export type FacialTargetName = ExpressionKey | `viseme_${VisemeKey}`;

export type AnimationName =
  | 'idle'
  | 'walk'
  | 'run'
  | 'wave'
  | 'talk'
  | 'head_turn'
  | 'interact'
  | 'sit';

export interface HeadParams {
  skullShape: SkullShape;
  width: number;       // 0.85 .. 1.2
  height: number;      // 0.85 .. 1.2
  depth: number;       // 0.85 .. 1.2
  jawWidth: number;    // 0.75 .. 1.25
  chinLength: number;  // 0.75 .. 1.25
  cheekboneFullness: number; // 0.0 .. 1.0
  foreheadHeight: number;    // 0.8 .. 1.2
  foreheadSlope?: number;    // -0.5 .. 0.8 (vertical/bossing negative to sloped positive)
  earSize: number;     // 0.7 .. 1.4
  earAngle: number;    // 0.0 .. 1.0
  earPosition?: number; // -1.0 .. 1.0 (vertical ear position adjustment)
}

export interface EyeParams {
  size: number;        // 0.7 .. 1.4
  shape: EyeShape;
  color: string;       // hex iris color
  spacing: number;     // 0.8 .. 1.25
  verticalOffset: number; // -0.02 .. 0.02
  browThickness: number;  // 0.6 .. 1.6
  browArch: number;       // 0.0 .. 1.0
  browColor: string;
}

export interface NoseParams {
  shape: NoseShape;
  width: number;       // 0.7 .. 1.4
  length: number;      // 0.75 .. 1.3
  bridgeHeight: number;// 0.6 .. 1.4
  tipLift: number;     // -0.4 .. 0.6
}

export interface MouthParams {
  shape: MouthShape;
  width: number;       // 0.75 .. 1.3
  lipThickness: number;// 0.6 .. 1.6
  verticalOffset: number; // -0.015 .. 0.015
  lipColor: string;
}

export interface HairParams {
  style: HairStyle;
  length: number;      // 0.4 .. 1.5
  density: number;     // 0.4 .. 1.3
  volume: number;      // 0.7 .. 1.5
  curlSize: number;    // 0.5 .. 1.6
  color: string;
  secondaryColor?: string;
}

export interface BodyParams {
  gender?: BodyGender;   // anatomical sexual dimorphism (defaults to 'male' for human presets if omitted)
  age?: number;          // continuous age in years (0.25 .. 95)
  ageGroup?: AgeGroup;   // discrete life stage selector
  height: number;        // 0.65 .. 2.05 (meters)
  build: BodyBuild;
  shoulderWidth: number; // 0.8 .. 1.25
  chestDepth: number;    // 0.8 .. 1.25
  waistWidth: number;    // 0.75 .. 1.3
  hipWidth: number;      // 0.8 .. 1.3
  limbLength: number;    // 0.85 .. 1.15
  headScale: number;     // 0.8 .. 1.35 (higher for youth/stylized)
  skinColor: string;
  skinRoughness: number; // 0.38 .. 0.72
  skinToneVariation: number; // 0 .. 1
}

export interface ClothingParams {
  top: {
    style: TopStyle;
    color: string;
    secondaryColor: string;
    material: MaterialCategory;
    sleeveLength: number; // 0.25 .. 1.0
    fit: number;          // 0.0 .. 1.0 (slim .. loose)
  };
  bottom: {
    style: BottomStyle;
    color: string;
    material: MaterialCategory;
    length: number;       // 0.35 .. 1.0
    fit: number;          // 0.0 .. 1.0
  };
  shoes: {
    style: ShoeStyle;
    color: string;
    soleColor: string;
  };
  accessories: AccessoryType[];
  accessoryColor: string;
}

export interface CharacterSpec {
  id: string;
  name: string;
  archetype: 'human' | 'youth' | 'stylized' | 'fantastic';
  head: HeadParams;
  eyes: EyeParams;
  nose: NoseParams;
  mouth: MouthParams;
  hair: HairParams;
  body: BodyParams;
  clothing: ClothingParams;
}

export interface ObjectSpec {
  id: string;
  name: string;
  category: ObjectCategory;
  variant: string;
  primaryColor: string;
  secondaryColor: string;
  material: MaterialCategory;
  scale: number;
  detailLevel: number; // 0.5 .. 1.5
}

export interface FacialState {
  influences: Record<FacialTargetName, number>;
  eyeLookX: number; // -1 .. 1
  eyeLookY: number; // -1 .. 1
  autoBlink: boolean;
}

export interface LipSyncKeyframe {
  time: number; // seconds
  viseme: VisemeKey;
  weight: number;
  phoneme?: string;
  jawOpen?: number;        // 0 .. 1
  lipSpread?: number;      // -1 (round) .. 1 (spread)
  upperLipLift?: number;   // 0 .. 1
  lowerLipTuck?: number;   // 0 .. 1 (F/V)
  tongueLift?: number;     // 0 .. 1 (L/T/D/N/R/S/Z)
  tongueProtrude?: number; // 0 .. 1
  lipPress?: number;       // 0 .. 1 (M/P/B)
  duration?: number;       // phoneme hold duration (s)
}

export interface LipSyncArticulation {
  visemes: Record<VisemeKey, number>;
  phoneme: string;
  jawOpen: number;
  lipSpread: number;
  upperLipLift: number;
  lowerLipTuck: number;
  tongueLift: number;
  tongueProtrude: number;
  lipPress: number;
}

export type ExpressionPresetId =
  | 'closed'
  | 'open_light'
  | 'open_medium'
  | 'open_wide'
  | 'smile_teeth'
  | 'laugh'
  | 'sad'
  | 'angry'
  | 'surprise'
  | 'disgust'
  | 'fear';

export interface MouthDiagnosticMetrics {
  jawAngleDeg: number;
  lipOpeningMm: number;
  upperTeethVisiblePct: number;
  lowerTeethVisiblePct: number;
  tongueState: 'repos' | 'élevée' | 'avant' | 'basse';
  activePhoneme: string;
  teethLipClearanceOk: boolean;
  tongueTeethClearanceOk: boolean;
  dentitionStage: 'infant_gums' | 'baby_primary' | 'child_mixed' | 'adult_full' | 'elder_full';
  toothCountPerArch: number;
}

export interface LipSyncSequence {
  text?: string;
  duration: number;
  keyframes: LipSyncKeyframe[];
}

export interface InspectionIssue {
  severity: 'ok' | 'warning' | 'error';
  area: 'geometry' | 'proportions' | 'normals' | 'skeleton' | 'skinning' | 'facial' | 'hair' | 'materials' | 'performance';
  message: string;
  metric?: string;
}

export interface MeshTopologySummary {
  meshName: string;
  vertices: number;
  triangles: number;
  degenerateTriangles: number;
  zeroLengthNormals: number;
  nonUnitNormals: number;
  invertedNormals: number;
  microTriangles: number;
  degenerateIndices: number[];
  degeneratePositions: Array<[number, number, number]>;
  badNormalIndices: number[];
  badNormalPositions: Array<[number, number, number]>;
  probableOrigin: string;
}

export interface VisemeFunctionalResult {
  viseme: VisemeKey;
  morphIndex: number;
  present: boolean;
  movedVertices: number;
  maxDisplacementMm: number;
  meanDisplacementMm: number;
  jawAngleDeg: number;
  lipOpeningMm: number;
  mouthShapeDeltaMm: number;
  teethLipClearanceOk: boolean;
  tongueTeethClearanceOk: boolean;
  passed: boolean;
}

export interface MeshSkinningDiagnostic {
  meshName: string;
  bindingType: 'deformable' | 'bone_parented' | 'hair';
  isSkinnedMesh: boolean;
  hasSkinAttributes: boolean;
  vertexCount: number;
  unweightedVertices: number;
  unnormalizedVertices: number;
  invalidBoneIndexCount: number;
  validPct: number;
  parentBoneName?: string;
  passed: boolean;
}

export interface SkinningAuditReport {
  totalDeformableMeshes: number;
  boundDeformableMeshes: number;
  unboundDeformableMeshes: string[];
  totalDeformableVertices: number;
  unweightedVertices: number;
  unnormalizedVertices: number;
  invalidBoneIndexCount: number;
  coveragePct: number;
  passed: boolean;
  meshes: MeshSkinningDiagnostic[];
}

export interface NormalsAuditReport {
  missingNormalMeshes: string[];
  zeroLengthNormals: number;
  nonUnitNormals: number;
  invertedNormals: number;
  passed: boolean;
}

export interface HairDiagnosticReport {
  style: string;
  meshCount: number;
  redundantEmptyMeshes: number;
  follicleCount: number;
  strandCount: number;
  instancedCoilCount: number;
  totalTriangles: number;
  totalVertices: number;
  degenerateTriangles: number;
  zeroLengthNormals: number;
  invertedNormals: number;
  missingVertexColors: number;
  meanRootErrorMm: number;
  maxRootErrorMm: number;
  surfaceCoveragePct: number;
  exposedGapCount: number;
  clumpingIndex: number;
  coverageByView: {
    front: number;
    profileLeft: number;
    profileRight: number;
    back: number;
    top: number;
    nape: number;
  };
  overallCoveragePct: number;
  hairVisualScore: number;
  parentedToHeadBone: boolean;
  skeletonBonesIntact: number;
  morphTargetsIntact: number;
  passed: boolean;
  notes: string[];
}

export interface VisualQualityBreakdown {
  anatomyProportions: number; // 0..20
  facialStructure: number;    // 0..25
  hairRealism: number;        // 0..25
  clothingAndMaterials: number; // 0..15
  skinShading: number;        // 0..15
}

export interface InspectionReport {
  timestamp: string;
  targetName: string;
  meshCount: number;
  vertexCount: number;
  triangleCount: number;
  drawCallsEstimate: number;
  materialCount: number;
  textureCount: number;
  boneCount: number;
  fingerBoneCount: number;
  morphTargetNames: string[];
  visemesPresent: VisemeKey[];
  proportions: {
    totalHeightM: number;
    headToBodyRatio: number;
    shoulderToHeightRatio: number;
    armSpanToHeightRatio: number;
  };
  skinningCoveragePct: number;
  degenerateTriangles: number;
  zeroLengthNormals: number;
  nonUnitNormals: number;
  invertedNormals: number;
  score: number; // alias of technicalScore for backwards compatibility
  technicalScore: number; // 0..100 topology, skinning, normals, viseme actuation, rig integrity
  visualScore: number; // 0..100 anatomical proportions, facial volume, hair 3D coverage, materials
  visualBreakdown: VisualQualityBreakdown;
  meshDiagnostics: MeshTopologySummary[];
  visemeTests: VisemeFunctionalResult[];
  skinningReport: SkinningAuditReport;
  normalsReport: NormalsAuditReport;
  hairReport: HairDiagnosticReport;
  issues: InspectionIssue[];
}

export interface CommandSchema {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export interface SavedProject {
  id: string;
  name: string;
  updatedAt: string;
  character: CharacterSpec;
  objects: ObjectSpec[];
  animation: AnimationName;
}

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends object
    ? T[K] extends Array<infer U>
      ? Array<U>
      : DeepPartial<T[K]>
    : T[K];
};

export const ALL_VISEMES: VisemeKey[] = ['A', 'E', 'I', 'O', 'U', 'F', 'V', 'M', 'P', 'B'];

export const ALL_EXPRESSIONS: ExpressionKey[] = [
  'jawOpen',
  'mouthOpen',
  'mouthSmile',
  'mouthFrown',
  'mouthPucker',
  'mouthWide',
  'browUp',
  'browFurrow',
  'eyeBlinkLeft',
  'eyeBlinkRight',
  'cheekPuff',
];

export const ALL_FACIAL_TARGETS: FacialTargetName[] = [
  ...ALL_EXPRESSIONS,
  ...ALL_VISEMES.map((v) => `viseme_${v}` as FacialTargetName),
];

export function createNeutralFacialState(): FacialState {
  const influences = {} as Record<FacialTargetName, number>;
  for (const name of ALL_FACIAL_TARGETS) {
    influences[name] = 0;
  }
  return {
    influences,
    eyeLookX: 0,
    eyeLookY: 0,
    autoBlink: true,
  };
}

export function deepMerge<T>(target: T, patch: DeepPartial<T>): T {
  const output: Record<string, unknown> = { ...(target as Record<string, unknown>) };
  const source = patch as Record<string, unknown>;
  for (const key of Object.keys(source)) {
    const val = source[key];
    if (val === undefined) continue;
    const prev = output[key];
    if (
      val !== null &&
      typeof val === 'object' &&
      !Array.isArray(val) &&
      prev !== null &&
      typeof prev === 'object' &&
      !Array.isArray(prev)
    ) {
      output[key] = deepMerge(prev, val as DeepPartial<typeof prev>);
    } else {
      output[key] = Array.isArray(val) ? [...val] : val;
    }
  }
  return output as T;
}
