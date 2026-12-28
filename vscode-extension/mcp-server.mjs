import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const PROTOCOL_VERSIONS = ['2025-03-26', '2024-11-05'];
const LATEST_VERSION = '2025-03-26';
const MAX_VIDEO_DURATION = 65;

const workspaceRoot = path.resolve(process.env.MOONBLOC_WORKSPACE || process.cwd());
const rawProjectFile = process.env.MOONBLOC_PROJECT_FILE || 'project.moonbloc.json';

const SCENE_PRESETS = [
  'avenue', 'marche', 'lagune', 'classe', 'salon', 'concert', 'foot',
  'boulangerie', 'mairie', 'palais', 'rue_marchande', 'fete_nuit', 'snack',
];
const LIGHTING_MOODS = ['sun', 'golden', 'sunset', 'night'];
const WEATHER_MODES = ['clear', 'rain', 'wind'];
const TRANSITIONS = ['none', 'fade', 'white_fade', 'zoom', 'flash', 'slide', 'slide_up', 'wipe'];
const FORMATS = ['9:16', '16:9', '1:1'];
const FILTERS = ['none', 'cinema', 'warm', 'cool', 'retro', 'bw', 'vivid'];
const SHOT_TYPES = [
  'wide', 'medium', 'american', 'closeup', 'extreme_closeup',
  'over_shoulder', 'two_shot', 'high_angle', 'low_angle', 'custom',
];
const SHOT_MOVES = ['static', 'push_in', 'pull_out', 'pan_left', 'pan_right', 'orbit', 'zoom_in', 'handheld'];
const SHOT_TRANSITIONS = ['cut', 'smooth', 'fade'];
const SHOT_EASINGS = ['linear', 'ease_in_out', 'snappy'];
const TARGET_MODES = ['fixed', 'character', 'duo'];
const DEFAULT_FOV = {
  wide: 48, medium: 40, american: 38, closeup: 30, extreme_closeup: 33,
  over_shoulder: 36, two_shot: 42, high_angle: 46, low_angle: 42, custom: 42,
};
const DEFAULT_SHORT = {
  wide: 'Large', medium: 'Moyen', american: 'Amér.', closeup: 'Gros', extreme_closeup: 'TGP',
  over_shoulder: 'Épaule', two_shot: '2P', high_angle: 'Plongée', low_angle: 'C-Plon.', custom: 'Libre',
};
const AUTO_SHOT_LABEL_RE = /^(Large|Moyen|Amér\.|Gros|TGP|Épaule|2P|Plongée|C-Plon\.|Libre)\s+(\d+)$/;
const VFX_TYPES = ['confetti', 'hearts', 'stars', 'lightning', 'smoke'];
const SUBTITLE_STYLES = ['tiktok-yellow', 'white-pop', 'cyan-glow', 'banner'];
const AUDIO_KINDS = ['sfx', 'music', 'voiceover'];
const AUDIO_SCOPES = ['scene', 'global'];
const SFX_IDS = [
  'klaxon', 'rire', 'choc', 'applaudissements', 'whoosh',
  'pop', 'tonnerre', 'victoire', 'sifflet', 'notif',
];
const AUDIO_DEFAULT_COLORS = {
  sfx: '#f59e0b',
  music: '#8b5cf6',
  voiceover: '#10b981',
};
const OBJECT_TYPES = [
  'car_red', 'car_yellow', 'house', 'kiosk', 'tree', 'palm', 'bench',
  'table', 'chair', 'streetlamp', 'speaker', 'ball', 'fountain_mini', 'crate',
];
const ANIMATIONS = [
  'walk', 'walk_proud', 'talk_walk', 'sneak', 'run', 'run_panic',
  'dance', 'dance_afro', 'dance_robot', 'dance_hiphop', 'dance_party',
  'surprised', 'shocked_head', 'scared_shake', 'amazed', 'wave', 'jump',
  'jump_spin', 'clap', 'point', 'victory', 'talk', 'talk_loud', 'sit',
  'ride_moto', 'enter_bus', 'greet_duo', 'handshake', 'high_five',
  'argue_duo', 'laugh_duo', 'laugh', 'cry', 'think', 'angry_arms', 'tired', 'idle',
];
const EXPRESSIONS = [
  'curious', 'happy', 'laugh', 'excited', 'love', 'cool', 'talk',
  'thinking', 'shocked', 'scared', 'angry', 'sad', 'cry', 'sleepy', 'dizzy',
];
const HAIR_STYLES = ['fade_top', 'braids', 'twists', 'flattop', 'afro', 'dreads'];
const HAT_TYPES = [
  'none', 'cap', 'bucket', 'crown', 'royal_crown', 'tiara', 'veil',
  'chef_hat', 'bowler', 'beret', 'fedora', 'headband',
];
const GLASSES_TYPES = [
  'none', 'sunglasses', 'round', 'aviator', 'cat_eye', 'square', 'pixel', 'heart', 'visor',
];
const PROP_TYPES = [
  'none', 'phone', 'mic', 'bag', 'bouquet', 'scepter', 'briefcase', 'umbrella', 'flower',
];
const SHIRT_PATTERNS = [
  'solid', 'plaid', 'stripes', 'wax', 'sport', 'suit', 'tuxedo', 'blazer',
  'jacket', 'coat', 'vest', 'hoodie', 'polo', 'tank', 'dress', 'wedding_dress',
  'traditional', 'chef', 'mayor', 'royal', 'uniform',
];
const BOTTOM_STYLES = ['pants', 'suit_pants', 'shorts', 'skirt', 'dress', 'wedding_dress'];

function normalizeForCompare(p) {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function resolveInsideWorkspace(relOrName) {
  if (typeof relOrName !== 'string' || !relOrName.trim()) {
    throw new Error('Chemin de fichier invalide.');
  }
  const resolved = path.resolve(workspaceRoot, relOrName.trim());
  const rootCmp = normalizeForCompare(workspaceRoot);
  const targetCmp = normalizeForCompare(resolved);
  const prefix = rootCmp.endsWith(path.sep) ? rootCmp : `${rootCmp}${path.sep}`;
  if (targetCmp !== rootCmp && !targetCmp.startsWith(prefix)) {
    throw new Error('Accès refusé : le fichier doit rester dans le dossier du projet ouvert.');
  }
  return resolved;
}

function getProjectPath() {
  const target = resolveInsideWorkspace(rawProjectFile);
  if (!target.endsWith('.json')) {
    throw new Error('Le fichier projet Moonbloc doit avoir l’extension .json.');
  }
  return target;
}

function getPreviewPath() {
  return resolveInsideWorkspace('.moonbloc-preview.png');
}

function getCaptureRequestPath() {
  return resolveInsideWorkspace('.moonbloc-capture-request.json');
}

function makeId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function clamp(num, min, max, fallback) {
  return typeof num === 'number' && Number.isFinite(num)
    ? Math.max(min, Math.min(max, num))
    : fallback;
}

function packScenesTight(scenes) {
  if (!Array.isArray(scenes) || scenes.length === 0) return { scenes: [], duration: 4 };
  let cursor = 0;
  const packed = scenes.map((s) => {
    const rawSpan = Number(s.end) - Number(s.start);
    const span = Math.max(1.0, Number.isFinite(rawSpan) && rawSpan > 0 ? rawSpan : 4.0);
    const start = Number(cursor.toFixed(2));
    const end = Number(Math.max(start + 0.5, Math.min(MAX_VIDEO_DURATION, cursor + span)).toFixed(2));
    cursor = end;
    return { ...s, start, end };
  });
  return { scenes: packed, duration: Number(Math.max(4, Math.min(MAX_VIDEO_DURATION, cursor)).toFixed(2)) };
}

function packClipsSequential(clips, maxDuration, minSpan = 0.4) {
  if (!Array.isArray(clips) || clips.length === 0) return [];
  const dur = Math.max(minSpan, maxDuration);
  const effMin = Math.min(minSpan, dur / Math.max(1, clips.length));
  let cursor = 0;
  return clips.map((clip, idx) => {
    const start = Number(cursor.toFixed(2));
    const rawSpan = Math.max(effMin, Number(clip.end) - Number(clip.start));
    const minTail = effMin * (clips.length - 1 - idx);
    const maxEnd = Math.max(start + effMin, dur - minTail);
    const end = Number(Math.min(maxEnd, start + rawSpan).toFixed(2));
    cursor = end;
    return { ...clip, start, end };
  });
}

function createDefaultProject(title = 'Nouveau projet MCP', format = '9:16', preset = 'avenue') {
  const now = Date.now();
  return {
    timelineVersion: 2,
    id: makeId('proj'),
    title,
    createdAt: now,
    updatedAt: now,
    duration: 6,
    format: FORMATS.includes(format) ? format : '9:16',
    scenePreset: SCENE_PRESETS.includes(preset) ? preset : 'avenue',
    lighting: 'sun',
    weather: 'clear',
    busSpeed: 1,
    busEnabled: false,
    motoEnabled: false,
    carEnabled: false,
    fountainHeight: 1,
    crowdEnabled: false,
    autoCamera: true,
    cameraShakeEnabled: false,
    audioEnabled: true,
    audioVolume: 0.85,
    musicDuckingEnabled: true,
    lipSyncEnabled: true,
    speechEnabled: true,
    bubblesEnabled: true,
    subtitlesEnabled: true,
    subtitleScale: 1,
    subtitlePositionY: 74,
    filterPreset: 'none',
    brightness: 1,
    contrast: 1,
    saturation: 1,
    vignette: 0.15,
    exportQuality: '1080p',
    exportFps: 30,
    exportBitrateQuality: 'high',
    showGuideFrame: false,
    scenes: [
      {
        id: makeId('scene'),
        name: 'Scène 1',
        start: 0,
        end: 6,
        scenePreset: SCENE_PRESETS.includes(preset) ? preset : 'avenue',
        lighting: 'sun',
        weather: 'clear',
        transition: 'none',
        transitionDuration: 0.5,
        busEnabled: false,
        motoEnabled: false,
        carEnabled: false,
        crowdEnabled: false,
        characterStates: {},
      },
    ],
    sceneObjects: [],
    characters: [],
    subtitles: [],
    audioClips: [],
    vfxClips: [],
    cameraKeyframes: [],
    cameraShots: [],
  };
}

function readProject() {
  const filePath = getProjectPath();
  if (!fs.existsSync(filePath)) {
    const fresh = createDefaultProject();
    writeProject(fresh);
    return fresh;
  }
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Le fichier .moonbloc.json est invalide.');
  }
  return parsed;
}

function writeProject(project) {
  const filePath = getProjectPath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const next = { ...project, updatedAt: Date.now() };
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  fs.renameSync(tmpPath, filePath);
  return next;
}

function findScene(project, sceneId) {
  const scenes = Array.isArray(project.scenes) ? project.scenes : [];
  if (scenes.length === 0) throw new Error('Le projet ne contient aucune scène.');
  const scene = sceneId ? scenes.find((s) => s.id === sceneId) : scenes[0];
  if (!scene) throw new Error(`Scène « ${sceneId} » introuvable.`);
  return { scene, duration: Math.max(1, Number(scene.end) - Number(scene.start)) };
}

function isHex(v) {
  return typeof v === 'string' && /^#[0-9A-Fa-f]{6}$/.test(v);
}

const TOOLS = [
  {
    name: 'list_enums',
    description: 'Lister toutes les valeurs valides (décors, animations, expressions, coiffures, vêtements, plans caméra, VFX, SFX, objets).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_project',
    description: 'Lire le fichier .moonbloc.json actif (l’aperçu VS Code affiche ce projet en direct).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'create_project',
    description: 'Créer ou réinitialiser le projet vidéo .moonbloc.json actif.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        format: { type: 'string', enum: FORMATS },
        scenePreset: { type: 'string', enum: SCENE_PRESETS },
      },
      required: ['title'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_project_settings',
    description: 'Modifier le titre, format (9:16/16:9/1:1), filtre, audio global, sous-titres, bulles, caméra auto et colorimétrie.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        format: { type: 'string', enum: FORMATS },
        filterPreset: { type: 'string', enum: FILTERS },
        subtitlesEnabled: { type: 'boolean' },
        bubblesEnabled: { type: 'boolean' },
        audioEnabled: { type: 'boolean' },
        audioVolume: { type: 'number', minimum: 0, maximum: 1.5 },
        musicDuckingEnabled: { type: 'boolean' },
        speechEnabled: { type: 'boolean' },
        lipSyncEnabled: { type: 'boolean' },
        autoCamera: { type: 'boolean' },
        cameraShakeEnabled: { type: 'boolean' },
        brightness: { type: 'number', minimum: 0.5, maximum: 1.5 },
        contrast: { type: 'number', minimum: 0.5, maximum: 1.5 },
        saturation: { type: 'number', minimum: 0, maximum: 2 },
        vignette: { type: 'number', minimum: 0, maximum: 1 },
        subtitleScale: { type: 'number', minimum: 0.6, maximum: 1.6 },
        subtitlePositionY: { type: 'number', minimum: 10, maximum: 95 },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'add_scene',
    description: 'Ajouter une scène collée bout à bout sans espace vide.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        scenePreset: { type: 'string', enum: SCENE_PRESETS },
        duration: { type: 'number', minimum: 1, maximum: 30 },
        lighting: { type: 'string', enum: LIGHTING_MOODS },
        weather: { type: 'string', enum: WEATHER_MODES },
        transition: { type: 'string', enum: TRANSITIONS },
        transitionDuration: { type: 'number', minimum: 0.2, maximum: 1.5 },
        busEnabled: { type: 'boolean' },
        motoEnabled: { type: 'boolean' },
        carEnabled: { type: 'boolean' },
        crowdEnabled: { type: 'boolean' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'update_scene',
    description: 'Modifier une scène existante (décor, lumière, météo, transition, durée, véhicules, foule).',
    inputSchema: {
      type: 'object',
      properties: {
        sceneId: { type: 'string' },
        name: { type: 'string' },
        scenePreset: { type: 'string', enum: SCENE_PRESETS },
        duration: { type: 'number', minimum: 1, maximum: 30 },
        lighting: { type: 'string', enum: LIGHTING_MOODS },
        weather: { type: 'string', enum: WEATHER_MODES },
        transition: { type: 'string', enum: TRANSITIONS },
        transitionDuration: { type: 'number', minimum: 0.2, maximum: 1.5 },
        busEnabled: { type: 'boolean' },
        motoEnabled: { type: 'boolean' },
        carEnabled: { type: 'boolean' },
        crowdEnabled: { type: 'boolean' },
      },
      required: ['sceneId'],
      additionalProperties: false,
    },
  },
  {
    name: 'delete_scene',
    description: 'Supprimer une scène individuellement (et ses éléments liés) puis recoller les scènes restantes sans espace vide.',
    inputSchema: {
      type: 'object',
      properties: { sceneId: { type: 'string' } },
      required: ['sceneId'],
      additionalProperties: false,
    },
  },
  {
    name: 'add_character',
    description: 'Ajouter un personnage réutilisable dans tout le projet (apparence, tenue, position, animation).',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        x: { type: 'number' },
        z: { type: 'number' },
        rotationY: { type: 'number' },
        scale: { type: 'number', minimum: 0.5, maximum: 1.8 },
        walkSpeed: { type: 'number', minimum: 0.2, maximum: 3 },
        skinColor: { type: 'string' },
        hairColor: { type: 'string' },
        hairStyle: { type: 'string', enum: HAIR_STYLES },
        hat: { type: 'string', enum: HAT_TYPES },
        glasses: { type: 'string', enum: GLASSES_TYPES },
        prop: { type: 'string', enum: PROP_TYPES },
        shirtColor: { type: 'string' },
        shirtAccentColor: { type: 'string' },
        shirtPattern: { type: 'string', enum: SHIRT_PATTERNS },
        bottomStyle: { type: 'string', enum: BOTTOM_STYLES },
        pantsColor: { type: 'string' },
        shoeColor: { type: 'string' },
        animation: { type: 'string', enum: ANIMATIONS },
        expression: { type: 'string', enum: EXPRESSIONS },
      },
      required: ['name'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_character',
    description: 'Modifier un personnage existant (globalement, ou sa position/animation dans une scène via sceneId).',
    inputSchema: {
      type: 'object',
      properties: {
        characterId: { type: 'string' },
        sceneId: { type: 'string' },
        name: { type: 'string' },
        x: { type: 'number' },
        z: { type: 'number' },
        rotationY: { type: 'number' },
        scale: { type: 'number', minimum: 0.5, maximum: 1.8 },
        walkSpeed: { type: 'number', minimum: 0.2, maximum: 3 },
        visible: { type: 'boolean' },
        skinColor: { type: 'string' },
        hairColor: { type: 'string' },
        hairStyle: { type: 'string', enum: HAIR_STYLES },
        hat: { type: 'string', enum: HAT_TYPES },
        glasses: { type: 'string', enum: GLASSES_TYPES },
        prop: { type: 'string', enum: PROP_TYPES },
        shirtColor: { type: 'string' },
        shirtAccentColor: { type: 'string' },
        shirtPattern: { type: 'string', enum: SHIRT_PATTERNS },
        bottomStyle: { type: 'string', enum: BOTTOM_STYLES },
        pantsColor: { type: 'string' },
        shoeColor: { type: 'string' },
        animation: { type: 'string', enum: ANIMATIONS },
        expression: { type: 'string', enum: EXPRESSIONS },
      },
      required: ['characterId'],
      additionalProperties: false,
    },
  },
  {
    name: 'delete_character',
    description: 'Supprimer un personnage individuellement du projet et nettoyer ses références.',
    inputSchema: {
      type: 'object',
      properties: { characterId: { type: 'string' } },
      required: ['characterId'],
      additionalProperties: false,
    },
  },
  {
    name: 'add_action_clip',
    description: 'Ajouter une action à un personnage dans une scène (collée sans espace vide).',
    inputSchema: {
      type: 'object',
      properties: {
        characterId: { type: 'string' },
        sceneId: { type: 'string' },
        animation: { type: 'string', enum: ANIMATIONS },
        expression: { type: 'string', enum: EXPRESSIONS },
        duration: { type: 'number', minimum: 0.4, maximum: 30 },
        walkSpeed: { type: 'number', minimum: 0.2, maximum: 3 },
        talkOverlay: { type: 'boolean' },
      },
      required: ['characterId', 'animation'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_action_clip',
    description: 'Modifier un clip d’action d’un personnage et recoller la séquence de la scène.',
    inputSchema: {
      type: 'object',
      properties: {
        characterId: { type: 'string' },
        actionId: { type: 'string' },
        animation: { type: 'string', enum: ANIMATIONS },
        expression: { type: 'string', enum: EXPRESSIONS },
        duration: { type: 'number', minimum: 0.4, maximum: 30 },
        walkSpeed: { type: 'number', minimum: 0.2, maximum: 3 },
        talkOverlay: { type: 'boolean' },
      },
      required: ['characterId', 'actionId'],
      additionalProperties: false,
    },
  },
  {
    name: 'delete_action_clip',
    description: 'Supprimer un clip d’action individuel et recoller les actions restantes de la scène.',
    inputSchema: {
      type: 'object',
      properties: {
        characterId: { type: 'string' },
        actionId: { type: 'string' },
      },
      required: ['characterId', 'actionId'],
      additionalProperties: false,
    },
  },
  {
    name: 'add_camera_shot',
    description: 'Ajouter un plan caméra dans une scène (collé sans espace vide).',
    inputSchema: {
      type: 'object',
      properties: {
        sceneId: { type: 'string' },
        type: { type: 'string', enum: SHOT_TYPES },
        label: { type: 'string' },
        duration: { type: 'number', minimum: 0.6, maximum: 30 },
        move: { type: 'string', enum: SHOT_MOVES },
        moveIntensity: { type: 'number', minimum: 0.2, maximum: 1.5 },
        easing: { type: 'string', enum: SHOT_EASINGS },
        transitionIn: { type: 'string', enum: SHOT_TRANSITIONS },
        targetCharId: { type: 'string' },
        secondaryCharId: { type: 'string' },
        shoulderSide: { type: 'string', enum: ['left', 'right'] },
      },
      required: ['type'],
      additionalProperties: false,
    },
  },
  {
    name: 'replace_camera_shot',
    description: 'Remplacer le type ou le mouvement d’un plan caméra existant sans changer sa place sur la timeline.',
    inputSchema: {
      type: 'object',
      properties: {
        shotId: { type: 'string' },
        type: { type: 'string', enum: SHOT_TYPES },
        label: { type: 'string' },
        move: { type: 'string', enum: SHOT_MOVES },
        targetCharId: { type: 'string' },
        secondaryCharId: { type: 'string' },
        shoulderSide: { type: 'string', enum: ['left', 'right'] },
      },
      required: ['shotId'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_camera_shot',
    description: 'Modifier un plan caméra existant (type, durée, mouvement, transition, cibles) et recoller les plans de la scène.',
    inputSchema: {
      type: 'object',
      properties: {
        shotId: { type: 'string' },
        type: { type: 'string', enum: SHOT_TYPES },
        label: { type: 'string' },
        duration: { type: 'number', minimum: 0.6, maximum: 30 },
        move: { type: 'string', enum: SHOT_MOVES },
        moveIntensity: { type: 'number', minimum: 0.2, maximum: 1.5 },
        easing: { type: 'string', enum: SHOT_EASINGS },
        transitionIn: { type: 'string', enum: SHOT_TRANSITIONS },
        targetMode: { type: 'string', enum: TARGET_MODES },
        targetCharId: { type: 'string' },
        secondaryCharId: { type: 'string' },
        shoulderSide: { type: 'string', enum: ['left', 'right'] },
      },
      required: ['shotId'],
      additionalProperties: false,
    },
  },
  {
    name: 'delete_camera_shot',
    description: 'Supprimer un plan caméra individuel et recoller les plans restants de la scène.',
    inputSchema: {
      type: 'object',
      properties: { shotId: { type: 'string' } },
      required: ['shotId'],
      additionalProperties: false,
    },
  },
  {
    name: 'add_subtitle',
    description: 'Ajouter un dialogue / sous-titre dans une scène.',
    inputSchema: {
      type: 'object',
      properties: {
        sceneId: { type: 'string' },
        text: { type: 'string' },
        start: { type: 'number', minimum: 0 },
        duration: { type: 'number', minimum: 0.4, maximum: 30 },
        speakerId: { type: 'string' },
        showBubble: { type: 'boolean' },
        style: { type: 'string', enum: SUBTITLE_STYLES },
        positionY: { type: 'number', minimum: 10, maximum: 95 },
        karaoke: { type: 'boolean' },
      },
      required: ['text'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_subtitle',
    description: 'Modifier un dialogue / sous-titre existant.',
    inputSchema: {
      type: 'object',
      properties: {
        subtitleId: { type: 'string' },
        text: { type: 'string' },
        start: { type: 'number', minimum: 0 },
        duration: { type: 'number', minimum: 0.4, maximum: 30 },
        speakerId: { type: 'string' },
        showBubble: { type: 'boolean' },
        style: { type: 'string', enum: SUBTITLE_STYLES },
        positionY: { type: 'number', minimum: 10, maximum: 95 },
        karaoke: { type: 'boolean' },
      },
      required: ['subtitleId'],
      additionalProperties: false,
    },
  },
  {
    name: 'delete_subtitle',
    description: 'Supprimer un sous-titre / dialogue individuel.',
    inputSchema: {
      type: 'object',
      properties: { subtitleId: { type: 'string' } },
      required: ['subtitleId'],
      additionalProperties: false,
    },
  },
  {
    name: 'add_vfx_clip',
    description: 'Ajouter un effet visuel dans une scène.',
    inputSchema: {
      type: 'object',
      properties: {
        sceneId: { type: 'string' },
        type: { type: 'string', enum: VFX_TYPES },
        name: { type: 'string' },
        start: { type: 'number', minimum: 0 },
        duration: { type: 'number', minimum: 0.4, maximum: 20 },
        targetCharId: { type: 'string' },
        intensity: { type: 'number', minimum: 0.3, maximum: 1.5 },
      },
      required: ['type'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_vfx_clip',
    description: 'Modifier un effet visuel existant.',
    inputSchema: {
      type: 'object',
      properties: {
        vfxId: { type: 'string' },
        type: { type: 'string', enum: VFX_TYPES },
        name: { type: 'string' },
        start: { type: 'number', minimum: 0 },
        duration: { type: 'number', minimum: 0.4, maximum: 20 },
        targetCharId: { type: 'string' },
        intensity: { type: 'number', minimum: 0.3, maximum: 1.5 },
      },
      required: ['vfxId'],
      additionalProperties: false,
    },
  },
  {
    name: 'delete_vfx_clip',
    description: 'Supprimer un effet visuel individuel.',
    inputSchema: {
      type: 'object',
      properties: { vfxId: { type: 'string' } },
      required: ['vfxId'],
      additionalProperties: false,
    },
  },
  {
    name: 'add_audio_clip',
    description: 'Ajouter une piste audio ou un effet sonore SFX intégré (klaxon, rire, choc, applaudissements, whoosh, pop, tonnerre, victoire, sifflet, notif) sur la timeline.',
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: AUDIO_KINDS },
        sfxId: { type: 'string', enum: SFX_IDS },
        name: { type: 'string' },
        sceneId: { type: 'string' },
        scope: { type: 'string', enum: AUDIO_SCOPES },
        speakerId: { type: 'string' },
        start: { type: 'number', minimum: 0 },
        duration: { type: 'number', minimum: 0.2, maximum: 65 },
        offset: { type: 'number', minimum: 0 },
        volume: { type: 'number', minimum: 0, maximum: 1.5 },
        fadeIn: { type: 'number', minimum: 0, maximum: 5 },
        fadeOut: { type: 'number', minimum: 0, maximum: 5 },
        color: { type: 'string' },
      },
      required: ['kind'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_audio_clip',
    description: 'Modifier une piste audio ou un effet sonore existant (volume, durée, début, SFX, fondu).',
    inputSchema: {
      type: 'object',
      properties: {
        audioId: { type: 'string' },
        name: { type: 'string' },
        kind: { type: 'string', enum: AUDIO_KINDS },
        sfxId: { type: 'string', enum: SFX_IDS },
        scope: { type: 'string', enum: AUDIO_SCOPES },
        speakerId: { type: 'string' },
        start: { type: 'number', minimum: 0 },
        duration: { type: 'number', minimum: 0.2, maximum: 65 },
        offset: { type: 'number', minimum: 0 },
        volume: { type: 'number', minimum: 0, maximum: 1.5 },
        fadeIn: { type: 'number', minimum: 0, maximum: 5 },
        fadeOut: { type: 'number', minimum: 0, maximum: 5 },
        color: { type: 'string' },
      },
      required: ['audioId'],
      additionalProperties: false,
    },
  },
  {
    name: 'delete_audio_clip',
    description: 'Supprimer une piste audio ou un effet sonore individuel.',
    inputSchema: {
      type: 'object',
      properties: { audioId: { type: 'string' } },
      required: ['audioId'],
      additionalProperties: false,
    },
  },
  {
    name: 'add_scene_object',
    description: 'Ajouter un objet/accessoire 3D dans une scène (arbre, banc, table, chaise, voiture, lampe, enceinte, ballon, kiosque…).',
    inputSchema: {
      type: 'object',
      properties: {
        sceneId: { type: 'string' },
        type: { type: 'string', enum: OBJECT_TYPES },
        name: { type: 'string' },
        x: { type: 'number' },
        y: { type: 'number' },
        z: { type: 'number' },
        rotationY: { type: 'number' },
        scale: { type: 'number', minimum: 0.2, maximum: 4 },
        color: { type: 'string' },
      },
      required: ['type'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_scene_object',
    description: 'Modifier la position, taille, rotation ou couleur d’un objet 3D.',
    inputSchema: {
      type: 'object',
      properties: {
        objectId: { type: 'string' },
        name: { type: 'string' },
        type: { type: 'string', enum: OBJECT_TYPES },
        x: { type: 'number' },
        y: { type: 'number' },
        z: { type: 'number' },
        rotationY: { type: 'number' },
        scale: { type: 'number', minimum: 0.2, maximum: 4 },
        color: { type: 'string' },
      },
      required: ['objectId'],
      additionalProperties: false,
    },
  },
  {
    name: 'delete_scene_object',
    description: 'Supprimer un objet/accessoire 3D individuel.',
    inputSchema: {
      type: 'object',
      properties: { objectId: { type: 'string' } },
      required: ['objectId'],
      additionalProperties: false,
    },
  },
  {
    name: 'request_preview_capture',
    description: 'Demander à l’aperçu VS Code de rafraîchir immédiatement .moonbloc-preview.png (optionnellement à une seconde précise de la vidéo).',
    inputSchema: {
      type: 'object',
      properties: {
        time: { type: 'number', minimum: 0, maximum: 65 },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_preview_image',
    description: 'Récupérer la dernière capture PNG (.moonbloc-preview.png) envoyée par l’aperçu VS Code pour inspecter visuellement le rendu.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
];

function executeTool(name, args = {}) {
  if (name === 'list_enums') {
    return okResult({
      scenePresets: SCENE_PRESETS,
      lightingMoods: LIGHTING_MOODS,
      weatherModes: WEATHER_MODES,
      transitions: TRANSITIONS,
      formats: FORMATS,
      filters: FILTERS,
      shotTypes: SHOT_TYPES,
      shotMoves: SHOT_MOVES,
      shotTransitions: SHOT_TRANSITIONS,
      vfxTypes: VFX_TYPES,
      subtitleStyles: SUBTITLE_STYLES,
      audioKinds: AUDIO_KINDS,
      sfxIds: SFX_IDS,
      objectTypes: OBJECT_TYPES,
      animations: ANIMATIONS,
      expressions: EXPRESSIONS,
      hairStyles: HAIR_STYLES,
      hatTypes: HAT_TYPES,
      glassesTypes: GLASSES_TYPES,
      propTypes: PROP_TYPES,
      shirtPatterns: SHIRT_PATTERNS,
      bottomStyles: BOTTOM_STYLES,
    });
  }

  if (name === 'request_preview_capture') {
    const reqPath = getCaptureRequestPath();
    const payload = {
      requestedAt: Date.now(),
      ...(typeof args.time === 'number' && Number.isFinite(args.time)
        ? { time: clamp(args.time, 0, MAX_VIDEO_DURATION, 0) }
        : {}),
    };
    fs.mkdirSync(path.dirname(reqPath), { recursive: true });
    fs.writeFileSync(reqPath, `${JSON.stringify(payload)}\n`, 'utf8');
    return okResult({
      ok: true,
      message: 'Demande de capture envoyée à l’aperçu VS Code. Patientez ~1 seconde puis appelez get_preview_image.',
      ...payload,
    });
  }

  if (name === 'get_preview_image') {
    const previewPath = getPreviewPath();
    if (!fs.existsSync(previewPath)) {
      return {
        isError: false,
        content: [
          {
            type: 'text',
            text: 'Aucune capture PNG disponible pour le moment. Ouvrez l’aperçu Moonbloc dans VS Code (la capture se fait désormais automatiquement) ou appelez request_preview_capture.',
          },
        ],
      };
    }
    const stat = fs.statSync(previewPath);
    let freshnessNote = '';
    try {
      const proj = readProject();
      if (proj.updatedAt && stat.mtimeMs + 250 < Number(proj.updatedAt)) {
        freshnessNote = ' (attention : légèrement antérieure à la dernière modification, appelez request_preview_capture pour actualiser)';
      }
    } catch {
      // Ignore read errors for optional freshness hint
    }
    const base64 = fs.readFileSync(previewPath).toString('base64');
    return {
      isError: false,
      content: [
        { type: 'text', text: `Dernière capture visuelle Moonbloc (${path.basename(previewPath)})${freshnessNote}.` },
        { type: 'image', data: base64, mimeType: 'image/png' },
      ],
    };
  }

  if (name === 'get_project') {
    const project = readProject();
    return okResult({ file: rawProjectFile, project });
  }

  if (name === 'create_project') {
    if (typeof args.title !== 'string' || !args.title.trim()) {
      throw new Error('Le champ "title" est requis.');
    }
    const saved = writeProject(
      createDefaultProject(args.title.trim().slice(0, 80), args.format, args.scenePreset)
    );
    return okResult({ file: rawProjectFile, project: saved });
  }

  const project = readProject();

  if (name === 'update_project_settings') {
    const next = { ...project };
    if (typeof args.title === 'string' && args.title.trim()) next.title = args.title.trim().slice(0, 80);
    if (FORMATS.includes(args.format)) next.format = args.format;
    if (FILTERS.includes(args.filterPreset)) next.filterPreset = args.filterPreset;
    const boolFields = [
      'subtitlesEnabled', 'bubblesEnabled', 'audioEnabled',
      'musicDuckingEnabled', 'speechEnabled', 'lipSyncEnabled',
      'autoCamera', 'cameraShakeEnabled',
    ];
    for (const k of boolFields) {
      if (typeof args[k] === 'boolean') next[k] = args[k];
    }
    if (typeof args.audioVolume === 'number') next.audioVolume = clamp(args.audioVolume, 0, 1.5, next.audioVolume ?? 0.85);
    if (typeof args.brightness === 'number') next.brightness = clamp(args.brightness, 0.5, 1.5, next.brightness ?? 1);
    if (typeof args.contrast === 'number') next.contrast = clamp(args.contrast, 0.5, 1.5, next.contrast ?? 1);
    if (typeof args.saturation === 'number') next.saturation = clamp(args.saturation, 0, 2, next.saturation ?? 1);
    if (typeof args.vignette === 'number') next.vignette = clamp(args.vignette, 0, 1, next.vignette ?? 0.15);
    if (typeof args.subtitleScale === 'number') next.subtitleScale = clamp(args.subtitleScale, 0.6, 1.6, next.subtitleScale ?? 1);
    if (typeof args.subtitlePositionY === 'number') next.subtitlePositionY = clamp(args.subtitlePositionY, 10, 95, next.subtitlePositionY ?? 74);
    const saved = writeProject(next);
    return okResult({
      title: saved.title,
      format: saved.format,
      filterPreset: saved.filterPreset,
      audioEnabled: saved.audioEnabled,
      audioVolume: saved.audioVolume,
      subtitlesEnabled: saved.subtitlesEnabled,
      bubblesEnabled: saved.bubblesEnabled,
    });
  }

  if (name === 'add_scene') {
    const scenes = Array.isArray(project.scenes) ? project.scenes : [];
    const lastEnd = scenes.length > 0 ? Number(scenes[scenes.length - 1].end) : 0;
    const span = clamp(args.duration, 1, 30, 5);
    const states = {};
    for (const ch of project.characters || []) {
      states[ch.id] = {
        x: ch.x, z: ch.z, rotationY: ch.rotationY, walkSpeed: ch.walkSpeed,
        scale: ch.scale, animation: ch.animation, expression: ch.expression, visible: true,
      };
    }
    const scene = {
      id: makeId('scene'),
      name: typeof args.name === 'string' && args.name.trim() ? args.name.trim().slice(0, 60) : `Scène ${scenes.length + 1}`,
      start: lastEnd,
      end: lastEnd + span,
      scenePreset: SCENE_PRESETS.includes(args.scenePreset) ? args.scenePreset : 'avenue',
      lighting: LIGHTING_MOODS.includes(args.lighting) ? args.lighting : 'sun',
      weather: WEATHER_MODES.includes(args.weather) ? args.weather : 'clear',
      transition: TRANSITIONS.includes(args.transition) ? args.transition : 'fade',
      transitionDuration: clamp(args.transitionDuration, 0.2, 1.5, 0.5),
      busEnabled: Boolean(args.busEnabled),
      motoEnabled: Boolean(args.motoEnabled),
      carEnabled: Boolean(args.carEnabled),
      crowdEnabled: Boolean(args.crowdEnabled),
      characterStates: states,
    };
    const packed = packScenesTight([...scenes, scene]);
    const saved = writeProject({ ...project, scenes: packed.scenes, duration: packed.duration });
    return okResult({ scene: packed.scenes[packed.scenes.length - 1], duration: saved.duration });
  }

  if (name === 'update_scene') {
    const scenes = Array.isArray(project.scenes) ? project.scenes : [];
    const idx = scenes.findIndex((s) => s.id === args.sceneId);
    if (idx === -1) throw new Error(`Scène « ${args.sceneId} » introuvable.`);
    const updated = scenes.map((s) => {
      if (s.id !== args.sceneId) return s;
      const start = Number(s.start);
      const span = clamp(args.duration, 1, 30, Math.max(1, Number(s.end) - start));
      return {
        ...s,
        ...(typeof args.name === 'string' && args.name.trim() ? { name: args.name.trim().slice(0, 60) } : {}),
        ...(SCENE_PRESETS.includes(args.scenePreset) ? { scenePreset: args.scenePreset } : {}),
        ...(LIGHTING_MOODS.includes(args.lighting) ? { lighting: args.lighting } : {}),
        ...(WEATHER_MODES.includes(args.weather) ? { weather: args.weather } : {}),
        ...(TRANSITIONS.includes(args.transition) ? { transition: args.transition } : {}),
        ...(typeof args.transitionDuration === 'number' ? { transitionDuration: clamp(args.transitionDuration, 0.2, 1.5, 0.5) } : {}),
        ...(typeof args.busEnabled === 'boolean' ? { busEnabled: args.busEnabled } : {}),
        ...(typeof args.motoEnabled === 'boolean' ? { motoEnabled: args.motoEnabled } : {}),
        ...(typeof args.carEnabled === 'boolean' ? { carEnabled: args.carEnabled } : {}),
        ...(typeof args.crowdEnabled === 'boolean' ? { crowdEnabled: args.crowdEnabled } : {}),
        end: start + span,
      };
    });
    const packed = packScenesTight(updated);
    const saved = writeProject({ ...project, scenes: packed.scenes, duration: packed.duration });
    return okResult({ scene: packed.scenes[idx], duration: saved.duration });
  }

  if (name === 'delete_scene') {
    const scenes = Array.isArray(project.scenes) ? project.scenes : [];
    if (scenes.length <= 1) throw new Error('Impossible de supprimer la dernière scène du projet.');
    const exists = scenes.some((s) => s.id === args.sceneId);
    if (!exists) throw new Error(`Scène « ${args.sceneId} » introuvable.`);
    const remaining = scenes.filter((s) => s.id !== args.sceneId);
    const packed = packScenesTight(remaining);
    const saved = writeProject({
      ...project,
      scenes: packed.scenes,
      duration: packed.duration,
      cameraShots: (project.cameraShots || []).filter((s) => s.sceneId !== args.sceneId),
      subtitles: (project.subtitles || []).filter((s) => s.sceneId !== args.sceneId),
      vfxClips: (project.vfxClips || []).filter((v) => v.sceneId !== args.sceneId),
      audioClips: (project.audioClips || []).filter((a) => a.sceneId !== args.sceneId),
      sceneObjects: (project.sceneObjects || []).filter((o) => o.sceneId !== args.sceneId),
      characters: (project.characters || []).map((c) => ({
        ...c,
        actionClips: (c.actionClips || []).filter((a) => a.sceneId !== args.sceneId),
      })),
    });
    return okResult({ deletedSceneId: args.sceneId, sceneCount: saved.scenes.length, duration: saved.duration });
  }

  if (name === 'add_character') {
    if (typeof args.name !== 'string' || !args.name.trim()) {
      throw new Error('Le champ "name" est requis.');
    }
    const characters = Array.isArray(project.characters) ? project.characters : [];
    const charId = makeId('char');
    const ch = {
      id: charId,
      name: args.name.trim().slice(0, 40),
      x: clamp(args.x, -20, 20, characters.length === 0 ? -1.4 : 1.4),
      z: clamp(args.z, -20, 20, 0),
      rotationY: clamp(args.rotationY, -Math.PI * 2, Math.PI * 2, 0),
      walkSpeed: clamp(args.walkSpeed, 0.2, 3, 1),
      scale: clamp(args.scale, 0.5, 1.8, 1),
      skinColor: isHex(args.skinColor) ? args.skinColor : '#8D5524',
      hairColor: isHex(args.hairColor) ? args.hairColor : '#1F1B18',
      hairStyle: HAIR_STYLES.includes(args.hairStyle) ? args.hairStyle : 'fade_top',
      hat: HAT_TYPES.includes(args.hat) ? args.hat : 'none',
      glasses: GLASSES_TYPES.includes(args.glasses) ? args.glasses : 'none',
      prop: PROP_TYPES.includes(args.prop) ? args.prop : 'none',
      shirtColor: isHex(args.shirtColor) ? args.shirtColor : '#3B82F6',
      shirtAccentColor: isHex(args.shirtAccentColor) ? args.shirtAccentColor : '#FACC15',
      shirtPattern: SHIRT_PATTERNS.includes(args.shirtPattern) ? args.shirtPattern : 'solid',
      ...(BOTTOM_STYLES.includes(args.bottomStyle) ? { bottomStyle: args.bottomStyle } : {}),
      pantsColor: isHex(args.pantsColor) ? args.pantsColor : '#1E293B',
      shoeColor: isHex(args.shoeColor) ? args.shoeColor : '#F8FAFC',
      animation: ANIMATIONS.includes(args.animation) ? args.animation : 'idle',
      expression: EXPRESSIONS.includes(args.expression) ? args.expression : 'happy',
      actionClips: [],
    };
    const scenes = (project.scenes || []).map((scene) => ({
      ...scene,
      characterStates: {
        ...(scene.characterStates || {}),
        [charId]: {
          x: ch.x, z: ch.z, rotationY: ch.rotationY, walkSpeed: ch.walkSpeed,
          scale: ch.scale, animation: ch.animation, expression: ch.expression, visible: true,
        },
      },
    }));
    writeProject({ ...project, characters: [...characters, ch], scenes });
    return okResult({ character: ch });
  }

  if (name === 'update_character') {
    const characters = Array.isArray(project.characters) ? project.characters : [];
    const idx = characters.findIndex((c) => c.id === args.characterId);
    if (idx === -1) throw new Error(`Personnage « ${args.characterId} » introuvable.`);
    const curr = characters[idx];
    const nextChar = {
      ...curr,
      ...(typeof args.name === 'string' && args.name.trim() ? { name: args.name.trim().slice(0, 40) } : {}),
      ...(isHex(args.skinColor) ? { skinColor: args.skinColor } : {}),
      ...(isHex(args.hairColor) ? { hairColor: args.hairColor } : {}),
      ...(HAIR_STYLES.includes(args.hairStyle) ? { hairStyle: args.hairStyle } : {}),
      ...(HAT_TYPES.includes(args.hat) ? { hat: args.hat } : {}),
      ...(GLASSES_TYPES.includes(args.glasses) ? { glasses: args.glasses } : {}),
      ...(PROP_TYPES.includes(args.prop) ? { prop: args.prop } : {}),
      ...(isHex(args.shirtColor) ? { shirtColor: args.shirtColor } : {}),
      ...(isHex(args.shirtAccentColor) ? { shirtAccentColor: args.shirtAccentColor } : {}),
      ...(SHIRT_PATTERNS.includes(args.shirtPattern) ? { shirtPattern: args.shirtPattern } : {}),
      ...(BOTTOM_STYLES.includes(args.bottomStyle) ? { bottomStyle: args.bottomStyle } : {}),
      ...(isHex(args.pantsColor) ? { pantsColor: args.pantsColor } : {}),
      ...(isHex(args.shoeColor) ? { shoeColor: args.shoeColor } : {}),
    };
    let nextScenes = project.scenes || [];
    if (args.sceneId) {
      const targetScene = nextScenes.find((s) => s.id === args.sceneId);
      if (!targetScene) throw new Error(`Scène « ${args.sceneId} » introuvable.`);
      nextScenes = nextScenes.map((s) => {
        if (s.id !== args.sceneId) return s;
        const prevState = s.characterStates?.[curr.id] || {
          x: curr.x, z: curr.z, rotationY: curr.rotationY, walkSpeed: curr.walkSpeed,
          scale: curr.scale, animation: curr.animation, expression: curr.expression, visible: true,
        };
        return {
          ...s,
          characterStates: {
            ...(s.characterStates || {}),
            [curr.id]: {
              ...prevState,
              ...(typeof args.x === 'number' ? { x: clamp(args.x, -20, 20, prevState.x) } : {}),
              ...(typeof args.z === 'number' ? { z: clamp(args.z, -20, 20, prevState.z) } : {}),
              ...(typeof args.rotationY === 'number' ? { rotationY: clamp(args.rotationY, -Math.PI * 2, Math.PI * 2, prevState.rotationY) } : {}),
              ...(typeof args.walkSpeed === 'number' ? { walkSpeed: clamp(args.walkSpeed, 0.2, 3, prevState.walkSpeed) } : {}),
              ...(typeof args.scale === 'number' ? { scale: clamp(args.scale, 0.5, 1.8, prevState.scale) } : {}),
              ...(typeof args.visible === 'boolean' ? { visible: args.visible } : {}),
              ...(ANIMATIONS.includes(args.animation) ? { animation: args.animation } : {}),
              ...(EXPRESSIONS.includes(args.expression) ? { expression: args.expression } : {}),
            },
          },
        };
      });
    } else {
      if (typeof args.x === 'number') nextChar.x = clamp(args.x, -20, 20, curr.x);
      if (typeof args.z === 'number') nextChar.z = clamp(args.z, -20, 20, curr.z);
      if (typeof args.rotationY === 'number') nextChar.rotationY = clamp(args.rotationY, -Math.PI * 2, Math.PI * 2, curr.rotationY);
      if (typeof args.walkSpeed === 'number') nextChar.walkSpeed = clamp(args.walkSpeed, 0.2, 3, curr.walkSpeed);
      if (typeof args.scale === 'number') nextChar.scale = clamp(args.scale, 0.5, 1.8, curr.scale);
      if (ANIMATIONS.includes(args.animation)) nextChar.animation = args.animation;
      if (EXPRESSIONS.includes(args.expression)) nextChar.expression = args.expression;
    }
    writeProject({
      ...project,
      characters: characters.map((c, i) => (i === idx ? nextChar : c)),
      scenes: nextScenes,
    });
    return okResult({ character: nextChar, updatedSceneId: args.sceneId || null });
  }

  if (name === 'delete_character') {
    const characters = Array.isArray(project.characters) ? project.characters : [];
    if (!characters.some((c) => c.id === args.characterId)) {
      throw new Error(`Personnage « ${args.characterId} » introuvable.`);
    }
    const nextChars = characters.filter((c) => c.id !== args.characterId);
    const nextScenes = (project.scenes || []).map((scene) => {
      if (!scene.characterStates || !(args.characterId in scene.characterStates)) return scene;
      const nextStates = { ...scene.characterStates };
      delete nextStates[args.characterId];
      return { ...scene, characterStates: nextStates };
    });
    const nextShots = (project.cameraShots || []).map((shot) => ({
      ...shot,
      ...(shot.targetCharId === args.characterId ? { targetCharId: undefined } : {}),
      ...(shot.secondaryCharId === args.characterId ? { secondaryCharId: undefined } : {}),
    }));
    const nextSubs = (project.subtitles || []).map((sub) => (
      sub.speakerId === args.characterId ? { ...sub, speakerId: undefined } : sub
    ));
    const nextAudio = (project.audioClips || []).map((clip) => (
      clip.speakerId === args.characterId ? { ...clip, speakerId: undefined } : clip
    ));
    const nextVfx = (project.vfxClips || []).map((v) => (
      v.targetCharId === args.characterId ? { ...v, targetCharId: undefined } : v
    ));
    writeProject({
      ...project,
      characters: nextChars,
      scenes: nextScenes,
      cameraShots: nextShots,
      subtitles: nextSubs,
      audioClips: nextAudio,
      vfxClips: nextVfx,
    });
    return okResult({ deletedCharacterId: args.characterId, characterCount: nextChars.length });
  }

  if (name === 'add_action_clip') {
    const { scene, duration: scDur } = findScene(project, args.sceneId);
    const characters = Array.isArray(project.characters) ? project.characters : [];
    const idx = characters.findIndex((c) => c.id === args.characterId);
    if (idx === -1) throw new Error(`Personnage « ${args.characterId} » introuvable.`);
    if (!ANIMATIONS.includes(args.animation)) throw new Error(`Animation « ${args.animation} » invalide.`);
    const ch = characters[idx];
    const all = Array.isArray(ch.actionClips) ? ch.actionClips : [];
    const inScene = all.filter((a) => a.sceneId === scene.id);
    const outside = all.filter((a) => a.sceneId !== scene.id);
    const lastEnd = inScene.length > 0 ? Number(inScene[inScene.length - 1].end) : 0;
    const span = clamp(args.duration, 0.4, 30, 2.2);
    const clip = {
      id: makeId('act'),
      sceneId: scene.id,
      start: lastEnd,
      end: lastEnd + span,
      animation: args.animation,
      expression: EXPRESSIONS.includes(args.expression) ? args.expression : (ch.expression || 'happy'),
      walkSpeed: clamp(args.walkSpeed, 0.2, 3, ch.walkSpeed || 1),
      ...(typeof args.talkOverlay === 'boolean' ? { talkOverlay: args.talkOverlay } : {}),
    };
    const packed = packClipsSequential([...inScene, clip], scDur, 0.4);
    const nextChars = characters.map((c, i) => (i === idx ? { ...c, actionClips: [...outside, ...packed] } : c));
    writeProject({ ...project, characters: nextChars });
    return okResult({ actionClip: packed[packed.length - 1] });
  }

  if (name === 'update_action_clip') {
    const characters = Array.isArray(project.characters) ? project.characters : [];
    const idx = characters.findIndex((c) => c.id === args.characterId);
    if (idx === -1) throw new Error(`Personnage « ${args.characterId} » introuvable.`);
    const ch = characters[idx];
    const all = Array.isArray(ch.actionClips) ? ch.actionClips : [];
    const target = all.find((a) => a.id === args.actionId);
    if (!target) throw new Error(`Action « ${args.actionId} » introuvable.`);
    const { scene, duration: scDur } = findScene(project, target.sceneId);
    const updated = all.map((a) => {
      if (a.id !== args.actionId) return a;
      const span = clamp(args.duration, 0.4, 30, Math.max(0.4, Number(a.end) - Number(a.start)));
      return {
        ...a,
        ...(ANIMATIONS.includes(args.animation) ? { animation: args.animation } : {}),
        ...(EXPRESSIONS.includes(args.expression) ? { expression: args.expression } : {}),
        ...(typeof args.walkSpeed === 'number' ? { walkSpeed: clamp(args.walkSpeed, 0.2, 3, a.walkSpeed || 1) } : {}),
        ...(typeof args.talkOverlay === 'boolean' ? { talkOverlay: args.talkOverlay } : {}),
        end: Number(a.start) + span,
      };
    });
    const inScene = updated.filter((a) => a.sceneId === scene.id);
    const outside = updated.filter((a) => a.sceneId !== scene.id);
    const packed = packClipsSequential(inScene, scDur, 0.4);
    writeProject({
      ...project,
      characters: characters.map((c, i) => (i === idx ? { ...c, actionClips: [...outside, ...packed] } : c)),
    });
    return okResult({ actionClip: packed.find((a) => a.id === args.actionId) });
  }

  if (name === 'delete_action_clip') {
    const characters = Array.isArray(project.characters) ? project.characters : [];
    const idx = characters.findIndex((c) => c.id === args.characterId);
    if (idx === -1) throw new Error(`Personnage « ${args.characterId} » introuvable.`);
    const ch = characters[idx];
    const all = Array.isArray(ch.actionClips) ? ch.actionClips : [];
    const target = all.find((a) => a.id === args.actionId);
    if (!target) throw new Error(`Action « ${args.actionId} » introuvable.`);
    const remaining = all.filter((a) => a.id !== args.actionId);
    const { scene, duration: scDur } = findScene(project, target.sceneId);
    const inScene = remaining.filter((a) => a.sceneId === scene.id);
    const outside = remaining.filter((a) => a.sceneId !== scene.id);
    const packed = packClipsSequential(inScene, scDur, 0.4);
    writeProject({
      ...project,
      characters: characters.map((c, i) => (i === idx ? { ...c, actionClips: [...outside, ...packed] } : c)),
    });
    return okResult({ deletedActionId: args.actionId, remainingInScene: packed.length });
  }

  if (name === 'add_camera_shot') {
    if (!SHOT_TYPES.includes(args.type)) throw new Error('Type de plan caméra invalide.');
    const { scene, duration: scDur } = findScene(project, args.sceneId);
    const allShots = Array.isArray(project.cameraShots) ? project.cameraShots : [];
    const inScene = allShots.filter((s) => s.sceneId === scene.id);
    const outside = allShots.filter((s) => s.sceneId !== scene.id);
    const lastEnd = inScene.length > 0 ? Number(inScene[inScene.length - 1].end) : 0;
    const span = clamp(args.duration, 0.6, 30, 2.4);
    const shot = {
      id: makeId('shot'),
      sceneId: scene.id,
      label: typeof args.label === 'string' && args.label.trim()
        ? args.label.trim().slice(0, 40)
        : `${DEFAULT_SHORT[args.type]} ${inScene.length + 1}`,
      type: args.type,
      start: lastEnd,
      end: lastEnd + span,
      targetMode: args.type === 'two_shot' ? 'duo' : args.type === 'wide' || args.type === 'custom' ? 'fixed' : 'character',
      ...(args.targetCharId ? { targetCharId: args.targetCharId } : {}),
      ...(args.secondaryCharId ? { secondaryCharId: args.secondaryCharId } : {}),
      ...(args.type === 'over_shoulder' ? { shoulderSide: args.shoulderSide === 'left' ? 'left' : 'right' } : {}),
      move: SHOT_MOVES.includes(args.move) ? args.move : 'static',
      moveIntensity: clamp(args.moveIntensity, 0.2, 1.5, 0.65),
      easing: SHOT_EASINGS.includes(args.easing) ? args.easing : 'ease_in_out',
      transitionIn: SHOT_TRANSITIONS.includes(args.transitionIn) ? args.transitionIn : 'cut',
      position: [0.3, 3, 14.5],
      target: [0, 1.85, -4],
      fov: DEFAULT_FOV[args.type],
    };
    const packed = packClipsSequential([...inScene, shot], scDur, 0.6);
    writeProject({ ...project, autoCamera: true, cameraShots: [...outside, ...packed] });
    return okResult({ shot: packed[packed.length - 1] });
  }

  if (name === 'replace_camera_shot' || name === 'update_camera_shot') {
    const shots = Array.isArray(project.cameraShots) ? project.cameraShots : [];
    const curr = shots.find((s) => s.id === args.shotId);
    if (!curr) throw new Error(`Plan caméra « ${args.shotId} » introuvable.`);
    const nextType = SHOT_TYPES.includes(args.type) ? args.type : curr.type;
    const match = String(curr.label || '').match(AUTO_SHOT_LABEL_RE);
    const span = clamp(args.duration, 0.6, 30, Math.max(0.6, Number(curr.end) - Number(curr.start)));
    const updatedShot = {
      ...curr,
      type: nextType,
      label: typeof args.label === 'string' && args.label.trim()
        ? args.label.trim().slice(0, 40)
        : SHOT_TYPES.includes(args.type) && match
          ? `${DEFAULT_SHORT[nextType]} ${match[2]}`
          : curr.label,
      fov: SHOT_TYPES.includes(args.type) ? DEFAULT_FOV[nextType] : curr.fov,
      ...(SHOT_MOVES.includes(args.move) ? { move: args.move } : {}),
      ...(typeof args.moveIntensity === 'number' ? { moveIntensity: clamp(args.moveIntensity, 0.2, 1.5, curr.moveIntensity ?? 0.65) } : {}),
      ...(SHOT_EASINGS.includes(args.easing) ? { easing: args.easing } : {}),
      ...(SHOT_TRANSITIONS.includes(args.transitionIn) ? { transitionIn: args.transitionIn } : {}),
      ...(TARGET_MODES.includes(args.targetMode) ? { targetMode: args.targetMode } : {}),
      ...(args.targetCharId ? { targetCharId: args.targetCharId } : {}),
      ...(args.secondaryCharId ? { secondaryCharId: args.secondaryCharId } : {}),
      ...(args.shoulderSide === 'left' || args.shoulderSide === 'right' ? { shoulderSide: args.shoulderSide } : {}),
      end: Number(curr.start) + span,
    };
    let nextShots = shots.map((s) => (s.id === curr.id ? updatedShot : s));
    if (name === 'update_camera_shot' && typeof args.duration === 'number') {
      const { scene, duration: scDur } = findScene(project, curr.sceneId);
      const inScene = nextShots.filter((s) => s.sceneId === scene.id);
      const outside = nextShots.filter((s) => s.sceneId !== scene.id);
      nextShots = [...outside, ...packClipsSequential(inScene, scDur, 0.6)];
    }
    writeProject({ ...project, cameraShots: nextShots });
    return okResult({ shot: nextShots.find((s) => s.id === curr.id) });
  }

  if (name === 'delete_camera_shot') {
    const shots = Array.isArray(project.cameraShots) ? project.cameraShots : [];
    const target = shots.find((s) => s.id === args.shotId);
    if (!target) throw new Error(`Plan caméra « ${args.shotId} » introuvable.`);
    const remaining = shots.filter((s) => s.id !== args.shotId);
    const { scene, duration: scDur } = findScene(project, target.sceneId);
    const inScene = remaining.filter((s) => s.sceneId === scene.id);
    const outside = remaining.filter((s) => s.sceneId !== scene.id);
    const packed = packClipsSequential(inScene, scDur, 0.6);
    writeProject({ ...project, cameraShots: [...outside, ...packed] });
    return okResult({ deletedShotId: args.shotId, remainingInScene: packed.length });
  }

  if (name === 'add_subtitle') {
    if (typeof args.text !== 'string' || !args.text.trim()) throw new Error('Le champ "text" est requis.');
    const { scene, duration: scDur } = findScene(project, args.sceneId);
    const start = Math.min(Math.max(0, scDur - 0.4), Math.max(0, Number(args.start || 0)));
    const end = Math.min(scDur, start + clamp(args.duration, 0.4, 30, 2.4));
    const sub = {
      id: makeId('sub'),
      sceneId: scene.id,
      text: args.text.trim().slice(0, 240),
      start: Number(start.toFixed(2)),
      end: Number(end.toFixed(2)),
      style: SUBTITLE_STYLES.includes(args.style) ? args.style : 'tiktok-yellow',
      positionY: clamp(args.positionY, 10, 95, 72),
      ...(args.speakerId ? { speakerId: args.speakerId } : {}),
      showBubble: typeof args.showBubble === 'boolean' ? args.showBubble : true,
      karaoke: typeof args.karaoke === 'boolean' ? args.karaoke : true,
    };
    writeProject({ ...project, subtitles: [...(project.subtitles || []), sub] });
    return okResult({ subtitle: sub });
  }

  if (name === 'update_subtitle') {
    const subs = Array.isArray(project.subtitles) ? project.subtitles : [];
    const curr = subs.find((s) => s.id === args.subtitleId);
    if (!curr) throw new Error(`Sous-titre « ${args.subtitleId} » introuvable.`);
    const { duration: scDur } = findScene(project, curr.sceneId);
    const start = typeof args.start === 'number'
      ? Math.min(Math.max(0, scDur - 0.4), Math.max(0, args.start))
      : Number(curr.start);
    const span = clamp(args.duration, 0.4, 30, Math.max(0.4, Number(curr.end) - Number(curr.start)));
    const updated = {
      ...curr,
      ...(typeof args.text === 'string' && args.text.trim() ? { text: args.text.trim().slice(0, 240) } : {}),
      start: Number(start.toFixed(2)),
      end: Number(Math.min(scDur, start + span).toFixed(2)),
      ...(SUBTITLE_STYLES.includes(args.style) ? { style: args.style } : {}),
      ...(typeof args.positionY === 'number' ? { positionY: clamp(args.positionY, 10, 95, curr.positionY ?? 72) } : {}),
      ...(args.speakerId ? { speakerId: args.speakerId } : {}),
      ...(typeof args.showBubble === 'boolean' ? { showBubble: args.showBubble } : {}),
      ...(typeof args.karaoke === 'boolean' ? { karaoke: args.karaoke } : {}),
    };
    writeProject({ ...project, subtitles: subs.map((s) => (s.id === curr.id ? updated : s)) });
    return okResult({ subtitle: updated });
  }

  if (name === 'delete_subtitle') {
    const subs = Array.isArray(project.subtitles) ? project.subtitles : [];
    if (!subs.some((s) => s.id === args.subtitleId)) {
      throw new Error(`Sous-titre « ${args.subtitleId} » introuvable.`);
    }
    const nextSubs = subs.filter((s) => s.id !== args.subtitleId);
    writeProject({ ...project, subtitles: nextSubs });
    return okResult({ deletedSubtitleId: args.subtitleId, subtitleCount: nextSubs.length });
  }

  if (name === 'add_vfx_clip') {
    if (!VFX_TYPES.includes(args.type)) throw new Error('Type VFX invalide.');
    const { scene, duration: scDur } = findScene(project, args.sceneId);
    const start = Math.min(Math.max(0, scDur - 0.4), Math.max(0, Number(args.start || 0)));
    const end = Math.min(scDur, start + clamp(args.duration, 0.4, 20, 2.0));
    const vfx = {
      id: makeId('vfx'),
      sceneId: scene.id,
      type: args.type,
      name: typeof args.name === 'string' && args.name.trim() ? args.name.trim().slice(0, 40) : `Effet ${args.type}`,
      start: Number(start.toFixed(2)),
      end: Number(end.toFixed(2)),
      ...(args.targetCharId ? { targetCharId: args.targetCharId } : {}),
      intensity: clamp(args.intensity, 0.3, 1.5, 1),
    };
    writeProject({ ...project, vfxClips: [...(project.vfxClips || []), vfx] });
    return okResult({ vfx });
  }

  if (name === 'update_vfx_clip') {
    const list = Array.isArray(project.vfxClips) ? project.vfxClips : [];
    const curr = list.find((v) => v.id === args.vfxId);
    if (!curr) throw new Error(`Effet VFX « ${args.vfxId} » introuvable.`);
    const { duration: scDur } = findScene(project, curr.sceneId);
    const start = typeof args.start === 'number'
      ? Math.min(Math.max(0, scDur - 0.4), Math.max(0, args.start))
      : Number(curr.start);
    const span = clamp(args.duration, 0.4, 20, Math.max(0.4, Number(curr.end) - Number(curr.start)));
    const updated = {
      ...curr,
      ...(VFX_TYPES.includes(args.type) ? { type: args.type } : {}),
      ...(typeof args.name === 'string' && args.name.trim() ? { name: args.name.trim().slice(0, 40) } : {}),
      start: Number(start.toFixed(2)),
      end: Number(Math.min(scDur, start + span).toFixed(2)),
      ...(args.targetCharId ? { targetCharId: args.targetCharId } : {}),
      ...(typeof args.intensity === 'number' ? { intensity: clamp(args.intensity, 0.3, 1.5, curr.intensity ?? 1) } : {}),
    };
    writeProject({ ...project, vfxClips: list.map((v) => (v.id === curr.id ? updated : v)) });
    return okResult({ vfx: updated });
  }

  if (name === 'delete_vfx_clip') {
    const list = Array.isArray(project.vfxClips) ? project.vfxClips : [];
    if (!list.some((v) => v.id === args.vfxId)) {
      throw new Error(`Effet VFX « ${args.vfxId} » introuvable.`);
    }
    const nextList = list.filter((v) => v.id !== args.vfxId);
    writeProject({ ...project, vfxClips: nextList });
    return okResult({ deletedVfxId: args.vfxId, vfxCount: nextList.length });
  }

  if (name === 'add_audio_clip') {
    if (!AUDIO_KINDS.includes(args.kind)) throw new Error('Type audio invalide (sfx, music, voiceover).');
    if (args.kind === 'sfx' && args.sfxId && !SFX_IDS.includes(args.sfxId)) {
      throw new Error(`SFX « ${args.sfxId} » invalide.`);
    }
    const scope = AUDIO_SCOPES.includes(args.scope) ? args.scope : (args.kind === 'music' ? 'global' : 'scene');
    const maxDur = scope === 'global'
      ? Math.max(1, Number(project.duration || 6))
      : findScene(project, args.sceneId).duration;
    const sceneId = scope === 'scene' ? findScene(project, args.sceneId).scene.id : undefined;
    const start = Math.min(Math.max(0, maxDur - 0.2), Math.max(0, Number(args.start || 0)));
    const defaultSpan = args.kind === 'sfx' ? 1.2 : Math.min(maxDur, 6);
    const end = Math.min(maxDur, start + clamp(args.duration, 0.2, MAX_VIDEO_DURATION, defaultSpan));
    const sfxId = args.kind === 'sfx' ? (SFX_IDS.includes(args.sfxId) ? args.sfxId : 'pop') : undefined;
    const clip = {
      id: makeId('aud'),
      ...(sceneId ? { sceneId } : {}),
      scope,
      ...(args.speakerId ? { speakerId: args.speakerId } : {}),
      name: typeof args.name === 'string' && args.name.trim()
        ? args.name.trim().slice(0, 60)
        : sfxId
          ? `SFX ${sfxId}`
          : args.kind === 'music'
            ? 'Musique de fond'
            : 'Voix off',
      kind: args.kind,
      start: Number(start.toFixed(2)),
      end: Number(end.toFixed(2)),
      offset: clamp(args.offset, 0, MAX_VIDEO_DURATION, 0),
      volume: clamp(args.volume, 0, 1.5, args.kind === 'music' ? 0.45 : 0.9),
      fadeIn: clamp(args.fadeIn, 0, 5, args.kind === 'music' ? 0.5 : 0),
      fadeOut: clamp(args.fadeOut, 0, 5, args.kind === 'music' ? 0.8 : 0),
      ...(sfxId ? { sfxId } : {}),
      color: isHex(args.color) ? args.color : AUDIO_DEFAULT_COLORS[args.kind],
    };
    writeProject({ ...project, audioEnabled: true, audioClips: [...(project.audioClips || []), clip] });
    return okResult({ audioClip: clip });
  }

  if (name === 'update_audio_clip') {
    const list = Array.isArray(project.audioClips) ? project.audioClips : [];
    const curr = list.find((a) => a.id === args.audioId);
    if (!curr) throw new Error(`Piste audio « ${args.audioId} » introuvable.`);
    const nextKind = AUDIO_KINDS.includes(args.kind) ? args.kind : curr.kind;
    const nextScope = AUDIO_SCOPES.includes(args.scope) ? args.scope : (curr.scope || 'scene');
    const maxDur = nextScope === 'global' || !curr.sceneId
      ? Math.max(1, Number(project.duration || 6))
      : findScene(project, curr.sceneId).duration;
    const start = typeof args.start === 'number'
      ? Math.min(Math.max(0, maxDur - 0.2), Math.max(0, args.start))
      : Number(curr.start);
    const span = clamp(args.duration, 0.2, MAX_VIDEO_DURATION, Math.max(0.2, Number(curr.end) - Number(curr.start)));
    const updated = {
      ...curr,
      kind: nextKind,
      scope: nextScope,
      ...(typeof args.name === 'string' && args.name.trim() ? { name: args.name.trim().slice(0, 60) } : {}),
      ...(SFX_IDS.includes(args.sfxId) ? { sfxId: args.sfxId } : {}),
      ...(args.speakerId ? { speakerId: args.speakerId } : {}),
      start: Number(start.toFixed(2)),
      end: Number(Math.min(maxDur, start + span).toFixed(2)),
      ...(typeof args.offset === 'number' ? { offset: clamp(args.offset, 0, MAX_VIDEO_DURATION, curr.offset ?? 0) } : {}),
      ...(typeof args.volume === 'number' ? { volume: clamp(args.volume, 0, 1.5, curr.volume ?? 0.85) } : {}),
      ...(typeof args.fadeIn === 'number' ? { fadeIn: clamp(args.fadeIn, 0, 5, curr.fadeIn ?? 0) } : {}),
      ...(typeof args.fadeOut === 'number' ? { fadeOut: clamp(args.fadeOut, 0, 5, curr.fadeOut ?? 0) } : {}),
      ...(isHex(args.color) ? { color: args.color } : {}),
    };
    writeProject({ ...project, audioClips: list.map((a) => (a.id === curr.id ? updated : a)) });
    return okResult({ audioClip: updated });
  }

  if (name === 'delete_audio_clip') {
    const list = Array.isArray(project.audioClips) ? project.audioClips : [];
    if (!list.some((a) => a.id === args.audioId)) {
      throw new Error(`Piste audio « ${args.audioId} » introuvable.`);
    }
    const nextList = list.filter((a) => a.id !== args.audioId);
    writeProject({ ...project, audioClips: nextList });
    return okResult({ deletedAudioId: args.audioId, audioCount: nextList.length });
  }

  if (name === 'add_scene_object') {
    if (!OBJECT_TYPES.includes(args.type)) throw new Error('Type d’objet 3D invalide.');
    const { scene } = findScene(project, args.sceneId);
    const obj = {
      id: makeId('obj'),
      sceneId: scene.id,
      type: args.type,
      name: typeof args.name === 'string' && args.name.trim() ? args.name.trim().slice(0, 40) : args.type,
      x: clamp(args.x, -30, 30, 0),
      y: clamp(args.y, -5, 15, 0),
      z: clamp(args.z, -30, 30, -2),
      rotationY: clamp(args.rotationY, -Math.PI * 2, Math.PI * 2, 0),
      scale: clamp(args.scale, 0.2, 4, 1),
      color: isHex(args.color) ? args.color : '#ef4444',
    };
    writeProject({ ...project, sceneObjects: [...(project.sceneObjects || []), obj] });
    return okResult({ object: obj });
  }

  if (name === 'update_scene_object') {
    const list = Array.isArray(project.sceneObjects) ? project.sceneObjects : [];
    const curr = list.find((o) => o.id === args.objectId);
    if (!curr) throw new Error(`Objet 3D « ${args.objectId} » introuvable.`);
    const updated = {
      ...curr,
      ...(OBJECT_TYPES.includes(args.type) ? { type: args.type } : {}),
      ...(typeof args.name === 'string' && args.name.trim() ? { name: args.name.trim().slice(0, 40) } : {}),
      ...(typeof args.x === 'number' ? { x: clamp(args.x, -30, 30, curr.x) } : {}),
      ...(typeof args.y === 'number' ? { y: clamp(args.y, -5, 15, curr.y) } : {}),
      ...(typeof args.z === 'number' ? { z: clamp(args.z, -30, 30, curr.z) } : {}),
      ...(typeof args.rotationY === 'number' ? { rotationY: clamp(args.rotationY, -Math.PI * 2, Math.PI * 2, curr.rotationY) } : {}),
      ...(typeof args.scale === 'number' ? { scale: clamp(args.scale, 0.2, 4, curr.scale) } : {}),
      ...(isHex(args.color) ? { color: args.color } : {}),
    };
    writeProject({ ...project, sceneObjects: list.map((o) => (o.id === curr.id ? updated : o)) });
    return okResult({ object: updated });
  }

  if (name === 'delete_scene_object') {
    const list = Array.isArray(project.sceneObjects) ? project.sceneObjects : [];
    if (!list.some((o) => o.id === args.objectId)) {
      throw new Error(`Objet 3D « ${args.objectId} » introuvable.`);
    }
    const nextList = list.filter((o) => o.id !== args.objectId);
    writeProject({ ...project, sceneObjects: nextList });
    return okResult({ deletedObjectId: args.objectId, objectCount: nextList.length });
  }

  throw new Error(`Outil MCP inconnu : « ${name} ».`);
}

function okResult(payload) {
  return {
    isError: false,
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload,
  };
}

function sendJson(obj) {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
}

function handleMessage(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    sendJson({ jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Requête JSON-RPC invalide.' } });
    return;
  }
  if (msg.id === undefined || msg.method.startsWith('notifications/')) {
    return;
  }
  const id = msg.id;
  try {
    switch (msg.method) {
      case 'initialize': {
        const reqVer = msg.params?.protocolVersion;
        const negotiated = PROTOCOL_VERSIONS.includes(reqVer) ? reqVer : LATEST_VERSION;
        sendJson({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: negotiated,
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: 'moonbloc-vscode-mcp', version: '0.2.0' },
          },
        });
        return;
      }
      case 'ping':
        sendJson({ jsonrpc: '2.0', id, result: {} });
        return;
      case 'tools/list':
        sendJson({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
        return;
      case 'tools/call': {
        const name = String(msg.params?.name || '');
        if (!TOOLS.some((t) => t.name === name)) {
          sendJson({ jsonrpc: '2.0', id, error: { code: -32602, message: `Outil inconnu : ${name}` } });
          return;
        }
        try {
          sendJson({ jsonrpc: '2.0', id, result: executeTool(name, msg.params?.arguments || {}) });
        } catch (err) {
          sendJson({
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: err instanceof Error ? err.message : 'Erreur d’outil MCP.' }],
            },
          });
        }
        return;
      }
      default:
        sendJson({ jsonrpc: '2.0', id, error: { code: -32601, message: `Méthode non supportée : ${msg.method}` } });
    }
  } catch (err) {
    sendJson({
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: err instanceof Error ? err.message : 'Erreur interne.' },
    });
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    handleMessage(JSON.parse(trimmed));
  } catch {
    sendJson({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON invalide.' } });
  }
});
