import {
  ANIMATION_OPTIONS,
  EXPRESSION_OPTIONS,
  FILTER_OPTIONS,
  SCENE_OPTIONS,
  TRANSITION_OPTIONS,
  VFX_CATALOG,
} from '../data/presets';
import { CAMERA_MOVE_OPTIONS, CAMERA_SHOT_TYPES } from './cameraShots';
import { packClipsSequential } from './projectHelpers';
import type {
  AnimationType,
  AspectFormat,
  AudioClip,
  CameraMoveType,
  CameraShot,
  CameraShotTransition,
  CameraShotType,
  CharacterActionClip,
  CharacterConfig,
  ExpressionType,
  LightingMood,
  SceneItem,
  SceneObject,
  SceneObjectType,
  ScenePresetId,
  SfxId,
  StudioProject,
  SubtitleItem,
  SubtitleStyle,
  TransitionType,
  VfxClip,
  VfxType,
  VideoFilterPreset,
  WeatherMode,
} from '../types/studio';

export interface McpToolSpec {
  name: string;
  description: string;
  exampleArgs: Record<string, unknown>;
}

export const LOCAL_MCP_TOOLS: McpToolSpec[] = [
  {
    name: 'get_project_summary',
    description: 'Lire la structure du projet ouvert (scènes, acteurs, plans, dialogues).',
    exampleArgs: {},
  },
  {
    name: 'update_project_settings',
    description: 'Changer le titre, le format (9:16, 16:9, 1:1), le filtre ou les options vidéo.',
    exampleArgs: { format: '16:9', filterPreset: 'cinema' },
  },
  {
    name: 'add_scene',
    description: 'Ajouter une nouvelle scène collée bout à bout sans espace vide.',
    exampleArgs: { name: 'Scène finale', scenePreset: 'concert', duration: 5, transition: 'fade' },
  },
  {
    name: 'add_character',
    description: 'Ajouter un personnage dans le projet et toutes les scènes.',
    exampleArgs: { name: 'Nadia', shirtColor: '#EC4899', animation: 'wave', expression: 'happy' },
  },
  {
    name: 'add_camera_shot',
    description: 'Ajouter un plan caméra collé à la suite dans une scène.',
    exampleArgs: { type: 'medium', duration: 2.5, move: 'push_in' },
  },
  {
    name: 'replace_camera_shot',
    description: 'Remplacer le type ou le mouvement d’un plan existant.',
    exampleArgs: { shotId: 'shot-id', type: 'closeup', move: 'zoom_in' },
  },
  {
    name: 'add_action_clip',
    description: 'Ajouter une action à un personnage (collée sans espace vide).',
    exampleArgs: { characterId: 'char-id', animation: 'talk', expression: 'excited', duration: 2.2 },
  },
  {
    name: 'add_subtitle',
    description: 'Ajouter un dialogue / sous-titre dans une scène.',
    exampleArgs: { text: 'On commence le tournage !', duration: 2.6, showBubble: true },
  },
  {
    name: 'add_vfx_clip',
    description: 'Ajouter un effet visuel (confetti, hearts, stars, lightning, smoke).',
    exampleArgs: { type: 'confetti', duration: 2.2, intensity: 1 },
  },
  {
    name: 'add_audio_clip',
    description: 'Ajouter une piste audio ou un SFX intégré (klaxon, rire, choc, applaudissements, whoosh, pop, tonnerre, victoire, sifflet, notif).',
    exampleArgs: { kind: 'sfx', sfxId: 'pop', start: 0.5, duration: 1.2, volume: 0.9 },
  },
  {
    name: 'delete_audio_clip',
    description: 'Supprimer une piste audio ou un SFX individuel.',
    exampleArgs: { audioId: 'aud-id' },
  },
  {
    name: 'delete_scene',
    description: 'Supprimer une scène individuellement (et ses éléments liés).',
    exampleArgs: { sceneId: 'scene-id' },
  },
  {
    name: 'delete_character',
    description: 'Supprimer un personnage individuellement du projet.',
    exampleArgs: { characterId: 'char-id' },
  },
  {
    name: 'delete_camera_shot',
    description: 'Supprimer un plan caméra individuel et recoller les plans restants.',
    exampleArgs: { shotId: 'shot-id' },
  },
  {
    name: 'delete_action_clip',
    description: 'Supprimer une action d’un personnage et recoller les actions restantes.',
    exampleArgs: { characterId: 'char-id', actionId: 'act-id' },
  },
  {
    name: 'delete_subtitle',
    description: 'Supprimer un dialogue / sous-titre individuel.',
    exampleArgs: { subtitleId: 'sub-id' },
  },
  {
    name: 'delete_vfx_clip',
    description: 'Supprimer un effet visuel individuel.',
    exampleArgs: { vfxId: 'vfx-id' },
  },
  {
    name: 'add_scene_object',
    description: 'Ajouter un objet 3D dans une scène (arbre, banc, table, chaise, voiture, lampe, enceinte, ballon…).',
    exampleArgs: { type: 'tree', x: 3, z: -3, scale: 1 },
  },
  {
    name: 'delete_scene_object',
    description: 'Supprimer un objet 3D individuel.',
    exampleArgs: { objectId: 'obj-id' },
  },
];

const SFX_IDS_LIST: readonly SfxId[] = [
  'klaxon', 'rire', 'choc', 'applaudissements', 'whoosh',
  'pop', 'tonnerre', 'victoire', 'sifflet', 'notif',
];

const OBJECT_TYPES_LIST: readonly SceneObjectType[] = [
  'car_red', 'car_yellow', 'house', 'kiosk', 'tree', 'palm', 'bench',
  'table', 'chair', 'streetlamp', 'speaker', 'ball', 'fountain_mini', 'crate',
];

export interface McpExecutionResult {
  ok: boolean;
  message: string;
  data?: unknown;
  nextProject?: StudioProject;
}

const MAX_VIDEO_DURATION = 65;

const AUTO_SHOT_LABEL_RE =
  /^(Large|Moyen|Amér\.|Gros|TGP|Épaule|2P|Plongée|C-Plon\.|Libre)\s+(\d+)$/;

function isString(v: unknown): v is string {
  return typeof v === 'string';
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function packScenesLocal(scenes: SceneItem[]): { scenes: SceneItem[]; duration: number } {
  let cursor = 0;
  const packed = scenes.map((s) => {
    const rawSpan = s.end - s.start;
    const span = Math.max(1.0, Number.isFinite(rawSpan) && rawSpan > 0 ? rawSpan : 4.0);
    const start = Number(cursor.toFixed(2));
    const end = Number(Math.max(start + 0.5, Math.min(MAX_VIDEO_DURATION, cursor + span)).toFixed(2));
    cursor = end;
    return { ...s, start, end };
  });
  return {
    scenes: packed,
    duration: Number(Math.max(4, Math.min(MAX_VIDEO_DURATION, cursor)).toFixed(2)),
  };
}

function getSceneAndDuration(project: StudioProject, sceneId?: unknown): { scene: SceneItem; duration: number } {
  const scene = isString(sceneId)
    ? project.scenes.find((s) => s.id === sceneId)
    : project.scenes[0];
  if (!scene) throw new Error('Scène introuvable dans le projet.');
  return { scene, duration: Math.max(1, scene.end - scene.start) };
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Validates and executes a single MCP tool call locally against the open StudioProject.
 * Returns a fresh nextProject when the call mutates state (so Undo/Redo works automatically).
 */
export function executeLocalMcpTool(
  project: StudioProject,
  toolName: string,
  args: Record<string, unknown>
): McpExecutionResult {
  try {
    switch (toolName) {
      case 'get_project_summary':
        return {
          ok: true,
          message: 'Résumé du projet lu.',
          data: {
            id: project.id,
            title: project.title,
            format: project.format,
            duration: project.duration,
            scenes: project.scenes.map((s) => ({
              id: s.id,
              name: s.name,
              start: s.start,
              end: s.end,
              scenePreset: s.scenePreset,
              transition: s.transition,
            })),
            characters: project.characters.map((c) => ({
              id: c.id,
              name: c.name,
              animation: c.animation,
              expression: c.expression,
            })),
            cameraShots: (project.cameraShots || []).map((sh) => ({
              id: sh.id,
              sceneId: sh.sceneId,
              label: sh.label,
              type: sh.type,
              start: sh.start,
              end: sh.end,
            })),
          },
        };

      case 'update_project_settings': {
        const next: StudioProject = { ...project, updatedAt: Date.now() };
        if (isString(args.title) && args.title.trim()) next.title = args.title.trim().slice(0, 80);
        if (args.format === '9:16' || args.format === '16:9' || args.format === '1:1') {
          next.format = args.format as AspectFormat;
        }
        if (isString(args.filterPreset) && FILTER_OPTIONS.some((f) => f.id === args.filterPreset)) {
          next.filterPreset = args.filterPreset as VideoFilterPreset;
        }
        if (typeof args.subtitlesEnabled === 'boolean') next.subtitlesEnabled = args.subtitlesEnabled;
        if (typeof args.bubblesEnabled === 'boolean') next.bubblesEnabled = args.bubblesEnabled;
        if (typeof args.lipSyncEnabled === 'boolean') next.lipSyncEnabled = args.lipSyncEnabled;
        if (typeof args.autoCamera === 'boolean') next.autoCamera = args.autoCamera;
        return { ok: true, message: 'Paramètres du projet mis à jour.', nextProject: next };
      }

      case 'add_scene': {
        const span = isFiniteNum(args.duration) ? Math.max(1, Math.min(30, args.duration)) : 5;
        const preset =
          isString(args.scenePreset) && SCENE_OPTIONS.some((s) => s.id === args.scenePreset)
            ? (args.scenePreset as ScenePresetId)
            : 'avenue';
        const transition =
          isString(args.transition) && TRANSITION_OPTIONS.some((t) => t.id === args.transition)
            ? (args.transition as TransitionType)
            : 'fade';
        const lighting = (
          args.lighting === 'sun' ||
          args.lighting === 'golden' ||
          args.lighting === 'sunset' ||
          args.lighting === 'night'
            ? args.lighting
            : 'sun'
        ) as LightingMood;
        const weather = (
          args.weather === 'clear' || args.weather === 'rain' || args.weather === 'wind'
            ? args.weather
            : 'clear'
        ) as WeatherMode;
        const lastEnd = project.scenes.length > 0 ? project.scenes[project.scenes.length - 1].end : 0;
        const states: SceneItem['characterStates'] = {};
        for (const ch of project.characters) {
          states[ch.id] = {
            x: ch.x,
            z: ch.z,
            rotationY: ch.rotationY,
            walkSpeed: ch.walkSpeed,
            scale: ch.scale,
            animation: ch.animation,
            expression: ch.expression,
            visible: true,
          };
        }
        const newScene: SceneItem = {
          id: makeId('scene'),
          name: isString(args.name) && args.name.trim()
            ? args.name.trim().slice(0, 60)
            : `Scène ${project.scenes.length + 1}`,
          start: lastEnd,
          end: lastEnd + span,
          scenePreset: preset,
          lighting,
          weather,
          transition,
          transitionDuration: isFiniteNum(args.transitionDuration)
            ? Math.max(0.2, Math.min(1.5, args.transitionDuration))
            : 0.5,
          busEnabled: false,
          motoEnabled: false,
          carEnabled: false,
          crowdEnabled: false,
          characterStates: states,
        };
        const packed = packScenesLocal([...project.scenes, newScene]);
        return {
          ok: true,
          message: `Scène « ${newScene.name} » ajoutée sans espace vide.`,
          data: { sceneId: newScene.id, duration: packed.duration },
          nextProject: {
            ...project,
            scenes: packed.scenes,
            duration: packed.duration,
            updatedAt: Date.now(),
          },
        };
      }

      case 'add_character': {
        if (!isString(args.name) || !args.name.trim()) {
          throw new Error('Le champ "name" est obligatoire.');
        }
        const hexOk = (v: unknown) => isString(v) && /^#[0-9A-Fa-f]{6}$/.test(v);
        const charId = makeId('char');
        const animation =
          isString(args.animation) && ANIMATION_OPTIONS.some((a) => a.id === args.animation)
            ? (args.animation as AnimationType)
            : 'idle';
        const expression =
          isString(args.expression) && EXPRESSION_OPTIONS.some((e) => e.id === args.expression)
            ? (args.expression as ExpressionType)
            : 'happy';
        const newChar: CharacterConfig = {
          id: charId,
          name: args.name.trim().slice(0, 40),
          x: isFiniteNum(args.x) ? Math.max(-20, Math.min(20, args.x)) : project.characters.length === 0 ? -1.4 : 1.4,
          z: isFiniteNum(args.z) ? Math.max(-20, Math.min(20, args.z)) : 0,
          rotationY: isFiniteNum(args.rotationY) ? args.rotationY : 0,
          walkSpeed: 1,
          scale: 1,
          skinColor: hexOk(args.skinColor) ? (args.skinColor as string) : '#8D5524',
          hairColor: hexOk(args.hairColor) ? (args.hairColor as string) : '#1F1B18',
          hairStyle: 'fade_top',
          hat: 'none',
          glasses: 'none',
          prop: 'none',
          shirtColor: hexOk(args.shirtColor) ? (args.shirtColor as string) : '#3B82F6',
          shirtAccentColor: '#FACC15',
          shirtPattern: 'solid',
          pantsColor: hexOk(args.pantsColor) ? (args.pantsColor as string) : '#1E293B',
          shoeColor: '#F8FAFC',
          animation,
          expression,
          actionClips: [],
        };
        const scenes = project.scenes.map((scene) => ({
          ...scene,
          characterStates: {
            ...(scene.characterStates ?? {}),
            [charId]: {
              x: newChar.x,
              z: newChar.z,
              rotationY: newChar.rotationY,
              walkSpeed: newChar.walkSpeed,
              scale: newChar.scale,
              animation: newChar.animation,
              expression: newChar.expression,
              visible: true,
            },
          },
        }));
        return {
          ok: true,
          message: `Personnage « ${newChar.name} » ajouté.`,
          data: { characterId: charId },
          nextProject: {
            ...project,
            characters: [...project.characters, newChar],
            scenes,
            updatedAt: Date.now(),
          },
        };
      }

      case 'add_camera_shot': {
        const typeMeta = CAMERA_SHOT_TYPES.find((t) => t.id === args.type);
        if (!typeMeta) throw new Error('Type de plan caméra invalide.');
        const { scene, duration: scDur } = getSceneAndDuration(project, args.sceneId);
        const allShots = project.cameraShots || [];
        const inScene = allShots.filter((s) => s.sceneId === scene.id);
        const outside = allShots.filter((s) => s.sceneId !== scene.id);
        const lastEnd = inScene.length > 0 ? inScene[inScene.length - 1].end : 0;
        const span = isFiniteNum(args.duration) ? Math.max(0.6, Math.min(30, args.duration)) : 2.4;
        const move: CameraMoveType =
          isString(args.move) && CAMERA_MOVE_OPTIONS.some((m) => m.id === args.move)
            ? (args.move as CameraMoveType)
            : typeMeta.defaultMove;
        const shotType = typeMeta.id as CameraShotType;
        const targetCharId = isString(args.targetCharId)
          ? args.targetCharId
          : project.characters[0]?.id;
        const secondaryCharId = isString(args.secondaryCharId)
          ? args.secondaryCharId
          : project.characters.find((c) => c.id !== targetCharId)?.id;
        const shot: CameraShot = {
          id: makeId('shot'),
          sceneId: scene.id,
          label: isString(args.label) && args.label.trim()
            ? args.label.trim().slice(0, 40)
            : `${typeMeta.short} ${inScene.length + 1}`,
          type: shotType,
          start: lastEnd,
          end: lastEnd + span,
          targetMode:
            shotType === 'two_shot'
              ? 'duo'
              : shotType === 'wide' || shotType === 'custom'
              ? 'fixed'
              : 'character',
          targetCharId,
          secondaryCharId,
          shoulderSide: shotType === 'over_shoulder'
            ? args.shoulderSide === 'left'
              ? 'left'
              : 'right'
            : undefined,
          move,
          moveIntensity: 0.65,
          easing: 'ease_in_out',
          transitionIn:
            args.transitionIn === 'smooth' || args.transitionIn === 'fade'
              ? (args.transitionIn as CameraShotTransition)
              : 'cut',
          position: [0.3, 3, 14.5],
          target: [0, 1.85, -4],
          fov: typeMeta.defaultFov,
        };
        const packed = packClipsSequential([...inScene, shot], scDur, 0.6, true);
        return {
          ok: true,
          message: `Plan « ${shot.label} » ajouté dans ${scene.name}.`,
          data: { shotId: packed[packed.length - 1].id },
          nextProject: {
            ...project,
            autoCamera: true,
            cameraShots: [...outside, ...packed],
            updatedAt: Date.now(),
          },
        };
      }

      case 'replace_camera_shot': {
        if (!isString(args.shotId)) throw new Error('Le champ "shotId" est obligatoire.');
        const allShots = project.cameraShots || [];
        const existing = allShots.find((s) => s.id === args.shotId);
        if (!existing) throw new Error(`Plan « ${args.shotId} » introuvable.`);
        const nextTypeMeta = isString(args.type)
          ? CAMERA_SHOT_TYPES.find((t) => t.id === args.type)
          : undefined;
        const labelMatch = existing.label.match(AUTO_SHOT_LABEL_RE);
        const nextLabel = isString(args.label) && args.label.trim()
          ? args.label.trim().slice(0, 40)
          : nextTypeMeta && labelMatch
          ? `${nextTypeMeta.short} ${labelMatch[2]}`
          : existing.label;
        const nextShot: CameraShot = {
          ...existing,
          label: nextLabel,
          type: nextTypeMeta ? nextTypeMeta.id : existing.type,
          fov: nextTypeMeta ? nextTypeMeta.defaultFov : existing.fov,
          move:
            isString(args.move) && CAMERA_MOVE_OPTIONS.some((m) => m.id === args.move)
              ? (args.move as CameraMoveType)
              : existing.move,
          ...(args.shoulderSide === 'left' || args.shoulderSide === 'right'
            ? { shoulderSide: args.shoulderSide }
            : {}),
        };
        return {
          ok: true,
          message: `Plan « ${nextShot.label} » remplacé.`,
          data: { shotId: nextShot.id },
          nextProject: {
            ...project,
            cameraShots: allShots.map((s) => (s.id === existing.id ? nextShot : s)),
            updatedAt: Date.now(),
          },
        };
      }

      case 'add_action_clip': {
        const animOk =
          isString(args.animation) && ANIMATION_OPTIONS.some((a) => a.id === args.animation);
        if (!animOk) throw new Error('Animation invalide.');
        const targetChar = isString(args.characterId)
          ? project.characters.find((c) => c.id === args.characterId)
          : project.characters[0];
        if (!targetChar) throw new Error('Personnage introuvable.');
        const { scene, duration: scDur } = getSceneAndDuration(project, args.sceneId);
        const inScene = targetChar.actionClips.filter((a) => a.sceneId === scene.id);
        const outside = targetChar.actionClips.filter((a) => a.sceneId !== scene.id);
        const lastEnd = inScene.length > 0 ? inScene[inScene.length - 1].end : 0;
        const span = isFiniteNum(args.duration) ? Math.max(0.4, Math.min(30, args.duration)) : 2.2;
        const clip: CharacterActionClip = {
          id: makeId('act'),
          sceneId: scene.id,
          start: lastEnd,
          end: lastEnd + span,
          animation: args.animation as AnimationType,
          expression:
            isString(args.expression) && EXPRESSION_OPTIONS.some((e) => e.id === args.expression)
              ? (args.expression as ExpressionType)
              : targetChar.expression,
          walkSpeed: isFiniteNum(args.walkSpeed) ? Math.max(0.2, Math.min(3, args.walkSpeed)) : targetChar.walkSpeed,
          ...(typeof args.talkOverlay === 'boolean' ? { talkOverlay: args.talkOverlay } : {}),
        };
        const packed = packClipsSequential([...inScene, clip], scDur, 0.4, true);
        return {
          ok: true,
          message: `Action « ${clip.animation} » ajoutée à ${targetChar.name}.`,
          data: { actionId: packed[packed.length - 1].id },
          nextProject: {
            ...project,
            characters: project.characters.map((c) =>
              c.id === targetChar.id ? { ...c, actionClips: [...outside, ...packed] } : c
            ),
            updatedAt: Date.now(),
          },
        };
      }

      case 'add_subtitle': {
        if (!isString(args.text) || !args.text.trim()) {
          throw new Error('Le champ "text" est obligatoire.');
        }
        const { scene, duration: scDur } = getSceneAndDuration(project, args.sceneId);
        const start = isFiniteNum(args.start)
          ? Math.max(0, Math.min(Math.max(0, scDur - 0.4), args.start))
          : 0;
        const span = isFiniteNum(args.duration) ? Math.max(0.4, Math.min(30, args.duration)) : 2.4;
        const sub: SubtitleItem = {
          id: makeId('sub'),
          sceneId: scene.id,
          text: args.text.trim().slice(0, 240),
          start: Number(start.toFixed(2)),
          end: Number(Math.min(scDur, start + span).toFixed(2)),
          style: (
            args.style === 'tiktok-yellow' ||
            args.style === 'white-pop' ||
            args.style === 'cyan-glow' ||
            args.style === 'banner'
              ? args.style
              : 'tiktok-yellow'
          ) as SubtitleStyle,
          positionY: 72,
          speakerId: isString(args.speakerId) ? args.speakerId : project.characters[0]?.id,
          showBubble: typeof args.showBubble === 'boolean' ? args.showBubble : true,
          karaoke: true,
        };
        return {
          ok: true,
          message: `Sous-titre ajouté dans ${scene.name}.`,
          data: { subtitleId: sub.id },
          nextProject: {
            ...project,
            subtitles: [...project.subtitles, sub],
            updatedAt: Date.now(),
          },
        };
      }

      case 'add_vfx_clip': {
        const vfxOk = isString(args.type) && VFX_CATALOG.some((v) => v.id === args.type);
        if (!vfxOk) throw new Error('Type VFX invalide.');
        const { scene, duration: scDur } = getSceneAndDuration(project, args.sceneId);
        const start = isFiniteNum(args.start)
          ? Math.max(0, Math.min(Math.max(0, scDur - 0.4), args.start))
          : 0;
        const span = isFiniteNum(args.duration) ? Math.max(0.4, Math.min(20, args.duration)) : 2.0;
        const vfx: VfxClip = {
          id: makeId('vfx'),
          sceneId: scene.id,
          type: args.type as VfxType,
          name: isString(args.name) && args.name.trim() ? args.name.trim().slice(0, 40) : `Effet ${args.type}`,
          start: Number(start.toFixed(2)),
          end: Number(Math.min(scDur, start + span).toFixed(2)),
          intensity: isFiniteNum(args.intensity) ? Math.max(0.3, Math.min(1.5, args.intensity)) : 1,
        };
        return {
          ok: true,
          message: `Effet « ${vfx.type} » ajouté dans ${scene.name}.`,
          data: { vfxId: vfx.id },
          nextProject: {
            ...project,
            vfxClips: [...(project.vfxClips || []), vfx],
            updatedAt: Date.now(),
          },
        };
      }

      case 'add_audio_clip': {
        const kind = args.kind === 'sfx' || args.kind === 'music' || args.kind === 'voiceover' ? args.kind : null;
        if (!kind) throw new Error('Type audio invalide (sfx, music, voiceover).');
        const sfxId = kind === 'sfx'
          ? (isString(args.sfxId) && SFX_IDS_LIST.includes(args.sfxId as SfxId) ? (args.sfxId as SfxId) : 'pop')
          : undefined;
        const scope: 'scene' | 'global' = args.scope === 'global' || args.scope === 'scene'
          ? args.scope
          : kind === 'music' ? 'global' : 'scene';
        const sceneInfo = scope === 'scene' ? getSceneAndDuration(project, args.sceneId) : null;
        const maxDur = sceneInfo ? sceneInfo.duration : Math.max(1, project.duration);
        const start = isFiniteNum(args.start) ? Math.max(0, Math.min(Math.max(0, maxDur - 0.2), args.start)) : 0;
        const span = isFiniteNum(args.duration) ? Math.max(0.2, Math.min(MAX_VIDEO_DURATION, args.duration)) : kind === 'sfx' ? 1.2 : Math.min(maxDur, 6);
        const clip: AudioClip = {
          id: makeId('aud'),
          ...(sceneInfo ? { sceneId: sceneInfo.scene.id } : {}),
          scope,
          ...(isString(args.speakerId) ? { speakerId: args.speakerId } : {}),
          name: isString(args.name) && args.name.trim() ? args.name.trim().slice(0, 60) : sfxId ? `SFX ${sfxId}` : kind === 'music' ? 'Musique de fond' : 'Voix off',
          kind,
          start: Number(start.toFixed(2)),
          end: Number(Math.min(maxDur, start + span).toFixed(2)),
          offset: isFiniteNum(args.offset) ? Math.max(0, args.offset) : 0,
          volume: isFiniteNum(args.volume) ? Math.max(0, Math.min(1.5, args.volume)) : kind === 'music' ? 0.45 : 0.9,
          fadeIn: isFiniteNum(args.fadeIn) ? Math.max(0, Math.min(5, args.fadeIn)) : kind === 'music' ? 0.5 : 0,
          fadeOut: isFiniteNum(args.fadeOut) ? Math.max(0, Math.min(5, args.fadeOut)) : kind === 'music' ? 0.8 : 0,
          ...(sfxId ? { sfxId } : {}),
          color: kind === 'sfx' ? '#f59e0b' : kind === 'music' ? '#8b5cf6' : '#10b981',
        };
        return {
          ok: true,
          message: `Piste audio « ${clip.name} » ajoutée.`,
          data: { audioId: clip.id },
          nextProject: { ...project, audioEnabled: true, audioClips: [...(project.audioClips || []), clip], updatedAt: Date.now() },
        };
      }

      case 'delete_audio_clip': {
        if (!isString(args.audioId)) throw new Error('Le champ "audioId" est obligatoire.');
        const list = project.audioClips || [];
        if (!list.some((a) => a.id === args.audioId)) throw new Error('Piste audio introuvable.');
        return {
          ok: true,
          message: 'Piste audio supprimée.',
          nextProject: { ...project, audioClips: list.filter((a) => a.id !== args.audioId), updatedAt: Date.now() },
        };
      }

      case 'delete_scene': {
        if (!isString(args.sceneId)) throw new Error('Le champ "sceneId" est obligatoire.');
        if (project.scenes.length <= 1) throw new Error('Impossible de supprimer la dernière scène du projet.');
        if (!project.scenes.some((s) => s.id === args.sceneId)) throw new Error('Scène introuvable.');
        const packed = packScenesLocal(project.scenes.filter((s) => s.id !== args.sceneId));
        return {
          ok: true,
          message: 'Scène supprimée et timeline recollée.',
          nextProject: {
            ...project,
            scenes: packed.scenes,
            duration: packed.duration,
            cameraShots: (project.cameraShots || []).filter((s) => s.sceneId !== args.sceneId),
            subtitles: project.subtitles.filter((s) => s.sceneId !== args.sceneId),
            vfxClips: (project.vfxClips || []).filter((v) => v.sceneId !== args.sceneId),
            audioClips: (project.audioClips || []).filter((a) => a.sceneId !== args.sceneId),
            sceneObjects: (project.sceneObjects || []).filter((o) => o.sceneId !== args.sceneId),
            characters: project.characters.map((c) => ({ ...c, actionClips: c.actionClips.filter((a) => a.sceneId !== args.sceneId) })),
            updatedAt: Date.now(),
          },
        };
      }

      case 'delete_character': {
        if (!isString(args.characterId)) throw new Error('Le champ "characterId" est obligatoire.');
        if (!project.characters.some((c) => c.id === args.characterId)) throw new Error('Personnage introuvable.');
        return {
          ok: true,
          message: 'Personnage supprimé.',
          nextProject: {
            ...project,
            characters: project.characters.filter((c) => c.id !== args.characterId),
            scenes: project.scenes.map((s) => {
              if (!s.characterStates || !(args.characterId as string in s.characterStates)) return s;
              const nextStates = { ...s.characterStates };
              delete nextStates[args.characterId as string];
              return { ...s, characterStates: nextStates };
            }),
            cameraShots: (project.cameraShots || []).map((sh) => ({
              ...sh,
              ...(sh.targetCharId === args.characterId ? { targetCharId: undefined } : {}),
              ...(sh.secondaryCharId === args.characterId ? { secondaryCharId: undefined } : {}),
            })),
            subtitles: project.subtitles.map((sub) => (sub.speakerId === args.characterId ? { ...sub, speakerId: undefined } : sub)),
            updatedAt: Date.now(),
          },
        };
      }

      case 'delete_camera_shot': {
        if (!isString(args.shotId)) throw new Error('Le champ "shotId" est obligatoire.');
        const shots = project.cameraShots || [];
        const target = shots.find((s) => s.id === args.shotId);
        if (!target) throw new Error('Plan caméra introuvable.');
        const { scene, duration: scDur } = getSceneAndDuration(project, target.sceneId);
        const remaining = shots.filter((s) => s.id !== args.shotId);
        const packed = packClipsSequential(remaining.filter((s) => s.sceneId === scene.id), scDur, 0.6, true);
        return {
          ok: true,
          message: 'Plan caméra supprimé et séquence recollée.',
          nextProject: { ...project, cameraShots: [...remaining.filter((s) => s.sceneId !== scene.id), ...packed], updatedAt: Date.now() },
        };
      }

      case 'delete_action_clip': {
        if (!isString(args.characterId) || !isString(args.actionId)) throw new Error('"characterId" et "actionId" sont requis.');
        const ch = project.characters.find((c) => c.id === args.characterId);
        if (!ch) throw new Error('Personnage introuvable.');
        const target = ch.actionClips.find((a) => a.id === args.actionId);
        if (!target) throw new Error('Action introuvable.');
        const { scene, duration: scDur } = getSceneAndDuration(project, target.sceneId);
        const remaining = ch.actionClips.filter((a) => a.id !== args.actionId);
        const packed = packClipsSequential(remaining.filter((a) => a.sceneId === scene.id), scDur, 0.4, true);
        return {
          ok: true,
          message: 'Action supprimée et séquence recollée.',
          nextProject: {
            ...project,
            characters: project.characters.map((c) => c.id === ch.id ? { ...c, actionClips: [...remaining.filter((a) => a.sceneId !== scene.id), ...packed] } : c),
            updatedAt: Date.now(),
          },
        };
      }

      case 'delete_subtitle': {
        if (!isString(args.subtitleId)) throw new Error('Le champ "subtitleId" est obligatoire.');
        if (!project.subtitles.some((s) => s.id === args.subtitleId)) throw new Error('Sous-titre introuvable.');
        return {
          ok: true,
          message: 'Sous-titre supprimé.',
          nextProject: { ...project, subtitles: project.subtitles.filter((s) => s.id !== args.subtitleId), updatedAt: Date.now() },
        };
      }

      case 'delete_vfx_clip': {
        if (!isString(args.vfxId)) throw new Error('Le champ "vfxId" est obligatoire.');
        const list = project.vfxClips || [];
        if (!list.some((v) => v.id === args.vfxId)) throw new Error('Effet VFX introuvable.');
        return {
          ok: true,
          message: 'Effet VFX supprimé.',
          nextProject: { ...project, vfxClips: list.filter((v) => v.id !== args.vfxId), updatedAt: Date.now() },
        };
      }

      case 'add_scene_object': {
        if (!isString(args.type) || !OBJECT_TYPES_LIST.includes(args.type as SceneObjectType)) {
          throw new Error('Type d’objet 3D invalide.');
        }
        const { scene } = getSceneAndDuration(project, args.sceneId);
        const obj: SceneObject = {
          id: makeId('obj'),
          sceneId: scene.id,
          type: args.type as SceneObjectType,
          name: isString(args.name) && args.name.trim() ? args.name.trim().slice(0, 40) : args.type,
          x: isFiniteNum(args.x) ? Math.max(-30, Math.min(30, args.x)) : 0,
          y: isFiniteNum(args.y) ? Math.max(-5, Math.min(15, args.y)) : 0,
          z: isFiniteNum(args.z) ? Math.max(-30, Math.min(30, args.z)) : -2,
          rotationY: isFiniteNum(args.rotationY) ? args.rotationY : 0,
          scale: isFiniteNum(args.scale) ? Math.max(0.2, Math.min(4, args.scale)) : 1,
          color: isString(args.color) && /^#[0-9A-Fa-f]{6}$/.test(args.color) ? args.color : '#ef4444',
        };
        return {
          ok: true,
          message: `Objet « ${obj.name} » ajouté dans ${scene.name}.`,
          data: { objectId: obj.id },
          nextProject: { ...project, sceneObjects: [...(project.sceneObjects || []), obj], updatedAt: Date.now() },
        };
      }

      case 'delete_scene_object': {
        if (!isString(args.objectId)) throw new Error('Le champ "objectId" est obligatoire.');
        const list = project.sceneObjects || [];
        if (!list.some((o) => o.id === args.objectId)) throw new Error('Objet 3D introuvable.');
        return {
          ok: true,
          message: 'Objet 3D supprimé.',
          nextProject: { ...project, sceneObjects: list.filter((o) => o.id !== args.objectId), updatedAt: Date.now() },
        };
      }

      default:
        return { ok: false, message: `Outil MCP inconnu : « ${toolName} ».` };
    }
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Erreur d’exécution MCP.',
    };
  }
}

export function buildMcpClientConfig(backendOrigin?: string): string {
  const endpoint = backendOrigin?.trim()
    ? `${backendOrigin.replace(/\/+$/, '')}/mcp`
    : 'https://votre-backend-moonbloc.onrender.com/mcp';
  return JSON.stringify(
    {
      mcpServers: {
        moonbloc: {
          url: endpoint,
          transport: 'streamable-http',
          headers: {
            Authorization: 'Bearer <VOTRE_JETON_SUPABASE>',
          },
        },
      },
    },
    null,
    2
  );
}
