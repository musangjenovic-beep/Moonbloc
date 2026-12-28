import type { SupabaseClient, User } from '@supabase/supabase-js';
import { z } from 'zod';

export const MCP_PROTOCOL_VERSIONS = ['2025-03-26', '2024-11-05'] as const;
export const MCP_LATEST_PROTOCOL_VERSION = '2025-03-26';
export const MCP_SERVER_INFO = {
  name: 'moonbloc-studio-mcp',
  version: '1.0.0',
} as const;

export const SCENE_PRESET_IDS = [
  'avenue',
  'marche',
  'lagune',
  'classe',
  'salon',
  'concert',
  'foot',
  'boulangerie',
  'mairie',
  'palais',
  'rue_marchande',
  'fete_nuit',
  'snack',
] as const;

export const LIGHTING_MOODS = ['sun', 'golden', 'sunset', 'night'] as const;
export const WEATHER_MODES = ['clear', 'rain', 'wind'] as const;
export const TRANSITION_TYPES = [
  'none',
  'fade',
  'white_fade',
  'zoom',
  'flash',
  'slide',
  'slide_up',
  'wipe',
] as const;
export const ASPECT_FORMATS = ['9:16', '16:9', '1:1'] as const;
export const VIDEO_FILTER_PRESETS = [
  'none',
  'cinema',
  'warm',
  'cool',
  'retro',
  'bw',
  'vivid',
] as const;
export const ANIMATION_TYPES = [
  'walk',
  'walk_proud',
  'talk_walk',
  'sneak',
  'run',
  'run_panic',
  'dance',
  'dance_afro',
  'dance_robot',
  'dance_hiphop',
  'dance_party',
  'surprised',
  'shocked_head',
  'scared_shake',
  'amazed',
  'wave',
  'jump',
  'jump_spin',
  'clap',
  'point',
  'victory',
  'talk',
  'talk_loud',
  'sit',
  'ride_moto',
  'enter_bus',
  'greet_duo',
  'handshake',
  'high_five',
  'argue_duo',
  'laugh_duo',
  'laugh',
  'cry',
  'think',
  'angry_arms',
  'tired',
  'idle',
] as const;
export const EXPRESSION_TYPES = [
  'curious',
  'happy',
  'laugh',
  'excited',
  'love',
  'cool',
  'talk',
  'thinking',
  'shocked',
  'scared',
  'angry',
  'sad',
  'cry',
  'sleepy',
  'dizzy',
] as const;
export const HAIR_STYLES = [
  'fade_top',
  'braids',
  'twists',
  'flattop',
  'afro',
  'dreads',
] as const;
export const HAT_TYPES = [
  'none',
  'cap',
  'bucket',
  'crown',
  'royal_crown',
  'tiara',
  'veil',
  'chef_hat',
  'bowler',
  'beret',
  'fedora',
  'headband',
] as const;
export const GLASSES_TYPES = [
  'none',
  'sunglasses',
  'round',
  'aviator',
  'cat_eye',
  'square',
  'pixel',
  'heart',
  'visor',
] as const;
export const PROP_TYPES = [
  'none',
  'phone',
  'mic',
  'bag',
  'bouquet',
  'scepter',
  'briefcase',
  'umbrella',
  'flower',
] as const;
export const CAMERA_SHOT_TYPES = [
  'wide',
  'medium',
  'american',
  'closeup',
  'extreme_closeup',
  'over_shoulder',
  'two_shot',
  'high_angle',
  'low_angle',
  'custom',
] as const;
export const CAMERA_MOVE_TYPES = [
  'static',
  'push_in',
  'pull_out',
  'pan_left',
  'pan_right',
  'orbit',
  'zoom_in',
  'handheld',
] as const;
export const CAMERA_SHOT_TRANSITIONS = ['cut', 'smooth', 'fade'] as const;
export const SUBTITLE_STYLES = ['tiktok-yellow', 'white-pop', 'cyan-glow', 'banner'] as const;
export const VFX_TYPES = ['confetti', 'hearts', 'stars', 'lightning', 'smoke'] as const;

const safeIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/, 'Identifiant invalide (caractères autorisés : A-Z, a-z, 0-9, _, -).');
const hexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Couleur hexadécimale invalide (format #RRGGBB).');
const vec3Schema = z.tuple([
  z.number().finite().min(-200).max(200),
  z.number().finite().min(-50).max(200),
  z.number().finite().min(-200).max(200),
]);

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcErrorObject {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: JsonRpcErrorObject;
}

export interface McpAuthContext {
  user: User;
  client: SupabaseClient;
}

interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  argsSchema: z.ZodTypeAny;
  execute: (args: Record<string, unknown>, auth: McpAuthContext) => Promise<unknown>;
}

interface TimedClip {
  start: number;
  end: number;
  [key: string]: unknown;
}

type StudioRecord = Record<string, unknown>;

const MAX_VIDEO_DURATION = 65;

function packScenesTight(scenes: TimedClip[]): { scenes: TimedClip[]; duration: number } {
  if (scenes.length === 0) return { scenes: [], duration: 4 };
  let cursor = 0;
  const packed = scenes.map((scene) => {
    const rawSpan = Number(scene.end) - Number(scene.start);
    const span = Math.max(1.0, Number.isFinite(rawSpan) && rawSpan > 0 ? rawSpan : 4.0);
    const start = Number(cursor.toFixed(2));
    const end = Number(Math.min(MAX_VIDEO_DURATION, cursor + span).toFixed(2));
    const finalEnd = Math.max(start + 0.5, end);
    cursor = finalEnd;
    return {
      ...scene,
      start,
      end: Number(finalEnd.toFixed(2)),
    };
  });
  return {
    scenes: packed,
    duration: Number(Math.max(4, Math.min(MAX_VIDEO_DURATION, cursor)).toFixed(2)),
  };
}

function packClipsSequential(
  clips: TimedClip[],
  maxDuration: number,
  minSpan = 0.4,
  preserveOrder = true
): TimedClip[] {
  if (clips.length === 0) return [];
  const ordered = preserveOrder
    ? [...clips]
    : [...clips].sort((a, b) => Number(a.start) - Number(b.start));
  const dur = Math.max(minSpan, maxDuration);
  const effectiveMin = Math.min(minSpan, dur / Math.max(1, ordered.length));
  let cursor = 0;
  return ordered.map((clip, idx) => {
    const start = Number(cursor.toFixed(2));
    const rawSpan = Math.max(effectiveMin, Number(clip.end) - Number(clip.start));
    const minTail = effectiveMin * (ordered.length - 1 - idx);
    const maxEnd = Math.max(start + effectiveMin, dur - minTail);
    const end = Number(Math.min(maxEnd, start + rawSpan).toFixed(2));
    cursor = end;
    return { ...clip, start, end };
  });
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

function asArray<T = StudioRecord>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function summarizeProject(project: StudioRecord) {
  const scenes = asArray<StudioRecord>(project.scenes);
  const characters = asArray<StudioRecord>(project.characters);
  const shots = asArray<StudioRecord>(project.cameraShots);
  const subtitles = asArray<StudioRecord>(project.subtitles);
  const vfxClips = asArray<StudioRecord>(project.vfxClips);
  return {
    id: String(project.id ?? ''),
    title: String(project.title ?? 'Sans titre'),
    format: String(project.format ?? '9:16'),
    duration: Number(project.duration ?? 0),
    updatedAt: Number(project.updatedAt ?? 0),
    sceneCount: scenes.length,
    characterCount: characters.length,
    shotCount: shots.length,
    subtitleCount: subtitles.length,
    vfxCount: vfxClips.length,
    scenes: scenes.map((s) => ({
      id: s.id,
      name: s.name,
      start: s.start,
      end: s.end,
      scenePreset: s.scenePreset,
      lighting: s.lighting,
      weather: s.weather,
      transition: s.transition,
    })),
    characters: characters.map((c) => ({
      id: c.id,
      name: c.name,
      animation: c.animation,
      expression: c.expression,
      x: c.x,
      z: c.z,
    })),
  };
}

function createDefaultProjectPayload(id: string, title: string, format: string, preset: string): StudioRecord {
  const now = Date.now();
  const sceneId = `scene-${now}`;
  return {
    timelineVersion: 2,
    id,
    title,
    createdAt: now,
    updatedAt: now,
    duration: 6,
    format,
    scenePreset: preset,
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
        id: sceneId,
        name: 'Scène 1',
        start: 0,
        end: 6,
        scenePreset: preset,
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

function findSceneAndDuration(project: StudioRecord, sceneId?: string): { scene: StudioRecord; duration: number } {
  const scenes = asArray<StudioRecord>(project.scenes);
  if (scenes.length === 0) {
    throw new Error('Le projet ne contient aucune scène.');
  }
  const scene = sceneId ? scenes.find((s) => s.id === sceneId) : scenes[0];
  if (!scene) {
    throw new Error(`Scène « ${sceneId} » introuvable.`);
  }
  const duration = Math.max(1, Number(scene.end ?? 6) - Number(scene.start ?? 0));
  return { scene, duration };
}

async function fetchOwnedProject(auth: McpAuthContext, projectId: string): Promise<StudioRecord> {
  const { data, error } = await auth.client
    .from('studio_projects')
    .select('project_id,payload,updated_at,deleted_at')
    .eq('owner_id', auth.user.id)
    .eq('project_id', projectId)
    .maybeSingle();

  if (error) {
    throw new Error('Lecture Supabase impossible.');
  }
  if (!data || data.deleted_at) {
    throw new Error(`Projet « ${projectId} » introuvable.`);
  }
  if (!data.payload || typeof data.payload !== 'object' || Array.isArray(data.payload)) {
    throw new Error(`Données du projet « ${projectId} » invalides.`);
  }
  return data.payload as StudioRecord;
}

async function saveOwnedProject(auth: McpAuthContext, project: StudioRecord): Promise<StudioRecord> {
  const projectId = String(project.id ?? '');
  if (!safeIdSchema.safeParse(projectId).success) {
    throw new Error('Identifiant de projet invalide.');
  }
  const updatedAt = Date.now();
  const payload = { ...project, updatedAt };
  const { error } = await auth.client
    .from('studio_projects')
    .upsert(
      {
        owner_id: auth.user.id,
        project_id: projectId,
        payload,
        updated_at: new Date(updatedAt).toISOString(),
        deleted_at: null,
      },
      { onConflict: 'owner_id,project_id' }
    );

  if (error) {
    throw new Error('Sauvegarde Supabase impossible.');
  }
  return payload;
}

const DEFAULT_SHOT_FOV: Record<(typeof CAMERA_SHOT_TYPES)[number], number> = {
  wide: 48,
  medium: 40,
  american: 38,
  closeup: 30,
  extreme_closeup: 33,
  over_shoulder: 36,
  two_shot: 42,
  high_angle: 46,
  low_angle: 42,
  custom: 42,
};

const DEFAULT_SHOT_SHORT: Record<(typeof CAMERA_SHOT_TYPES)[number], string> = {
  wide: 'Large',
  medium: 'Moyen',
  american: 'Amér.',
  closeup: 'Gros',
  extreme_closeup: 'TGP',
  over_shoulder: 'Épaule',
  two_shot: '2P',
  high_angle: 'Plongée',
  low_angle: 'C-Plon.',
  custom: 'Libre',
};

const AUTO_SHOT_LABEL_RE =
  /^(Large|Moyen|Amér\.|Gros|TGP|Épaule|2P|Plongée|C-Plon\.|Libre)\s+(\d+)$/;

const MCP_TOOLS: ToolDefinition[] = [
  {
    name: 'list_projects',
    description: 'Lister les projets Moonbloc de l’utilisateur authentifié.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    argsSchema: z.object({}).strict(),
    async execute(_args, auth) {
      const { data, error } = await auth.client
        .from('studio_projects')
        .select('project_id,payload,updated_at,deleted_at')
        .eq('owner_id', auth.user.id)
        .is('deleted_at', null)
        .order('updated_at', { ascending: false });
      if (error) throw new Error('Lecture Supabase impossible.');
      const projects = (data ?? []).map((row) =>
        row.payload && typeof row.payload === 'object'
          ? summarizeProject(row.payload as StudioRecord)
          : { id: row.project_id, title: row.project_id, updatedAt: Date.parse(row.updated_at) || 0 }
      );
      return { projects };
    },
  },
  {
    name: 'get_project',
    description: 'Récupérer un projet Moonbloc (résumé structuré ou JSON complet).',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string' },
        summaryOnly: { type: 'boolean', description: 'true pour un résumé compact' },
      },
      required: ['projectId'],
      additionalProperties: false,
    },
    argsSchema: z.object({
      projectId: safeIdSchema,
      summaryOnly: z.boolean().optional(),
    }).strict(),
    async execute(args, auth) {
      const project = await fetchOwnedProject(auth, args.projectId as string);
      return args.summaryOnly ? { summary: summarizeProject(project) } : { project };
    },
  },
  {
    name: 'create_project',
    description: 'Créer un nouveau projet vidéo Moonbloc prêt à être mis en scène.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', minLength: 1, maxLength: 80 },
        format: { type: 'string', enum: [...ASPECT_FORMATS] },
        scenePreset: { type: 'string', enum: [...SCENE_PRESET_IDS] },
        projectId: { type: 'string' },
      },
      required: ['title'],
      additionalProperties: false,
    },
    argsSchema: z.object({
      title: z.string().trim().min(1).max(80),
      format: z.enum(ASPECT_FORMATS).optional(),
      scenePreset: z.enum(SCENE_PRESET_IDS).optional(),
      projectId: safeIdSchema.optional(),
    }).strict(),
    async execute(args, auth) {
      const id = (args.projectId as string | undefined) ?? makeId('proj');
      const project = createDefaultProjectPayload(
        id,
        args.title as string,
        (args.format as string | undefined) ?? '9:16',
        (args.scenePreset as string | undefined) ?? 'avenue'
      );
      const saved = await saveOwnedProject(auth, project);
      return { project: summarizeProject(saved) };
    },
  },
  {
    name: 'delete_project',
    description: 'Supprimer (marquer supprimé) un projet Moonbloc appartenant à l’utilisateur.',
    inputSchema: {
      type: 'object',
      properties: { projectId: { type: 'string' } },
      required: ['projectId'],
      additionalProperties: false,
    },
    argsSchema: z.object({ projectId: safeIdSchema }).strict(),
    async execute(args, auth) {
      const deletedAt = new Date().toISOString();
      const { data, error } = await auth.client
        .from('studio_projects')
        .update({ deleted_at: deletedAt, updated_at: deletedAt })
        .eq('owner_id', auth.user.id)
        .eq('project_id', args.projectId as string)
        .select('project_id,deleted_at')
        .maybeSingle();
      if (error) throw new Error('Suppression Supabase impossible.');
      if (!data) throw new Error(`Projet « ${args.projectId} » introuvable.`);
      return { projectId: data.project_id, deletedAt: data.deleted_at };
    },
  },
  {
    name: 'update_project_settings',
    description: 'Mettre à jour les paramètres globaux d’un projet (titre, format, filtre, audio, sous-titres).',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string' },
        title: { type: 'string' },
        format: { type: 'string', enum: [...ASPECT_FORMATS] },
        filterPreset: { type: 'string', enum: [...VIDEO_FILTER_PRESETS] },
        subtitlesEnabled: { type: 'boolean' },
        bubblesEnabled: { type: 'boolean' },
        lipSyncEnabled: { type: 'boolean' },
        autoCamera: { type: 'boolean' },
      },
      required: ['projectId'],
      additionalProperties: false,
    },
    argsSchema: z.object({
      projectId: safeIdSchema,
      title: z.string().trim().min(1).max(80).optional(),
      format: z.enum(ASPECT_FORMATS).optional(),
      filterPreset: z.enum(VIDEO_FILTER_PRESETS).optional(),
      subtitlesEnabled: z.boolean().optional(),
      bubblesEnabled: z.boolean().optional(),
      lipSyncEnabled: z.boolean().optional(),
      autoCamera: z.boolean().optional(),
    }).strict(),
    async execute(args, auth) {
      const project = await fetchOwnedProject(auth, args.projectId as string);
      const next: StudioRecord = { ...project };
      if (args.title !== undefined) next.title = args.title;
      if (args.format !== undefined) next.format = args.format;
      if (args.filterPreset !== undefined) next.filterPreset = args.filterPreset;
      if (args.subtitlesEnabled !== undefined) next.subtitlesEnabled = args.subtitlesEnabled;
      if (args.bubblesEnabled !== undefined) next.bubblesEnabled = args.bubblesEnabled;
      if (args.lipSyncEnabled !== undefined) next.lipSyncEnabled = args.lipSyncEnabled;
      if (args.autoCamera !== undefined) next.autoCamera = args.autoCamera;
      const saved = await saveOwnedProject(auth, next);
      return { summary: summarizeProject(saved) };
    },
  },
  {
    name: 'add_scene',
    description: 'Ajouter une nouvelle scène collée bout à bout sans espace vide.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string' },
        name: { type: 'string' },
        scenePreset: { type: 'string', enum: [...SCENE_PRESET_IDS] },
        duration: { type: 'number', minimum: 1, maximum: 30 },
        lighting: { type: 'string', enum: [...LIGHTING_MOODS] },
        weather: { type: 'string', enum: [...WEATHER_MODES] },
        transition: { type: 'string', enum: [...TRANSITION_TYPES] },
        transitionDuration: { type: 'number', minimum: 0.2, maximum: 1.5 },
      },
      required: ['projectId'],
      additionalProperties: false,
    },
    argsSchema: z.object({
      projectId: safeIdSchema,
      name: z.string().trim().min(1).max(60).optional(),
      scenePreset: z.enum(SCENE_PRESET_IDS).optional(),
      duration: z.number().finite().min(1).max(30).optional(),
      lighting: z.enum(LIGHTING_MOODS).optional(),
      weather: z.enum(WEATHER_MODES).optional(),
      transition: z.enum(TRANSITION_TYPES).optional(),
      transitionDuration: z.number().finite().min(0.2).max(1.5).optional(),
    }).strict(),
    async execute(args, auth) {
      const project = await fetchOwnedProject(auth, args.projectId as string);
      const existingScenes = asArray<TimedClip>(project.scenes);
      const span = Number(args.duration ?? 5);
      const lastEnd = existingScenes.length > 0 ? Number(existingScenes[existingScenes.length - 1].end) : 0;
      const characters = asArray<StudioRecord>(project.characters);
      const characterStates: Record<string, unknown> = {};
      for (const ch of characters) {
        characterStates[String(ch.id)] = {
          x: Number(ch.x ?? 0),
          z: Number(ch.z ?? 0),
          rotationY: Number(ch.rotationY ?? 0),
          walkSpeed: Number(ch.walkSpeed ?? 1),
          scale: Number(ch.scale ?? 1),
          animation: String(ch.animation ?? 'idle'),
          expression: String(ch.expression ?? 'happy'),
          visible: true,
        };
      }
      const newScene: TimedClip = {
        id: makeId('scene'),
        name: (args.name as string | undefined) ?? `Scène ${existingScenes.length + 1}`,
        start: lastEnd,
        end: lastEnd + span,
        scenePreset: (args.scenePreset as string | undefined) ?? 'avenue',
        lighting: (args.lighting as string | undefined) ?? 'sun',
        weather: (args.weather as string | undefined) ?? 'clear',
        transition: (args.transition as string | undefined) ?? 'fade',
        transitionDuration: Number(args.transitionDuration ?? 0.5),
        busEnabled: false,
        motoEnabled: false,
        carEnabled: false,
        crowdEnabled: false,
        characterStates,
      };
      const packed = packScenesTight([...existingScenes, newScene]);
      const saved = await saveOwnedProject(auth, {
        ...project,
        scenes: packed.scenes,
        duration: packed.duration,
      });
      return {
        scene: packed.scenes[packed.scenes.length - 1],
        duration: saved.duration,
      };
    },
  },
  {
    name: 'update_scene',
    description: 'Modifier une scène existante (décor, lumière, météo, transition ou durée).',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string' },
        sceneId: { type: 'string' },
        name: { type: 'string' },
        scenePreset: { type: 'string', enum: [...SCENE_PRESET_IDS] },
        duration: { type: 'number', minimum: 1, maximum: 30 },
        lighting: { type: 'string', enum: [...LIGHTING_MOODS] },
        weather: { type: 'string', enum: [...WEATHER_MODES] },
        transition: { type: 'string', enum: [...TRANSITION_TYPES] },
        transitionDuration: { type: 'number', minimum: 0.2, maximum: 1.5 },
        crowdEnabled: { type: 'boolean' },
      },
      required: ['projectId', 'sceneId'],
      additionalProperties: false,
    },
    argsSchema: z.object({
      projectId: safeIdSchema,
      sceneId: safeIdSchema,
      name: z.string().trim().min(1).max(60).optional(),
      scenePreset: z.enum(SCENE_PRESET_IDS).optional(),
      duration: z.number().finite().min(1).max(30).optional(),
      lighting: z.enum(LIGHTING_MOODS).optional(),
      weather: z.enum(WEATHER_MODES).optional(),
      transition: z.enum(TRANSITION_TYPES).optional(),
      transitionDuration: z.number().finite().min(0.2).max(1.5).optional(),
      crowdEnabled: z.boolean().optional(),
    }).strict(),
    async execute(args, auth) {
      const project = await fetchOwnedProject(auth, args.projectId as string);
      const scenes = asArray<TimedClip>(project.scenes);
      const idx = scenes.findIndex((s) => s.id === args.sceneId);
      if (idx === -1) throw new Error(`Scène « ${args.sceneId} » introuvable.`);
      const nextScenes = scenes.map((s) => {
        if (s.id !== args.sceneId) return s;
        const start = Number(s.start);
        const span = args.duration !== undefined ? Number(args.duration) : Math.max(1, Number(s.end) - start);
        return {
          ...s,
          ...(args.name !== undefined ? { name: args.name } : {}),
          ...(args.scenePreset !== undefined ? { scenePreset: args.scenePreset } : {}),
          ...(args.lighting !== undefined ? { lighting: args.lighting } : {}),
          ...(args.weather !== undefined ? { weather: args.weather } : {}),
          ...(args.transition !== undefined ? { transition: args.transition } : {}),
          ...(args.transitionDuration !== undefined ? { transitionDuration: args.transitionDuration } : {}),
          ...(args.crowdEnabled !== undefined ? { crowdEnabled: args.crowdEnabled } : {}),
          end: start + span,
        };
      });
      const packed = packScenesTight(nextScenes);
      const saved = await saveOwnedProject(auth, {
        ...project,
        scenes: packed.scenes,
        duration: packed.duration,
      });
      return {
        scene: packed.scenes[idx],
        duration: saved.duration,
      };
    },
  },
  {
    name: 'add_character',
    description: 'Ajouter un personnage réutilisable dans tout le projet.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string' },
        name: { type: 'string' },
        x: { type: 'number', minimum: -20, maximum: 20 },
        z: { type: 'number', minimum: -20, maximum: 20 },
        rotationY: { type: 'number', minimum: -6.3, maximum: 6.3 },
        animation: { type: 'string', enum: [...ANIMATION_TYPES] },
        expression: { type: 'string', enum: [...EXPRESSION_TYPES] },
        shirtColor: { type: 'string' },
        pantsColor: { type: 'string' },
        skinColor: { type: 'string' },
        hairColor: { type: 'string' },
        hairStyle: { type: 'string', enum: [...HAIR_STYLES] },
        hat: { type: 'string', enum: [...HAT_TYPES] },
        glasses: { type: 'string', enum: [...GLASSES_TYPES] },
        prop: { type: 'string', enum: [...PROP_TYPES] },
      },
      required: ['projectId', 'name'],
      additionalProperties: false,
    },
    argsSchema: z.object({
      projectId: safeIdSchema,
      name: z.string().trim().min(1).max(40),
      x: z.number().finite().min(-20).max(20).optional(),
      z: z.number().finite().min(-20).max(20).optional(),
      rotationY: z.number().finite().min(-6.3).max(6.3).optional(),
      animation: z.enum(ANIMATION_TYPES).optional(),
      expression: z.enum(EXPRESSION_TYPES).optional(),
      shirtColor: hexColorSchema.optional(),
      pantsColor: hexColorSchema.optional(),
      skinColor: hexColorSchema.optional(),
      hairColor: hexColorSchema.optional(),
      hairStyle: z.enum(HAIR_STYLES).optional(),
      hat: z.enum(HAT_TYPES).optional(),
      glasses: z.enum(GLASSES_TYPES).optional(),
      prop: z.enum(PROP_TYPES).optional(),
    }).strict(),
    async execute(args, auth) {
      const project = await fetchOwnedProject(auth, args.projectId as string);
      const characters = asArray<StudioRecord>(project.characters);
      const defaultX = characters.length === 0 ? -1.4 : 1.4 * (characters.length % 2 === 1 ? 1 : -1);
      const charId = makeId('char');
      const character: StudioRecord = {
        id: charId,
        name: args.name,
        x: Number(args.x ?? defaultX),
        z: Number(args.z ?? 0),
        rotationY: Number(args.rotationY ?? 0),
        walkSpeed: 1,
        scale: 1,
        skinColor: args.skinColor ?? '#8D5524',
        hairColor: args.hairColor ?? '#1F1B18',
        hairStyle: args.hairStyle ?? 'fade_top',
        hat: args.hat ?? 'none',
        glasses: args.glasses ?? 'none',
        prop: args.prop ?? 'none',
        shirtColor: args.shirtColor ?? '#3B82F6',
        shirtAccentColor: '#FACC15',
        shirtPattern: 'solid',
        pantsColor: args.pantsColor ?? '#1E293B',
        shoeColor: '#F8FAFC',
        animation: args.animation ?? 'idle',
        expression: args.expression ?? 'happy',
        actionClips: [],
      };
      const scenes = asArray<StudioRecord>(project.scenes).map((scene) => {
        const states =
          scene.characterStates && typeof scene.characterStates === 'object' && !Array.isArray(scene.characterStates)
            ? { ...(scene.characterStates as StudioRecord) }
            : {};
        states[charId] = {
          x: character.x,
          z: character.z,
          rotationY: character.rotationY,
          walkSpeed: character.walkSpeed,
          scale: character.scale,
          animation: character.animation,
          expression: character.expression,
          visible: true,
        };
        return { ...scene, characterStates: states };
      });
      await saveOwnedProject(auth, {
        ...project,
        characters: [...characters, character],
        scenes,
      });
      return { character };
    },
  },
  {
    name: 'add_action_clip',
    description: 'Ajouter une action à un personnage dans une scène (collée bout à bout sans espace vide).',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string' },
        characterId: { type: 'string' },
        sceneId: { type: 'string' },
        animation: { type: 'string', enum: [...ANIMATION_TYPES] },
        expression: { type: 'string', enum: [...EXPRESSION_TYPES] },
        duration: { type: 'number', minimum: 0.4, maximum: 30 },
        walkSpeed: { type: 'number', minimum: 0.2, maximum: 3 },
        talkOverlay: { type: 'boolean' },
      },
      required: ['projectId', 'characterId', 'animation'],
      additionalProperties: false,
    },
    argsSchema: z.object({
      projectId: safeIdSchema,
      characterId: safeIdSchema,
      sceneId: safeIdSchema.optional(),
      animation: z.enum(ANIMATION_TYPES),
      expression: z.enum(EXPRESSION_TYPES).optional(),
      duration: z.number().finite().min(0.4).max(30).optional(),
      walkSpeed: z.number().finite().min(0.2).max(3).optional(),
      talkOverlay: z.boolean().optional(),
    }).strict(),
    async execute(args, auth) {
      const project = await fetchOwnedProject(auth, args.projectId as string);
      const { scene, duration: sceneDuration } = findSceneAndDuration(project, args.sceneId as string | undefined);
      const sceneId = String(scene.id);
      const characters = asArray<StudioRecord>(project.characters);
      const charIdx = characters.findIndex((c) => c.id === args.characterId);
      if (charIdx === -1) throw new Error(`Personnage « ${args.characterId} » introuvable.`);
      const ch = characters[charIdx];
      const allActions = asArray<TimedClip>(ch.actionClips);
      const inScene = allActions.filter((a) => a.sceneId === sceneId);
      const outside = allActions.filter((a) => a.sceneId !== sceneId);
      const lastEnd = inScene.length > 0 ? Number(inScene[inScene.length - 1].end) : 0;
      const span = Number(args.duration ?? 2.2);
      const newClip: TimedClip = {
        id: makeId('act'),
        sceneId,
        start: lastEnd,
        end: lastEnd + span,
        animation: args.animation,
        expression: args.expression ?? ch.expression ?? 'happy',
        walkSpeed: Number(args.walkSpeed ?? ch.walkSpeed ?? 1),
        ...(args.talkOverlay !== undefined ? { talkOverlay: args.talkOverlay } : {}),
      };
      const packedInScene = packClipsSequential([...inScene, newClip], sceneDuration, 0.4, true);
      const updatedCharacters = characters.map((item, idx) =>
        idx === charIdx ? { ...item, actionClips: [...outside, ...packedInScene] } : item
      );
      await saveOwnedProject(auth, { ...project, characters: updatedCharacters });
      return { actionClip: packedInScene[packedInScene.length - 1] };
    },
  },
  {
    name: 'add_camera_shot',
    description: 'Ajouter un plan caméra dans une scène (collé bout à bout sans espace vide).',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string' },
        sceneId: { type: 'string' },
        type: { type: 'string', enum: [...CAMERA_SHOT_TYPES] },
        label: { type: 'string' },
        duration: { type: 'number', minimum: 0.6, maximum: 30 },
        move: { type: 'string', enum: [...CAMERA_MOVE_TYPES] },
        targetMode: { type: 'string', enum: ['fixed', 'character', 'duo'] },
        targetCharId: { type: 'string' },
        secondaryCharId: { type: 'string' },
        shoulderSide: { type: 'string', enum: ['left', 'right'] },
        transitionIn: { type: 'string', enum: [...CAMERA_SHOT_TRANSITIONS] },
        position: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
        target: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
        fov: { type: 'number', minimum: 18, maximum: 90 },
      },
      required: ['projectId', 'type'],
      additionalProperties: false,
    },
    argsSchema: z.object({
      projectId: safeIdSchema,
      sceneId: safeIdSchema.optional(),
      type: z.enum(CAMERA_SHOT_TYPES),
      label: z.string().trim().min(1).max(40).optional(),
      duration: z.number().finite().min(0.6).max(30).optional(),
      move: z.enum(CAMERA_MOVE_TYPES).optional(),
      targetMode: z.enum(['fixed', 'character', 'duo']).optional(),
      targetCharId: safeIdSchema.optional(),
      secondaryCharId: safeIdSchema.optional(),
      shoulderSide: z.enum(['left', 'right']).optional(),
      transitionIn: z.enum(CAMERA_SHOT_TRANSITIONS).optional(),
      position: vec3Schema.optional(),
      target: vec3Schema.optional(),
      fov: z.number().finite().min(18).max(90).optional(),
    }).strict(),
    async execute(args, auth) {
      const project = await fetchOwnedProject(auth, args.projectId as string);
      const { scene, duration: sceneDuration } = findSceneAndDuration(project, args.sceneId as string | undefined);
      const sceneId = String(scene.id);
      const shotType = args.type as (typeof CAMERA_SHOT_TYPES)[number];
      const allShots = asArray<TimedClip>(project.cameraShots);
      const inScene = allShots.filter((s) => s.sceneId === sceneId);
      const outside = allShots.filter((s) => s.sceneId !== sceneId);
      const lastEnd = inScene.length > 0 ? Number(inScene[inScene.length - 1].end) : 0;
      const span = Number(args.duration ?? 2.4);
      const targetMode =
        args.targetMode ??
        (shotType === 'two_shot' ? 'duo' : shotType === 'wide' || shotType === 'custom' ? 'fixed' : 'character');
      const newShot: TimedClip = {
        id: makeId('shot'),
        sceneId,
        label: (args.label as string | undefined) ?? `${DEFAULT_SHOT_SHORT[shotType]} ${inScene.length + 1}`,
        type: shotType,
        start: lastEnd,
        end: lastEnd + span,
        targetMode,
        ...(args.targetCharId ? { targetCharId: args.targetCharId } : {}),
        ...(args.secondaryCharId ? { secondaryCharId: args.secondaryCharId } : {}),
        ...(shotType === 'over_shoulder' ? { shoulderSide: args.shoulderSide ?? 'right' } : {}),
        move: args.move ?? 'static',
        moveIntensity: 0.65,
        easing: 'ease_in_out',
        transitionIn: args.transitionIn ?? 'cut',
        position: args.position ?? [0.3, 3, 14.5],
        target: args.target ?? [0, 1.85, -4],
        fov: Number(args.fov ?? DEFAULT_SHOT_FOV[shotType]),
      };
      const packedInScene = packClipsSequential([...inScene, newShot], sceneDuration, 0.6, true);
      await saveOwnedProject(auth, {
        ...project,
        autoCamera: true,
        cameraShots: [...outside, ...packedInScene],
      });
      return { shot: packedInScene[packedInScene.length - 1] };
    },
  },
  {
    name: 'replace_camera_shot',
    description: 'Remplacer un plan caméra existant tout en conservant son créneau dans la timeline.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string' },
        shotId: { type: 'string' },
        type: { type: 'string', enum: [...CAMERA_SHOT_TYPES] },
        label: { type: 'string' },
        move: { type: 'string', enum: [...CAMERA_MOVE_TYPES] },
        targetMode: { type: 'string', enum: ['fixed', 'character', 'duo'] },
        targetCharId: { type: 'string' },
        secondaryCharId: { type: 'string' },
        shoulderSide: { type: 'string', enum: ['left', 'right'] },
        position: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
        target: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
        fov: { type: 'number', minimum: 18, maximum: 90 },
      },
      required: ['projectId', 'shotId'],
      additionalProperties: false,
    },
    argsSchema: z.object({
      projectId: safeIdSchema,
      shotId: safeIdSchema,
      type: z.enum(CAMERA_SHOT_TYPES).optional(),
      label: z.string().trim().min(1).max(40).optional(),
      move: z.enum(CAMERA_MOVE_TYPES).optional(),
      targetMode: z.enum(['fixed', 'character', 'duo']).optional(),
      targetCharId: safeIdSchema.optional(),
      secondaryCharId: safeIdSchema.optional(),
      shoulderSide: z.enum(['left', 'right']).optional(),
      position: vec3Schema.optional(),
      target: vec3Schema.optional(),
      fov: z.number().finite().min(18).max(90).optional(),
    }).strict(),
    async execute(args, auth) {
      const project = await fetchOwnedProject(auth, args.projectId as string);
      const shots = asArray<StudioRecord>(project.cameraShots);
      const idx = shots.findIndex((s) => s.id === args.shotId);
      if (idx === -1) throw new Error(`Plan caméra « ${args.shotId} » introuvable.`);
      const current = shots[idx];
      const nextType = (args.type as (typeof CAMERA_SHOT_TYPES)[number] | undefined) ?? (current.type as (typeof CAMERA_SHOT_TYPES)[number]);
      const match = String(current.label ?? '').match(AUTO_SHOT_LABEL_RE);
      const autoLabel = args.type && match ? `${DEFAULT_SHOT_SHORT[nextType]} ${match[2]}` : current.label;
      const updated: StudioRecord = {
        ...current,
        type: nextType,
        label: args.label ?? autoLabel,
        fov: args.fov ?? (args.type ? DEFAULT_SHOT_FOV[nextType] : current.fov),
        ...(args.move !== undefined ? { move: args.move } : {}),
        ...(args.targetMode !== undefined ? { targetMode: args.targetMode } : {}),
        ...(args.targetCharId !== undefined ? { targetCharId: args.targetCharId } : {}),
        ...(args.secondaryCharId !== undefined ? { secondaryCharId: args.secondaryCharId } : {}),
        ...(args.shoulderSide !== undefined ? { shoulderSide: args.shoulderSide } : {}),
        ...(args.position !== undefined ? { position: args.position } : {}),
        ...(args.target !== undefined ? { target: args.target } : {}),
      };
      const nextShots = shots.map((s, i) => (i === idx ? updated : s));
      await saveOwnedProject(auth, { ...project, cameraShots: nextShots });
      return { shot: updated };
    },
  },
  {
    name: 'add_subtitle',
    description: 'Ajouter un dialogue ou sous-titre synchronisé dans une scène.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string' },
        sceneId: { type: 'string' },
        text: { type: 'string', minLength: 1, maxLength: 240 },
        start: { type: 'number', minimum: 0 },
        duration: { type: 'number', minimum: 0.4, maximum: 30 },
        speakerId: { type: 'string' },
        showBubble: { type: 'boolean' },
        style: { type: 'string', enum: [...SUBTITLE_STYLES] },
      },
      required: ['projectId', 'text'],
      additionalProperties: false,
    },
    argsSchema: z.object({
      projectId: safeIdSchema,
      sceneId: safeIdSchema.optional(),
      text: z.string().trim().min(1).max(240),
      start: z.number().finite().min(0).optional(),
      duration: z.number().finite().min(0.4).max(30).optional(),
      speakerId: safeIdSchema.optional(),
      showBubble: z.boolean().optional(),
      style: z.enum(SUBTITLE_STYLES).optional(),
    }).strict(),
    async execute(args, auth) {
      const project = await fetchOwnedProject(auth, args.projectId as string);
      const { scene, duration: sceneDuration } = findSceneAndDuration(project, args.sceneId as string | undefined);
      const sceneId = String(scene.id);
      const start = Number(Math.min(Math.max(0, sceneDuration - 0.4), Number(args.start ?? 0)).toFixed(2));
      const span = Number(args.duration ?? 2.4);
      const end = Number(Math.min(sceneDuration, start + span).toFixed(2));
      const subtitle: StudioRecord = {
        id: makeId('sub'),
        sceneId,
        text: args.text,
        start,
        end,
        style: args.style ?? 'tiktok-yellow',
        positionY: 72,
        ...(args.speakerId ? { speakerId: args.speakerId } : {}),
        showBubble: args.showBubble ?? true,
        karaoke: true,
      };
      const subtitles = asArray<StudioRecord>(project.subtitles);
      await saveOwnedProject(auth, { ...project, subtitles: [...subtitles, subtitle] });
      return { subtitle };
    },
  },
  {
    name: 'add_vfx_clip',
    description: 'Ajouter un effet visuel (confettis, cœurs, étoiles, éclair, fumée) dans une scène.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string' },
        sceneId: { type: 'string' },
        type: { type: 'string', enum: [...VFX_TYPES] },
        name: { type: 'string' },
        start: { type: 'number', minimum: 0 },
        duration: { type: 'number', minimum: 0.4, maximum: 20 },
        intensity: { type: 'number', minimum: 0.3, maximum: 1.5 },
        targetCharId: { type: 'string' },
      },
      required: ['projectId', 'type'],
      additionalProperties: false,
    },
    argsSchema: z.object({
      projectId: safeIdSchema,
      sceneId: safeIdSchema.optional(),
      type: z.enum(VFX_TYPES),
      name: z.string().trim().min(1).max(40).optional(),
      start: z.number().finite().min(0).optional(),
      duration: z.number().finite().min(0.4).max(20).optional(),
      intensity: z.number().finite().min(0.3).max(1.5).optional(),
      targetCharId: safeIdSchema.optional(),
    }).strict(),
    async execute(args, auth) {
      const project = await fetchOwnedProject(auth, args.projectId as string);
      const { scene, duration: sceneDuration } = findSceneAndDuration(project, args.sceneId as string | undefined);
      const sceneId = String(scene.id);
      const start = Number(Math.min(Math.max(0, sceneDuration - 0.4), Number(args.start ?? 0)).toFixed(2));
      const end = Number(Math.min(sceneDuration, start + Number(args.duration ?? 2.0)).toFixed(2));
      const vfx: StudioRecord = {
        id: makeId('vfx'),
        sceneId,
        type: args.type,
        name: args.name ?? `Effet ${args.type}`,
        start,
        end,
        intensity: Number(args.intensity ?? 1),
        ...(args.targetCharId ? { targetCharId: args.targetCharId } : {}),
      };
      const vfxClips = asArray<StudioRecord>(project.vfxClips);
      await saveOwnedProject(auth, { ...project, vfxClips: [...vfxClips, vfx] });
      return { vfx };
    },
  },
];

const MCP_RESOURCES = [
  {
    uri: 'moonbloc://schema/enums',
    name: 'Référentiel Moonbloc',
    description: 'Listes des décors, animations, expressions, plans caméra, transitions et filtres.',
    mimeType: 'application/json',
  },
];

const MCP_PROMPTS = [
  {
    name: 'build_short_story',
    description: 'Guide pour créer une histoire courte multi-scènes complète dans Moonbloc via MCP.',
    arguments: [
      { name: 'topic', description: 'Sujet ou idée de la vidéo', required: true },
      { name: 'format', description: '9:16, 16:9 ou 1:1', required: false },
    ],
  },
];

export function getMcpManifest() {
  return {
    serverInfo: MCP_SERVER_INFO,
    protocolVersions: MCP_PROTOCOL_VERSIONS,
    transport: 'streamable-http',
    endpoint: '/mcp',
    tools: MCP_TOOLS.map(({ name, description, inputSchema }) => ({
      name,
      description,
      inputSchema,
    })),
    resources: MCP_RESOURCES,
    prompts: MCP_PROMPTS,
  };
}

const jsonRpcRequestSchema = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  method: z.string().min(1).max(128),
  params: z.record(z.string(), z.unknown()).optional(),
});

function errorResponse(
  id: string | number | null,
  code: number,
  message: string,
  data?: unknown
): JsonRpcResponse {
  return {
    jsonrpc: '2.0',
    id,
    error: data !== undefined ? { code, message, data } : { code, message },
  };
}

async function handleSingleRpc(
  raw: unknown,
  auth: McpAuthContext
): Promise<JsonRpcResponse | null> {
  const parsed = jsonRpcRequestSchema.safeParse(raw);
  if (!parsed.success) {
    const maybeId =
      raw && typeof raw === 'object' && 'id' in raw
        ? (raw as { id: unknown }).id
        : null;
    const id =
      typeof maybeId === 'string' || typeof maybeId === 'number' || maybeId === null
        ? maybeId
        : null;
    return errorResponse(id, -32600, 'Requête JSON-RPC invalide.');
  }

  const req: JsonRpcRequest = parsed.data;
  const isNotification = req.id === undefined;
  const id = req.id ?? null;

  if (req.method === 'notifications/initialized' || req.method.startsWith('notifications/')) {
    return null;
  }

  try {
    switch (req.method) {
      case 'initialize': {
        const requested =
          typeof req.params?.protocolVersion === 'string' ? req.params.protocolVersion : '';
        const negotiated = (MCP_PROTOCOL_VERSIONS as readonly string[]).includes(requested)
          ? requested
          : MCP_LATEST_PROTOCOL_VERSION;
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: negotiated,
            capabilities: {
              tools: { listChanged: false },
              resources: { listChanged: false },
              prompts: { listChanged: false },
            },
            serverInfo: MCP_SERVER_INFO,
          },
        };
      }
      case 'ping':
        return { jsonrpc: '2.0', id, result: {} };

      case 'tools/list':
        return {
          jsonrpc: '2.0',
          id,
          result: {
            tools: MCP_TOOLS.map(({ name, description, inputSchema }) => ({
              name,
              description,
              inputSchema,
            })),
          },
        };

      case 'tools/call': {
        const toolName = typeof req.params?.name === 'string' ? req.params.name : '';
        const tool = MCP_TOOLS.find((t) => t.name === toolName);
        if (!tool) {
          return errorResponse(id, -32602, `Outil MCP inconnu : « ${toolName} ».`);
        }
        const rawArgs = req.params?.arguments ?? {};
        const validated = tool.argsSchema.safeParse(rawArgs);
        if (!validated.success) {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [
                {
                  type: 'text',
                  text: `Arguments invalides pour ${toolName} : ${validated.error.issues
                    .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
                    .join('; ')}`,
                },
              ],
              isError: true,
            },
          };
        }
        try {
          const payload = await tool.execute(validated.data as Record<string, unknown>, auth);
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
              structuredContent: payload,
              isError: false,
            },
          };
        } catch (err) {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [
                {
                  type: 'text',
                  text: err instanceof Error ? err.message : 'Erreur lors de l’exécution de l’outil.',
                },
              ],
              isError: true,
            },
          };
        }
      }

      case 'resources/list': {
        const { data } = await auth.client
          .from('studio_projects')
          .select('project_id,payload,deleted_at')
          .eq('owner_id', auth.user.id)
          .is('deleted_at', null)
          .order('updated_at', { ascending: false });
        const projectResources = (data ?? []).map((row) => {
          const title =
            row.payload && typeof row.payload === 'object' && 'title' in row.payload
              ? String((row.payload as { title?: unknown }).title ?? row.project_id)
              : row.project_id;
          return {
            uri: `moonbloc://projects/${row.project_id}`,
            name: title,
            description: `Projet Moonbloc (${row.project_id})`,
            mimeType: 'application/json',
          };
        });
        return {
          jsonrpc: '2.0',
          id,
          result: { resources: [...MCP_RESOURCES, ...projectResources] },
        };
      }

      case 'resources/read': {
        const uri = typeof req.params?.uri === 'string' ? req.params.uri : '';
        if (uri === 'moonbloc://schema/enums') {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              contents: [
                {
                  uri,
                  mimeType: 'application/json',
                  text: JSON.stringify({
                    scenePresets: SCENE_PRESET_IDS,
                    lightingMoods: LIGHTING_MOODS,
                    weatherModes: WEATHER_MODES,
                    transitions: TRANSITION_TYPES,
                    formats: ASPECT_FORMATS,
                    filters: VIDEO_FILTER_PRESETS,
                    animations: ANIMATION_TYPES,
                    expressions: EXPRESSION_TYPES,
                    hairStyles: HAIR_STYLES,
                    hats: HAT_TYPES,
                    glasses: GLASSES_TYPES,
                    props: PROP_TYPES,
                    cameraShotTypes: CAMERA_SHOT_TYPES,
                    cameraMoves: CAMERA_MOVE_TYPES,
                    subtitleStyles: SUBTITLE_STYLES,
                    vfxTypes: VFX_TYPES,
                  }),
                },
              ],
            },
          };
        }
        const projectMatch = uri.match(/^moonbloc:\/\/projects\/([A-Za-z0-9_-]{1,128})$/);
        if (projectMatch) {
          const project = await fetchOwnedProject(auth, projectMatch[1]);
          return {
            jsonrpc: '2.0',
            id,
            result: {
              contents: [
                {
                  uri,
                  mimeType: 'application/json',
                  text: JSON.stringify(project),
                },
              ],
            },
          };
        }
        return errorResponse(id, -32002, `Ressource MCP introuvable : « ${uri} ».`);
      }

      case 'prompts/list':
        return { jsonrpc: '2.0', id, result: { prompts: MCP_PROMPTS } };

      case 'prompts/get': {
        const promptName = typeof req.params?.name === 'string' ? req.params.name : '';
        if (promptName !== 'build_short_story') {
          return errorResponse(id, -32602, `Prompt MCP inconnu : « ${promptName} ».`);
        }
        const promptArgs =
          req.params?.arguments && typeof req.params.arguments === 'object'
            ? (req.params.arguments as Record<string, unknown>)
            : {};
        const topic = typeof promptArgs.topic === 'string' ? promptArgs.topic : 'Une scène de vie urbaine';
        const format = typeof promptArgs.format === 'string' ? promptArgs.format : '9:16';
        return {
          jsonrpc: '2.0',
          id,
          result: {
            description: 'Plan de réalisation vidéo Moonbloc',
            messages: [
              {
                role: 'user',
                content: {
                  type: 'text',
                  text:
                    `Crée une vidéo Moonbloc au format ${format} sur le thème : « ${topic} ». ` +
                    '1) Appelle create_project. 2) Ajoute 2 personnages via add_character. ' +
                    '3) Construis 2 scènes via add_scene (transitions fluides). ' +
                    '4) Enchaîne les plans caméra (wide, medium, over_shoulder, closeup) via add_camera_shot. ' +
                    '5) Ajoute les actions synchronisées via add_action_clip et les dialogues via add_subtitle.',
                },
              },
            ],
          },
        };
      }

      default:
        return isNotification
          ? null
          : errorResponse(id, -32601, `Méthode MCP non supportée : « ${req.method} ».`);
    }
  } catch (err) {
    return isNotification
      ? null
      : errorResponse(id, -32603, err instanceof Error ? err.message : 'Erreur interne MCP.');
  }
}

export async function handleMcpPayload(
  body: unknown,
  auth: McpAuthContext
): Promise<JsonRpcResponse | JsonRpcResponse[] | null> {
  if (Array.isArray(body)) {
    if (body.length === 0 || body.length > 20) {
      return errorResponse(null, -32600, 'Lot JSON-RPC vide ou trop volumineux (max 20).');
    }
    const results = (await Promise.all(body.map((item) => handleSingleRpc(item, auth)))).filter(
      (res): res is JsonRpcResponse => res !== null
    );
    return results.length > 0 ? results : null;
  }
  return handleSingleRpc(body, auth);
}
