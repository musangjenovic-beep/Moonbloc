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

function makeId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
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
    description: 'Modifier le titre, format (9:16/16:9/1:1), filtre ou options globales.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        format: { type: 'string', enum: FORMATS },
        filterPreset: { type: 'string', enum: FILTERS },
        subtitlesEnabled: { type: 'boolean' },
        bubblesEnabled: { type: 'boolean' },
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
      },
      additionalProperties: false,
    },
  },
  {
    name: 'update_scene',
    description: 'Modifier une scène existante (décor, lumière, météo, transition, durée).',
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
      },
      required: ['sceneId'],
      additionalProperties: false,
    },
  },
  {
    name: 'add_character',
    description: 'Ajouter un personnage réutilisable dans tout le projet.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        x: { type: 'number' },
        z: { type: 'number' },
        shirtColor: { type: 'string' },
        pantsColor: { type: 'string' },
        animation: { type: 'string' },
        expression: { type: 'string' },
      },
      required: ['name'],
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
        animation: { type: 'string' },
        expression: { type: 'string' },
        duration: { type: 'number', minimum: 0.4, maximum: 30 },
      },
      required: ['characterId', 'animation'],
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
    description: 'Remplacer un plan caméra existant sans changer sa place sur la timeline.',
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
      },
      required: ['text'],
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
        start: { type: 'number', minimum: 0 },
        duration: { type: 'number', minimum: 0.4, maximum: 20 },
        intensity: { type: 'number', minimum: 0.3, maximum: 1.5 },
      },
      required: ['type'],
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
  if (name === 'get_preview_image') {
    const previewPath = getPreviewPath();
    if (!fs.existsSync(previewPath)) {
      return {
        isError: false,
        content: [
          {
            type: 'text',
            text: 'Aucune capture PNG disponible pour le moment. Demandez à l’utilisateur de cliquer sur « Capturer pour l’IA » dans l’aperçu Moonbloc VS Code.',
          },
        ],
      };
    }
    const base64 = fs.readFileSync(previewPath).toString('base64');
    return {
      isError: false,
      content: [
        { type: 'text', text: `Dernière capture visuelle Moonbloc (${path.basename(previewPath)}).` },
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
    if (typeof args.subtitlesEnabled === 'boolean') next.subtitlesEnabled = args.subtitlesEnabled;
    if (typeof args.bubblesEnabled === 'boolean') next.bubblesEnabled = args.bubblesEnabled;
    const saved = writeProject(next);
    return okResult({ title: saved.title, format: saved.format, filterPreset: saved.filterPreset });
  }

  if (name === 'add_scene') {
    const scenes = Array.isArray(project.scenes) ? project.scenes : [];
    const lastEnd = scenes.length > 0 ? Number(scenes[scenes.length - 1].end) : 0;
    const span = typeof args.duration === 'number' && Number.isFinite(args.duration)
      ? Math.max(1, Math.min(30, args.duration))
      : 5;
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
      transitionDuration: 0.5,
      busEnabled: false,
      motoEnabled: false,
      carEnabled: false,
      crowdEnabled: false,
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
      const span = typeof args.duration === 'number' && Number.isFinite(args.duration)
        ? Math.max(1, Math.min(30, args.duration))
        : Math.max(1, Number(s.end) - start);
      return {
        ...s,
        ...(typeof args.name === 'string' && args.name.trim() ? { name: args.name.trim().slice(0, 60) } : {}),
        ...(SCENE_PRESETS.includes(args.scenePreset) ? { scenePreset: args.scenePreset } : {}),
        ...(LIGHTING_MOODS.includes(args.lighting) ? { lighting: args.lighting } : {}),
        ...(WEATHER_MODES.includes(args.weather) ? { weather: args.weather } : {}),
        ...(TRANSITIONS.includes(args.transition) ? { transition: args.transition } : {}),
        end: start + span,
      };
    });
    const packed = packScenesTight(updated);
    const saved = writeProject({ ...project, scenes: packed.scenes, duration: packed.duration });
    return okResult({ scene: packed.scenes[idx], duration: saved.duration });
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
      x: typeof args.x === 'number' && Number.isFinite(args.x) ? args.x : characters.length === 0 ? -1.4 : 1.4,
      z: typeof args.z === 'number' && Number.isFinite(args.z) ? args.z : 0,
      rotationY: 0,
      walkSpeed: 1,
      scale: 1,
      skinColor: '#8D5524',
      hairColor: '#1F1B18',
      hairStyle: 'fade_top',
      hat: 'none',
      glasses: 'none',
      prop: 'none',
      shirtColor: isHex(args.shirtColor) ? args.shirtColor : '#3B82F6',
      shirtAccentColor: '#FACC15',
      shirtPattern: 'solid',
      pantsColor: isHex(args.pantsColor) ? args.pantsColor : '#1E293B',
      shoeColor: '#F8FAFC',
      animation: typeof args.animation === 'string' && args.animation ? args.animation : 'idle',
      expression: typeof args.expression === 'string' && args.expression ? args.expression : 'happy',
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

  if (name === 'add_action_clip') {
    const { scene, duration: scDur } = findScene(project, args.sceneId);
    const characters = Array.isArray(project.characters) ? project.characters : [];
    const idx = characters.findIndex((c) => c.id === args.characterId);
    if (idx === -1) throw new Error(`Personnage « ${args.characterId} » introuvable.`);
    const ch = characters[idx];
    const all = Array.isArray(ch.actionClips) ? ch.actionClips : [];
    const inScene = all.filter((a) => a.sceneId === scene.id);
    const outside = all.filter((a) => a.sceneId !== scene.id);
    const lastEnd = inScene.length > 0 ? Number(inScene[inScene.length - 1].end) : 0;
    const span = typeof args.duration === 'number' && Number.isFinite(args.duration)
      ? Math.max(0.4, Math.min(30, args.duration))
      : 2.2;
    const clip = {
      id: makeId('act'),
      sceneId: scene.id,
      start: lastEnd,
      end: lastEnd + span,
      animation: String(args.animation || 'idle'),
      expression: String(args.expression || ch.expression || 'happy'),
      walkSpeed: ch.walkSpeed || 1,
    };
    const packed = packClipsSequential([...inScene, clip], scDur, 0.4);
    const nextChars = characters.map((c, i) => (i === idx ? { ...c, actionClips: [...outside, ...packed] } : c));
    writeProject({ ...project, characters: nextChars });
    return okResult({ actionClip: packed[packed.length - 1] });
  }

  if (name === 'add_camera_shot') {
    if (!SHOT_TYPES.includes(args.type)) throw new Error('Type de plan caméra invalide.');
    const { scene, duration: scDur } = findScene(project, args.sceneId);
    const allShots = Array.isArray(project.cameraShots) ? project.cameraShots : [];
    const inScene = allShots.filter((s) => s.sceneId === scene.id);
    const outside = allShots.filter((s) => s.sceneId !== scene.id);
    const lastEnd = inScene.length > 0 ? Number(inScene[inScene.length - 1].end) : 0;
    const span = typeof args.duration === 'number' && Number.isFinite(args.duration)
      ? Math.max(0.6, Math.min(30, args.duration))
      : 2.4;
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
      moveIntensity: 0.65,
      easing: 'ease_in_out',
      transitionIn: 'cut',
      position: [0.3, 3, 14.5],
      target: [0, 1.85, -4],
      fov: DEFAULT_FOV[args.type],
    };
    const packed = packClipsSequential([...inScene, shot], scDur, 0.6);
    writeProject({ ...project, autoCamera: true, cameraShots: [...outside, ...packed] });
    return okResult({ shot: packed[packed.length - 1] });
  }

  if (name === 'replace_camera_shot') {
    const shots = Array.isArray(project.cameraShots) ? project.cameraShots : [];
    const idx = shots.findIndex((s) => s.id === args.shotId);
    if (idx === -1) throw new Error(`Plan caméra « ${args.shotId} » introuvable.`);
    const curr = shots[idx];
    const nextType = SHOT_TYPES.includes(args.type) ? args.type : curr.type;
    const match = String(curr.label || '').match(AUTO_SHOT_LABEL_RE);
    const updated = {
      ...curr,
      type: nextType,
      label: typeof args.label === 'string' && args.label.trim()
        ? args.label.trim().slice(0, 40)
        : SHOT_TYPES.includes(args.type) && match
          ? `${DEFAULT_SHORT[nextType]} ${match[2]}`
          : curr.label,
      fov: SHOT_TYPES.includes(args.type) ? DEFAULT_FOV[nextType] : curr.fov,
      ...(SHOT_MOVES.includes(args.move) ? { move: args.move } : {}),
      ...(args.targetCharId ? { targetCharId: args.targetCharId } : {}),
      ...(args.secondaryCharId ? { secondaryCharId: args.secondaryCharId } : {}),
      ...(args.shoulderSide === 'left' || args.shoulderSide === 'right' ? { shoulderSide: args.shoulderSide } : {}),
    };
    writeProject({ ...project, cameraShots: shots.map((s, i) => (i === idx ? updated : s)) });
    return okResult({ shot: updated });
  }

  if (name === 'add_subtitle') {
    if (typeof args.text !== 'string' || !args.text.trim()) throw new Error('Le champ "text" est requis.');
    const { scene, duration: scDur } = findScene(project, args.sceneId);
    const start = Math.min(Math.max(0, scDur - 0.4), Number(args.start || 0));
    const end = Math.min(scDur, start + Math.max(0.4, Number(args.duration || 2.4)));
    const sub = {
      id: makeId('sub'),
      sceneId: scene.id,
      text: args.text.trim().slice(0, 240),
      start: Number(start.toFixed(2)),
      end: Number(end.toFixed(2)),
      style: SUBTITLE_STYLES.includes(args.style) ? args.style : 'tiktok-yellow',
      positionY: 72,
      ...(args.speakerId ? { speakerId: args.speakerId } : {}),
      showBubble: typeof args.showBubble === 'boolean' ? args.showBubble : true,
      karaoke: true,
    };
    writeProject({ ...project, subtitles: [...(project.subtitles || []), sub] });
    return okResult({ subtitle: sub });
  }

  if (name === 'add_vfx_clip') {
    if (!VFX_TYPES.includes(args.type)) throw new Error('Type VFX invalide.');
    const { scene, duration: scDur } = findScene(project, args.sceneId);
    const start = Math.min(Math.max(0, scDur - 0.4), Number(args.start || 0));
    const end = Math.min(scDur, start + Math.max(0.4, Number(args.duration || 2.0)));
    const vfx = {
      id: makeId('vfx'),
      sceneId: scene.id,
      type: args.type,
      name: `Effet ${args.type}`,
      start: Number(start.toFixed(2)),
      end: Number(end.toFixed(2)),
      intensity: typeof args.intensity === 'number' && Number.isFinite(args.intensity)
        ? Math.max(0.3, Math.min(1.5, args.intensity))
        : 1,
    };
    writeProject({ ...project, vfxClips: [...(project.vfxClips || []), vfx] });
    return okResult({ vfx });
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
            serverInfo: { name: 'moonbloc-vscode-mcp', version: '0.1.0' },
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
