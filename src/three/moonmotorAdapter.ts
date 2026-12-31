import * as THREE from 'three';
import {
  applyFacialInfluences,
  buildCharacterModel,
  type BuiltCharacter,
} from './moonmotor/CharacterEngine';
import { inspectCharacter } from './moonmotor/InspectionEngine';
import { MaterialEngine } from './moonmotor/MaterialEngine';
import { resolveQualityConfig } from './moonmotor/QualityProfile';
import {
  createNeutralFacialState,
  type AccessoryType,
  type BodyBuild,
  type BottomStyle,
  type CharacterSpec,
  type FacialTargetName,
  type HairStyle as MoonHairStyle,
  type InspectionReport,
  type NoseShape,
  type SkullShape,
  type TopStyle,
} from './moonmotor/types';
import {
  applySculptStrokesToGeometry,
  taubinSmoothGeometry,
  type SerializableSculptStroke,
} from './sculpt';
import type {
  CameraFocusPart,
  CharacterConfig,
  CharacterSculptStroke,
  ExpressionType,
  MouthViseme,
} from '../types/studio';
import type { CharacterRig } from './models';

export interface MoonmotorRigHandle {
  built: BuiltCharacter;
  spec: CharacterSpec;
  worldScale: number;
  baseHipsY: number;
  baseBonesRot: Map<string, THREE.Euler>;
  restArmDownZ: number;
  inspect: () => InspectionReport;
  setFacial: (
    expr: ExpressionType,
    viseme: MouthViseme,
    talkStrength: number,
    blinkAmount: number,
    lookX: number,
    lookY: number,
    extraTargets?: Record<string, number>
  ) => void;
  applySculptEdits: (edits: CharacterSculptStroke[]) => { appliedCount: number; affectedVertices: number };
  smoothPart: (part: CameraFocusPart | 'head' | 'body', iterations?: number) => void;
  getPartWorldPosition: (part: CameraFocusPart) => THREE.Vector3;
  getTargetMeshForPart: (part?: string) => THREE.SkinnedMesh;
  dispose: () => void;
}

const sharedMaterialEngine = new MaterialEngine();
const MOONBLOC_TARGET_HEIGHT = 2.68;

function mapHairStyle(style: CharacterConfig['hairStyle']): MoonHairStyle {
  switch (style) {
    case 'curly_afro':
      return 'curly';
    case 'afro':
      return 'afro';
    case 'braids':
      return 'braids';
    case 'dreads':
    case 'twists':
      return 'dreadlocks';
    case 'buzzed_fade':
    case 'fade_top':
    case 'flattop':
    default:
      return 'short_straight';
  }
}

function mapSkullShape(shape?: string): SkullShape {
  if (shape === 'round') return 'round';
  if (shape === 'angular') return 'square';
  if (shape === 'heart') return 'heart';
  return 'oval';
}

function mapNoseShape(shape?: string): NoseShape {
  if (shape === 'button') return 'button';
  if (shape === 'wide') return 'broad';
  return 'straight';
}

function mapBodyBuild(build?: string): BodyBuild {
  if (build === 'slim_tall' || build === 'slender') return 'slim';
  if (build === 'athletic') return 'athletic';
  if (build === 'broad') return 'broad';
  if (build === 'curvy') return 'curvy';
  return 'average';
}

function mapTopStyle(pattern: CharacterConfig['shirtPattern']): TopStyle {
  if (pattern === 'sweatshirt' || pattern === 'hoodie' || pattern === 'traditional') {
    return 'sweater';
  }
  if (
    pattern === 'jacket' ||
    pattern === 'coat' ||
    pattern === 'blazer' ||
    pattern === 'suit' ||
    pattern === 'tuxedo' ||
    pattern === 'royal' ||
    pattern === 'mayor' ||
    pattern === 'uniform'
  ) {
    return 'jacket';
  }
  return 'tshirt';
}

function mapBottomStyle(bottom?: CharacterConfig['bottomStyle']): BottomStyle {
  if (bottom === 'shorts' || bottom === 'denim_shorts') return 'shorts';
  return 'pants';
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function darkenHex(hex: string, factor = 0.72): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(factor);
  return `#${c.getHexString()}`;
}

export function characterConfigToMoonmotorSpec(cfg: CharacterConfig): CharacterSpec {
  const m = cfg.morph ?? {};
  const isSlimTall = m.bodyBuild === 'slim_tall';
  const heightMeters = isSlimTall ? 1.84 : m.bodyBuild === 'curvy' ? 1.68 : 1.76;
  const hairStyle = mapHairStyle(cfg.hairStyle);
  const accessories: AccessoryType[] = [];
  if (cfg.glasses && cfg.glasses !== 'none') accessories.push('glasses');
  if (cfg.hat === 'cap' || cfg.hat === 'bucket' || cfg.hat === 'beret' || cfg.hat === 'fedora') {
    accessories.push('cap');
  }

  const topStyle = mapTopStyle(cfg.shirtPattern);
  const bottomStyle = mapBottomStyle(cfg.bottomStyle);
  const topMaterial =
    cfg.shirtPattern === 'sweatshirt' || cfg.shirtPattern === 'hoodie'
      ? 'knit'
      : cfg.shirtPattern === 'jacket' || cfg.shirtPattern === 'coat'
      ? 'fabric'
      : 'fabric';
  const bottomMaterial =
    cfg.bottomStyle === 'denim_shorts'
      ? 'denim'
      : cfg.bottomStyle === 'suit_pants'
      ? 'fabric'
      : 'denim';

  return {
    id: cfg.id,
    name: cfg.name || 'Personnage',
    archetype: m.bodyBuild === 'pixar' ? 'stylized' : 'human',
    head: {
      skullShape: mapSkullShape(m.headShape),
      width: clamp(0.98 * (m.jawWidth ? 0.92 + m.jawWidth * 0.08 : 1), 0.85, 1.2),
      height: clamp(1.0, 0.85, 1.2),
      depth: clamp(1.0, 0.85, 1.2),
      jawWidth: clamp(m.jawWidth ?? 0.96, 0.75, 1.25),
      chinLength: clamp(1.0, 0.75, 1.25),
      cheekboneFullness: m.bodyBuild === 'pixar' ? 0.78 : isSlimTall ? 0.48 : 0.62,
      foreheadHeight: 1.0,
      foreheadSlope: 0.0,
      earSize: clamp(m.earSize ?? 1.02, 0.7, 1.4),
      earAngle: 0.38,
      earPosition: 0,
    },
    eyes: {
      size: clamp(m.eyeSize ?? (m.bodyBuild === 'pixar' ? 1.18 : 1.04), 0.7, 1.4),
      shape: m.bodyBuild === 'pixar' ? 'wide' : 'almond',
      color: m.eyeColor || '#4a3222',
      spacing: 1.0,
      verticalOffset: 0,
      browThickness: clamp(m.browThickness ?? 1.0, 0.6, 1.6),
      browArch: 0.42,
      browColor: cfg.hairColor || '#1e1612',
    },
    nose: {
      shape: mapNoseShape(m.noseShape),
      width: clamp(m.noseSize ?? 1.0, 0.7, 1.4),
      length: clamp(0.98 * (m.noseSize ?? 1.0), 0.75, 1.3),
      bridgeHeight: isSlimTall ? 1.12 : 0.98,
      tipLift: m.noseShape === 'button' ? 0.25 : 0.05,
    },
    mouth: {
      shape: (m.lipFullness ?? 1) > 1.12 ? 'full' : 'neutral',
      width: 1.02,
      lipThickness: clamp(m.lipFullness ?? 1.05, 0.6, 1.6),
      verticalOffset: 0,
      lipColor: darkenHex(cfg.skinColor || '#c58c65', 0.78),
    },
    hair: {
      style: hairStyle,
      length:
        cfg.hairStyle === 'buzzed_fade'
          ? 0.42
          : cfg.hairStyle === 'curly_afro'
          ? 0.76
          : cfg.hairStyle === 'afro'
          ? 1.05
          : cfg.hairStyle === 'braids' || cfg.hairStyle === 'dreads'
          ? 1.18
          : 0.56,
      density: cfg.hairStyle === 'buzzed_fade' ? 0.75 : 1.05,
      volume:
        cfg.hairStyle === 'afro'
          ? 1.32
          : cfg.hairStyle === 'curly_afro'
          ? 1.18
          : cfg.hairStyle === 'buzzed_fade'
          ? 0.72
          : 0.95,
      curlSize: cfg.hairStyle === 'curly_afro' ? 1.25 : cfg.hairStyle === 'afro' ? 1.35 : 0.9,
      color: cfg.hairColor || '#1c1512',
      secondaryColor: darkenHex(cfg.hairColor || '#1c1512', 0.65),
    },
    body: {
      gender:
        m.bodyBuild === 'curvy' || cfg.bottomStyle === 'skirt' || cfg.bottomStyle === 'dress' || cfg.bottomStyle === 'wedding_dress'
          ? 'female'
          : 'male',
      age: 23,
      ageGroup: 'young_adult',
      height: heightMeters,
      build: mapBodyBuild(m.bodyBuild),
      shoulderWidth: clamp(m.shoulderWidth ?? 1.0, 0.8, 1.25),
      chestDepth: 1.0,
      waistWidth: clamp(m.waistRatio ?? 0.98, 0.75, 1.3),
      hipWidth: clamp(m.hipWidth ?? 1.0, 0.8, 1.3),
      limbLength: clamp(m.legLength ?? (isSlimTall ? 1.08 : 1.0), 0.85, 1.15),
      headScale: m.bodyBuild === 'pixar' ? 1.18 : 1.02,
      skinColor: cfg.skinColor || '#c58c65',
      skinRoughness: 0.52,
      skinToneVariation: 0.38,
    },
    clothing: {
      top: {
        style: topStyle,
        color: cfg.shirtColor || '#8d9299',
        secondaryColor: cfg.shirtAccentColor || darkenHex(cfg.shirtColor || '#8d9299', 0.78),
        material: topMaterial,
        sleeveLength:
          cfg.shirtPattern === 'tank'
            ? 0.25
            : cfg.shirtPattern === 'sweatshirt' || cfg.shirtPattern === 'hoodie' || cfg.shirtPattern === 'jacket' || cfg.shirtPattern === 'suit'
            ? 0.96
            : 0.42,
        fit: cfg.shirtPattern === 'sweatshirt' || cfg.shirtPattern === 'hoodie' ? 0.68 : 0.34,
      },
      bottom: {
        style: bottomStyle,
        color: cfg.pantsColor || '#465d78',
        material: bottomMaterial,
        length: bottomStyle === 'shorts' ? 0.48 : 0.96,
        fit: bottomStyle === 'shorts' ? 0.52 : 0.36,
      },
      shoes: {
        style: cfg.shirtPattern === 'suit' || cfg.shirtPattern === 'tuxedo' ? 'loafers' : 'sneakers',
        color: cfg.shoeColor || '#f2f4f7',
        soleColor: '#e6e8ec',
      },
      accessories,
      accessoryColor: '#1f2937',
    },
  };
}

function mapExpressionAndVisemeToInfluences(
  expr: ExpressionType,
  viseme: MouthViseme,
  talkStrength: number,
  blinkAmount: number,
  extraTargets?: Record<string, number>
): Record<FacialTargetName, number> {
  const inf = createNeutralFacialState().influences;

  switch (expr) {
    case 'happy':
      inf.mouthSmile = 0.72;
      inf.browUp = 0.2;
      break;
    case 'laugh':
      inf.mouthSmile = 0.95;
      inf.mouthOpen = 0.62;
      inf.jawOpen = 0.55;
      inf.browUp = 0.3;
      break;
    case 'excited':
      inf.mouthSmile = 0.85;
      inf.browUp = 0.52;
      inf.mouthOpen = 0.35;
      break;
    case 'love':
      inf.mouthSmile = 0.68;
      inf.cheekPuff = 0.22;
      inf.browUp = 0.16;
      break;
    case 'cool':
      inf.mouthSmile = 0.34;
      break;
    case 'thinking':
      inf.browFurrow = 0.38;
      inf.mouthPucker = 0.24;
      break;
    case 'shocked':
      inf.jawOpen = 0.66;
      inf.mouthOpen = 0.72;
      inf.browUp = 0.92;
      break;
    case 'scared':
      inf.jawOpen = 0.44;
      inf.mouthFrown = 0.55;
      inf.browUp = 0.75;
      inf.browFurrow = 0.4;
      break;
    case 'angry':
      inf.browFurrow = 0.95;
      inf.mouthFrown = 0.72;
      break;
    case 'sad':
      inf.mouthFrown = 0.78;
      inf.browUp = 0.32;
      break;
    case 'cry':
      inf.mouthFrown = 0.9;
      inf.jawOpen = 0.32;
      inf.browFurrow = 0.55;
      inf.eyeBlinkLeft = 0.45;
      inf.eyeBlinkRight = 0.45;
      break;
    case 'sleepy':
      inf.eyeBlinkLeft = 0.55;
      inf.eyeBlinkRight = 0.55;
      break;
    case 'dizzy':
      inf.mouthPucker = 0.3;
      inf.browUp = 0.42;
      break;
    case 'talk':
      inf.mouthSmile = 0.22;
      break;
    case 'curious':
    default:
      inf.browUp = 0.18;
      inf.mouthSmile = 0.18;
      break;
  }

  if (talkStrength > 0.02) {
    const t = clamp(talkStrength, 0, 1);
    switch (viseme) {
      case 'closed_m':
        inf.viseme_M = Math.max(inf.viseme_M, 0.9 * t);
        break;
      case 'slight':
        inf.viseme_E = Math.max(inf.viseme_E, 0.42 * t);
        inf.mouthOpen = Math.max(inf.mouthOpen, 0.22 * t);
        break;
      case 'mid':
        inf.viseme_A = Math.max(inf.viseme_A, 0.46 * t);
        inf.jawOpen = Math.max(inf.jawOpen, 0.38 * t);
        break;
      case 'wide_a':
        inf.viseme_A = Math.max(inf.viseme_A, 0.92 * t);
        inf.jawOpen = Math.max(inf.jawOpen, 0.78 * t);
        break;
      case 'round_o':
        inf.viseme_O = Math.max(inf.viseme_O, 0.9 * t);
        inf.mouthPucker = Math.max(inf.mouthPucker, 0.4 * t);
        break;
      case 'teeth_f':
        inf.viseme_F = Math.max(inf.viseme_F, 0.85 * t);
        break;
      case 'smile_talk':
        inf.viseme_I = Math.max(inf.viseme_I, 0.82 * t);
        inf.mouthSmile = Math.max(inf.mouthSmile, 0.5 * t);
        break;
      case 'shout':
        inf.viseme_A = Math.max(inf.viseme_A, 1.0 * t);
        inf.jawOpen = Math.max(inf.jawOpen, 0.95 * t);
        inf.mouthWide = Math.max(inf.mouthWide, 0.5 * t);
        break;
      default:
        break;
    }
  }

  inf.eyeBlinkLeft = Math.max(inf.eyeBlinkLeft, clamp(blinkAmount, 0, 1));
  inf.eyeBlinkRight = Math.max(inf.eyeBlinkRight, clamp(blinkAmount, 0, 1));

  if (extraTargets) {
    for (const [k, v] of Object.entries(extraTargets)) {
      if (k in inf && typeof v === 'number' && Number.isFinite(v)) {
        inf[k as FacialTargetName] = clamp(v, 0, 1);
      }
    }
  }

  return inf;
}

function isHeadSculptPart(part?: string): boolean {
  if (!part) return true;
  return ['head', 'face', 'eyes', 'nose', 'mouth', 'ears', 'jaw', 'cheeks', 'forehead', 'chin', 'lips'].includes(part);
}

/**
 * Creates a Moonbloc CharacterRig backed by the ported Moonmotor engine,
 * with live mttc sculpting on head/body geometries and full InspectionEngine support.
 */
export function createMoonmotorCharacterRig(
  config: CharacterConfig,
  index: number
): CharacterRig {
  const root = new THREE.Group();
  root.name = `MoonmotorRig_${config.id}`;
  root.position.set(config.x, 0, config.z);
  root.rotation.y = config.rotationY;
  root.scale.setScalar(config.scale);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const spec = characterConfigToMoonmotorSpec(config);
  const quality = resolveQualityConfig('balanced');
  const built = buildCharacterModel(spec, sharedMaterialEngine, quality);

  // Uniformly scale Moonmotor real-world meters (~1.75m) to match Moonbloc studio world scale (~2.68u)
  const rawHeight = Math.max(0.8, built.landmarks.hipsY * 2 || spec.body.height);
  const worldScale = MOONBLOC_TARGET_HEIGHT / spec.body.height;
  built.root.scale.setScalar(worldScale);

  // Ensure exact ground contact flush at y = 0
  built.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(built.root);
  if (Number.isFinite(box.min.y) && Math.abs(box.min.y) > 0.0005) {
    built.root.position.y -= box.min.y;
  }

  // Ensure shadow flags on all generated meshes
  built.root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  // Apply any saved MCP/user mttc sculpt strokes onto head or body meshes
  const getTargetMeshForPart = (part?: string): THREE.SkinnedMesh =>
    isHeadSculptPart(part) ? built.headMesh : built.bodyMesh;

  if (config.sculptEdits && config.sculptEdits.length > 0) {
    const headEdits: SerializableSculptStroke[] = [];
    const bodyEdits: SerializableSculptStroke[] = [];
    for (const st of config.sculptEdits) {
      if (isHeadSculptPart(st.part)) {
        headEdits.push({ ...st, normalized: st.normalized ?? true });
      } else {
        bodyEdits.push({ ...st, normalized: st.normalized ?? true });
      }
    }
    if (headEdits.length > 0) {
      applySculptStrokesToGeometry(built.headMesh.geometry, headEdits);
    }
    if (bodyEdits.length > 0) {
      applySculptStrokesToGeometry(built.bodyMesh.geometry, bodyEdits);
    }
  }

  // Capture base bone rotations so StudioEngine can blend procedural clips cleanly
  const baseBonesRot = new Map<string, THREE.Euler>();
  built.rig.bonesByName.forEach((bone, name) => {
    baseBonesRot.set(name, bone.rotation.clone());
  });
  const hipsBone = built.rig.bonesByName.get('Hips');
  const baseHipsY = hipsBone ? hipsBone.position.y : rawHeight * 0.5;

  bodyPivot.add(built.root);

  // Subtle selection ring on the ground
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(0.56, 0.72, 48),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    })
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.03;
  selectionRing.visible = false;
  root.add(selectionRing);

  // Invisible layer-1 hitbox for raycast selection in StudioEngine
  const hitbox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.58, 0.58, MOONBLOC_TARGET_HEIGHT, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitbox.position.y = MOONBLOC_TARGET_HEIGHT * 0.5;
  hitbox.userData.charId = config.id;
  hitbox.layers.set(1);
  root.add(hitbox);

  // Dummy compatibility pivots & materials (never drawn visibly over Moonmotor mesh)
  const headPivot = new THREE.Group();
  const leftArmPivot = new THREE.Group();
  const rightArmPivot = new THREE.Group();
  const leftLegPivot = new THREE.Group();
  const rightLegPivot = new THREE.Group();
  const dummyFaceMat = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0 });
  const dummyMouthMat = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0 });
  const dummyMouthDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), dummyMouthMat);
  dummyMouthDecal.visible = false;
  const dummyTex = new THREE.CanvasTexture(document.createElement('canvas'));

  const getPartWorldPosition = (part: CameraFocusPart): THREE.Vector3 => {
    root.updateMatrixWorld(true);
    const out = new THREE.Vector3();
    const headBone = built.rig.bonesByName.get('Head');
    const neckBone = built.rig.bonesByName.get('Neck');
    const spine2Bone = built.rig.bonesByName.get('Spine2');
    const hips = built.rig.bonesByName.get('Hips');
    const leftHand = built.rig.bonesByName.get('LeftHand');
    const rightHand = built.rig.bonesByName.get('RightHand');
    const leftLeg = built.rig.bonesByName.get('LeftLeg');
    const rightLeg = built.rig.bonesByName.get('RightLeg');
    const leftFoot = built.rig.bonesByName.get('LeftFoot');
    const rightFoot = built.rig.bonesByName.get('RightFoot');
    const headH = built.headHeight * worldScale * config.scale;
    const headD = built.headDepth * worldScale * config.scale;
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()));
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()));

    switch (part) {
      case 'head':
        if (headBone) headBone.getWorldPosition(out);
        else out.setFromMatrixPosition(root.matrixWorld).add(new THREE.Vector3(0, 2.35 * config.scale, 0));
        out.y += headH * 0.25;
        return out;
      case 'face':
        if (headBone) headBone.getWorldPosition(out);
        else out.setFromMatrixPosition(root.matrixWorld).add(new THREE.Vector3(0, 2.3 * config.scale, 0));
        out.y += headH * 0.22;
        out.addScaledVector(forward, headD * 0.35);
        return out;
      case 'eyes':
        if (headBone) headBone.getWorldPosition(out);
        out.y += headH * 0.32;
        out.addScaledVector(forward, headD * 0.42);
        return out;
      case 'nose':
        if (headBone) headBone.getWorldPosition(out);
        out.y += headH * 0.2;
        out.addScaledVector(forward, headD * 0.52);
        return out;
      case 'mouth':
        if (headBone) headBone.getWorldPosition(out);
        out.y += headH * 0.08;
        out.addScaledVector(forward, headD * 0.48);
        return out;
      case 'ears':
        if (headBone) headBone.getWorldPosition(out);
        out.y += headH * 0.22;
        out.addScaledVector(right, built.headWidth * worldScale * 0.55 * config.scale);
        return out;
      case 'hair':
        if (headBone) headBone.getWorldPosition(out);
        out.y += headH * 0.58;
        return out;
      case 'torso':
        if (spine2Bone) spine2Bone.getWorldPosition(out);
        else if (neckBone) neckBone.getWorldPosition(out);
        else out.setFromMatrixPosition(root.matrixWorld).add(new THREE.Vector3(0, 1.65 * config.scale, 0));
        return out;
      case 'hands':
      case 'prop': {
        const p1 = new THREE.Vector3();
        const p2 = new THREE.Vector3();
        if (rightHand && leftHand) {
          rightHand.getWorldPosition(p1);
          leftHand.getWorldPosition(p2);
          return part === 'prop' ? p1 : p1.lerp(p2, 0.5);
        }
        if (rightHand) return rightHand.getWorldPosition(out);
        return out.setFromMatrixPosition(root.matrixWorld).add(new THREE.Vector3(0.45 * config.scale, 1.4 * config.scale, 0.2 * config.scale));
      }
      case 'legs': {
        if (leftLeg && rightLeg) {
          const p1 = new THREE.Vector3();
          const p2 = new THREE.Vector3();
          leftLeg.getWorldPosition(p1);
          rightLeg.getWorldPosition(p2);
          return p1.lerp(p2, 0.5);
        }
        return out.setFromMatrixPosition(root.matrixWorld).add(new THREE.Vector3(0, 0.72 * config.scale, 0));
      }
      case 'feet': {
        if (leftFoot && rightFoot) {
          const p1 = new THREE.Vector3();
          const p2 = new THREE.Vector3();
          leftFoot.getWorldPosition(p1);
          rightFoot.getWorldPosition(p2);
          return p1.lerp(p2, 0.5);
        }
        return out.setFromMatrixPosition(root.matrixWorld).add(new THREE.Vector3(0, 0.16 * config.scale, 0));
      }
      case 'full':
      default:
        if (hips) {
          hips.getWorldPosition(out);
          out.y += 0.2 * config.scale;
          return out;
        }
        return out.setFromMatrixPosition(root.matrixWorld).add(new THREE.Vector3(0, 1.45 * config.scale, 0));
    }
  };

  const moonmotorHandle: MoonmotorRigHandle = {
    built,
    spec,
    worldScale,
    baseHipsY,
    baseBonesRot,
    restArmDownZ: 0,
    inspect: () => inspectCharacter(built, config.name || config.id),
    setFacial: (expr, viseme, talkStrength, blinkAmount, lookX, lookY, extraTargets) => {
      const merged = { ...(config.facialTargets ?? {}), ...(extraTargets ?? {}) };
      const influences = mapExpressionAndVisemeToInfluences(expr, viseme, talkStrength, blinkAmount, merged);
      applyFacialInfluences(built, influences, lookX, lookY);
    },
    applySculptEdits: (edits) => {
      const headEdits: SerializableSculptStroke[] = [];
      const bodyEdits: SerializableSculptStroke[] = [];
      for (const st of edits) {
        if (isHeadSculptPart(st.part)) {
          headEdits.push({ ...st, normalized: st.normalized ?? true });
        } else {
          bodyEdits.push({ ...st, normalized: st.normalized ?? true });
        }
      }
      let appliedCount = 0;
      let affectedVertices = 0;
      if (headEdits.length > 0) {
        const res = applySculptStrokesToGeometry(built.headMesh.geometry, headEdits);
        appliedCount += res.appliedCount;
        affectedVertices += res.affectedVertices;
      }
      if (bodyEdits.length > 0) {
        const res = applySculptStrokesToGeometry(built.bodyMesh.geometry, bodyEdits);
        appliedCount += res.appliedCount;
        affectedVertices += res.affectedVertices;
      }
      return { appliedCount, affectedVertices };
    },
    smoothPart: (part, iterations = 3) => {
      const targetMesh = getTargetMeshForPart(part);
      taubinSmoothGeometry(targetMesh.geometry, iterations);
    },
    getPartWorldPosition,
    getTargetMeshForPart,
    dispose: () => {
      built.dispose();
      dummyFaceMat.dispose();
      dummyMouthMat.dispose();
      dummyMouthDecal.geometry.dispose();
      dummyTex.dispose();
    },
  };

  // Initialize neutral facial pose right away
  moonmotorHandle.setFacial(config.expression, 'rest', 0, 0, 0, 0, config.facialTargets);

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
    faceMaterial: dummyFaceMat,
    mouthMaterial: dummyMouthMat,
    mouthDecal: dummyMouthDecal,
    faceTextures: {},
    eyesOnlyTextures: {},
    mouthTextures: {},
    getFaceTexture: () => dummyTex,
    getEyesOnlyTexture: () => dummyTex,
    getMouthTexture: () => dummyTex,
    hitbox,
    phaseOffset: index * 1.13,
    bounceVelocity: 0,
    bounceHeight: 0,
    waveBoost: 0,
    moonmotor: moonmotorHandle,
  };
}
