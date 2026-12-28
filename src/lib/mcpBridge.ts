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
  CameraMoveType,
  CameraShot,
  CameraShotTransition,
  CameraShotType,
  CharacterActionClip,
  CharacterConfig,
  ExpressionType,
  LightingMood,
  SceneItem,
  ScenePresetId,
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
