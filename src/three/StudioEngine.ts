import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  AiActivityEvent,
  AnimationType,
  BubbleScreenProjection,
  CameraFocusPart,
  CameraKeyframe,
  CameraSnapshot,
  CharacterConfig,
  CharacterSculptStroke,
  ExpressionType,
  LightingMood,
  MouthViseme,
  SceneCharacterState,
  SceneItem,
  SceneObject,
  ScenePresetId,
  SfxId,
  StudioProject,
  SubtitleItem,
  TransitionOverlayState,
  VfxClip,
} from '../types/studio';
import { buildCssFilter } from '../data/presets';
import { evaluateCameraShot } from '../lib/cameraShots';
import { computeMouthViseme } from '../lib/lipSync';
import {
  getExportBitrate,
  getExportDimensionsForFormat,
  getSceneShots,
  isGlobalAudioClip,
  resolveEffectiveVisualSettings,
} from '../lib/projectHelpers';
import { StudioAudio } from './audio';
import { createExtraEnvironment } from './extraScenes';
import {
  type CharacterRig,
  type EnvironmentRig,
  type MinibusRig,
  type VehicleRig,
  createCharacterRig,
  createEnvironment,
  createMinibus,
  createMotoTaxi,
  createSedanCar,
  disposeCharacterRig,
} from './models';
import {
  type SceneObjectRig,
  createSceneObjectRig,
  createSpecialEnvironment,
} from './sceneBuilder';
import { createSkyGradientTexture } from './textures';

const INDOOR_PRESETS = new Set<ScenePresetId>([
  'classe',
  'salon',
  'boulangerie',
  'palais',
  'snack',
]);

const TRAFFIC_PRESETS = new Set<ScenePresetId>([
  'avenue',
  'marche',
  'lagune',
  'rue_marchande',
]);

function isExtraPreset(
  preset: ScenePresetId
): preset is Extract<ScenePresetId, 'boulangerie' | 'mairie' | 'palais' | 'rue_marchande' | 'fete_nuit' | 'snack'> {
  return (
    preset === 'boulangerie' ||
    preset === 'mairie' ||
    preset === 'palais' ||
    preset === 'rue_marchande' ||
    preset === 'fete_nuit' ||
    preset === 'snack'
  );
}

export interface EngineCallbacks {
  onTimeUpdate: (time: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onSelectCharacter: (id: string | null) => void;
  onMoveCharacter: (id: string, x: number, z: number, sceneId?: string) => void;
  onSelectSceneObject?: (id: string | null) => void;
  onMoveSceneObject?: (id: string, x: number, z: number) => void;
  onCameraChange?: (sceneId: string, camera: CameraSnapshot) => void;
  onBubbleUpdate?: (bubble: BubbleScreenProjection | null) => void;
  onTransitionUpdate?: (transition: TransitionOverlayState) => void;
  onAudioEnergy?: (energy: number) => void;
  onExportProgress?: (progress: number) => void;
  onExportComplete?: (blob: Blob, filename: string) => void;
  onExportError?: (msg: string) => void;
}

export type ModelingView = 'perspective' | 'top' | 'front' | 'side';

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
}

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _headVec = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _mouse = new THREE.Vector2();
const _dummy = new THREE.Object3D();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  const cr = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + cr, y);
  ctx.lineTo(x + w - cr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + cr);
  ctx.lineTo(x + w, y + h - cr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - cr, y + h);
  ctx.lineTo(x + cr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - cr);
  ctx.lineTo(x, y + cr);
  ctx.quadraticCurveTo(x, y, x + cr, y);
  ctx.closePath();
}

export class StudioEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmrem: THREE.PMREMGenerator;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private skyTex: THREE.CanvasTexture | null = null;
  private maxAniso: number;

  private envRig: EnvironmentRig | null = null;
  private envCache = new Map<ScenePresetId, EnvironmentRig>();
  private currentPreset: ScenePresetId | null = null;
  private currentMood: LightingMood | null = null;
  private minibus: MinibusRig;
  private motoTaxi: VehicleRig;
  private sedanCar: VehicleRig;
  private characters = new Map<string, CharacterRig>();
  private sceneObjects = new Map<string, SceneObjectRig>();
  private sceneObjectsGroup = new THREE.Group();
  private crowdGroup = new THREE.Group();
  private crowdRigs: CharacterRig[] = [];
  private particles: Particle[] = [];
  private particleGroup = new THREE.Group();
  private vfxSpawnCooldown = new Map<string, number>();
  private lightningFlash = 0;
  private shockwaveRing: THREE.Mesh;
  private shockwaveAge = 99;

  // Weather instanced meshes
  private rainMesh: THREE.InstancedMesh;
  private rainPositions: { x: number; y: number; z: number; s: number }[] = [];
  private petalMesh: THREE.InstancedMesh;
  private petalPositions: { x: number; y: number; z: number; vx: number; p: number }[] = [];

  private audio: StudioAudio;
  private project: StudioProject;
  private selectedId: string | null = null;
  private selectedObjectId: string | null = null;
  private dragMode = false;
  private modelingMode = false;
  private renderMode = false;
  private draggingCharId: string | null = null;
  private draggingObjectId: string | null = null;
  private raycaster = new THREE.Raycaster();

  private playing = false;
  private loop = true;
  private currentTime = 0;
  private animClockTime = 0;
  private lastFrameMs = 0;
  private lastUiSyncMs = 0;
  private frameId = 0;
  private disposed = false;
  private contextLost = false;
  private lastBubbleSig = '';
  private lastTransitionSig = '';
  private fountainBoost = 0;
  private shakeIntensity = 0;
  private audioEnergy = 0;
  private lastSubIdForShake: string | null = null;

  private camGoalPos: THREE.Vector3 | null = null;
  private camGoalTarget: THREE.Vector3 | null = null;
  private camGoalFov: number | null = null;
  private aiFollowEnabled = true;
  private cameraSceneId: string | null = null;
  private cameraConfigSignature = '';
  private playbackRange: { start: number; end: number } | null = null;
  private contentSceneId: string | null = null;

  private recorder: MediaRecorder | null = null;
  private recordCanvas: HTMLCanvasElement | null = null;
  private recordCtx: CanvasRenderingContext2D | null = null;
  private recordChunks: Blob[] = [];
  private exportCancelled = false;
  private isExporting = false;
  private exportExt = 'webm';

  private onResizeBound: () => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: () => void;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;

  constructor(
    container: HTMLElement,
    initialProject: StudioProject,
    callbacks: EngineCallbacks,
    ownerId: string
  ) {
    this.container = container;
    this.project = initialProject;
    this.callbacks = callbacks;
    this.audio = new StudioAudio(ownerId);
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.2, 240);
    this.camera.position.set(0.3, 3.0, 14.8);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    this.hemiLight = new THREE.HemisphereLight('#b5dcff', '#c99b72', 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#fff2d6', 2.2);
    this.keyLight.position.set(16, 28, 18);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 90;
    const d = 24;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight('#9ec5ff', 0.65);
    this.rimLight.position.set(-14, 12, -20);
    this.scene.add(this.rimLight);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minDistance = 2.0;
    this.controls.maxDistance = 60;
    this.controls.target.set(0, 1.85, -4);
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.camGoalPos = null;
      this.camGoalTarget = null;
      this.camGoalFov = null;
    });
    this.controls.addEventListener('end', () => {
      const activeScene = this.resolveActiveScene(this.currentTime);
      this.contentSceneId = activeScene?.id ?? null;
      if (!activeScene) return;
      const localTime = Math.max(0, this.currentTime - activeScene.start);
      const hasShotAtTime =
        this.project.autoCamera &&
        getSceneShots(this.project, activeScene.id).some(
          (s) => localTime >= s.start && localTime < s.end
        );
      const hasKeyframes =
        this.project.autoCamera &&
        this.project.cameraKeyframes.some((k) => k.sceneId === activeScene.id);
      if (hasShotAtTime || hasKeyframes) {
        // Keep the user's scouted angle free without fighting the active shot/keyframe
        return;
      }
      const snap = this.getCameraSnapshot();
      this.cameraConfigSignature = JSON.stringify([
        this.project.autoCamera,
        this.project.format,
        snap,
        this.project.cameraKeyframes.filter((keyframe) => keyframe.sceneId === activeScene.id),
        getSceneShots(this.project, activeScene.id),
      ]);
      this.callbacks.onCameraChange?.(activeScene.id, snap);
    });

    this.raycaster.layers.set(1);

    // Vehicles: yellow/blue taxi-bus + moto-taxi (wewa) + sedan taxi
    this.minibus = createMinibus();
    this.minibus.root.position.set(-3.5, 0, -5.8);
    this.minibus.root.rotation.y = 0.14;
    this.scene.add(this.minibus.root);

    this.motoTaxi = createMotoTaxi();
    this.motoTaxi.root.position.set(4.5, 0, -9.2);
    this.scene.add(this.motoTaxi.root);

    this.sedanCar = createSedanCar();
    this.sedanCar.root.position.set(-6.0, 0, -18.5);
    this.scene.add(this.sedanCar.root);

    this.scene.add(this.sceneObjectsGroup);
    this.scene.add(this.crowdGroup);
    this.scene.add(this.particleGroup);

    this.shockwaveRing = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 1.1, 48),
      new THREE.MeshBasicMaterial({ color: '#fde047', side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false })
    );
    this.shockwaveRing.rotation.x = -Math.PI / 2;
    this.shockwaveRing.position.set(0, 0.06, 2);
    this.shockwaveRing.visible = false;
    this.scene.add(this.shockwaveRing);

    // Instanced Rain Weather
    const rainCount = 160;
    this.rainMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.9, 4),
      new THREE.MeshBasicMaterial({ color: '#dbeafe', transparent: true, opacity: 0.55 }),
      rainCount
    );
    this.rainMesh.frustumCulled = false;
    for (let i = 0; i < rainCount; i++) {
      this.rainPositions.push({
        x: (Math.random() - 0.5) * 32,
        y: Math.random() * 18,
        z: -24 + Math.random() * 38,
        s: 12 + Math.random() * 6,
      });
    }
    this.rainMesh.visible = false;
    this.scene.add(this.rainMesh);

    // Instanced Wind Petals / Dust
    const petalCount = 48;
    this.petalMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.18, 0.04, 0.14),
      new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.78 }),
      petalCount
    );
    this.petalMesh.frustumCulled = false;
    for (let i = 0; i < petalCount; i++) {
      this.petalPositions.push({
        x: (Math.random() - 0.5) * 30,
        y: 0.8 + Math.random() * 9,
        z: -22 + Math.random() * 34,
        vx: 2.8 + Math.random() * 2.5,
        p: Math.random() * Math.PI * 2,
      });
    }
    this.petalMesh.visible = false;
    this.scene.add(this.petalMesh);

    this.syncProject(initialProject);
    this.buildBackgroundCrowd();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.onResizeBound = () => this.handleResize();
    this.onPointerDownBound = (e) => this.handlePointerDown(e);
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerUpBound = () => this.handlePointerUp();
    this.onContextLostBound = (e) => {
      e.preventDefault();
      this.contextLost = true;
    };
    this.onContextRestoredBound = () => {
      this.contextLost = false;
      this.lastFrameMs = performance.now();
    };

    window.addEventListener('resize', this.onResizeBound);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.lastFrameMs = performance.now();
    this.tick();
  }

  private buildBackgroundCrowd() {
    const specs: Partial<CharacterConfig>[] = [
      { name: 'Passant 1', x: -8.6, z: -2.0, rotationY: 0.16, shirtColor: '#22c55e', pantsColor: '#1e293b', hairStyle: 'afro', skinColor: '#9c633e', animation: 'idle', expression: 'happy', hat: 'none', scale: 0.96 },
      { name: 'Passant 2', x: 8.7, z: -4.2, rotationY: -0.35, shirtColor: '#f43f5e', pantsColor: '#334155', hairStyle: 'braids', skinColor: '#7a492c', animation: 'talk', expression: 'curious', hat: 'none', scale: 0.92 },
      { name: 'Passant 3', x: -8.9, z: -18.5, rotationY: 1.4, shirtColor: '#38bdf8', pantsColor: '#1e3a8a', hairStyle: 'flattop', skinColor: '#b5784d', animation: 'walk', expression: 'curious', hat: 'cap', scale: 0.95 },
      { name: 'Passant 4', x: 8.8, z: -21.0, rotationY: -1.3, shirtColor: '#fb923c', pantsColor: '#18181b', hairStyle: 'dreads', skinColor: '#6f4226', animation: 'dance', expression: 'happy', hat: 'bucket', scale: 0.97 },
      { name: 'Passant 5', x: -10.8, z: -7.5, rotationY: 0.45, shirtColor: '#a855f7', pantsColor: '#f8fafc', hairStyle: 'twists', skinColor: '#c68642', animation: 'wave', expression: 'happy', hat: 'none', scale: 0.9 },
      { name: 'Passant 6', x: 10.6, z: -9.8, rotationY: -0.5, shirtColor: '#eab308', pantsColor: '#1e293b', hairStyle: 'fade_top', skinColor: '#f1c27d', animation: 'talk', expression: 'happy', hat: 'beret', scale: 0.94 },
      { name: 'Passant 7', x: -10.4, z: -28.0, rotationY: 0.25, shirtColor: '#ec4899', pantsColor: '#312e81', hairStyle: 'braids', skinColor: '#8d5524', animation: 'idle', expression: 'excited', hat: 'headband', scale: 0.91 },
      { name: 'Passant 8', x: 10.2, z: -31.5, rotationY: -0.18, shirtColor: '#14b8a6', pantsColor: '#0f172a', hairStyle: 'afro', skinColor: '#a86e44', animation: 'walk', expression: 'happy', hat: 'none', scale: 0.98 },
      { name: 'Passant 9', x: -7.4, z: -34.0, rotationY: 0.1, shirtColor: '#ef4444', pantsColor: '#1f2937', hairStyle: 'flattop', skinColor: '#e0ac69', animation: 'jump', expression: 'laugh', hat: 'cap', scale: 0.93 },
      { name: 'Passant 10', x: 7.5, z: -36.0, rotationY: -0.25, shirtColor: '#6366f1', pantsColor: '#f1f5f9', hairStyle: 'dreads', skinColor: '#7a492c', animation: 'dance', expression: 'happy', hat: 'none', scale: 0.95 },
    ];
    specs.forEach((s, idx) => {
      const cfg: CharacterConfig = {
        id: `crowd-${idx}`,
        name: s.name || `Passant ${idx}`,
        x: s.x ?? 0,
        z: s.z ?? -10,
        rotationY: s.rotationY ?? 0,
        walkSpeed: 0,
        scale: s.scale ?? 0.94,
        skinColor: s.skinColor ?? '#a86e44',
        hairColor: idx % 3 === 0 ? '#3b2314' : '#1f1610',
        hairStyle: s.hairStyle ?? 'fade_top',
        hat: s.hat ?? 'none',
        glasses: idx === 5 ? 'sunglasses' : idx === 9 ? 'round' : 'none',
        prop: 'none',
        shirtColor: s.shirtColor ?? '#38bdf8',
        shirtAccentColor: idx % 2 === 0 ? '#fef08a' : '#ffffff',
        shirtPattern: idx % 3 === 0 ? 'plaid' : idx % 2 === 0 ? 'solid' : 'stripes',
        pantsColor: s.pantsColor ?? '#334155',
        shoeColor: idx % 2 === 0 ? '#ef4444' : '#1e293b',
        animation: s.animation ?? 'idle',
        expression: s.expression ?? 'happy',
        actionClips: [],
      };
      const rig = createCharacterRig(cfg, this.maxAniso, idx + 12);
      rig.hitbox.visible = false;
      rig.hitbox.layers.set(2);
      this.crowdRigs.push(rig);
      this.crowdGroup.add(rig.root);
    });
  }

  private getEffectiveCharacterState(cfg: CharacterConfig, activeScene?: SceneItem): SceneCharacterState {
    if (activeScene?.characterStates) {
      const local = activeScene.characterStates[cfg.id];
      if (local) return local;
      return {
        x: cfg.x,
        z: cfg.z,
        rotationY: cfg.rotationY,
        walkSpeed: cfg.walkSpeed,
        scale: cfg.scale,
        animation: cfg.animation,
        expression: cfg.expression,
        visible: false,
      };
    }
    return {
      x: cfg.x,
      z: cfg.z,
      rotationY: cfg.rotationY,
      walkSpeed: cfg.walkSpeed,
      scale: cfg.scale,
      animation: cfg.animation,
      expression: cfg.expression,
      visible: true,
    };
  }

  public syncProject(project: StudioProject) {
    const autoCameraChanged = this.project.autoCamera !== project.autoCamera;
    this.project = project;
    this.audio.setSettings(project.audioEnabled, project.audioVolume);

    const activeScene = this.resolveActiveScene(this.currentTime);
    const cameraConfigSignature = JSON.stringify([
      project.autoCamera,
      project.format,
      activeScene?.camera,
      project.cameraKeyframes.filter((keyframe) => keyframe.sceneId === activeScene?.id),
      getSceneShots(project, activeScene?.id),
    ]);
    if (
      !this.modelingMode &&
      (autoCameraChanged ||
        activeScene?.id !== this.cameraSceneId ||
        cameraConfigSignature !== this.cameraConfigSignature)
    ) {
      this.applyCameraForTime(this.currentTime, true);
    }
    const activePreset = activeScene?.scenePreset ?? project.scenePreset;
    const activeMood = activeScene?.lighting ?? project.lighting;
    const activeWeather = activeScene?.weather ?? project.weather;
    const isIndoor = INDOOR_PRESETS.has(activePreset);
    const isTraffic = TRAFFIC_PRESETS.has(activePreset);

    this.crowdGroup.visible = !this.modelingMode && isTraffic && (activeScene?.crowdEnabled ?? project.crowdEnabled);
    this.minibus.root.visible = !this.modelingMode && isTraffic && (activeScene?.busEnabled ?? project.busEnabled);
    this.motoTaxi.root.visible = !this.modelingMode && isTraffic && (activeScene?.motoEnabled ?? project.motoEnabled);
    this.sedanCar.root.visible = !this.modelingMode && isTraffic && (activeScene?.carEnabled ?? project.carEnabled);
    this.rainMesh.visible = !this.modelingMode && !isIndoor && activeWeather === 'rain';
    this.petalMesh.visible = !this.modelingMode && !isIndoor && activeWeather === 'wind';

    this.setActiveEnvironment(activePreset, activeMood);
    this.syncSceneObjects(project.sceneObjects.filter((object) => object.sceneId === activeScene?.id));

    const incomingIds = new Set(project.characters.map((c) => c.id));
    for (const [id, rig] of this.characters.entries()) {
      if (!incomingIds.has(id)) {
        this.scene.remove(rig.root);
        disposeCharacterRig(rig);
        this.characters.delete(id);
      }
    }

    project.characters.forEach((cfg, idx) => {
      const eff = this.getEffectiveCharacterState(cfg, activeScene);
      const existing = this.characters.get(cfg.id);
      if (existing) {
        const needsRebuild =
          existing.config.skinColor !== cfg.skinColor ||
          existing.config.hairColor !== cfg.hairColor ||
          existing.config.hairStyle !== cfg.hairStyle ||
          existing.config.hat !== cfg.hat ||
          existing.config.glasses !== cfg.glasses ||
          existing.config.prop !== cfg.prop ||
          existing.config.shirtColor !== cfg.shirtColor ||
          existing.config.shirtAccentColor !== cfg.shirtAccentColor ||
          existing.config.shirtPattern !== cfg.shirtPattern ||
          existing.config.bottomStyle !== cfg.bottomStyle ||
          existing.config.customShirtDataUrl !== cfg.customShirtDataUrl ||
          existing.config.pantsColor !== cfg.pantsColor ||
          existing.config.shoeColor !== cfg.shoeColor ||
          (existing.config.engineMode ?? 'moonmotor') !== (cfg.engineMode ?? 'moonmotor') ||
          JSON.stringify(existing.config.morph ?? null) !== JSON.stringify(cfg.morph ?? null) ||
          JSON.stringify(existing.config.sculptEdits ?? null) !== JSON.stringify(cfg.sculptEdits ?? null);

        if (needsRebuild) {
          this.scene.remove(existing.root);
          disposeCharacterRig(existing);
          const rebuilt = createCharacterRig(cfg, this.maxAniso, idx);
          rebuilt.root.position.set(eff.x, 0, eff.z);
          rebuilt.root.rotation.y = eff.rotationY;
          rebuilt.root.scale.setScalar(eff.scale);
          rebuilt.root.visible = eff.visible;
          rebuilt.selectionRing.visible = eff.visible && this.shouldShowSelectionRing(cfg.id);
          this.scene.add(rebuilt.root);
          this.characters.set(cfg.id, rebuilt);
        } else {
          existing.config = cfg;
          existing.root.visible = eff.visible;
          existing.root.scale.setScalar(eff.scale);
          existing.selectionRing.visible = eff.visible && this.shouldShowSelectionRing(cfg.id);
          if (!this.playing && this.draggingCharId !== cfg.id) {
            existing.root.position.x = eff.x;
            existing.root.position.z = eff.z;
            existing.root.rotation.y = eff.rotationY;
          }
        }
      } else {
        const created = createCharacterRig(cfg, this.maxAniso, idx);
        created.root.position.set(eff.x, 0, eff.z);
        created.root.rotation.y = eff.rotationY;
        created.root.scale.setScalar(eff.scale);
        created.root.visible = eff.visible;
        created.selectionRing.visible = eff.visible && this.shouldShowSelectionRing(cfg.id);
        this.scene.add(created.root);
        this.characters.set(cfg.id, created);
      }
    });
  }

  private applyLightingMood(mood: LightingMood) {
    if (this.skyTex) this.skyTex.dispose();
    this.skyTex = createSkyGradientTexture(mood);
    this.scene.background = this.skyTex;

    if (mood === 'sun') {
      // Bright vibrant Blender/TikTok daylight with atmospheric horizon haze & crisp rim pop
      this.scene.fog = new THREE.Fog('#cbe6ff', 32, 118);
      this.hemiLight.color.set('#cde8ff');
      this.hemiLight.groundColor.set('#d2b48c');
      this.hemiLight.intensity = 1.15;
      this.keyLight.color.set('#fff7e6');
      this.keyLight.intensity = 2.45;
      this.keyLight.position.set(16, 28, 18);
      this.rimLight.color.set('#93c5fd');
      this.rimLight.intensity = 0.95;
      this.renderer.toneMappingExposure = 1.14;
    } else if (mood === 'golden') {
      this.scene.fog = new THREE.Fog('#f6d7ab', 30, 112);
      this.hemiLight.color.set('#ffe7bd');
      this.hemiLight.groundColor.set('#b07d4f');
      this.hemiLight.intensity = 0.95;
      this.keyLight.color.set('#ffc878');
      this.keyLight.intensity = 2.65;
      this.keyLight.position.set(24, 14, 14);
      this.rimLight.color.set('#ffe2b0');
      this.rimLight.intensity = 0.95;
      this.renderer.toneMappingExposure = 1.11;
    } else if (mood === 'sunset') {
      this.scene.fog = new THREE.Fog('#cf7f74', 26, 102);
      this.hemiLight.color.set('#ec9d8f');
      this.hemiLight.groundColor.set('#5a374e');
      this.hemiLight.intensity = 0.85;
      this.keyLight.color.set('#ffa370');
      this.keyLight.intensity = 2.25;
      this.keyLight.position.set(-22, 10, 12);
      this.rimLight.color.set('#d8b4fe');
      this.rimLight.intensity = 1.05;
      this.renderer.toneMappingExposure = 1.06;
    } else {
      this.scene.fog = new THREE.Fog('#162348', 22, 92);
      this.hemiLight.color.set('#4c68ad');
      this.hemiLight.groundColor.set('#1a2033');
      this.hemiLight.intensity = 0.78;
      this.keyLight.color.set('#bae6fd');
      this.keyLight.intensity = 1.3;
      this.keyLight.position.set(12, 22, 16);
      this.rimLight.color.set('#fbbf24');
      this.rimLight.intensity = 1.1;
      this.renderer.toneMappingExposure = 1.18;
    }

    if (this.envRig) {
      const isNight = mood === 'night';
      const isInterior = this.currentPreset ? INDOOR_PRESETS.has(this.currentPreset) : false;
      const isFestive = this.currentPreset === 'fete_nuit';
      const lampIntensity = isNight ? 1.8 : isFestive ? 1.45 : isInterior ? 0.95 : mood === 'sunset' ? 0.9 : 0.28;
      for (const lm of this.envRig.lampLights) lm.emissiveIntensity = lampIntensity;
    }
  }

  public async preloadMediaBlob(mediaId: string, blob: Blob) {
    return this.audio.decodeAndCacheBlob(mediaId, blob);
  }

  private buildEnvForPreset(preset: ScenePresetId): EnvironmentRig {
    if (isExtraPreset(preset)) {
      return createExtraEnvironment(preset, this.maxAniso);
    }
    if (preset === 'classe' || preset === 'salon' || preset === 'concert' || preset === 'foot') {
      return createSpecialEnvironment(preset, this.maxAniso);
    }
    return createEnvironment(preset, this.maxAniso);
  }

  private setActiveEnvironment(preset: ScenePresetId, mood: LightingMood) {
    const presetChanged = this.currentPreset !== preset;
    if (presetChanged) {
      if (this.envRig) {
        this.envRig.root.visible = false;
      }
      let nextRig = this.envCache.get(preset);
      if (nextRig) {
        // Refresh insertion order for simple LRU eviction
        this.envCache.delete(preset);
        this.envCache.set(preset, nextRig);
      } else {
        nextRig = this.buildEnvForPreset(preset);
        this.envCache.set(preset, nextRig);
        this.scene.add(nextRig.root);
        // Cap cached presets to bound GPU memory while keeping scene switches instant
        const maxCached = 5;
        if (this.envCache.size > maxCached) {
          const oldestKey = this.envCache.keys().next().value as ScenePresetId | undefined;
          if (oldestKey && oldestKey !== preset) {
            const oldestRig = this.envCache.get(oldestKey);
            if (oldestRig) {
              this.scene.remove(oldestRig.root);
              oldestRig.dispose();
            }
            this.envCache.delete(oldestKey);
          }
        }
      }
      nextRig.root.visible = true;
      this.envRig = nextRig;
      this.currentPreset = preset;
    }
    if (presetChanged || this.currentMood !== mood) {
      this.applyLightingMood(mood);
      this.currentMood = mood;
    }
  }

  private syncAudioForState(
    activeScene: SceneItem | undefined,
    localTime: number,
    activeSub: SubtitleItem | undefined
  ) {
    const sceneLocalAudio = this.project.audioClips.filter(
      (clip) => !isGlobalAudioClip(clip) && clip.sceneId === activeScene?.id
    );
    const globalAudio = this.project.audioClips.filter((clip) => isGlobalAudioClip(clip));
    this.audio.syncClips(sceneLocalAudio, localTime, this.playing, {
      globalClips: globalAudio,
      globalTime: this.currentTime,
      dialogueActive: Boolean(activeSub && activeSub.text.trim()),
      duckingEnabled: this.project.musicDuckingEnabled !== false,
    });
  }

  private syncSceneObjects(objects: SceneObject[]) {
    const incoming = new Set(objects.map((o) => o.id));
    for (const [id, rig] of this.sceneObjects.entries()) {
      if (!incoming.has(id)) {
        this.sceneObjectsGroup.remove(rig.root);
        rig.dispose();
        this.sceneObjects.delete(id);
      }
    }
    for (const obj of objects) {
      const existing = this.sceneObjects.get(obj.id);
      if (existing) {
        const needsRebuild =
          existing.data.type !== obj.type ||
          existing.data.customAssetId !== obj.customAssetId ||
          (obj.type === 'custom_asset' && existing.data.customParts !== obj.customParts) ||
          JSON.stringify(existing.data.sculptRecipe ?? null) !== JSON.stringify(obj.sculptRecipe ?? null) ||
          (Boolean(obj.sculptRecipe) && existing.data.color !== obj.color);
        if (needsRebuild) {
          this.sceneObjectsGroup.remove(existing.root);
          existing.dispose();
          const rebuilt = createSceneObjectRig(obj);
          rebuilt.ring.visible = this.shouldShowObjectRing(obj.id);
          this.sceneObjectsGroup.add(rebuilt.root);
          this.sceneObjects.set(obj.id, rebuilt);
        } else {
          existing.data = obj;
          if (this.draggingObjectId !== obj.id) {
            existing.root.position.set(obj.x, obj.y, obj.z);
          }
          existing.root.rotation.y = obj.rotationY;
          existing.root.scale.setScalar(obj.scale);
          if (obj.type !== 'custom_asset') {
            existing.colorMat.color.set(obj.color);
          }
          existing.ring.visible = this.shouldShowObjectRing(obj.id);
        }
      } else {
        const created = createSceneObjectRig(obj);
        created.ring.visible = this.shouldShowObjectRing(obj.id);
        this.sceneObjectsGroup.add(created.root);
        this.sceneObjects.set(obj.id, created);
      }
    }
  }

  private shouldShowSelectionRing(id: string): boolean {
    return !this.renderMode && !this.isExporting && id === this.selectedId;
  }

  private shouldShowObjectRing(id: string): boolean {
    return !this.renderMode && !this.isExporting && id === this.selectedObjectId;
  }

  private updateSelectionRingVisibility() {
    for (const [cid, rig] of this.characters.entries()) {
      rig.selectionRing.visible = this.shouldShowSelectionRing(cid);
    }
    for (const [oid, rig] of this.sceneObjects.entries()) {
      rig.ring.visible = this.shouldShowObjectRing(oid);
    }
  }

  public setRenderMode(enabled: boolean) {
    this.renderMode = enabled;
    if (enabled) {
      this.dragMode = false;
      this.draggingCharId = null;
      this.draggingObjectId = null;
      this.controls.enabled = true;
    }
    this.updateSelectionRingVisibility();
  }

  public setSelectedCharacter(id: string | null) {
    this.selectedId = id;
    if (id) this.selectedObjectId = null;
    this.updateSelectionRingVisibility();
  }

  public setSelectedSceneObject(id: string | null) {
    this.selectedObjectId = id;
    if (id) this.selectedId = null;
    this.updateSelectionRingVisibility();
  }

  public playCountdownBeep(isGo = false) {
    this.audio.playCountdownBeep(isGo);
  }

  public previewSfx(sfxId: SfxId) {
    this.audio.playSfx(sfxId, 0.85);
  }

  public stopAllAudio() {
    this.audio.stopAllClips();
    this.audio.resetSfxTriggers();
    this.audio.setPlaying(false);
  }

  public focusCharacter(id: string) {
    const rig = this.characters.get(id);
    if (!rig) return;
    const p = rig.root.position;
    this.goToCameraPreset([p.x + 0.6, 2.35, p.z + 5.2], [p.x, 1.8, p.z], 40);
  }

  public focusSceneObject(id: string) {
    const rig = this.sceneObjects.get(id);
    if (!rig) return;
    rig.root.updateWorldMatrix(true, true);
    const bounds = new THREE.Box3().setFromObject(rig.root);
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const distance = Math.max(size.x, size.y, size.z, 1) * 1.7 + 2;
    this.goToCameraPreset(
      [center.x + distance * 0.55, center.y + distance * 0.32, center.z + distance],
      [center.x, center.y, center.z],
      42
    );
  }

  public setModelingView(view: ModelingView) {
    const selectedObject = this.selectedObjectId
      ? this.sceneObjects.get(this.selectedObjectId)
      : undefined;
    const target = selectedObject
      ? new THREE.Vector3(selectedObject.root.position.x, 0, selectedObject.root.position.z)
      : new THREE.Vector3(0, 0, -4);
    const offsets: Record<ModelingView, [number, number, number]> = {
      perspective: [14, 11, 17],
      top: [0, 24, 0],
      front: [0, 4.5, 20],
      side: [20, 4.5, 0],
    };
    const offset = offsets[view];
    this.goToCameraPreset(
      [target.x + offset[0], target.y + offset[1], target.z + offset[2]],
      [target.x, target.y, target.z],
      48
    );
    if (view === 'top') this.camera.up.set(0, 0, -1);
    this.controls.update();
  }

  public setModelingMode(enabled: boolean) {
    this.modelingMode = enabled;
    if (enabled) {
      if (this.playing) this.setPlaying(false);
      this.camGoalPos = null;
      this.camGoalTarget = null;
      this.camGoalFov = null;
    } else {
      this.applyCameraForTime(this.currentTime, true);
    }
  }

  public setDragMode(enabled: boolean) {
    this.dragMode = enabled;
    this.controls.enabled = !enabled;
  }

  public setPlaying(playing: boolean) {
    this.playing = playing;
    this.audio.setPlaying(playing);
    const activeScene = this.resolveActiveScene(this.currentTime);
    const localTime = activeScene ? this.currentTime - activeScene.start : this.currentTime;
    this.syncAudioForState(activeScene, localTime, this.getActiveSubtitle());
    this.callbacks.onPlayingChange(playing);
  }

  public setPlaybackRange(range: { start: number; end: number } | null) {
    this.playbackRange = range && range.end > range.start + 0.05 ? range : null;
    if (
      this.playbackRange &&
      (this.currentTime < this.playbackRange.start || this.currentTime >= this.playbackRange.end)
    ) {
      this.seek(this.playbackRange.start);
    }
  }

  public setLoop(loop: boolean) {
    this.loop = loop;
  }

  public seek(time: number) {
    const minTime = this.playbackRange?.start ?? 0;
    const maxTime = Math.max(minTime + 0.1, this.playbackRange?.end ?? this.project.duration);
    this.currentTime = Math.max(minTime, Math.min(maxTime, time));
    this.audio.stopAllClips();
    if (this.playing) {
      const activeScene = this.resolveActiveScene(this.currentTime);
      const localTime = activeScene ? this.currentTime - activeScene.start : this.currentTime;
      this.syncAudioForState(activeScene, localTime, this.getActiveSubtitle());
    }
    this.callbacks.onTimeUpdate(this.currentTime);
    if (!this.modelingMode) this.applyCameraForTime(this.currentTime, true);
  }

  public getCameraSnapshot(): { position: [number, number, number]; target: [number, number, number]; fov: number } {
    return {
      position: [Number(this.camera.position.x.toFixed(2)), Number(this.camera.position.y.toFixed(2)), Number(this.camera.position.z.toFixed(2))],
      target: [Number(this.controls.target.x.toFixed(2)), Number(this.controls.target.y.toFixed(2)), Number(this.controls.target.z.toFixed(2))],
      fov: Math.round(this.camera.fov),
    };
  }

  public goToCameraPreset(pos: [number, number, number], target: [number, number, number], fov = 48) {
    this.camera.up.set(0, 1, 0);
    this.camGoalPos = new THREE.Vector3(pos[0], pos[1], pos[2]);
    this.camGoalTarget = new THREE.Vector3(target[0], target[1], target[2]);
    this.camGoalFov = fov;
  }

  public triggerCameraShake(amount = 0.25) {
    if (this.project.cameraShakeEnabled) {
      this.shakeIntensity = Math.max(this.shakeIntensity, amount);
    }
  }

  public triggerHorn() {
    this.minibus.hornFlash = 1.0;
    this.triggerCameraShake(0.22);
    this.audio.playHorn();
  }

  public triggerConfetti() {
    this.audio.playPop();
    const colors = ['#facc15', '#f97316', '#ec4899', '#38bdf8', '#22c55e', '#a855f7'];
    const geo = new THREE.BoxGeometry(0.18, 0.06, 0.18);
    for (let i = 0; i < 42; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.4 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set((Math.random() - 0.5) * 6, 1.8 + Math.random() * 1.4, 1.5 + (Math.random() - 0.5) * 3.5);
      this.particleGroup.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 6, 4.2 + Math.random() * 3.8, (Math.random() - 0.5) * 5),
        rotVel: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
        life: 0,
        maxLife: 2.2 + Math.random() * 0.8,
        gravity: 9.2,
      });
    }
  }

  public triggerFountainSplash() {
    this.fountainBoost = 1.8;
    this.audio.playSplash();
    const geo = new THREE.SphereGeometry(0.12, 8, 6);
    const mat = new THREE.MeshBasicMaterial({ color: '#bae6fd', transparent: true, opacity: 0.88 });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(Math.cos(a) * 1.6, 1.3, -13 + Math.sin(a) * 1.6);
      this.particleGroup.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(a) * (1.8 + Math.random()), 4.5 + Math.random() * 2.5, Math.sin(a) * (1.8 + Math.random())),
        rotVel: new THREE.Vector3(0, 0, 0),
        life: 0,
        maxLife: 1.3,
        gravity: 11.5,
      });
    }
  }

  public triggerShockwave() {
    this.shockwaveAge = 0;
    this.shockwaveRing.visible = true;
    this.triggerCameraShake(0.32);
    this.audio.playPop();
    for (const rig of this.characters.values()) {
      rig.bounceVelocity = 5.4;
      rig.waveBoost = 1.0;
    }
  }

  private getExportDimensions(): { w: number; h: number } {
    return getExportDimensionsForFormat(
      this.project.format,
      this.project.exportQuality,
      this.isSoftwareGl
    );
  }

  private enterExportResolution(w: number, h: number) {
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private exitExportResolution() {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(width, height, true);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  public capturePng(): string {
    const { w, h } = this.getExportDimensions();
    const prevExporting = this.isExporting;
    this.isExporting = true;
    this.updateSelectionRingVisibility();
    this.enterExportResolution(w, h);
    this.renderer.render(this.scene, this.camera);
    const out = this.composeExportFrame(w, h);
    const dataUrl = out.toDataURL('image/png');
    this.isExporting = prevExporting;
    if (!this.isExporting) this.exitExportResolution();
    this.updateSelectionRingVisibility();
    this.renderer.render(this.scene, this.camera);
    return dataUrl;
  }

  public setAiFollowEnabled(enabled: boolean) {
    this.aiFollowEnabled = Boolean(enabled);
  }

  public getAiFollowEnabled(): boolean {
    return this.aiFollowEnabled;
  }

  public getCharacterPartWorldPosition(charId: string, part: CameraFocusPart = 'full'): THREE.Vector3 | null {
    const rig = this.characters.get(charId);
    if (!rig || !rig.root.visible) return null;
    if (rig.moonmotor) {
      return rig.moonmotor.getPartWorldPosition(part);
    }
    rig.root.updateMatrixWorld(true);
    const p = new THREE.Vector3();
    rig.root.getWorldPosition(p);
    const s = rig.root.scale.y || 1;
    switch (part) {
      case 'head':
      case 'face':
      case 'eyes':
      case 'nose':
      case 'mouth':
      case 'ears':
      case 'hair':
        p.y += (part === 'hair' ? 2.52 : part === 'mouth' ? 2.12 : 2.26) * s;
        return p;
      case 'torso':
        p.y += 1.55 * s;
        return p;
      case 'hands':
      case 'prop':
        p.y += 1.3 * s;
        return p;
      case 'legs':
        p.y += 0.68 * s;
        return p;
      case 'feet':
        p.y += 0.16 * s;
        return p;
      case 'full':
      default:
        p.y += 1.35 * s;
        return p;
    }
  }

  public focusCharacterPart(
    charId: string,
    part: CameraFocusPart = 'face',
    angle: 'front' | 'three_quarter' | 'side_left' | 'side_right' | 'back' = 'three_quarter',
    immediate = false
  ): boolean {
    const rig = this.characters.get(charId);
    if (!rig) return false;
    const focus = this.getCharacterPartWorldPosition(charId, part);
    if (!focus) return false;
    const s = rig.root.scale.y || 1;
    const dist =
      part === 'nose' || part === 'mouth' || part === 'eyes' || part === 'ears'
        ? 1.15 * s
        : part === 'face' || part === 'head' || part === 'hair'
        ? 1.85 * s
        : part === 'hands' || part === 'prop' || part === 'feet'
        ? 2.1 * s
        : part === 'torso' || part === 'legs'
        ? 2.9 * s
        : 4.8 * s;

    const baseYaw = rig.root.rotation.y;
    const angleOffset =
      angle === 'front'
        ? 0
        : angle === 'side_left'
        ? -Math.PI * 0.48
        : angle === 'side_right'
        ? Math.PI * 0.48
        : angle === 'back'
        ? Math.PI
        : 0.46; // three_quarter
    const yaw = baseYaw + angleOffset;
    const yLift =
      part === 'feet' ? 0.32 * s : part === 'full' ? 0.45 * s : 0.12 * s;
    const camPos = new THREE.Vector3(
      focus.x + Math.sin(yaw) * dist,
      Math.max(0.35, focus.y + yLift),
      focus.z + Math.cos(yaw) * dist
    );
    const fov = part === 'nose' || part === 'mouth' || part === 'eyes' ? 32 : part === 'full' ? 42 : 36;
    if (immediate) {
      this.camGoalPos = null;
      this.camGoalTarget = null;
      this.camGoalFov = null;
      this.camera.position.copy(camPos);
      this.controls.target.copy(focus);
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
      this.controls.update();
    } else {
      this.camGoalPos = camPos;
      this.camGoalTarget = focus;
      this.camGoalFov = fov;
    }
    return true;
  }

  public focusOnActivity(event: AiActivityEvent): boolean {
    if (!this.aiFollowEnabled) return false;
    if (event.targetType === 'character' || event.targetType === 'sculpt') {
      if (event.targetId && this.characters.has(event.targetId)) {
        const part = event.focusPart ?? (event.targetType === 'sculpt' ? 'face' : 'full');
        const angle =
          part === 'ears'
            ? 'side_right'
            : part === 'nose' || part === 'face' || part === 'mouth' || part === 'eyes'
            ? 'three_quarter'
            : 'three_quarter';
        return this.focusCharacterPart(event.targetId, part, angle, false);
      }
      if (event.targetId && this.sceneObjects.has(event.targetId)) {
        const objRig = this.sceneObjects.get(event.targetId)!;
        const p = objRig.root.position.clone();
        p.y += 1.0 * (objRig.root.scale.y || 1);
        this.camGoalTarget = p;
        this.camGoalPos = new THREE.Vector3(p.x + 2.8, Math.max(0.9, p.y + 1.25), p.z + 3.2);
        this.camGoalFov = 38;
        return true;
      }
    }
    if (event.targetType === 'object' && event.targetId && this.sceneObjects.has(event.targetId)) {
      const objRig = this.sceneObjects.get(event.targetId)!;
      const p = objRig.root.position.clone();
      p.y += 1.0 * (objRig.root.scale.y || 1);
      this.camGoalTarget = p;
      this.camGoalPos = new THREE.Vector3(p.x + 3.2, Math.max(1.0, p.y + 1.4), p.z + 3.6);
      this.camGoalFov = 40;
      return true;
    }
    if (event.position) {
      const p = new THREE.Vector3(event.position[0], Math.max(1.0, event.position[1]), event.position[2]);
      this.camGoalTarget = p;
      this.camGoalPos = new THREE.Vector3(p.x + 3.8, p.y + 2.1, p.z + 4.8);
      this.camGoalFov = 42;
      return true;
    }
    return false;
  }

  public inspectCharacterRig(charId: string): Record<string, unknown> | null {
    const rig = this.characters.get(charId);
    if (!rig) return null;
    if (rig.moonmotor) {
      const report = rig.moonmotor.inspect();
      return {
        id: charId,
        name: rig.config.name,
        engineMode: 'moonmotor',
        sculptEditsCount: rig.config.sculptEdits?.length ?? 0,
        report,
      };
    }
    return {
      id: charId,
      name: rig.config.name,
      engineMode: 'classic',
      sculptEditsCount: rig.config.sculptEdits?.length ?? 0,
      note: 'Personnage sur le moteur classique. Passez engineMode à "moonmotor" pour l’audit anatomique SDF/morph complet.',
    };
  }

  public applyLiveSculptToCharacter(
    charId: string,
    edits: CharacterSculptStroke[]
  ): { ok: boolean; appliedCount: number; affectedVertices: number } {
    const rig = this.characters.get(charId);
    if (!rig || !rig.moonmotor) {
      return { ok: false, appliedCount: 0, affectedVertices: 0 };
    }
    const res = rig.moonmotor.applySculptEdits(edits);
    return { ok: true, ...res };
  }

  public captureMultiAngleSnapshots(
    targetId?: string,
    angles: Array<'front' | 'three_quarter' | 'side_left' | 'side_right' | 'closeup_face' | 'back'> = [
      'front',
      'three_quarter',
      'side_left',
      'closeup_face',
    ]
  ): Array<{ angle: string; dataUrl: string }> {
    const savedPos = this.camera.position.clone();
    const savedTarget = this.controls.target.clone();
    const savedFov = this.camera.fov;
    const savedGoalPos = this.camGoalPos;
    const savedGoalTarget = this.camGoalTarget;
    const savedGoalFov = this.camGoalFov;

    const results: Array<{ angle: string; dataUrl: string }> = [];
    const targetCharId =
      targetId && this.characters.has(targetId)
        ? targetId
        : this.characters.keys().next().value;

    for (const angle of angles) {
      if (targetCharId) {
        if (angle === 'closeup_face') {
          this.focusCharacterPart(targetCharId, 'face', 'three_quarter', true);
        } else {
          this.focusCharacterPart(targetCharId, 'full', angle, true);
        }
      }
      this.renderer.render(this.scene, this.camera);
      results.push({ angle, dataUrl: this.capturePng() });
    }

    // Restore original camera state cleanly
    this.camera.position.copy(savedPos);
    this.controls.target.copy(savedTarget);
    this.camera.fov = savedFov;
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.camGoalPos = savedGoalPos;
    this.camGoalTarget = savedGoalTarget;
    this.camGoalFov = savedGoalFov;
    this.renderer.render(this.scene, this.camera);
    return results;
  }

  public captureThumbnail(titleText?: string): string {
    const { w, h } = this.getExportDimensions();
    const prevExporting = this.isExporting;
    this.isExporting = true;
    this.updateSelectionRingVisibility();
    this.enterExportResolution(w, h);
    this.renderer.render(this.scene, this.camera);
    const out = this.composeExportFrame(w, h);
    if (titleText && titleText.trim()) {
      const ctx = out.getContext('2d');
      if (ctx) {
        const uiScale = this.project.format === '9:16' ? w / 720 : h / 720;
        ctx.save();
        const grad = ctx.createLinearGradient(0, h * 0.65, 0, h);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, 'rgba(0,0,0,0.72)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, h * 0.65, w, h * 0.35);
        ctx.font = `900 ${Math.round(58 * uiScale)}px "Bricolage Grotesque", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.round(12 * uiScale);
        ctx.strokeStyle = '#09090b';
        ctx.strokeText(titleText.trim().slice(0, 28), w / 2, h * 0.84);
        ctx.fillStyle = '#fde047';
        ctx.fillText(titleText.trim().slice(0, 28), w / 2, h * 0.84);
        ctx.restore();
      }
    }
    const dataUrl = out.toDataURL('image/png');
    this.isExporting = prevExporting;
    if (!this.isExporting) this.exitExportResolution();
    this.updateSelectionRingVisibility();
    this.renderer.render(this.scene, this.camera);
    return dataUrl;
  }

  public static isMp4Supported(): boolean {
    if (typeof MediaRecorder === 'undefined') return false;
    return (
      MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.42E01E,mp4a.40.2') ||
      MediaRecorder.isTypeSupported('video/mp4')
    );
  }

  public startVideoExport(preferMp4 = true) {
    if (this.isExporting) return;
    this.isExporting = true;
    this.exportCancelled = false;
    this.recordChunks = [];
    this.audio.resetSfxTriggers();
    this.updateSelectionRingVisibility();

    const { w, h } = this.getExportDimensions();
    const is1080 = this.project.exportQuality === '1080p' && !this.isSoftwareGl;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    this.recordCanvas = canvas;
    this.recordCtx = canvas.getContext('2d', { alpha: false });
    if (this.recordCtx) {
      this.recordCtx.imageSmoothingEnabled = true;
      this.recordCtx.imageSmoothingQuality = 'high';
    }

    // Render WebGL at exact native output resolution so there is zero upscaling blur
    this.enterExportResolution(w, h);

    const rawFps = this.project.exportFps ?? (is1080 ? 24 : 30);
    const fps = this.isSoftwareGl ? Math.min(30, rawFps) : rawFps;
    const stream = canvas.captureStream(fps);
    if (this.project.audioEnabled) {
      const audioTrack = this.audio.getStreamTrack();
      if (audioTrack) stream.addTrack(audioTrack);
    }

    const mimeCandidates = preferMp4
      ? [
          'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
          'video/mp4',
          'video/webm;codecs=vp8',
          'video/webm;codecs=vp9',
          'video/webm',
        ]
      : ['video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/webm', 'video/mp4'];
    const mimeType =
      mimeCandidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ||
      'video/webm';
    this.exportExt = mimeType.includes('mp4') ? 'mp4' : 'webm';
    const videoBitsPerSecond = getExportBitrate(
      is1080 ? '1080p' : '720p',
      this.project.exportBitrateQuality ?? 'high',
      fps
    );

    try {
      this.recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond });
    } catch {
      try {
        this.recorder = new MediaRecorder(stream);
      } catch {
        this.isExporting = false;
        this.exitExportResolution();
        this.updateSelectionRingVisibility();
        this.callbacks.onExportError?.('Votre navigateur ne prend pas en charge l’enregistrement vidéo.');
        return;
      }
    }

    this.recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) this.recordChunks.push(ev.data);
    };

    this.recorder.onerror = () => {
      this.exportCancelled = true;
      this.isExporting = false;
      this.setPlaying(false);
      this.exitExportResolution();
      this.updateSelectionRingVisibility();
      this.callbacks.onExportError?.('Erreur d’enregistrement. Essayez le mode 720p Fluide.');
    };

    this.recorder.onstop = () => {
      const wasCancelled = this.exportCancelled;
      this.isExporting = false;
      this.setPlaying(false);
      this.exitExportResolution();
      this.updateSelectionRingVisibility();
      this.callbacks.onExportProgress?.(1);
      if (!wasCancelled && this.recordChunks.length > 0) {
        const blob = new Blob(this.recordChunks, { type: mimeType });
        const safeName = this.project.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'neobloc-video';
        this.callbacks.onExportComplete?.(blob, `${safeName}.${this.exportExt}`);
      }
      this.recordCanvas = null;
      this.recordCtx = null;
      this.recorder = null;
    };

    this.currentTime = 0;
    this.renderer.render(this.scene, this.camera);
    this.composeExportFrame(w, h);
    this.setPlaying(true);
    this.recorder.start(400);
  }

  public cancelExport() {
    this.exportCancelled = true;
    if (this.recorder && this.recorder.state !== 'inactive') {
      this.recorder.stop();
    } else {
      this.isExporting = false;
      this.setPlaying(false);
      this.exitExportResolution();
      this.updateSelectionRingVisibility();
    }
  }

  private getActiveSubtitle(): SubtitleItem | undefined {
    const scene = this.resolveActiveScene(this.currentTime);
    const time = this.getSceneLocalTime(scene);
    return this.project.subtitles.find(
      (subtitle) =>
        subtitle.sceneId === scene?.id && time >= subtitle.start && time <= subtitle.end
    );
  }

  private getSceneLocalTime(scene = this.resolveActiveScene(this.currentTime)) {
    return scene ? this.currentTime - scene.start : this.currentTime;
  }

  private computeBubbleProjection(activeSub?: SubtitleItem): BubbleScreenProjection | null {
    const activeScene = this.resolveActiveScene(this.currentTime);
    const effVisual = resolveEffectiveVisualSettings(this.project, activeScene);
    if (!effVisual.bubblesEnabled) return null;
    if (!activeSub || !activeSub.showBubble || !activeSub.speakerId || !activeSub.text.trim()) return null;
    const rig = this.characters.get(activeSub.speakerId);
    if (!rig || !rig.root.visible) return null;
    _headVec.set(rig.root.position.x, rig.bodyPivot.position.y + 3.05 * rig.root.scale.y, rig.root.position.z);
    _headVec.project(this.camera);
    if (_headVec.z > 1) return null;
    const x = (_headVec.x + 1) / 2;
    const y = (-_headVec.y + 1) / 2;
    const progress = Math.min(1, Math.max(0, (this.getSceneLocalTime() - activeSub.start) / 0.25));
    return {
      visible: x > 0.02 && x < 0.98 && y > 0.04 && y < 0.92,
      x,
      y,
      text: activeSub.text,
      speakerName: rig.config.name,
      progress,
    };
  }

  private composeExportFrame(targetW?: number, targetH?: number): HTMLCanvasElement {
    const src = this.renderer.domElement;
    const isVertical = this.project.format === '9:16';
    const fallback = this.getExportDimensions();
    const canvas = this.recordCanvas || document.createElement('canvas');
    if (!this.recordCanvas) {
      canvas.width = targetW ?? fallback.w;
      canvas.height = targetH ?? fallback.h;
    }
    const ctx = this.recordCtx || canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const cw = canvas.width;
    const ch = canvas.height;
    const uiScale = isVertical ? cw / 720 : ch / 720;
    const srcRatio = src.width / src.height;
    const dstRatio = cw / ch;

    let sx = 0;
    let sy = 0;
    let sw = src.width;
    let sh = src.height;
    if (Math.abs(srcRatio - dstRatio) > 0.005) {
      if (srcRatio > dstRatio) {
        sw = src.height * dstRatio;
        sx = (src.width - sw) / 2;
      } else {
        sh = src.width / dstRatio;
        sy = (src.height - sh) / 2;
      }
    }

    // Apply visual color filter to exported video frame (per-scene override or global)
    const activeSceneForExport = this.resolveActiveScene(this.currentTime);
    const effVisual = resolveEffectiveVisualSettings(this.project, activeSceneForExport);
    const cssFilter = buildCssFilter(effVisual);
    ctx.save();
    ctx.filter = cssFilter || 'none';
    ctx.drawImage(src, sx, sy, sw, sh, 0, 0, cw, ch);
    ctx.restore();

    // Optional cinema vignette overlay
    const vig = effVisual.vignette;
    if (vig > 0.02) {
      const grad = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.28, cw / 2, ch / 2, Math.max(cw, ch) * 0.68);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(0,0,0,${Math.min(0.82, vig)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);
    }

    const activeSub = this.getActiveSubtitle();
    const subtitleTime = this.getSceneLocalTime();

    // Draw scene transition overlay on exported video
    const trState = this.computeTransitionState();
    if (trState.amount > 0.01 && trState.type !== 'none') {
      if (trState.type === 'fade') {
        ctx.fillStyle = `rgba(0,0,0,${trState.amount})`;
        ctx.fillRect(0, 0, cw, ch);
      } else if (trState.type === 'white_fade') {
        ctx.fillStyle = `rgba(255,255,255,${trState.amount})`;
        ctx.fillRect(0, 0, cw, ch);
      } else if (trState.type === 'flash') {
        ctx.fillStyle = `rgba(255,255,255,${trState.amount * 0.92})`;
        ctx.fillRect(0, 0, cw, ch);
      } else if (trState.type === 'zoom') {
        const grad = ctx.createRadialGradient(cw / 2, ch / 2, cw * 0.08, cw / 2, ch / 2, Math.max(cw, ch) * 0.7);
        grad.addColorStop(0, `rgba(255,255,255,${trState.amount * 0.25})`);
        grad.addColorStop(1, `rgba(0,0,0,${trState.amount * 0.85})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, cw, ch);
      } else if (trState.type === 'slide') {
        ctx.fillStyle = `rgba(11,13,17,${trState.amount * 0.9})`;
        ctx.fillRect(0, 0, cw * trState.amount, ch);
      } else if (trState.type === 'slide_up') {
        const h = ch * trState.amount;
        ctx.fillStyle = `rgba(11,13,17,${trState.amount * 0.9})`;
        ctx.fillRect(0, ch - h, cw, h);
      } else if (trState.type === 'wipe') {
        const half = (cw / 2) * trState.amount;
        ctx.fillStyle = `rgba(11,13,17,0.96)`;
        ctx.fillRect(0, 0, half, ch);
        ctx.fillRect(cw - half, 0, half, ch);
      }
    }

    // Draw 3D comic speech bubble on export canvas (only if enabled globally)
    const bubble = this.computeBubbleProjection(activeSub);
    if (bubble && bubble.visible) {
      const fullX = bubble.x * src.width;
      const fullY = bubble.y * src.height;
      const bx = ((fullX - sx) / sw) * cw;
      const by = ((fullY - sy) / sh) * ch;
      if (bx > 30 * uiScale && bx < cw - 30 * uiScale && by > 30 * uiScale && by < ch - 80 * uiScale) {
        ctx.save();
        ctx.translate(bx, by);
        const pop = 0.75 + 0.25 * Math.min(1, bubble.progress * 1.4);
        ctx.scale(pop, pop);
        ctx.font = `700 ${Math.round(24 * uiScale)}px "Plus Jakarta Sans", sans-serif`;
        const label = bubble.text.length > 34 ? `${bubble.text.slice(0, 32)}…` : bubble.text;
        const tw = ctx.measureText(label).width;
        const bw = tw + 34 * uiScale;
        const bh = 50 * uiScale;
        const tailOffset = 14 * uiScale;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = Math.max(2, 3.5 * uiScale);
        ctx.beginPath();
        drawRoundedRect(ctx, -bw / 2, -bh - tailOffset, bw, bh, 18 * uiScale);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-10 * uiScale, -tailOffset - 2 * uiScale);
        ctx.lineTo(0, 0);
        ctx.lineTo(10 * uiScale, -tailOffset - 2 * uiScale);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#111827';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 0, -bh / 2 - tailOffset);
        ctx.restore();
      }
    }

    // Draw active subtitle (respecting per-scene override or global)
    if (effVisual.subtitlesEnabled && activeSub && activeSub.text.trim()) {
      const span = Math.max(0.2, activeSub.end - activeSub.start);
      const frac = Math.min(1, Math.max(0, (subtitleTime - activeSub.start) / span));
      const popScale = 0.85 + 0.15 * Math.min(1, (subtitleTime - activeSub.start) / 0.18);
      const posY = this.project.subtitlePositionY ?? activeSub.positionY;
      const y = (posY / 100) * ch;
      const subScale = this.project.subtitleScale ?? 1.0;

      ctx.save();
      ctx.translate(cw / 2, y);
      ctx.scale(popScale * subScale, popScale * subScale);
      const fontSize = Math.round((isVertical ? 52 : 50) * uiScale);
      ctx.font = `800 ${fontSize}px "Bricolage Grotesque", sans-serif`;
      ctx.textBaseline = 'middle';

      if (activeSub.style === 'banner') {
        const mw = ctx.measureText(activeSub.text).width + 52 * uiScale;
        ctx.fillStyle = 'rgba(10, 12, 18, 0.88)';
        ctx.beginPath();
        drawRoundedRect(ctx, -mw / 2, -40 * uiScale, mw, 80 * uiScale, 16 * uiScale);
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fde047';
        ctx.fillText(activeSub.text, 0, 0);
      } else if (activeSub.karaoke) {
        const words = activeSub.text.split(/\s+/).filter(Boolean);
        const activeIdx = Math.min(words.length - 1, Math.floor(frac * words.length));
        const spaceW = ctx.measureText(' ').width;
        const widths = words.map((w) => ctx.measureText(w).width);
        const totalW = widths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, words.length - 1);
        let curX = -totalW / 2;
        ctx.textAlign = 'left';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.round(10 * uiScale);
        words.forEach((word, i) => {
          const isCurr = i === activeIdx;
          ctx.strokeStyle = activeSub.style === 'cyan-glow' ? '#082f49' : '#09090b';
          ctx.strokeText(word, curX, isCurr ? -5 * uiScale : 0);
          ctx.fillStyle = isCurr
            ? '#f59e0b'
            : activeSub.style === 'white-pop'
            ? '#ffffff'
            : activeSub.style === 'cyan-glow'
            ? '#67e8f9'
            : '#fde047';
          ctx.fillText(word, curX, isCurr ? -5 * uiScale : 0);
          curX += widths[i] + spaceW;
        });
      } else {
        ctx.textAlign = 'center';
        ctx.lineWidth = Math.round(10 * uiScale);
        ctx.lineJoin = 'round';
        ctx.strokeStyle = activeSub.style === 'cyan-glow' ? '#082f49' : '#09090b';
        ctx.strokeText(activeSub.text, 0, 0);
        ctx.fillStyle = activeSub.style === 'white-pop' ? '#ffffff' : activeSub.style === 'cyan-glow' ? '#67e8f9' : '#fde047';
        ctx.fillText(activeSub.text, 0, 0);
      }
      ctx.restore();
    }

    return canvas;
  }

  private spawnVfxBurst(vfx: VfxClip, x: number, y: number, z: number) {
    const intensity = Math.max(0.3, Math.min(1.5, vfx.intensity || 1));
    if (vfx.type === 'lightning') {
      this.lightningFlash = 0.85 * intensity;
      this.triggerCameraShake(0.24 * intensity);
      return;
    }
    if (vfx.type === 'confetti') {
      const colors = ['#facc15', '#f97316', '#ec4899', '#38bdf8', '#22c55e', '#a855f7'];
      const geo = new THREE.BoxGeometry(0.16, 0.05, 0.16);
      const count = Math.round(10 * intensity);
      for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({ color: colors[i % colors.length] });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x + (Math.random() - 0.5) * 3.8, y + 2.4 + Math.random() * 1.2, z + (Math.random() - 0.5) * 2.2);
        this.particleGroup.add(mesh);
        this.particles.push({
          mesh,
          vel: new THREE.Vector3((Math.random() - 0.5) * 3.2, 2.2 + Math.random() * 2.4, (Math.random() - 0.5) * 2.6),
          rotVel: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9),
          life: 0,
          maxLife: 1.8 + Math.random() * 0.7,
          gravity: 5.5,
        });
      }
      return;
    }
    if (vfx.type === 'hearts') {
      const geo = new THREE.OctahedronGeometry(0.16, 0);
      const mat = new THREE.MeshBasicMaterial({ color: '#f43f5e' });
      const count = Math.round(5 * intensity);
      for (let i = 0; i < count; i++) {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.scale.set(1.1, 1.0, 0.55);
        mesh.position.set(x + (Math.random() - 0.5) * 1.6, y + 2.1 + Math.random() * 0.6, z + (Math.random() - 0.5) * 1.0);
        this.particleGroup.add(mesh);
        this.particles.push({
          mesh,
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.7, 1.6 + Math.random() * 1.1, (Math.random() - 0.5) * 0.6),
          rotVel: new THREE.Vector3(0, 2.4, 0),
          life: 0,
          maxLife: 1.6 + Math.random() * 0.5,
          gravity: -0.6,
        });
      }
      return;
    }
    if (vfx.type === 'stars') {
      const geo = new THREE.OctahedronGeometry(0.18, 0);
      const mat = new THREE.MeshBasicMaterial({ color: '#fde047' });
      const count = Math.round(6 * intensity);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x + Math.cos(a) * 0.5, y + 2.75, z + Math.sin(a) * 0.5);
        this.particleGroup.add(mesh);
        this.particles.push({
          mesh,
          vel: new THREE.Vector3(Math.cos(a) * 2.2, 1.8 + Math.random(), Math.sin(a) * 2.2),
          rotVel: new THREE.Vector3(5, 7, 4),
          life: 0,
          maxLife: 0.95,
          gravity: 4.0,
        });
      }
      return;
    }
    if (vfx.type === 'smoke') {
      const geo = new THREE.SphereGeometry(0.32, 8, 6);
      const mat = new THREE.MeshBasicMaterial({ color: '#cbd5e1', transparent: true, opacity: 0.55 });
      const count = Math.round(4 * intensity);
      for (let i = 0; i < count; i++) {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x + (Math.random() - 0.5) * 1.4, y + 0.3 + Math.random() * 0.4, z + (Math.random() - 0.5) * 1.2);
        this.particleGroup.add(mesh);
        this.particles.push({
          mesh,
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.8, 1.4 + Math.random() * 0.9, (Math.random() - 0.5) * 0.6),
          rotVel: new THREE.Vector3(0.5, 0.5, 0),
          life: 0,
          maxLife: 1.5,
          gravity: -0.4,
        });
      }
    }
  }

  private resolveCharacterAction(
    cfg: CharacterConfig,
    time: number,
    fallback?: SceneCharacterState,
    sceneId?: string
  ): {
    animation: AnimationType;
    expression: ExpressionType;
    walkSpeed: number;
    targetX?: number;
    targetZ?: number;
    interactWithId?: string;
    talkOverlay?: boolean;
    clipProgress: number;
    hasClip: boolean;
  } {
    if (this.playing || time > 0.05) {
      const clip = cfg.actionClips?.find(
        (action) => action.sceneId === sceneId && time >= action.start && time < action.end
      );
      if (clip) {
        const span = Math.max(0.05, clip.end - clip.start);
        return {
          animation: clip.animation,
          expression: clip.expression,
          walkSpeed: clip.walkSpeed,
          targetX: clip.targetX,
          targetZ: clip.targetZ,
          interactWithId: clip.interactWithId,
          talkOverlay: clip.talkOverlay,
          clipProgress: Math.max(0, Math.min(1, (time - clip.start) / span)),
          hasClip: true,
        };
      }
    }
    return {
      animation: fallback?.animation ?? cfg.animation,
      expression: fallback?.expression ?? cfg.expression,
      walkSpeed: fallback?.walkSpeed ?? cfg.walkSpeed,
      clipProgress: 0,
      hasClip: false,
    };
  }

  private applyCameraForTime(time: number, instant: boolean) {
    const activeScene = this.resolveActiveScene(time);
    if (!activeScene) return;
    this.cameraSceneId = activeScene.id;
    const localTime = Math.max(0, time - activeScene.start);

    const sceneShots = getSceneShots(this.project, activeScene.id);
    const sceneKeyframes = this.project.cameraKeyframes.filter(
      (keyframe) => keyframe.sceneId === activeScene.id
    );
    this.cameraConfigSignature = JSON.stringify([
      this.project.autoCamera,
      this.project.format,
      activeScene.camera,
      sceneKeyframes,
      sceneShots,
    ]);

    // Priority 1: First-class Camera Shots (Plans) inside the scene
    if (this.project.autoCamera && sceneShots.length > 0) {
      const shot = sceneShots.find((s) => localTime >= s.start && localTime < s.end);
      if (shot) {
        const actorPositions = Array.from(this.characters.values()).map((rig) => ({
          id: rig.id,
          x: rig.root.position.x,
          z: rig.root.position.z,
          rotationY: rig.root.rotation.y,
          scale: rig.root.scale.y,
          visible: rig.root.visible,
        }));
        const pose = evaluateCameraShot(shot, localTime, actorPositions, this.project.format);
        const poseValid =
          pose.position.every(Number.isFinite) &&
          pose.target.every(Number.isFinite) &&
          Number.isFinite(pose.fov);
        if (!poseValid) return;
        _vecA.set(...pose.position);
        _vecB.set(...pose.target);
        if (instant || shot.transitionIn === 'cut' || shot.transitionIn === 'fade') {
          const blend = instant || localTime - shot.start < 0.08 ? 1 : 0.28;
          this.camera.position.lerp(_vecA, blend);
          this.controls.target.lerp(_vecB, blend);
          this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, pose.fov, blend);
          this.camera.updateProjectionMatrix();
          if (instant) this.controls.update();
        } else {
          this.camera.position.lerp(_vecA, 0.12);
          this.controls.target.lerp(_vecB, 0.12);
          this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, pose.fov, 0.11);
          this.camera.updateProjectionMatrix();
        }
        return;
      }
    }

    // Priority 2: Legacy camera keyframes
    if (this.project.autoCamera && sceneKeyframes.length > 0) {
      this.applyCameraKeyframes(localTime, instant, sceneKeyframes);
      return;
    }

    // Priority 3: Static scene camera snapshot
    const camera = activeScene.camera;
    if (!camera) return;
    this.camGoalPos = null;
    this.camGoalTarget = null;
    this.camGoalFov = null;
    if (instant) {
      this.camera.position.set(...camera.position);
      this.controls.target.set(...camera.target);
      this.camera.fov = camera.fov;
      this.camera.updateProjectionMatrix();
      this.controls.update();
    } else {
      this.goToCameraPreset(camera.position, camera.target, camera.fov);
    }
  }

  private applyCameraKeyframes(time: number, instant: boolean, keyframes: CameraKeyframe[]) {
    const kfs = [...keyframes].sort((a, b) => a.time - b.time);
    if (kfs.length === 0) return;

    let k0: CameraKeyframe = kfs[0];
    let k1: CameraKeyframe = kfs[kfs.length - 1];
    let alpha = 0;

    if (time <= kfs[0].time) {
      k0 = kfs[0];
      k1 = kfs[0];
    } else if (time >= kfs[kfs.length - 1].time) {
      k0 = kfs[kfs.length - 1];
      k1 = kfs[kfs.length - 1];
    } else {
      for (let i = 0; i < kfs.length - 1; i++) {
        if (time >= kfs[i].time && time <= kfs[i + 1].time) {
          k0 = kfs[i];
          k1 = kfs[i + 1];
          const span = Math.max(0.001, k1.time - k0.time);
          const raw = (time - k0.time) / span;
          alpha = raw * raw * (3 - 2 * raw);
          break;
        }
      }
    }

    _vecA.set(
      THREE.MathUtils.lerp(k0.position[0], k1.position[0], alpha),
      THREE.MathUtils.lerp(k0.position[1], k1.position[1], alpha),
      THREE.MathUtils.lerp(k0.position[2], k1.position[2], alpha)
    );
    _vecB.set(
      THREE.MathUtils.lerp(k0.target[0], k1.target[0], alpha),
      THREE.MathUtils.lerp(k0.target[1], k1.target[1], alpha),
      THREE.MathUtils.lerp(k0.target[2], k1.target[2], alpha)
    );
    const fov = THREE.MathUtils.lerp(k0.fov, k1.fov, alpha);

    if (instant) {
      this.camera.position.copy(_vecA);
      this.controls.target.copy(_vecB);
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    } else {
      this.camera.position.lerp(_vecA, 0.14);
      this.controls.target.lerp(_vecB, 0.14);
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, fov, 0.12);
      this.camera.updateProjectionMatrix();
    }
  }

  private updateCharacterPose(
    rig: CharacterRig,
    t: number,
    dt: number,
    isPlayback: boolean,
    activeSpeakerId?: string,
    activeScene?: SceneItem,
    activeSub?: SubtitleItem
  ) {
    const cfg = rig.config;
    const eff = this.getEffectiveCharacterState(cfg, activeScene);
    rig.root.visible = eff.visible;
    if (!eff.visible) return;
    rig.root.scale.setScalar(eff.scale);

    const resolved = isPlayback
      ? this.resolveCharacterAction(
          cfg,
          activeScene ? this.currentTime - activeScene.start : this.currentTime,
          eff,
          activeScene?.id
        )
      : {
          animation: eff.animation,
          expression: eff.expression,
          walkSpeed: eff.walkSpeed,
          targetX: undefined,
          targetZ: undefined,
          interactWithId: undefined,
          talkOverlay: false,
          clipProgress: 0,
          hasClip: false,
        };
    const phase = t * 5.2 + rig.phaseOffset;

    // Real-time multi-viseme lip-sync & layered talking gestures (separate eyes/brows + mouth decal!)
    const sceneTime = activeScene ? this.currentTime - activeScene.start : this.currentTime;
    const linkedVoiceActive =
      isPlayback &&
      this.project.audioClips.some(
        (clip) =>
          clip.kind === 'voiceover' &&
          clip.speakerId === cfg.id &&
          (isGlobalAudioClip(clip)
            ? this.currentTime >= clip.start && this.currentTime < clip.end
            : clip.sceneId === activeScene?.id && sceneTime >= clip.start && sceneTime < clip.end)
      );
    const isSpeaker =
      isPlayback &&
      ((this.project.lipSyncEnabled && (activeSpeakerId === cfg.id || linkedVoiceActive)) ||
        Boolean(resolved.talkOverlay) ||
        resolved.animation === 'talk' ||
        resolved.animation === 'talk_loud');
    const blinkCycle = (this.animClockTime + rig.phaseOffset * 1.7) % 4.2;
    const blinking = blinkCycle > 4.04;

    let activeMouthOpenness = 0;
    let activeViseme: MouthViseme = 'rest';
    if (isSpeaker) {
      const subForChar = activeSub?.speakerId === cfg.id ? activeSub : undefined;
      const viseme = computeMouthViseme({
        isSpeaking: true,
        text: subForChar?.text,
        subStart: subForChar?.start ?? 0,
        subEnd: subForChar?.end ?? 0,
        sceneTime,
        audioEnergy: this.audioEnergy,
        expression: resolved.expression,
        loudAction: resolved.animation === 'talk_loud',
        phaseOffset: rig.phaseOffset,
      });
      activeViseme = viseme;
      const eyesTex = rig.getEyesOnlyTexture(resolved.expression, blinking);
      if (rig.faceMaterial.map !== eyesTex) rig.faceMaterial.map = eyesTex;
      const mouthTex = rig.getMouthTexture(viseme);
      if (rig.mouthMaterial.map !== mouthTex) rig.mouthMaterial.map = mouthTex;
      rig.mouthDecal.visible = true;

      // Smooth damped mouth shape transitions centered directly on the lips
      let targetMX = 1.0;
      let targetMY = 1.0;
      switch (viseme) {
        case 'closed_m':
          targetMX = 1.02;
          targetMY = 0.88;
          activeMouthOpenness = 0.08;
          break;
        case 'slight':
          targetMX = 1.0;
          targetMY = 1.02;
          activeMouthOpenness = 0.28;
          break;
        case 'mid':
          targetMX = 1.03;
          targetMY = 1.08;
          activeMouthOpenness = 0.55;
          break;
        case 'wide_a':
          targetMX = 1.05;
          targetMY = 1.15;
          activeMouthOpenness = 0.82;
          break;
        case 'round_o':
          targetMX = 0.9;
          targetMY = 1.14;
          activeMouthOpenness = 0.68;
          break;
        case 'teeth_f':
          targetMX = 1.07;
          targetMY = 1.0;
          activeMouthOpenness = 0.36;
          break;
        case 'smile_talk':
          targetMX = 1.1;
          targetMY = 1.06;
          activeMouthOpenness = 0.5;
          break;
        case 'shout':
          targetMX = 1.09;
          targetMY = 1.2;
          activeMouthOpenness = 1.0;
          break;
        default:
          targetMX = 0.98;
          targetMY = 0.94;
          activeMouthOpenness = 0.0;
          break;
      }
      const boost = 1 + this.audioEnergy * 0.08;
      rig.mouthDecal.scale.x = THREE.MathUtils.damp(rig.mouthDecal.scale.x, targetMX, 19, dt);
      rig.mouthDecal.scale.y = THREE.MathUtils.damp(rig.mouthDecal.scale.y, targetMY * boost, 19, dt);
    } else {
      const targetFace = rig.getFaceTexture(resolved.expression, blinking);
      if (rig.faceMaterial.map !== targetFace) rig.faceMaterial.map = targetFace;
      rig.mouthDecal.visible = false;
      rig.mouthDecal.scale.set(1, 1, 1);
    }

    // Animate real 3D blinking eyelids, subtle organic eye gaze, and sculpted 3D eyebrows!
    if (rig.eyeRig) {
      const er = rig.eyeRig;
      let targetLid = blinking ? er.closedLidRotX : er.openLidRotX;
      let lBrowYOff = 0;
      let rBrowYOff = 0;
      let lBrowRotZ = 0;
      let rBrowRotZ = 0;

      switch (resolved.expression) {
        case 'angry':
          targetLid = blinking ? er.closedLidRotX : er.openLidRotX + 0.22;
          lBrowYOff = -0.02;
          rBrowYOff = -0.02;
          lBrowRotZ = -0.28;
          rBrowRotZ = 0.28;
          break;
        case 'sad':
        case 'cry':
          targetLid = blinking ? er.closedLidRotX : er.openLidRotX + 0.16;
          lBrowYOff = 0.01;
          rBrowYOff = 0.01;
          lBrowRotZ = 0.24;
          rBrowRotZ = -0.24;
          break;
        case 'shocked':
        case 'scared':
          targetLid = blinking ? er.closedLidRotX : er.openLidRotX - 0.18;
          lBrowYOff = 0.036;
          rBrowYOff = 0.036;
          break;
        case 'excited':
        case 'happy':
          lBrowYOff = 0.016;
          rBrowYOff = 0.016;
          break;
        case 'thinking':
          lBrowYOff = -0.008;
          rBrowYOff = 0.028;
          rBrowRotZ = 0.16;
          break;
        case 'sleepy':
          targetLid = er.openLidRotX + 0.42;
          lBrowYOff = -0.012;
          rBrowYOff = -0.012;
          break;
        case 'laugh':
          targetLid = er.closedLidRotX - 0.14;
          lBrowYOff = 0.02;
          rBrowYOff = 0.02;
          break;
        default:
          break;
      }

      const lidLam = blinking ? 30 : 14;
      er.leftUpperLid.rotation.x = THREE.MathUtils.damp(er.leftUpperLid.rotation.x, targetLid, lidLam, dt);
      er.rightUpperLid.rotation.x = THREE.MathUtils.damp(er.rightUpperLid.rotation.x, targetLid, lidLam, dt);

      er.leftBrow.position.y = THREE.MathUtils.damp(er.leftBrow.position.y, er.leftBrowBaseY + lBrowYOff, 14, dt);
      er.rightBrow.position.y = THREE.MathUtils.damp(er.rightBrow.position.y, er.rightBrowBaseY + rBrowYOff, 14, dt);
      er.leftBrow.rotation.z = THREE.MathUtils.damp(er.leftBrow.rotation.z, lBrowRotZ, 14, dt);
      er.rightBrow.rotation.z = THREE.MathUtils.damp(er.rightBrow.rotation.z, rBrowRotZ, 14, dt);

      // Subtle living micro-gaze saccades so characters feel truly alive
      const gazeY = Math.sin(this.animClockTime * 0.85 + rig.phaseOffset) * 0.07;
      const gazeX = Math.sin(this.animClockTime * 0.6 + rig.phaseOffset * 1.4) * 0.03;
      er.leftEyeCap.rotation.set(gazeX, gazeY, 0);
      er.rightEyeCap.rotation.set(gazeX, gazeY, 0);
    }

    if (rig.bounceHeight > 0 || rig.bounceVelocity !== 0) {
      rig.bounceVelocity -= 18 * dt;
      rig.bounceHeight += rig.bounceVelocity * dt;
      if (rig.bounceHeight <= 0) {
        rig.bounceHeight = 0;
        rig.bounceVelocity = 0;
      }
    }
    rig.waveBoost = Math.max(0, rig.waveBoost - dt * 0.7);

    const isMovingAnim =
      resolved.animation === 'walk' ||
      resolved.animation === 'walk_proud' ||
      resolved.animation === 'talk_walk' ||
      resolved.animation === 'sneak' ||
      resolved.animation === 'run' ||
      resolved.animation === 'run_panic';

    if (this.draggingCharId !== rig.id) {
      if (isPlayback && resolved.hasClip && (resolved.targetX !== undefined || resolved.targetZ !== undefined)) {
        // Smooth Point A -> Point B trajectory starting from THIS scene's independent position!
        const destX = resolved.targetX ?? eff.x;
        const destZ = resolved.targetZ ?? eff.z;
        const p = resolved.clipProgress;
        const ease = p * p * (3 - 2 * p);
        const nx = THREE.MathUtils.lerp(eff.x, destX, ease);
        const nz = THREE.MathUtils.lerp(eff.z, destZ, ease);
        const dx = destX - eff.x;
        const dz = destZ - eff.z;
        if (Math.abs(dx) + Math.abs(dz) > 0.12) {
          rig.root.rotation.y = THREE.MathUtils.damp(rig.root.rotation.y, Math.atan2(dx, dz), 7, dt);
        }
        rig.root.position.x = nx;
        rig.root.position.z = nz;
      } else if (isPlayback && isMovingAnim && resolved.walkSpeed > 0) {
        const mult =
          resolved.animation === 'run_panic'
            ? 2.25
            : resolved.animation === 'run'
            ? 2.0
            : resolved.animation === 'sneak'
            ? 0.55
            : 1.0;
        const travel = (this.currentTime * resolved.walkSpeed * mult) % 7.5;
        rig.root.position.x = eff.x + Math.sin(eff.rotationY) * travel;
        rig.root.position.z = eff.z + Math.cos(eff.rotationY) * travel;
      } else if (!isPlayback) {
        rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, eff.x, 8, dt);
        rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, eff.z, 8, dt);
        rig.root.rotation.y = THREE.MathUtils.damp(rig.root.rotation.y, eff.rotationY, 8, dt);
      }

      // Duo auto-facing: look toward partner character during sketch / dialogue
      if (isPlayback && resolved.interactWithId) {
        const partner = this.characters.get(resolved.interactWithId);
        if (partner && partner.root.visible) {
          const ang = Math.atan2(
            partner.root.position.x - rig.root.position.x,
            partner.root.position.z - rig.root.position.z
          );
          rig.root.rotation.y = THREE.MathUtils.damp(rig.root.rotation.y, ang, 7, dt);
        }
      }
    }

    const energyBounce = this.project.lipSyncEnabled && isPlayback ? this.audioEnergy * 0.12 : 0;
    let bodyY = rig.bounceHeight + energyBounce;
    let bodyTiltX = 0;
    let bodyTwistY = 0;
    let headX = isSpeaker ? Math.sin(t * 12) * 0.08 : 0;
    let headY = isSpeaker ? Math.sin(t * 5.2 + rig.phaseOffset) * 0.12 : 0;
    let lArmX = 0;
    let lArmZ = -0.08;
    let rArmX = 0;
    let rArmZ = 0.08;
    let lLegX = 0;
    let rLegX = 0;

    switch (resolved.animation) {
      // --- Déplacement ---
      case 'walk': {
        const w = Math.sin(phase);
        lLegX = w * 0.56;
        rLegX = -w * 0.56;
        lArmX = -w * 0.52;
        rArmX = w * 0.52;
        bodyY += Math.abs(Math.cos(phase)) * 0.1;
        bodyTwistY = w * 0.06;
        headY = Math.sin(phase * 0.5) * 0.08;
        break;
      }
      case 'walk_proud': {
        const w = Math.sin(phase * 0.85);
        lLegX = w * 0.62;
        rLegX = -w * 0.62;
        lArmX = -w * 0.68;
        rArmX = w * 0.68;
        lArmZ = -0.24;
        rArmZ = 0.24;
        bodyY += Math.abs(Math.cos(phase * 0.85)) * 0.14;
        bodyTiltX = -0.08;
        bodyTwistY = w * 0.14;
        headX = -0.06;
        break;
      }
      case 'sneak': {
        const s = Math.sin(phase * 0.65);
        lLegX = s * 0.35;
        rLegX = -s * 0.35;
        lArmX = -0.55;
        rArmX = -0.45 + s * 0.15;
        lArmZ = -0.2;
        rArmZ = 0.2;
        bodyY += -0.1 + Math.abs(s) * 0.06;
        bodyTiltX = 0.22;
        headY = Math.sin(phase * 0.4) * 0.28;
        break;
      }
      case 'run': {
        const r = Math.sin(phase * 1.9);
        lLegX = r * 0.92;
        rLegX = -r * 0.92;
        lArmX = -r * 0.98;
        rArmX = r * 0.98;
        bodyY += Math.abs(Math.cos(phase * 1.9)) * 0.24;
        bodyTiltX = 0.16;
        break;
      }
      case 'run_panic': {
        const r = Math.sin(phase * 2.5);
        lLegX = r * 1.05;
        rLegX = -r * 1.05;
        lArmZ = -2.3 + Math.sin(phase * 4.5) * 0.25;
        rArmZ = 2.3 - Math.sin(phase * 4.5) * 0.25;
        bodyY += Math.abs(Math.cos(phase * 2.5)) * 0.3;
        bodyTiltX = -0.08;
        headY = Math.sin(phase * 3.8) * 0.22;
        break;
      }
      // --- Danses (5 styles) ---
      case 'dance': {
        const d = Math.sin(phase * 1.4);
        bodyY += Math.abs(Math.sin(phase * 2.8)) * 0.22;
        bodyTwistY = d * 0.34;
        lArmX = -0.9 + Math.sin(phase * 2.8) * 0.5;
        rArmX = -0.9 - Math.sin(phase * 2.8) * 0.5;
        lArmZ = -0.45 - Math.abs(d) * 0.35;
        rArmZ = 0.45 + Math.abs(d) * 0.35;
        lLegX = d * 0.28;
        rLegX = -d * 0.28;
        headY = -d * 0.18;
        break;
      }
      case 'dance_afro': {
        const a = Math.sin(phase * 2.1);
        const a2 = Math.cos(phase * 2.1);
        bodyY += Math.abs(a) * 0.24;
        bodyTwistY = a * 0.46;
        bodyTiltX = 0.1 + a2 * 0.08;
        lArmX = -0.7 + a * 0.7;
        rArmX = -0.7 - a * 0.7;
        lArmZ = -0.35 - Math.max(0, a) * 0.9;
        rArmZ = 0.35 + Math.max(0, -a) * 0.9;
        lLegX = Math.max(0, a2) * 0.55;
        rLegX = Math.max(0, -a2) * 0.55;
        headY = a * 0.24;
        break;
      }
      case 'dance_robot': {
        const step = Math.floor(t * 2.4 + rig.phaseOffset) % 4;
        lArmX = step === 0 ? -1.4 : step === 2 ? -0.4 : -0.9;
        rArmX = step === 1 ? -1.4 : step === 3 ? -0.4 : -0.9;
        lArmZ = step === 2 ? -1.2 : -0.15;
        rArmZ = step === 0 ? 1.2 : 0.15;
        bodyTwistY = step === 0 ? -0.32 : step === 1 ? 0.32 : 0;
        headY = step === 3 ? 0.38 : step === 1 ? -0.38 : 0;
        lLegX = step === 2 ? 0.32 : 0;
        rLegX = step === 0 ? 0.32 : 0;
        break;
      }
      case 'dance_hiphop': {
        const h = Math.sin(phase * 1.8);
        const beat = Math.abs(Math.sin(phase * 3.6));
        bodyY += beat * 0.26 - 0.08;
        bodyTiltX = 0.14;
        bodyTwistY = h * 0.28;
        lArmX = -1.1 + h * 0.55;
        rArmX = -0.45 - h * 0.65;
        lArmZ = -0.5;
        rArmZ = 0.5;
        lLegX = h * 0.42;
        rLegX = -h * 0.42;
        headX = beat * 0.18;
        break;
      }
      case 'dance_party': {
        const p = Math.sin(phase * 2.6);
        bodyY += Math.abs(Math.sin(phase * 2.6)) * 0.36;
        bodyTwistY = Math.sin(phase * 1.3) * 0.42;
        lArmZ = -2.35 + p * 0.38;
        rArmZ = 2.35 + p * 0.38;
        lArmX = -0.15;
        rArmX = -0.15;
        lLegX = p * 0.28;
        rLegX = -p * 0.28;
        break;
      }
      // --- Surprises (4 styles) ---
      case 'surprised': {
        bodyY += Math.abs(Math.sin(phase * 1.6)) * 0.12;
        bodyTiltX = -0.14;
        lArmZ = -2.2;
        rArmZ = 2.2;
        lArmX = -0.2;
        rArmX = -0.2;
        break;
      }
      case 'shocked_head': {
        const sh = Math.sin(phase * 3.4);
        bodyY += Math.abs(sh) * 0.06;
        bodyTiltX = -0.16;
        lArmZ = -2.55;
        rArmZ = 2.55;
        lArmX = -0.55;
        rArmX = -0.55;
        headY = sh * 0.16;
        break;
      }
      case 'scared_shake': {
        const vib = Math.sin(t * 28 + rig.phaseOffset) * 0.09;
        bodyY += -0.06;
        bodyTiltX = -0.18;
        bodyTwistY = vib;
        lArmX = -0.95;
        rArmX = -0.95;
        lArmZ = -0.25 + vib;
        rArmZ = 0.25 - vib;
        headY = vib * 2.2;
        lLegX = 0.14;
        rLegX = -0.14;
        break;
      }
      case 'amazed': {
        bodyY += Math.sin(phase * 0.8) * 0.06;
        bodyTiltX = -0.12;
        headX = -0.28;
        headY = Math.sin(phase * 0.5) * 0.24;
        lArmX = -1.25;
        rArmX = -1.25;
        lArmZ = -0.65;
        rArmZ = 0.65;
        break;
      }
      // --- Actions & Gestes ---
      case 'wave': {
        bodyY += Math.sin(phase * 0.7) * 0.05;
        rArmZ = 2.45 + Math.sin(phase * 2.3) * 0.36;
        rArmX = -0.25;
        lArmX = Math.sin(phase * 0.7) * 0.1;
        headY = Math.sin(phase * 0.7) * 0.12;
        break;
      }
      case 'jump': {
        const j = Math.abs(Math.sin(phase * 1.15));
        bodyY += j * 0.92;
        lArmZ = -0.45 - j * 1.9;
        rArmZ = 0.45 + j * 1.9;
        lLegX = -j * 0.32;
        rLegX = j * 0.32;
        break;
      }
      case 'jump_spin': {
        const j = Math.abs(Math.sin(phase * 1.1));
        bodyY += j * 1.05;
        bodyTwistY = (t * 4.5 + rig.phaseOffset) % (Math.PI * 2);
        lArmZ = -2.25;
        rArmZ = 2.25;
        lLegX = -j * 0.26;
        rLegX = j * 0.26;
        break;
      }
      case 'clap': {
        const cl = Math.abs(Math.sin(phase * 2.8));
        bodyY += cl * 0.06;
        lArmX = -1.35;
        rArmX = -1.35;
        lArmZ = 0.25 + cl * 0.35;
        rArmZ = -0.25 - cl * 0.35;
        headX = Math.sin(phase * 1.4) * 0.08;
        break;
      }
      case 'point': {
        bodyY += Math.sin(phase * 0.6) * 0.03;
        rArmX = -1.52;
        rArmZ = 0.08;
        lArmZ = -0.18;
        bodyTwistY = -0.18;
        headY = 0.14;
        break;
      }
      case 'victory': {
        const v = Math.abs(Math.sin(phase * 1.6));
        bodyY += v * 0.42;
        lArmZ = -2.55;
        rArmZ = 2.55;
        headX = -0.14;
        lLegX = v * 0.18;
        rLegX = -v * 0.18;
        break;
      }
      case 'talk': {
        bodyY += Math.sin(phase * 0.5) * 0.04;
        lArmX = -0.55 + Math.sin(phase * 1.5) * 0.26;
        rArmX = -0.65 + Math.cos(phase * 1.8) * 0.32;
        lArmZ = -0.25;
        rArmZ = 0.25;
        headX += Math.sin(phase * 1.2) * 0.1;
        headY = Math.sin(phase * 0.75) * 0.18;
        break;
      }
      case 'talk_loud': {
        bodyY += Math.abs(Math.sin(phase * 1.8)) * 0.09;
        bodyTiltX = 0.1;
        lArmX = -1.1 + Math.sin(phase * 2.7) * 0.48;
        rArmX = -1.1 - Math.sin(phase * 2.7) * 0.48;
        lArmZ = -0.45;
        rArmZ = 0.45;
        headX += Math.sin(phase * 2.5) * 0.14;
        break;
      }
      // --- Émotions & Pause ---
      case 'laugh': {
        const l = Math.sin(phase * 3.8);
        bodyY += Math.abs(l) * 0.1;
        bodyTiltX = -0.14 + l * 0.07;
        headX = -0.16 + l * 0.1;
        lArmX = -0.8;
        rArmX = -0.8;
        lArmZ = 0.25;
        rArmZ = -0.25;
        break;
      }
      case 'cry': {
        const c = Math.sin(phase * 2.2);
        bodyY += -0.05 + Math.abs(c) * 0.04;
        bodyTiltX = 0.18;
        headX = 0.2 + c * 0.06;
        lArmX = -1.55;
        rArmX = -1.55;
        lArmZ = 0.32;
        rArmZ = -0.32;
        break;
      }
      case 'think': {
        bodyY += Math.sin(phase * 0.4) * 0.03;
        rArmX = -1.45;
        rArmZ = -0.32;
        lArmX = -0.5;
        lArmZ = -0.2;
        headY = Math.sin(phase * 0.45) * 0.22;
        headX = -0.06;
        break;
      }
      case 'angry_arms': {
        bodyY += Math.abs(Math.sin(phase * 1.4)) * 0.04;
        bodyTiltX = 0.08;
        lArmX = -1.25;
        rArmX = -1.25;
        lArmZ = 0.45;
        rArmZ = -0.45;
        headY = Math.sin(phase * 2.2) * 0.12;
        break;
      }
      case 'tired': {
        bodyY += -0.1 + Math.sin(phase * 0.4) * 0.04;
        bodyTiltX = 0.26;
        headX = 0.28;
        lArmX = 0.12;
        rArmX = 0.12;
        break;
      }
      // --- Nouvelles animations Duos, Sketch & Véhicules ---
      case 'talk_walk': {
        const w = Math.sin(phase);
        lLegX = w * 0.56;
        rLegX = -w * 0.56;
        lArmX = -w * 0.42;
        rArmX = -0.78 + Math.cos(phase * 1.9) * 0.3;
        rArmZ = 0.25 + Math.sin(phase * 1.4) * 0.12;
        bodyY += Math.abs(Math.cos(phase)) * 0.1;
        bodyTwistY = w * 0.08;
        headX += Math.sin(phase * 1.3) * 0.08;
        headY += Math.sin(phase * 0.8) * 0.16;
        break;
      }
      case 'greet_duo': {
        const g = Math.sin(phase * 1.6);
        bodyY += Math.abs(g) * 0.06;
        bodyTiltX = 0.12 + g * 0.08;
        rArmZ = 2.35 + g * 0.42;
        rArmX = -0.35;
        lArmX = -0.45;
        headX = 0.12;
        headY = g * 0.14;
        break;
      }
      case 'handshake': {
        const shake = Math.sin(phase * 3.0);
        bodyTiltX = 0.08;
        rArmX = -1.25 + shake * 0.22;
        rArmZ = 0.06;
        lArmZ = -0.14;
        headX = shake * 0.06;
        break;
      }
      case 'high_five': {
        const hit = Math.sin(phase * 2.1);
        const up = Math.max(0, hit);
        bodyY += up * 0.34;
        rArmX = -2.2 + (hit < 0 ? 0.5 : -0.15);
        rArmZ = 0.55;
        lArmZ = -0.35;
        headX = -0.12;
        break;
      }
      case 'argue_duo': {
        const a = Math.sin(phase * 3.2);
        bodyY += Math.abs(a) * 0.08;
        bodyTiltX = 0.14;
        bodyTwistY = a * 0.22;
        rArmX = -1.45 + a * 0.38;
        lArmX = -0.95 - a * 0.35;
        lArmZ = -0.4;
        rArmZ = 0.3;
        headX = Math.sin(phase * 2.8) * 0.12;
        headY = a * 0.18;
        break;
      }
      case 'laugh_duo': {
        const l = Math.sin(phase * 4.0);
        bodyY += Math.abs(l) * 0.14;
        bodyTiltX = -0.16 + l * 0.1;
        bodyTwistY = Math.sin(phase * 1.6) * 0.26;
        lArmX = -0.85;
        rArmX = -0.85;
        lArmZ = 0.22;
        rArmZ = -0.22;
        headX = -0.2 + l * 0.12;
        break;
      }
      case 'sit': {
        bodyY += -0.52;
        lLegX = -1.35;
        rLegX = -1.35;
        lArmX = -0.55 + (isSpeaker ? Math.sin(phase * 1.8) * 0.25 : 0);
        rArmX = -0.55 + (isSpeaker ? Math.cos(phase * 1.8) * 0.25 : 0);
        lArmZ = -0.2;
        rArmZ = 0.2;
        break;
      }
      case 'ride_moto': {
        const vib = Math.sin(t * 18 + rig.phaseOffset) * 0.03;
        bodyY += -0.28 + vib;
        bodyTiltX = 0.26;
        lLegX = -1.05;
        rLegX = -1.05;
        lArmX = -1.1;
        rArmX = -1.1;
        lArmZ = -0.35;
        rArmZ = 0.35;
        break;
      }
      case 'enter_bus': {
        const step = Math.sin(phase * 1.6);
        bodyY += 0.24 + Math.max(0, step) * 0.22;
        lLegX = step * 0.6;
        rLegX = -step * 0.6;
        rArmX = -1.2;
        lArmX = -0.5;
        bodyTiltX = 0.12;
        break;
      }
      case 'idle':
      default: {
        bodyY += Math.sin(phase * 0.45) * 0.04;
        lArmZ = -0.1 - Math.sin(phase * 0.45) * 0.03;
        rArmZ = 0.1 + Math.sin(phase * 0.45) * 0.03;
        headY = Math.sin(phase * 0.35) * 0.1;
        break;
      }
    }

    // Continuous gentle breathing + subtle natural shoulder sway
    const breath = Math.sin(t * 2.15 + rig.phaseOffset);
    bodyY += breath * 0.014;
    lArmZ -= breath * 0.018;
    rArmZ += breath * 0.018;

    // Naturally present handheld props during calm idle/talk/standing animations so the 5-finger grip is clearly visible
    const heldProp = rig.config.prop;
    const isCalmPropPose =
      resolved.animation === 'idle' ||
      resolved.animation === 'talk' ||
      resolved.animation === 'talk_loud' ||
      resolved.animation === 'talk_walk' ||
      resolved.animation === 'sit';
    if (isCalmPropPose && heldProp !== 'none' && heldProp !== 'bag') {
      if (heldProp === 'briefcase') {
        rArmZ = Math.max(rArmZ, 0.16);
      } else if (heldProp === 'mic') {
        rArmX = THREE.MathUtils.lerp(rArmX, isSpeaker ? -0.82 : -0.58, 0.85);
        rArmZ = Math.max(rArmZ, 0.14);
      } else if (heldProp === 'phone') {
        rArmX = THREE.MathUtils.lerp(rArmX, -0.62, 0.85);
        rArmZ = Math.max(rArmZ, 0.12);
      } else if (heldProp === 'bouquet' || heldProp === 'flower') {
        rArmX = THREE.MathUtils.lerp(rArmX, -0.5, 0.85);
        rArmZ = Math.max(rArmZ, 0.14);
      } else if (heldProp === 'scepter') {
        rArmX = THREE.MathUtils.lerp(rArmX, -0.34, 0.85);
        rArmZ = Math.max(rArmZ, 0.22);
      } else if (heldProp === 'umbrella') {
        rArmX = THREE.MathUtils.lerp(rArmX, -0.26, 0.85);
        rArmZ = Math.max(rArmZ, 0.24);
      }
    }

    // Expressive speech-driven head cadence & micro-tilt synced with active lip-sync
    let headZ = Math.sin(t * 1.1 + rig.phaseOffset) * 0.025;
    if (isSpeaker) {
      headX += activeMouthOpenness * 0.06 + Math.sin(t * 6.5 + rig.phaseOffset) * 0.045;
      headY += Math.sin(t * 2.8 + rig.phaseOffset * 1.4) * 0.065;
      headZ += Math.sin(t * 3.4 + rig.phaseOffset) * 0.055;
      if (resolved.animation !== 'talk' && resolved.animation !== 'talk_loud') {
        rArmX += -0.32 + Math.sin(t * 8.5 + rig.phaseOffset) * 0.14;
        rArmZ += 0.1 + Math.cos(t * 7.2 + rig.phaseOffset) * 0.065;
      }
    }

    if (rig.waveBoost > 0.01) {
      rArmZ = THREE.MathUtils.lerp(rArmZ, 2.55 + Math.sin(phase * 3) * 0.4, rig.waveBoost);
    }

    const bodyLam = 10.5;
    const headLam = 12.5;
    if (rig.moonmotor) {
      const mm = rig.moonmotor;
      const blinkAmt = blinking ? 1.0 : 0.0;
      const gazeX = Math.sin(t * 0.68 + rig.phaseOffset * 2.1) * 0.25;
      const gazeY = Math.sin(t * 0.43 + rig.phaseOffset * 1.4) * 0.12;
      const talkAmt = isSpeaker ? Math.min(1, 0.72 + this.audioEnergy * 0.45) : 0;
      mm.setFacial(resolved.expression, activeViseme, talkAmt, blinkAmt, gazeX, gazeY, cfg.facialTargets);

      // Drive Moonmotor skeleton bones directly so walks, talks, waves, dances, and idle breathe naturally
      const dampBone = (
        name: string,
        dx: number,
        dy: number,
        dz: number,
        lam = bodyLam
      ) => {
        const bone = mm.built.rig.bonesByName.get(name);
        const base = mm.baseBonesRot.get(name);
        if (!bone || !base) return;
        bone.rotation.x = THREE.MathUtils.damp(bone.rotation.x, base.x + dx, lam, dt);
        bone.rotation.y = THREE.MathUtils.damp(bone.rotation.y, base.y + dy, lam, dt);
        bone.rotation.z = THREE.MathUtils.damp(bone.rotation.z, base.z + dz, lam, dt);
      };

      const hips = mm.built.rig.bonesByName.get('Hips');
      if (hips) {
        const scaledBounce = bodyY * 0.35;
        hips.position.y = THREE.MathUtils.damp(hips.position.y, mm.baseHipsY + scaledBounce, bodyLam, dt);
      }
      dampBone('Spine', bodyTiltX * 0.45, bodyTwistY * 0.5, 0, bodyLam);
      dampBone('Spine1', bodyTiltX * 0.35, bodyTwistY * 0.35, Math.sin(t * 1.6 + rig.phaseOffset) * 0.012, bodyLam);
      dampBone('Spine2', bodyTiltX * 0.2, bodyTwistY * 0.2, 0, bodyLam);
      dampBone('Neck', headX * 0.32, headY * 0.32, headZ * 0.35, headLam);
      dampBone('Head', headX * 0.68, headY * 0.68, headZ * 0.65, headLam);
      // Natural arms lowered along torso with animation overrides
      dampBone('LeftArm', lArmX * 0.72, 0, mm.restArmDownZ + lArmZ * 0.45, bodyLam);
      dampBone('LeftForeArm', Math.min(0, lArmX * 0.42 - 0.14), 0, 0.08, bodyLam);
      dampBone('RightArm', rArmX * 0.72, 0, -mm.restArmDownZ - rArmZ * 0.45, bodyLam);
      dampBone('RightForeArm', Math.min(0, rArmX * 0.42 - 0.14), 0, -0.08, bodyLam);
      // Legs
      dampBone('LeftUpLeg', lLegX * 0.85, 0, 0, bodyLam);
      dampBone('LeftLeg', Math.max(0, -lLegX * 0.55), 0, 0, bodyLam);
      dampBone('RightUpLeg', rLegX * 0.85, 0, 0, bodyLam);
      dampBone('RightLeg', Math.max(0, -rLegX * 0.55), 0, 0, bodyLam);
      return;
    }
    rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, bodyY, bodyLam, dt);
    rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, bodyTiltX, bodyLam, dt);
    rig.bodyPivot.rotation.y = THREE.MathUtils.damp(rig.bodyPivot.rotation.y, bodyTwistY, bodyLam, dt);
    rig.headPivot.rotation.x = THREE.MathUtils.damp(rig.headPivot.rotation.x, headX, headLam, dt);
    rig.headPivot.rotation.y = THREE.MathUtils.damp(rig.headPivot.rotation.y, headY, headLam, dt);
    rig.headPivot.rotation.z = THREE.MathUtils.damp(rig.headPivot.rotation.z, headZ, headLam, dt);
    rig.leftArmPivot.rotation.x = THREE.MathUtils.damp(rig.leftArmPivot.rotation.x, lArmX, bodyLam, dt);
    rig.leftArmPivot.rotation.z = THREE.MathUtils.damp(rig.leftArmPivot.rotation.z, lArmZ, bodyLam, dt);
    rig.rightArmPivot.rotation.x = THREE.MathUtils.damp(rig.rightArmPivot.rotation.x, rArmX, bodyLam, dt);
    rig.rightArmPivot.rotation.z = THREE.MathUtils.damp(rig.rightArmPivot.rotation.z, rArmZ, bodyLam, dt);
    rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, lLegX, bodyLam, dt);
    rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, rLegX, bodyLam, dt);
  }

  public refreshSize() {
    this.handleResize();
  }

  private handleResize() {
    if (this.disposed || this.isExporting) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private updateMouse(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerDown(e: PointerEvent) {
    if (this.renderMode || this.isExporting) return;
    this.updateMouse(e);
    this.raycaster.setFromCamera(_mouse, this.camera);
    const hits = this.raycaster.intersectObjects(this.scene.children, true);
    if (hits.length === 0) return;

    const hitObj = hits[0].object;
    const pickType = hitObj.userData.pickType;
    if (pickType === 'character') {
      const charId = hitObj.userData.characterId as string;
      this.setSelectedCharacter(charId);
      this.callbacks.onSelectCharacter(charId);
      this.callbacks.onSelectSceneObject?.(null);
      const rig = this.characters.get(charId);
      if (rig) {
        rig.bounceVelocity = 4.2;
        rig.waveBoost = 0.9;
      }
      this.audio.playPop();
      if (this.dragMode) this.draggingCharId = charId;
    } else if (pickType === 'sceneObject') {
      const objId = hitObj.userData.objectId as string;
      this.setSelectedSceneObject(objId);
      this.callbacks.onSelectSceneObject?.(objId);
      this.callbacks.onSelectCharacter(null);
      this.audio.playPop();
      if (this.dragMode) this.draggingObjectId = objId;
    } else if (pickType === 'bus') {
      this.triggerHorn();
    } else if (pickType === 'fountain') {
      this.triggerFountainSplash();
    }
  }

  private handlePointerMove(e: PointerEvent) {
    if (!this.draggingCharId && !this.draggingObjectId) return;
    this.updateMouse(e);
    this.raycaster.setFromCamera(_mouse, this.camera);
    if (this.raycaster.ray.intersectPlane(_groundPlane, _vecA)) {
      if (this.draggingCharId) {
        const nx = THREE.MathUtils.clamp(_vecA.x, -9.5, 9.5);
        const nz = THREE.MathUtils.clamp(_vecA.z, -10.5, 8.5);
        const activeScene = this.resolveActiveScene(this.currentTime);
        const rig = this.characters.get(this.draggingCharId);
        if (rig) {
          rig.root.position.x = nx;
          rig.root.position.z = nz;
        }
        if (activeScene?.characterStates?.[this.draggingCharId]) {
          activeScene.characterStates[this.draggingCharId].x = nx;
          activeScene.characterStates[this.draggingCharId].z = nz;
        }
        this.callbacks.onMoveCharacter(
          this.draggingCharId,
          Number(nx.toFixed(2)),
          Number(nz.toFixed(2)),
          activeScene?.id
        );
      } else if (this.draggingObjectId) {
        const nx = THREE.MathUtils.clamp(_vecA.x, -12, 12);
        const nz = THREE.MathUtils.clamp(_vecA.z, -14, 10);
        const objRig = this.sceneObjects.get(this.draggingObjectId);
        if (objRig) {
          objRig.root.position.x = nx;
          objRig.root.position.z = nz;
          objRig.data.x = nx;
          objRig.data.z = nz;
        }
        this.callbacks.onMoveSceneObject?.(this.draggingObjectId, Number(nx.toFixed(2)), Number(nz.toFixed(2)));
      }
    }
  }

  private handlePointerUp() {
    this.draggingCharId = null;
    this.draggingObjectId = null;
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync || (typeof gl.isContextLost === 'function' && gl.isContextLost())) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    let sync: WebGLSync | null = null;
    try {
      sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    } catch {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const deadline = performance.now() + 350;
    const poll = () => {
      if (this.disposed) {
        try {
          if (sync) gl.deleteSync(sync);
        } catch {
          // ignore
        }
        return;
      }
      let done = true;
      try {
        if (typeof gl.isContextLost === 'function' && gl.isContextLost()) {
          done = true;
        } else {
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          done = state !== gl.UNSIGNALED || performance.now() >= deadline;
        }
      } catch {
        done = true;
      }
      if (!done) {
        this.frameId = window.setTimeout(poll, 12);
      } else {
        try {
          if (sync) gl.deleteSync(sync);
        } catch {
          // ignore
        }
        this.frameId = window.setTimeout(cb, 65);
      }
    };
    this.frameId = window.setTimeout(poll, 12);
  }

  private scheduleNextTick() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick() {
    if (this.disposed) return;

    try {
      if (this.contextLost) return;

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
      this.lastFrameMs = now;
      if (!this.modelingMode) this.animClockTime += dt;
      this.audioEnergy = this.audio.getEnergy();

      if (this.playing) {
        this.currentTime += dt;
        const playbackStart = this.playbackRange?.start ?? 0;
        const playbackEnd = Math.max(
          playbackStart + 0.1,
          this.playbackRange?.end ?? this.project.duration
        );
        if (this.currentTime >= playbackEnd) {
          if (this.isExporting) {
            this.currentTime = this.project.duration;
            this.recorder?.stop();
          } else if (this.loop) {
            this.currentTime = playbackStart;
            this.audio.stopAllClips();
          } else {
            this.currentTime = playbackEnd;
            this.setPlaying(false);
          }
        }
        if (this.isExporting) {
          this.callbacks.onExportProgress?.(
            this.currentTime / Math.max(0.1, this.project.duration)
          );
        }
      }

    // Multi-scene active environment, lighting, weather switching + audio clips sync
    const activeScene = this.resolveActiveScene(this.currentTime);
    const sceneTime = activeScene ? this.currentTime - activeScene.start : this.currentTime;
    const cameraSceneChanged = activeScene?.id !== this.cameraSceneId;
    if (
      !this.modelingMode &&
      (cameraSceneChanged || (this.playing && this.project.autoCamera))
    ) {
      this.applyCameraForTime(this.currentTime, cameraSceneChanged);
    }
    if (activeScene?.id !== this.contentSceneId) {
      this.contentSceneId = activeScene?.id ?? null;
      this.syncSceneObjects(
        this.project.sceneObjects.filter((object) => object.sceneId === activeScene?.id)
      );
    }
    const activePreset = activeScene?.scenePreset ?? this.project.scenePreset;
    const activeMood = activeScene?.lighting ?? this.project.lighting;
    const activeWeather = activeScene?.weather ?? this.project.weather;
    const isIndoor = INDOOR_PRESETS.has(activePreset);
    const isTraffic = TRAFFIC_PRESETS.has(activePreset);

    if (activeScene) {
      this.setActiveEnvironment(activePreset, activeMood);
      this.rainMesh.visible = !this.modelingMode && !isIndoor && activeWeather === 'rain';
      this.petalMesh.visible = !this.modelingMode && !isIndoor && activeWeather === 'wind';
      this.minibus.root.visible = !this.modelingMode && isTraffic && activeScene.busEnabled;
      this.motoTaxi.root.visible = !this.modelingMode && isTraffic && activeScene.motoEnabled;
      this.sedanCar.root.visible = !this.modelingMode && isTraffic && activeScene.carEnabled;
      this.crowdGroup.visible = !this.modelingMode && isTraffic && activeScene.crowdEnabled;
    }

    // Spawn active VFX timeline clips (confetti, hearts, stars, lightning, smoke)
    if (this.playing && this.project.vfxClips && this.project.vfxClips.length > 0) {
      for (const vfx of this.project.vfxClips) {
        if (vfx.sceneId === activeScene?.id && sceneTime >= vfx.start && sceneTime < vfx.end) {
          const last = this.vfxSpawnCooldown.get(vfx.id) ?? -99;
          const interval = vfx.type === 'lightning' ? 0.85 : 0.28;
          if (now / 1000 - last > interval) {
            this.vfxSpawnCooldown.set(vfx.id, now / 1000);
            const targetRig = vfx.targetCharId ? this.characters.get(vfx.targetCharId) : undefined;
            const px = targetRig ? targetRig.root.position.x : 0;
            const pz = targetRig ? targetRig.root.position.z : 1.0;
            this.spawnVfxBurst(vfx, px, 0, pz);
          }
        }
      }
    }
    if (this.lightningFlash > 0.01) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.8);
      this.renderer.toneMappingExposure = 1.08 + this.lightningFlash * 1.4;
    }

    const activeSub = this.getActiveSubtitle();
    this.syncAudioForState(activeScene, sceneTime, activeSub);

    if (this.playing && activeSub && activeSub.id !== this.lastSubIdForShake) {
      this.lastSubIdForShake = activeSub.id;
      if (activeSub.text.includes('!')) this.triggerCameraShake(0.16);
    }

    if (this.camGoalPos && this.camGoalTarget) {
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camGoalPos.x, 5.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.camGoalPos.y, 5.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.camGoalPos.z, 5.5, dt);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.camGoalTarget.x, 5.5, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.camGoalTarget.y, 5.5, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.camGoalTarget.z, 5.5, dt);
      if (this.camGoalFov !== null) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.camGoalFov, 5.5, dt);
        this.camera.updateProjectionMatrix();
      }
      if (this.camera.position.distanceTo(this.camGoalPos) < 0.08) {
        this.camGoalPos = null;
        this.camGoalTarget = null;
        this.camGoalFov = null;
      }
    }

    const animTime = this.playing || this.modelingMode ? this.currentTime : this.animClockTime;
    for (const rig of this.characters.values()) {
      this.updateCharacterPose(
        rig,
        animTime,
        dt,
        this.playing,
        activeSub?.speakerId,
        activeScene,
        activeSub
      );
    }
    const crowdActive = isTraffic && (activeScene?.crowdEnabled ?? this.project.crowdEnabled);
    if (crowdActive) {
      for (const rig of this.crowdRigs) {
        this.updateCharacterPose(rig, this.animClockTime * 0.85, dt, false);
      }
    }

    // Taxi-bus
    const busActive = isTraffic && (activeScene?.busEnabled ?? this.project.busEnabled);
    if (busActive) {
      if (this.playing && this.project.busSpeed > 0.05) {
        this.minibus.angle += dt * this.project.busSpeed * 0.22;
        const radius = 8.4;
        const bx = Math.sin(this.minibus.angle - 0.85) * radius;
        const bz = -13 + Math.cos(this.minibus.angle - 0.85) * radius;
        this.minibus.root.position.set(bx, 0, bz);
        this.minibus.root.rotation.y = this.minibus.angle - 0.85 + Math.PI / 2;
        for (const w of this.minibus.wheels) w.rotation.x += dt * this.project.busSpeed * 4.5;
      } else {
        this.minibus.root.position.x = THREE.MathUtils.damp(this.minibus.root.position.x, -3.5, 2.5, dt);
        this.minibus.root.position.z = THREE.MathUtils.damp(this.minibus.root.position.z, -5.8, 2.5, dt);
        this.minibus.root.rotation.y = THREE.MathUtils.damp(this.minibus.root.rotation.y, 0.14, 2.5, dt);
      }
      if (this.minibus.hornFlash > 0) {
        this.minibus.hornFlash = Math.max(0, this.minibus.hornFlash - dt * 2.4);
        this.minibus.headlights.emissiveIntensity = 0.5 + this.minibus.hornFlash * 3.5;
      } else {
        this.minibus.headlights.emissiveIntensity = activeMood === 'night' ? 2.2 : 0.45;
      }
    }

    // Moto-taxi (Wewa) orbiting clockwise gently
    const motoActive = isTraffic && (activeScene?.motoEnabled ?? this.project.motoEnabled);
    if (motoActive && !this.modelingMode) {
      const mSpeed = this.playing ? Math.max(0.2, this.project.busSpeed) : 0.28;
      this.motoTaxi.angle -= dt * mSpeed * 0.48;
      this.motoTaxi.root.position.set(
        Math.sin(this.motoTaxi.angle) * 7.6,
        0,
        -13 + Math.cos(this.motoTaxi.angle) * 7.6
      );
      this.motoTaxi.root.rotation.y = this.motoTaxi.angle - Math.PI / 2;
      for (const w of this.motoTaxi.wheels) w.rotation.x += dt * mSpeed * 7.0;
    }

    // Sedan car orbiting outer lane
    const carActive = isTraffic && (activeScene?.carEnabled ?? this.project.carEnabled);
    if (carActive && !this.modelingMode) {
      const cSpeed = this.playing ? Math.max(0.15, this.project.busSpeed) : 0.18;
      this.sedanCar.angle += dt * cSpeed * 0.3;
      this.sedanCar.root.position.set(
        Math.sin(this.sedanCar.angle) * 10.6,
        0,
        -13 + Math.cos(this.sedanCar.angle) * 10.6
      );
      this.sedanCar.root.rotation.y = this.sedanCar.angle + Math.PI / 2;
      for (const w of this.sedanCar.wheels) w.rotation.x += dt * cSpeed * 5.0;
    }

    // Fountain, palm breeze & procedural scene animations (fireworks, barber pole, etc.)
    const windMult = activeWeather === 'wind' ? 3.2 : 1.0;
    if (this.envRig) {
      this.fountainBoost = Math.max(0, this.fountainBoost - dt * 1.1);
      const jetMult = this.project.fountainHeight + this.fountainBoost;
      this.envRig.fountainJets.forEach((jet, idx) => {
        const pulse = 0.82 + Math.sin(this.animClockTime * 6 + idx * 0.9) * 0.24;
        jet.scale.y = pulse * jetMult;
        jet.position.y = 0.55 + (1.6 * jet.scale.y) * 0.5;
      });
      if (this.envRig.fountainWater) this.envRig.fountainWater.rotation.y += dt * 0.16;
      this.envRig.palmCrowns.forEach((crown, idx) => {
        crown.rotation.z = Math.sin(this.animClockTime * 1.4 * (windMult > 1 ? 1.8 : 1) + idx) * 0.045 * windMult;
        crown.rotation.x = Math.cos(this.animClockTime * 1.0 + idx * 0.7) * 0.03 * windMult;
      });
      this.envRig.update?.(this.animClockTime, dt);
    }

    // Update rain weather
    if (!isIndoor && activeWeather === 'rain') {
      this.rainPositions.forEach((r, i) => {
        r.y -= r.s * dt;
        if (r.y < 0) r.y = 16 + Math.random() * 4;
        _dummy.position.set(r.x, r.y, r.z);
        _dummy.rotation.set(0, 0, 0.12);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        this.rainMesh.setMatrixAt(i, _dummy.matrix);
      });
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }

    // Update wind petals weather
    if (!isIndoor && activeWeather === 'wind') {
      this.petalPositions.forEach((pt, i) => {
        pt.x += pt.vx * dt;
        pt.y += Math.sin(this.animClockTime * 2 + pt.p) * 0.6 * dt;
        if (pt.x > 16) pt.x = -16;
        _dummy.position.set(pt.x, pt.y, pt.z);
        _dummy.rotation.set(this.animClockTime * 2 + pt.p, this.animClockTime * 1.5, pt.p);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        this.petalMesh.setMatrixAt(i, _dummy.matrix);
      });
      this.petalMesh.instanceMatrix.needsUpdate = true;
    }

    // Shockwave ring
    if (this.shockwaveAge < 1.3) {
      this.shockwaveAge += dt;
      const p = this.shockwaveAge / 1.3;
      this.shockwaveRing.scale.setScalar(1 + p * 12);
      const mat = this.shockwaveRing.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, (1 - p) * 0.85);
      if (p >= 1) this.shockwaveRing.visible = false;
    }

    // Confetti & splash particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife || p.mesh.position.y < -0.5) {
        this.particleGroup.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.rotVel.x * dt;
      p.mesh.rotation.y += p.rotVel.y * dt;
      p.mesh.rotation.z += p.rotVel.z * dt;
    }

    this.controls.update();

    // Subtle decaying camera shake offset applied strictly for render
    let ox = 0;
    let oy = 0;
    if (this.shakeIntensity > 0.005) {
      ox = (Math.random() - 0.5) * this.shakeIntensity;
      oy = (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.x += ox;
      this.camera.position.y += oy;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.4);
    }

    this.renderer.render(this.scene, this.camera);

    if (ox !== 0 || oy !== 0) {
      this.camera.position.x -= ox;
      this.camera.position.y -= oy;
    }

    // Throttle React UI sync and deduplicate idle payloads so playback stays fluid
    const uiInterval = this.isExporting ? 120 : 85;
    if (now - this.lastUiSyncMs > uiInterval) {
      if (this.playing) this.callbacks.onTimeUpdate(this.currentTime);
      const nextBubble = this.computeBubbleProjection(activeSub);
      const bubbleSig = nextBubble
        ? `${nextBubble.visible}|${nextBubble.speakerName}|${nextBubble.text}|${nextBubble.x.toFixed(2)}|${nextBubble.y.toFixed(2)}|${nextBubble.progress.toFixed(2)}`
        : '';
      if (bubbleSig !== this.lastBubbleSig) {
        this.lastBubbleSig = bubbleSig;
        this.callbacks.onBubbleUpdate?.(nextBubble);
      }
      const nextTransition = this.computeTransitionState();
      const transitionSig =
        nextTransition.type === 'none' || nextTransition.amount <= 0.01
          ? 'none'
          : `${nextTransition.type}|${nextTransition.amount.toFixed(2)}`;
      if (transitionSig !== this.lastTransitionSig) {
        this.lastTransitionSig = transitionSig;
        this.callbacks.onTransitionUpdate?.(
          transitionSig === 'none' ? { type: 'none', amount: 0 } : nextTransition
        );
      }
      this.callbacks.onAudioEnergy?.(this.audioEnergy);
      this.lastUiSyncMs = now;
    }

    if (this.isExporting) {
      try {
        this.composeExportFrame();
      } catch {
        // Skip isolated frame hiccup cleanly without crashing MediaRecorder
      }
    }
    } catch (err) {
      // Never allow an isolated frame error to kill the animation loop permanently
      console.error('StudioEngine tick error:', err);
    } finally {
      this.scheduleNextTick();
    }
  }

  private resolveActiveScene(time: number): SceneItem | undefined {
    const scenes = this.project.scenes;
    if (!scenes || scenes.length === 0) return undefined;
    return scenes.find((s) => time >= s.start && time < s.end) || scenes[scenes.length - 1];
  }

  private computeTransitionState(): TransitionOverlayState {
    const scenes = this.project.scenes;
    if (!scenes || scenes.length === 0) return { type: 'none', amount: 0 };
    const active = scenes.find((s) => this.currentTime >= s.start && this.currentTime < s.end);
    if (active && active.transition !== 'none') {
      const dur = Math.max(0.15, active.transitionDuration || 0.4);
      const distStart = this.currentTime - active.start;
      if (distStart >= 0 && distStart < dur && active.start > 0.01) {
        return { type: active.transition, amount: 1 - distStart / dur };
      }
    }
    // Check in-scene camera shot fade transition
    if (active && this.project.autoCamera) {
      const localTime = this.currentTime - active.start;
      const shots = getSceneShots(this.project, active.id);
      const currentShot = shots.find((s) => localTime >= s.start && localTime < s.end);
      if (currentShot && currentShot.transitionIn === 'fade' && currentShot.start > 0.05) {
        const distShot = localTime - currentShot.start;
        if (distShot >= 0 && distShot < 0.28) {
          return { type: 'fade', amount: (1 - distShot / 0.28) * 0.85 };
        }
      }
    }
    return { type: 'none', amount: 0 };
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResizeBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound);
    this.audio.dispose();
    this.controls.dispose();
    if (this.skyTex) this.skyTex.dispose();
    for (const rig of this.envCache.values()) {
      rig.dispose();
    }
    this.envCache.clear();
    this.envRig = null;
    for (const rig of this.characters.values()) disposeCharacterRig(rig);
    for (const objRig of this.sceneObjects.values()) objRig.dispose();
    for (const rig of this.crowdRigs) disposeCharacterRig(rig);
    this.pmrem.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
