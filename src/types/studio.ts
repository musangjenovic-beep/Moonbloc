export type AnimationCategory =
  | 'all'
  | 'move'
  | 'dance'
  | 'surprise'
  | 'action'
  | 'duo'
  | 'emotion';

export type AnimationType =
  | 'walk'
  | 'walk_proud'
  | 'talk_walk'
  | 'sneak'
  | 'run'
  | 'run_panic'
  | 'dance'
  | 'dance_afro'
  | 'dance_robot'
  | 'dance_hiphop'
  | 'dance_party'
  | 'surprised'
  | 'shocked_head'
  | 'scared_shake'
  | 'amazed'
  | 'wave'
  | 'jump'
  | 'jump_spin'
  | 'clap'
  | 'point'
  | 'victory'
  | 'talk'
  | 'talk_loud'
  | 'sit'
  | 'ride_moto'
  | 'enter_bus'
  | 'greet_duo'
  | 'handshake'
  | 'high_five'
  | 'argue_duo'
  | 'laugh_duo'
  | 'laugh'
  | 'cry'
  | 'think'
  | 'angry_arms'
  | 'tired'
  | 'idle';

export type ExpressionType =
  | 'curious'
  | 'happy'
  | 'laugh'
  | 'excited'
  | 'love'
  | 'cool'
  | 'talk'
  | 'thinking'
  | 'shocked'
  | 'scared'
  | 'angry'
  | 'sad'
  | 'cry'
  | 'sleepy'
  | 'dizzy';

export type HairStyle =
  | 'fade_top'
  | 'curly_afro'
  | 'buzzed_fade'
  | 'braids'
  | 'twists'
  | 'flattop'
  | 'afro'
  | 'dreads';

export type HatType =
  | 'none'
  | 'cap'
  | 'bucket'
  | 'crown'
  | 'royal_crown'
  | 'tiara'
  | 'veil'
  | 'chef_hat'
  | 'bowler'
  | 'beret'
  | 'fedora'
  | 'headband';

export type GlassesType =
  | 'none'
  | 'sunglasses'
  | 'round'
  | 'aviator'
  | 'cat_eye'
  | 'square'
  | 'pixel'
  | 'heart'
  | 'visor';

export type PropType =
  | 'none'
  | 'phone'
  | 'mic'
  | 'bag'
  | 'bouquet'
  | 'scepter'
  | 'briefcase'
  | 'umbrella'
  | 'flower';

export type BottomStyle =
  | 'pants'
  | 'suit_pants'
  | 'shorts'
  | 'denim_shorts'
  | 'skirt'
  | 'dress'
  | 'wedding_dress';

export type ShirtPattern =
  | 'solid'
  | 'sweatshirt'
  | 'plaid'
  | 'stripes'
  | 'wax'
  | 'sport'
  | 'suit'
  | 'tuxedo'
  | 'blazer'
  | 'jacket'
  | 'coat'
  | 'vest'
  | 'hoodie'
  | 'polo'
  | 'tank'
  | 'dress'
  | 'wedding_dress'
  | 'traditional'
  | 'chef'
  | 'mayor'
  | 'royal'
  | 'uniform'
  | 'custom';

export type BodyBuildType =
  | 'auto'
  | 'pixar'
  | 'slim_tall'
  | 'athletic'
  | 'slender'
  | 'curvy'
  | 'broad'
  | 'average';

export type HeadShapeType = 'oval' | 'round' | 'angular' | 'heart';
export type NoseShapeType = 'button' | 'straight' | 'wide';
export type FacialHairType = 'none' | 'stubble' | 'mustache' | 'beard_trim';
export type SkinDetailType = 'none' | 'freckles' | 'beauty_mark';

export interface CharacterMorphConfig {
  bodyBuild?: BodyBuildType;
  headShape?: HeadShapeType;
  eyeSize?: number; // 0.75 .. 1.35
  eyeColor?: string; // hex
  browThickness?: number; // 0.6 .. 1.5
  earSize?: number; // 0.7 .. 1.55
  noseSize?: number; // 0.75 .. 1.4
  noseShape?: NoseShapeType;
  jawWidth?: number; // 0.75 .. 1.3
  lipFullness?: number; // 0.75 .. 1.4
  facialHair?: FacialHairType;
  skinDetail?: SkinDetailType;
  shoulderWidth?: number; // 0.8 .. 1.28
  waistRatio?: number; // 0.75 .. 1.25
  hipWidth?: number; // 0.8 .. 1.28
  legLength?: number; // 0.85 .. 1.2
  neckLength?: number; // 0.8 .. 1.25
}

export type CharacterEngineMode = 'moonmotor' | 'classic';

export type SculptBrushKind =
  | 'draw'
  | 'clay'
  | 'carve'
  | 'crease'
  | 'inflate'
  | 'smooth'
  | 'pinch'
  | 'flatten'
  | 'scrape'
  | 'fill'
  | 'grab'
  | 'snake'
  | 'twist'
  | 'mask';

export interface CharacterSculptStroke {
  id: string;
  part?: CameraFocusPart | string;
  brush: SculptBrushKind;
  pos: [number, number, number];
  normal?: [number, number, number];
  delta?: [number, number, number];
  radius: number;
  strength: number;
  falloff?: 'smooth' | 'sharp' | 'flat';
  symmetryX?: boolean;
  invert?: boolean;
  normalized?: boolean;
  label?: string;
}

export interface SceneSculptPrimitive {
  id: string;
  label?: string;
  shape:
    | 'sphere'
    | 'ellipsoid'
    | 'box'
    | 'roundBox'
    | 'capsule'
    | 'taperedCapsule'
    | 'cylinder'
    | 'cone'
    | 'torus';
  op: 'union' | 'subtract' | 'intersect';
  blend: number;
  pos: [number, number, number];
  rot?: [number, number, number];
  size: [number, number, number];
  from?: [number, number, number];
  to?: [number, number, number];
  r1?: number;
  r2?: number;
  param?: number;
  mirrorX?: boolean;
}

export interface SceneSculptRecipe {
  title: string;
  description?: string;
  resolution?: 'fast' | 'balanced' | 'high' | 'ultra';
  materialPreset?:
    | 'chavant'
    | 'greyClay'
    | 'skin'
    | 'plaster'
    | 'bronze'
    | 'marble'
    | 'obsidian'
    | 'normals';
  smoothIterations?: number;
  targetHeight?: number;
  primitives: SceneSculptPrimitive[];
  detail?: {
    noiseAmplitude?: number;
    noiseFrequency?: number;
    twistY?: number;
    taperY?: number;
  };
  extraStrokes?: CharacterSculptStroke[];
}

export type CameraFocusPart =
  | 'full'
  | 'head'
  | 'face'
  | 'eyes'
  | 'nose'
  | 'mouth'
  | 'ears'
  | 'hair'
  | 'torso'
  | 'hands'
  | 'legs'
  | 'feet'
  | 'prop';

export interface AiActivityEvent {
  id: string;
  action: string;
  label: string;
  targetType: 'character' | 'object' | 'scene' | 'camera' | 'sculpt' | 'subtitle' | 'vfx' | 'audio' | 'viewer';
  targetId?: string;
  focusPart?: CameraFocusPart;
  position?: [number, number, number];
  timestamp: number;
}

export interface ViewerFeedbackNote {
  id: string;
  text: string;
  targetPart?: CameraFocusPart;
  targetId?: string;
  angle?: string;
  time?: number;
  screenshotDataUrl?: string;
  createdAt: number;
  status: 'pending' | 'resolved';
}


export type ScenePresetId =
  | 'avenue'
  | 'marche'
  | 'lagune'
  | 'classe'
  | 'salon'
  | 'concert'
  | 'foot'
  | 'boulangerie'
  | 'mairie'
  | 'palais'
  | 'rue_marchande'
  | 'fete_nuit'
  | 'snack';

export type SceneObjectType =
  | 'car_red'
  | 'car_yellow'
  | 'house'
  | 'kiosk'
  | 'tree'
  | 'palm'
  | 'bench'
  | 'table'
  | 'chair'
  | 'streetlamp'
  | 'speaker'
  | 'ball'
  | 'fountain_mini'
  | 'crate'
  | 'custom_asset';

export type CustomAssetCategory = 'house' | 'object';

export type CustomAssetSubCategory =
  | 'building'
  | 'vehicle'
  | 'wheel'
  | 'furniture'
  | 'prop';

export type CustomAssetPartShape =
  | 'box'
  | 'cylinder'
  | 'cone'
  | 'sphere'
  | 'roof_gable'
  | 'arch'
  | 'tire'
  | 'rim'
  | 'axle'
  | 'fender'
  | 'wedge'
  | 'dome'
  | 'window_panel'
  | 'door_panel';

export type CustomAssetMaterial =
  | 'matte'
  | 'wood'
  | 'metal'
  | 'glass'
  | 'stone'
  | 'emissive'
  | 'rubber'
  | 'chrome'
  | 'plastic'
  | 'tinted_glass';

export interface CustomAssetPart {
  id: string;
  label: string;
  shape: CustomAssetPartShape;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rotY: number;
  rotX?: number;
  rotZ?: number;
  color: string;
  material: CustomAssetMaterial;
  visible?: boolean;
  locked?: boolean;
  group?: string;
  mirrorId?: string;
  detail?: number;
}

export interface SceneObject {
  id: string;
  sceneId?: string;
  type: SceneObjectType;
  name: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  scale: number;
  color: string;
  customAssetId?: string;
  customParts?: CustomAssetPart[];
  sculptRecipe?: SceneSculptRecipe;
}

export type SfxId =
  | 'klaxon'
  | 'rire'
  | 'choc'
  | 'applaudissements'
  | 'whoosh'
  | 'pop'
  | 'tonnerre'
  | 'victoire'
  | 'sifflet'
  | 'notif';

export type VfxType = 'confetti' | 'hearts' | 'stars' | 'lightning' | 'smoke';

export interface VfxClip {
  id: string;
  sceneId?: string;
  type: VfxType;
  name: string;
  start: number;
  end: number;
  targetCharId?: string;
  intensity: number; // 0.3..1.5
}

export type LightingMood = 'sun' | 'golden' | 'sunset' | 'night';
export type WeatherMode = 'clear' | 'rain' | 'wind';
export type TransitionType =
  | 'none'
  | 'fade'
  | 'white_fade'
  | 'zoom'
  | 'flash'
  | 'slide'
  | 'slide_up'
  | 'wipe';
export type SubtitleStyle = 'tiktok-yellow' | 'white-pop' | 'cyan-glow' | 'banner';
export type AspectFormat = '9:16' | '16:9' | '1:1';
export type VideoFilterPreset = 'none' | 'cinema' | 'warm' | 'cool' | 'retro' | 'bw' | 'vivid';
export type ExportQuality = '720p' | '1080p';
export type ExportFps = 24 | 30 | 60;
export type ExportBitrateQuality = 'standard' | 'high' | 'master';

export type MouthViseme =
  | 'rest'
  | 'closed_m'
  | 'slight'
  | 'mid'
  | 'wide_a'
  | 'round_o'
  | 'teeth_f'
  | 'smile_talk'
  | 'shout';

export interface CharacterVoiceProfile {
  pitch: number; // 0.6 .. 1.6
  rate: number; // 0.7 .. 1.4
  timbre: 'bright' | 'warm' | 'deep' | 'youth';
}

export type CameraShotType =
  | 'wide'
  | 'medium'
  | 'american'
  | 'closeup'
  | 'extreme_closeup'
  | 'over_shoulder'
  | 'two_shot'
  | 'high_angle'
  | 'low_angle'
  | 'custom';

export type CameraMoveType =
  | 'static'
  | 'push_in'
  | 'pull_out'
  | 'pan_left'
  | 'pan_right'
  | 'orbit'
  | 'zoom_in'
  | 'handheld';

export type CameraShotTransition = 'cut' | 'smooth' | 'fade';

export interface CameraShot {
  id: string;
  sceneId: string;
  label: string;
  type: CameraShotType;
  start: number;
  end: number;
  targetMode: 'fixed' | 'character' | 'duo';
  targetCharId?: string;
  secondaryCharId?: string;
  shoulderSide?: 'left' | 'right';
  move: CameraMoveType;
  moveIntensity?: number; // 0.2 .. 1.5
  easing?: 'linear' | 'ease_in_out' | 'snappy';
  transitionIn: CameraShotTransition;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface SceneVideoOverrides {
  filterPreset?: VideoFilterPreset;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  vignette?: number;
  bubblesEnabled?: boolean;
  subtitlesEnabled?: boolean;
}

export type WorkspaceMode =
  | 'montage'
  | 'scenes'
  | 'scene'
  | 'characters'
  | 'textures'
  | 'voice'
  | 'effects';

export type HomeTab = 'projects' | 'templates' | 'creation' | 'characters';

export interface CharacterActionClip {
  id: string;
  sceneId?: string;
  start: number;
  end: number;
  animation: AnimationType;
  expression: ExpressionType;
  walkSpeed: number;
  targetX?: number;
  targetZ?: number;
  interactWithId?: string;
  talkOverlay?: boolean;
}

export interface CharacterConfig {
  id: string;
  name: string;
  x: number;
  z: number;
  rotationY: number;
  walkSpeed: number;
  scale: number;
  skinColor: string;
  hairColor: string;
  hairStyle: HairStyle;
  hat: HatType;
  glasses: GlassesType;
  prop: PropType;
  shirtColor: string;
  shirtAccentColor: string;
  shirtPattern: ShirtPattern;
  customShirtDataUrl?: string;
  bottomStyle?: BottomStyle;
  pantsColor: string;
  shoeColor: string;
  animation: AnimationType;
  expression: ExpressionType;
  morph?: CharacterMorphConfig;
  engineMode?: CharacterEngineMode;
  facialTargets?: Record<string, number>;
  sculptEdits?: CharacterSculptStroke[];
  voiceProfile?: CharacterVoiceProfile;
  actionClips: CharacterActionClip[];
}

export interface SubtitleItem {
  id: string;
  sceneId?: string;
  text: string;
  start: number;
  end: number;
  style: SubtitleStyle;
  positionY: number;
  speakerId?: string;
  showBubble?: boolean;
  karaoke?: boolean;
}

export interface CameraKeyframe {
  id: string;
  sceneId?: string;
  label: string;
  time: number;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface CameraSnapshot {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface SceneCharacterState {
  x: number;
  z: number;
  rotationY: number;
  walkSpeed: number;
  scale: number;
  animation: AnimationType;
  expression: ExpressionType;
  visible: boolean;
}

export interface SceneItem {
  id: string;
  name: string;
  start: number;
  end: number;
  scenePreset: ScenePresetId;
  lighting: LightingMood;
  weather: WeatherMode;
  transition: TransitionType;
  transitionDuration: number;
  camera?: CameraSnapshot;
  busEnabled: boolean;
  motoEnabled: boolean;
  carEnabled: boolean;
  crowdEnabled: boolean;
  characterStates?: Record<string, SceneCharacterState>;
  videoOverrides?: SceneVideoOverrides;
}

export interface AudioClip {
  id: string;
  sceneId?: string;
  scope?: 'scene' | 'global';
  speakerId?: string;
  name: string;
  kind: 'music' | 'voiceover' | 'sfx';
  start: number;
  end: number;
  offset: number;
  volume: number;
  fadeIn?: number;
  fadeOut?: number;
  mediaId?: string;
  sfxId?: SfxId;
  color: string;
}

export interface StudioProject {
  timelineVersion?: number;
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  duration: number;
  format: AspectFormat;
  scenePreset: ScenePresetId;
  lighting: LightingMood;
  weather: WeatherMode;
  busSpeed: number;
  busEnabled: boolean;
  motoEnabled: boolean;
  carEnabled: boolean;
  fountainHeight: number;
  crowdEnabled: boolean;
  autoCamera: boolean;
  cameraShakeEnabled: boolean;
  audioEnabled: boolean;
  audioVolume: number;
  musicDuckingEnabled?: boolean;
  lipSyncEnabled: boolean;
  speechEnabled: boolean;
  bubblesEnabled: boolean;
  subtitlesEnabled: boolean;
  subtitleScale: number;
  subtitlePositionY: number;
  filterPreset: VideoFilterPreset;
  brightness: number;
  contrast: number;
  saturation: number;
  vignette: number;
  exportQuality: ExportQuality;
  exportFps?: ExportFps;
  exportBitrateQuality?: ExportBitrateQuality;
  showGuideFrame: boolean;
  scenes: SceneItem[];
  sceneObjects: SceneObject[];
  characters: CharacterConfig[];
  subtitles: SubtitleItem[];
  audioClips: AudioClip[];
  vfxClips: VfxClip[];
  cameraKeyframes: CameraKeyframe[];
  cameraShots?: CameraShot[];
}

export interface SavedCharacterRecord {
  id: string;
  name: string;
  savedAt: number;
  config: CharacterConfig;
}

export interface SavedTextureRecord {
  id: string;
  name: string;
  savedAt: number;
  dataUrl: string;
  primaryColor: string;
}

export interface SavedAssetRecord {
  id: string;
  name: string;
  category: CustomAssetCategory;
  subCategory?: CustomAssetSubCategory;
  primaryColor: string;
  savedAt: number;
  parts: CustomAssetPart[];
  thumbnailDataUrl?: string;
}

export interface MediaRecord {
  id: string;
  name: string;
  mimeType: string;
  duration: number;
  blob: Blob;
  savedAt: number;
}

export type TimelineClipRef =
  | { kind: 'scene'; id: string }
  | { kind: 'shot'; id: string }
  | { kind: 'action'; charId: string; id: string }
  | { kind: 'subtitle'; id: string }
  | { kind: 'audio'; id: string }
  | { kind: 'vfx'; id: string }
  | { kind: 'camera'; id: string };

export interface ClipboardClip {
  kind: 'scene' | 'shot' | 'action' | 'subtitle' | 'audio' | 'vfx' | 'camera';
  payload:
    | SceneItem
    | CameraShot
    | CharacterActionClip
    | SubtitleItem
    | AudioClip
    | VfxClip
    | CameraKeyframe;
  sourceCharId?: string;
}

export interface CameraPresetOption {
  id: string;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface StoryTemplate {
  id: string;
  label: string;
  desc: string;
  category: string;
  project: StudioProject;
}

export interface BubbleScreenProjection {
  visible: boolean;
  x: number;
  y: number;
  text: string;
  speakerName: string;
  progress: number;
}

export interface TransitionOverlayState {
  type: TransitionType;
  amount: number;
}

export interface VoiceRecordingState {
  phase: 'idle' | 'countdown' | 'recording';
  countdown: number;
  startTime: number;
  elapsed: number;
}
