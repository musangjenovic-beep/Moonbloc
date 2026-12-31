/**
 * Moonbloc 3D Engine — Public Facade & MCP-Ready Command API
 * Completely independent of React. Exposes every requested modeling, rigging,
 * facial, lip-sync, animation, inspection, modification, and GLB export command.
 */

import * as THREE from 'three';
import {
  applyFacialInfluences,
  buildCharacterModel,
  type BuiltCharacter,
} from './CharacterEngine';
import { buildObjectModel } from './ObjectEngine';
import { buildCharacterAnimationClips } from './AnimationEngine';
import { computeMorphologyProfile } from './MorphologyEngine';
import {
  FRENCH_EXPRESSION_PRESETS,
  sampleArticulationAt,
  textToLipSync,
} from './FacialEngine';
import { inspectCharacter } from './InspectionEngine';
import { exportObjectToGLB, triggerBlobDownload } from './Exporter';
import { MaterialEngine } from './MaterialEngine';
import {
  resolveQualityConfig,
  type QualityConfig,
  type QualityProfileName,
} from './QualityProfile';
import { DEMO_CHARACTER_PRESETS } from './presets';
import { resetSkeletonPose, solveTwoBoneIK } from './SkeletonEngine';
import {
  ALL_FACIAL_TARGETS,
  createNeutralFacialState,
  deepMerge,
  type AnimationName,
  type BodyParams,
  type CharacterSpec,
  type ClothingParams,
  type CommandSchema,
  type DeepPartial,
  type ExpressionPresetId,
  type EyeParams,
  type FacialState,
  type FacialTargetName,
  type HairParams,
  type HairStyle,
  type HeadParams,
  type InspectionReport,
  type LipSyncArticulation,
  type LipSyncSequence,
  type MouthDiagnosticMetrics,
  type ObjectCategory,
  type ObjectSpec,
  type SkullShape,
} from './types';

export class CharacterInstance {
  private spec: CharacterSpec;
  private built: BuiltCharacter;
  private matEngine: MaterialEngine;
  private mixer: THREE.AnimationMixer;
  private clips: Record<AnimationName, THREE.AnimationClip>;
  private activeAction: THREE.AnimationAction | null = null;
  private activeAnimationName: AnimationName = 'idle';
  private facialState: FacialState = createNeutralFacialState();
  private facialArticulation: Partial<Omit<LipSyncArticulation, 'visemes'>> | undefined;
  private lipSyncSeq: LipSyncSequence | null = null;
  private lipSyncTime = 0;
  private blinkTimer = 2.4;
  private blinkProgress = 0;
  private parentContainer: THREE.Group;
  private qualityConfig: QualityConfig;

  constructor(spec: CharacterSpec, matEngine: MaterialEngine, qualityConfig?: QualityConfig) {
    this.spec = deepMerge(spec, {});
    this.matEngine = matEngine;
    this.qualityConfig = qualityConfig ?? resolveQualityConfig('auto');
    this.parentContainer = new THREE.Group();
    this.parentContainer.name = `MoonblocCharacter_${spec.id}`;
    this.built = buildCharacterModel(this.spec, this.matEngine, this.qualityConfig);
    this.parentContainer.add(this.built.root);
    this.mixer = new THREE.AnimationMixer(this.built.root);
    const morph = computeMorphologyProfile(this.spec);
    this.clips = buildCharacterAnimationClips(this.built.rig, {
      motionEnergy: morph.motionEnergy,
      spineStoopRad: morph.spineStoopRad,
    });
    this.animate('idle', { fadeDuration: 0 });
  }

  getQualityConfig(): QualityConfig {
    return { ...this.qualityConfig, regionScale: { ...this.qualityConfig.regionScale } };
  }

  setQualityProfile(profile: QualityProfileName, isSoftwareGl = false): this {
    this.qualityConfig = resolveQualityConfig(profile, isSoftwareGl);
    this.rebuild();
    return this;
  }

  setQualityConfig(config: QualityConfig): this {
    this.qualityConfig = { ...config, regionScale: { ...config.regionScale } };
    this.rebuild();
    return this;
  }

  getObject3D(): THREE.Group {
    return this.parentContainer;
  }

  getSpec(): CharacterSpec {
    return deepMerge(this.spec, {});
  }

  getBuilt(): BuiltCharacter {
    return this.built;
  }

  getFacialState(): FacialState {
    return {
      ...this.facialState,
      influences: { ...this.facialState.influences },
    };
  }

  getActiveAnimation(): AnimationName {
    return this.activeAnimationName;
  }

  getAnimationDuration(): number {
    return this.clips[this.activeAnimationName]?.duration ?? 1;
  }

  getAnimationTime(): number {
    return this.activeAction ? this.activeAction.time % Math.max(0.01, this.getAnimationDuration()) : 0;
  }

  setAnimationTime(time: number): void {
    if (!this.activeAction) return;
    this.activeAction.time = Math.max(0, time);
    this.mixer.update(0);
  }

  getSkeleton(): THREE.Skeleton {
    return this.built.rig.skeleton;
  }

  getBones(): THREE.Bone[] {
    return this.built.rig.skeleton.bones;
  }

  private rebuild(): void {
    const prevAnim = this.activeAnimationName;
    const prevTime = this.getAnimationTime();
    this.mixer.stopAllAction();
    this.parentContainer.remove(this.built.root);
    this.built.dispose();

    this.built = buildCharacterModel(this.spec, this.matEngine, this.qualityConfig);
    this.parentContainer.add(this.built.root);
    this.mixer = new THREE.AnimationMixer(this.built.root);
    const morph = computeMorphologyProfile(this.spec);
    this.clips = buildCharacterAnimationClips(this.built.rig, {
      motionEnergy: morph.motionEnergy,
      spineStoopRad: morph.spineStoopRad,
    });
    this.activeAction = null;
    this.animate(prevAnim, { fadeDuration: 0 });
    this.setAnimationTime(prevTime);
    applyFacialInfluences(
      this.built,
      this.facialState.influences,
      this.facialState.eyeLookX,
      this.facialState.eyeLookY,
      this.facialArticulation
    );
  }

  // --- Public API Commands requested by specification ---

  createHead(params: Partial<HeadParams>): this {
    this.spec.head = { ...this.spec.head, ...params };
    this.rebuild();
    return this;
  }

  setHeadShape(shape: SkullShape): this {
    this.spec.head.skullShape = shape;
    this.rebuild();
    return this;
  }

  createFace(params: {
    eyes?: Partial<EyeParams>;
    nose?: Partial<CharacterSpec['nose']>;
    mouth?: Partial<CharacterSpec['mouth']>;
  }): this {
    if (params.eyes) this.spec.eyes = { ...this.spec.eyes, ...params.eyes };
    if (params.nose) this.spec.nose = { ...this.spec.nose, ...params.nose };
    if (params.mouth) this.spec.mouth = { ...this.spec.mouth, ...params.mouth };
    this.rebuild();
    return this;
  }

  setEyeShape(params: Partial<EyeParams>): this {
    this.spec.eyes = { ...this.spec.eyes, ...params };
    this.rebuild();
    return this;
  }

  createHair(params: Partial<HairParams>): this {
    this.spec.hair = { ...this.spec.hair, ...params };
    this.rebuild();
    return this;
  }

  setHairStyle(style: HairStyle, options: Partial<Omit<HairParams, 'style'>> = {}): this {
    this.spec.hair = { ...this.spec.hair, style, ...options };
    this.rebuild();
    return this;
  }

  createBody(params: Partial<BodyParams>): this {
    this.spec.body = { ...this.spec.body, ...params };
    this.rebuild();
    return this;
  }

  createClothing(outfit: DeepPartial<ClothingParams>): this {
    this.spec.clothing = deepMerge(this.spec.clothing, outfit);
    this.rebuild();
    return this;
  }

  createSkeleton(): THREE.Skeleton {
    // Returns the active normalized humanoid skeleton bound to character meshes
    return this.built.rig.skeleton;
  }

  createFaceRig(): { targets: FacialTargetName[]; boneCount: number } {
    return {
      targets: [...ALL_FACIAL_TARGETS],
      boneCount: 3, // Jaw, LeftEye, RightEye
    };
  }

  modify(patch: DeepPartial<CharacterSpec>): this {
    this.spec = deepMerge(this.spec, patch);
    this.rebuild();
    return this;
  }

  animate(name: AnimationName, options: { fadeDuration?: number; speed?: number; loop?: boolean } = {}): this {
    const clip = this.clips[name];
    if (!clip) return this;
    const next = this.mixer.clipAction(clip);
    next.setLoop(options.loop === false ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = options.loop === false;
    next.timeScale = options.speed ?? 1;

    const fade = options.fadeDuration ?? 0.25;
    if (this.activeAction && this.activeAction !== next) {
      next.reset().setEffectiveWeight(1).play();
      this.activeAction.crossFadeTo(next, fade, true);
    } else {
      next.reset().setEffectiveWeight(1).play();
    }
    this.activeAction = next;
    this.activeAnimationName = name;
    return this;
  }

  animateFace(
    expressionMap: Partial<Record<FacialTargetName, number>>,
    eyeLook?: { x?: number; y?: number },
    articulation?: Partial<Omit<LipSyncArticulation, 'visemes'>>
  ): this {
    for (const [key, val] of Object.entries(expressionMap)) {
      if (val !== undefined && key in this.facialState.influences) {
        this.facialState.influences[key as FacialTargetName] = THREE.MathUtils.clamp(val, 0, 1);
      }
    }
    if (eyeLook?.x !== undefined) this.facialState.eyeLookX = THREE.MathUtils.clamp(eyeLook.x, -1, 1);
    if (eyeLook?.y !== undefined) this.facialState.eyeLookY = THREE.MathUtils.clamp(eyeLook.y, -1, 1);
    if (articulation !== undefined) {
      this.facialArticulation = articulation;
    }
    applyFacialInfluences(
      this.built,
      this.facialState.influences,
      this.facialState.eyeLookX,
      this.facialState.eyeLookY,
      this.facialArticulation
    );
    return this;
  }

  applyExpressionPreset(presetId: ExpressionPresetId): this {
    const preset = FRENCH_EXPRESSION_PRESETS.find((p) => p.id === presetId);
    if (!preset) return this;
    const autoBlink = this.facialState.autoBlink;
    this.facialState = createNeutralFacialState();
    this.facialState.autoBlink = autoBlink;
    this.lipSyncSeq = null;
    this.facialArticulation = preset.articulation;
    return this.animateFace(preset.influences, undefined, preset.articulation);
  }

  getMouthDiagnostics(): MouthDiagnosticMetrics | null {
    const headBone = this.built.rig.bonesByName.get('Head');
    return (headBone?.userData.mouthDiagnostics as MouthDiagnosticMetrics | undefined) ?? null;
  }

  setAutoBlink(enabled: boolean): this {
    this.facialState.autoBlink = enabled;
    return this;
  }

  resetFace(): this {
    const autoBlink = this.facialState.autoBlink;
    this.facialState = createNeutralFacialState();
    this.facialState.autoBlink = autoBlink;
    this.lipSyncSeq = null;
    this.facialArticulation = undefined;
    applyFacialInfluences(this.built, this.facialState.influences, 0, 0, undefined);
    return this;
  }

  generateLipSync(input: string | LipSyncSequence): LipSyncSequence {
    const seq = typeof input === 'string' ? textToLipSync(input) : input;
    this.lipSyncSeq = seq;
    this.lipSyncTime = 0;
    return seq;
  }

  stopLipSync(): void {
    this.lipSyncSeq = null;
    this.facialArticulation = undefined;
    const visReset: Partial<Record<FacialTargetName, number>> = {
      jawOpen: 0, mouthOpen: 0,
      viseme_A: 0, viseme_E: 0, viseme_I: 0, viseme_O: 0, viseme_U: 0,
      viseme_F: 0, viseme_V: 0, viseme_M: 0, viseme_P: 0, viseme_B: 0,
    };
    this.animateFace(visReset, undefined, undefined);
  }

  setBoneRotation(boneName: string, rx: number, ry: number, rz: number): boolean {
    const bone = this.built.rig.bonesByName.get(boneName);
    const rest = this.built.rig.restLocalRotations.get(boneName);
    if (!bone || !rest) return false;
    bone.rotation.set(rest.x + rx, rest.y + ry, rest.z + rz);
    bone.updateMatrixWorld(true);
    return true;
  }

  applyArmIK(side: 'Left' | 'Right', targetWorld: THREE.Vector3, weight = 1): boolean {
    const upper = this.built.rig.bonesByName.get(`${side}Arm`);
    const lower = this.built.rig.bonesByName.get(`${side}ForeArm`);
    const end = this.built.rig.bonesByName.get(`${side}Hand`);
    if (!upper || !lower || !end) return false;
    const pole = new THREE.Vector3(side === 'Left' ? 0.55 : -0.55, this.built.landmarks.elbowY, -0.6);
    solveTwoBoneIK(upper, lower, end, targetWorld, pole, weight);
    return true;
  }

  resetPose(): void {
    resetSkeletonPose(this.built.rig);
  }

  /** Per-frame update driving animation mixer, lip-sync playback & natural auto-blink */
  update(delta: number, isPlaying = true, speed = 1): void {
    if (isPlaying) {
      this.mixer.update(delta * speed);
    }

    if (this.lipSyncSeq) {
      this.lipSyncTime += delta;
      if (this.lipSyncTime > this.lipSyncSeq.duration) {
        this.stopLipSync();
      } else {
        const art = sampleArticulationAt(this.lipSyncSeq, this.lipSyncTime);
        const map: Partial<Record<FacialTargetName, number>> = {
          jawOpen: art.jawOpen,
          mouthOpen: art.jawOpen * 0.62,
        };
        for (const [k, v] of Object.entries(art.visemes)) {
          map[`viseme_${k}` as FacialTargetName] = v;
        }
        this.animateFace(map, undefined, {
          phoneme: art.phoneme,
          jawOpen: art.jawOpen,
          lipSpread: art.lipSpread,
          upperLipLift: art.upperLipLift,
          lowerLipTuck: art.lowerLipTuck,
          tongueLift: art.tongueLift,
          tongueProtrude: art.tongueProtrude,
          lipPress: art.lipPress,
        });
      }
    }

    if (this.facialState.autoBlink && isPlaying) {
      this.blinkTimer -= delta;
      if (this.blinkTimer <= 0 && this.blinkProgress <= 0) {
        this.blinkProgress = 1.0;
        this.blinkTimer = 2.6 + Math.random() * 2.8;
      }
      if (this.blinkProgress > 0) {
        this.blinkProgress = Math.max(0, this.blinkProgress - delta * 6.5);
        const blink = Math.sin(this.blinkProgress * Math.PI);
        const inf = { ...this.facialState.influences, eyeBlinkLeft: blink, eyeBlinkRight: blink };
        applyFacialInfluences(this.built, inf, this.facialState.eyeLookX, this.facialState.eyeLookY, this.facialArticulation);
      }
    }
  }

  inspect(): InspectionReport {
    return inspectCharacter(this.built, this.spec.name);
  }

  async exportGLB(options: {
    binary?: boolean;
    download?: boolean;
    filename?: string;
    /** Rebuild a temporary maximum-quality model for export without slowing the live viewport */
    maxQuality?: boolean;
    /** Optional explicit quality profile override for export */
    qualityProfile?: QualityProfileName;
    /** Preserve the current facial expression / visemes on exported mesh */
    preserveFacialState?: boolean;
  } = {}): Promise<Blob> {
    const binary = options.binary ?? true;
    const requestedProfile = options.maxQuality ? 'max' : options.qualityProfile;
    const shouldRebuildForExport =
      requestedProfile !== undefined &&
      resolveQualityConfig(requestedProfile).profile !== this.qualityConfig.profile;

    let tempBuilt: BuiltCharacter | null = null;
    try {
      const exportConfig = requestedProfile
        ? resolveQualityConfig(requestedProfile)
        : this.qualityConfig;
      const targetRoot = shouldRebuildForExport
        ? (() => {
            tempBuilt = buildCharacterModel(this.spec, this.matEngine, exportConfig);
            if (options.preserveFacialState) {
              applyFacialInfluences(
                tempBuilt,
                this.facialState.influences,
                this.facialState.eyeLookX,
                this.facialState.eyeLookY
              );
            }
            return tempBuilt.root;
          })()
        : this.built.root;
      const exportMorph = computeMorphologyProfile(this.spec);
      const exportClips = tempBuilt
        ? Object.values(
            buildCharacterAnimationClips(tempBuilt.rig, {
              motionEnergy: exportMorph.motionEnergy,
              spineStoopRad: exportMorph.spineStoopRad,
            })
          )
        : Object.values(this.clips);

      const blob = await exportObjectToGLB(targetRoot, {
        binary,
        animations: exportClips,
        maxQuality: options.maxQuality,
      });
      if (options.download !== false) {
        const ext = binary ? 'glb' : 'gltf';
        const safeName = this.spec.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
        const suffix = options.maxQuality ? '_max' : '';
        triggerBlobDownload(blob, options.filename ?? `${safeName}${suffix}.${ext}`);
      }
      return blob;
    } finally {
      tempBuilt?.dispose();
    }
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.built.dispose();
  }
}

export class MoonblocEngine {
  public readonly materials = new MaterialEngine();
  private activeCharacter: CharacterInstance | null = null;
  private isSoftwareGl = false;
  private qualityProfile: QualityProfileName = 'auto';

  configureRenderer(maxAnisotropy: number, isSoftwareGl: boolean): void {
    this.isSoftwareGl = isSoftwareGl;
    this.materials.setRendererCapabilities(maxAnisotropy, isSoftwareGl);
    const resolved = this.getResolvedQualityConfig();
    this.materials.setTextureResolution(resolved.textureSize);
  }

  getQualityProfile(): QualityProfileName {
    return this.qualityProfile;
  }

  getResolvedQualityConfig(): QualityConfig {
    return resolveQualityConfig(this.qualityProfile, this.isSoftwareGl);
  }

  setQualityProfile(profile: QualityProfileName, rebuildActive = true): QualityConfig {
    this.qualityProfile = profile;
    const resolved = this.getResolvedQualityConfig();
    this.materials.setTextureResolution(resolved.textureSize);
    if (rebuildActive && this.activeCharacter) {
      this.activeCharacter.setQualityConfig(resolved);
    }
    return resolved;
  }

  createCharacter(spec?: DeepPartial<CharacterSpec>, qualityProfile?: QualityProfileName): CharacterInstance {
    const base = DEMO_CHARACTER_PRESETS[0];
    const merged = spec ? deepMerge(base, spec) : deepMerge(base, {});
    const resolved = qualityProfile
      ? resolveQualityConfig(qualityProfile, this.isSoftwareGl)
      : this.getResolvedQualityConfig();
    const instance = new CharacterInstance(merged, this.materials, resolved);
    this.activeCharacter = instance;
    return instance;
  }

  createObject(spec: ObjectSpec, qualityProfile?: QualityProfileName): THREE.Group {
    const resolved = qualityProfile
      ? resolveQualityConfig(qualityProfile, this.isSoftwareGl)
      : this.getResolvedQualityConfig();
    return buildObjectModel(spec, this.materials, resolved);
  }

  createObjectByCategory(
    category: ObjectCategory,
    variant?: string,
    primaryColor = '#64748b',
    secondaryColor = '#cbd5e1'
  ): THREE.Group {
    return this.createObject({
      id: `obj_${Date.now()}`,
      name: variant ?? category,
      category,
      variant: variant ?? category,
      primaryColor,
      secondaryColor,
      material: category === 'vehicles' || category === 'electronics' ? 'metal' : 'fabric',
      scale: 1,
      detailLevel: 1,
    });
  }

  getActiveCharacter(): CharacterInstance | null {
    return this.activeCharacter;
  }

  /**
   * Returns MCP-compatible JSON Schema definitions for all public engine commands.
   * Shared directly with the Gemini Interactions API backend and future MCP server.
   */
  getCommandSchemas(): CommandSchema[] {
    return [
      {
        name: 'modifyCharacter',
        description:
          'Crée ou modifie le personnage 3D actif (crâne, visage, yeux, nez, bouche, cheveux, morphologie, vêtements, chaussures, accessoires) sans détruire les autres paramètres.',
        parameters: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Nom court du personnage.' },
            head: {
              type: 'object',
              properties: {
                skullShape: { type: 'string', enum: ['oval', 'round', 'square', 'long', 'heart'] },
                width: { type: 'number', description: '0.85 à 1.2' },
                height: { type: 'number', description: '0.85 à 1.2' },
                depth: { type: 'number', description: '0.85 à 1.2' },
                jawWidth: { type: 'number', description: '0.75 à 1.25' },
                chinLength: { type: 'number', description: '0.75 à 1.25' },
                cheekboneFullness: { type: 'number', description: '0 à 1' },
                foreheadHeight: { type: 'number', description: '0.8 à 1.2' },
                foreheadSlope: { type: 'number', description: '-0.5 à 0.8 (vertical/bombé à incliné)' },
                earSize: { type: 'number', description: '0.7 à 1.4' },
                earAngle: { type: 'number', description: '0 à 1' },
                earPosition: { type: 'number', description: '-1 à 1 (hauteur des oreilles)' },
              },
            },
            eyes: {
              type: 'object',
              properties: {
                size: { type: 'number', description: '0.7 à 1.4' },
                shape: { type: 'string', enum: ['almond', 'round', 'wide', 'hooded', 'narrow'] },
                color: { type: 'string', description: 'Couleur hexadécimale de l’iris (ex: #4a2c18).' },
                spacing: { type: 'number', description: '0.8 à 1.25' },
                browThickness: { type: 'number', description: '0.6 à 1.6' },
                browColor: { type: 'string', description: 'Couleur hexadécimale des sourcils.' },
              },
            },
            nose: {
              type: 'object',
              properties: {
                shape: { type: 'string', enum: ['straight', 'button', 'broad', 'aquiline', 'upturned'] },
                width: { type: 'number', description: '0.7 à 1.4' },
                length: { type: 'number', description: '0.75 à 1.3' },
              },
            },
            mouth: {
              type: 'object',
              properties: {
                shape: { type: 'string', enum: ['neutral', 'full', 'thin', 'wide', 'cupid'] },
                width: { type: 'number', description: '0.75 à 1.3' },
                lipThickness: { type: 'number', description: '0.6 à 1.6' },
                lipColor: { type: 'string', description: 'Couleur hexadécimale des lèvres.' },
              },
            },
            hair: {
              type: 'object',
              properties: {
                style: {
                  type: 'string',
                  enum: ['none', 'short_straight', 'wavy', 'bangs', 'messy', 'long_straight', 'curly', 'afro', 'braids', 'dreadlocks'],
                },
                length: { type: 'number', description: '0.4 à 1.5' },
                density: { type: 'number', description: '0.4 à 1.3' },
                volume: { type: 'number', description: '0.7 à 1.5' },
                curlSize: { type: 'number', description: '0.5 à 1.6' },
                color: { type: 'string', description: 'Couleur hexadécimale des cheveux.' },
                secondaryColor: { type: 'string', description: 'Couleur hexadécimale des reflets ou pointes.' },
              },
            },
            body: {
              type: 'object',
              properties: {
                gender: { type: 'string', enum: ['male', 'female', 'neutral'], description: 'Dimorphisme anatomique homme/femme.' },
                age: { type: 'number', description: 'Âge exact en années (0.25 à 95).' },
                ageGroup: {
                  type: 'string',
                  enum: ['infant', 'baby', 'toddler', 'child', 'preteen', 'teen', 'young_adult', 'adult', 'elder'],
                  description: 'Tranche d’âge pilotant les proportions anatomiques, la peau et la posture.',
                },
                height: { type: 'number', description: 'Taille en mètres (0.65 à 2.05).' },
                build: { type: 'string', enum: ['slim', 'average', 'athletic', 'curvy', 'broad'] },
                shoulderWidth: { type: 'number', description: '0.8 à 1.25' },
                headScale: { type: 'number', description: '0.8 à 1.35 (laisser 1.0 pour que l’âge calcule le ratio automatiquement).' },
                skinColor: { type: 'string', description: 'Couleur hexadécimale de la peau.' },
              },
            },
            clothing: {
              type: 'object',
              properties: {
                top: {
                  type: 'object',
                  properties: {
                    style: { type: 'string', enum: ['none', 'tshirt', 'sweater', 'jacket'] },
                    color: { type: 'string' },
                    secondaryColor: { type: 'string' },
                    material: { type: 'string', enum: ['fabric', 'knit', 'denim', 'leather', 'plastic'] },
                  },
                },
                bottom: {
                  type: 'object',
                  properties: {
                    style: { type: 'string', enum: ['none', 'pants', 'shorts'] },
                    color: { type: 'string' },
                    material: { type: 'string', enum: ['fabric', 'knit', 'denim', 'leather'] },
                  },
                },
                shoes: {
                  type: 'object',
                  properties: {
                    style: { type: 'string', enum: ['none', 'sneakers', 'boots', 'loafers'] },
                    color: { type: 'string' },
                    soleColor: { type: 'string' },
                  },
                },
                accessories: {
                  type: 'array',
                  items: { type: 'string', enum: ['glasses', 'cap', 'necklace'] },
                },
              },
            },
          },
        },
      },
      {
        name: 'setExpression',
        description: 'Applique une expression faciale ou ouvre/ferme la bouche via Morph Targets.',
        parameters: {
          type: 'object',
          properties: {
            jawOpen: { type: 'number' },
            mouthOpen: { type: 'number' },
            mouthSmile: { type: 'number' },
            mouthFrown: { type: 'number' },
            mouthPucker: { type: 'number' },
            browUp: { type: 'number' },
            browFurrow: { type: 'number' },
            eyeBlinkLeft: { type: 'number' },
            eyeBlinkRight: { type: 'number' },
          },
        },
      },
      {
        name: 'setAnimation',
        description: 'Lance une animation corporelle sur le squelette du personnage.',
        parameters: {
          type: 'object',
          properties: {
            name: {
              type: 'string',
              enum: ['idle', 'walk', 'run', 'wave', 'talk', 'head_turn', 'interact', 'sit'],
            },
          },
          required: ['name'],
        },
      },
      {
        name: 'inspectCharacter',
        description: 'Exécute l’audit technique qualité du personnage courant (topologie, squelette, visèmes, proportions).',
        parameters: {
          type: 'object',
          properties: {},
        },
      },
    ];
  }

  dispose(): void {
    this.activeCharacter?.dispose();
    this.activeCharacter = null;
    this.materials.dispose();
  }
}

export const moonbloc = new MoonblocEngine();
