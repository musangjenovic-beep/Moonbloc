import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Box,
  Camera,
  Check,
  Copy,
  Download,
  Droplets,
  Eye,
  EyeOff,
  Film,
  Focus,
  Home,
  LogOut,
  MessageSquare,
  MessageSquareOff,
  Mic,
  Minus,
  Move,
  Orbit,
  Palette,
  Pause,
  Play,
  Plus,
  SkipBack,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Subtitles,
  Terminal,
  Trash2,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { EffectsPanel } from './components/EffectsPanel';
import { AnimationPicker } from './components/AnimationPicker';
import { AuthPage } from './components/AuthPage';
import { ExportModal } from './components/ExportModal';
import { HomeHub } from './components/HomeHub';
import { McpModal } from './components/McpModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { SceneModelerPanel } from './components/SceneModelerPanel';
import { StudioViewport } from './components/StudioViewport';
import { TextureStudio } from './components/TextureStudio';
import { TimelinePro } from './components/TimelinePro';
import { VoiceSubtitleStudio } from './components/VoiceSubtitleStudio';
import { supabaseClient } from './lib/supabase';
import { pushProjectToCloud, syncProjectsWithCloud } from './supabase/projectSync';
import {
  ANIMATION_OPTIONS,
  BOTTOM_STYLE_OPTIONS,
  CAMERA_PRESETS,
  DEFAULT_PROJECT,
  EXPRESSION_OPTIONS,
  FILTER_OPTIONS,
  GLASSES_OPTIONS,
  HAIR_COLOR_PALETTE,
  HAIR_OPTIONS,
  HAT_OPTIONS,
  LIGHTING_OPTIONS,
  PANTS_PALETTE,
  PATTERN_OPTIONS,
  PROP_OPTIONS,
  SCENE_OPTIONS,
  SFX_CATALOG,
  SHIRT_PALETTE,
  SHOE_PALETTE,
  SKIN_PALETTE,
  SUBTITLE_STYLE_OPTIONS,
  TRANSITION_OPTIONS,
  VFX_CATALOG,
  WEATHER_OPTIONS,
  createNewCharacter,
  createNewProjectFromScratch,
  createSceneObject,
  createSceneObjectFromAsset,
} from './data/presets';
import {
  CAMERA_MOVE_OPTIONS,
  CAMERA_SHOT_TYPES,
} from './lib/cameraShots';
import {
  createShotFromPreset,
  getSceneShots,
  hasSceneVideoOverride,
  isGlobalAudioClip,
  packClipsSequential,
  resolveEffectiveVisualSettings,
} from './lib/projectHelpers';
import {
  attachVsCodePreviewBridge,
  isVsCodeViewerMode,
  sendCapturedPngToVsCode,
  sendFeedbackToVsCode,
} from './lib/vscodeBridge';
import { ViewerShell } from './components/ViewerShell';
import type { AiActivityEvent, CameraFocusPart, ViewerFeedbackNote } from './types/studio';
import {
  LOCAL_OWNER_ID,
  deleteProject,
  deleteSavedAsset,
  deleteSavedCharacter,
  deleteSavedTexture,
  getMediaBlob,
  listProjects,
  listSavedAssets,
  listSavedCharacters,
  listSavedTextures,
  saveAssetToLibrary,
  saveCharacterToLibrary,
  saveMediaBlob,
  saveProject,
  saveTextureToLibrary,
} from './db/indexedDb';
import type { EngineCallbacks, ModelingView, StudioEngine } from './three/StudioEngine';
import type {
  AspectFormat,
  AudioClip,
  BubbleScreenProjection,
  CameraMoveType,
  CameraShot,
  CameraShotTransition,
  CameraShotType,
  CameraSnapshot,
  CameraKeyframe,
  CharacterActionClip,
  CharacterConfig,
  CharacterVoiceProfile,
  ClipboardClip,
  ExportBitrateQuality,
  ExportFps,
  SavedAssetRecord,
  SavedCharacterRecord,
  SavedTextureRecord,
  SceneCharacterState,
  SceneItem,
  SceneObject,
  SceneObjectType,
  SceneVideoOverrides,
  SfxId,
  StudioProject,
  SubtitleItem,
  TimelineClipRef,
  TransitionOverlayState,
  TransitionType,
  VfxClip,
  VfxType,
  VoiceRecordingState,
  WorkspaceMode,
} from './types/studio';

const MAX_VIDEO_DURATION = 65;
const AUTH_ENABLED = import.meta.env.VITE_AUTH_ENABLED === 'true';
const DEFAULT_SCENE_CAMERA: CameraSnapshot = {
  position: [0.3, 3, 14.5],
  target: [0, 1.85, -4],
  fov: 48,
};

function buildCharacterState(c: CharacterConfig, visible = true): SceneCharacterState {
  return {
    x: c.x,
    z: c.z,
    rotationY: c.rotationY,
    walkSpeed: c.walkSpeed,
    scale: c.scale,
    animation: c.animation,
    expression: c.expression,
    visible,
  };
}

function buildDefaultCharacterStates(chars: CharacterConfig[]): Record<string, SceneCharacterState> {
  const states: Record<string, SceneCharacterState> = {};
  for (const c of chars) {
    states[c.id] = buildCharacterState(c, true);
  }
  return states;
}

function getSceneCharState(scene: SceneItem | undefined, ch: CharacterConfig): SceneCharacterState {
  if (scene?.characterStates?.[ch.id]) {
    return scene.characterStates[ch.id];
  }
  return buildCharacterState(ch, !scene?.characterStates);
}

/**
 * Packs scenes tightly end-to-end starting at 0s so there is NEVER a gap or overlap.
 * Total video duration adjusts cleanly to match the last scene's end (min 4s, max MAX_VIDEO_DURATION).
 */
function packScenesTight(scenes: SceneItem[]): { scenes: SceneItem[]; duration: number } {
  if (!scenes || scenes.length === 0) {
    return { scenes: [], duration: 4 };
  }
  let cursor = 0;
  const packed = scenes.map((s) => {
    const rawSpan = Number(s.end) - Number(s.start);
    const span = Math.max(1.0, Number.isFinite(rawSpan) && rawSpan > 0 ? rawSpan : 4.0);
    const start = Number(cursor.toFixed(2));
    const end = Number(Math.min(MAX_VIDEO_DURATION, cursor + span).toFixed(2));
    const finalEnd = Math.max(start + 0.5, end);
    cursor = finalEnd;
    return {
      ...s,
      start,
      end: Number(finalEnd.toFixed(2)),
    };
  });
  return {
    scenes: packed,
    duration: Number(Math.max(4, Math.min(MAX_VIDEO_DURATION, cursor)).toFixed(2)),
  };
}

const AUTO_SHOT_LABEL_RE =
  /^(Large|Moyen|Amér\.|Gros|TGP|Épaule|2P|Plongée|C-Plon\.|Libre)\s+(\d+)$/;

function packSceneShotsInProject(
  shots: CameraShot[],
  sceneId: string,
  sceneDuration: number,
  preserveOrder = false
): CameraShot[] {
  const others = shots.filter((s) => s.sceneId !== sceneId);
  const current = shots.filter((s) => s.sceneId === sceneId);
  const packed = packClipsSequential(current, sceneDuration, 0.6, preserveOrder);
  return [...others, ...packed];
}

function packCharacterActionsInScene(
  clips: CharacterActionClip[],
  sceneId: string | undefined,
  sceneDuration: number,
  preserveOrder = false
): CharacterActionClip[] {
  if (!sceneId) return clips;
  const others = clips.filter((a) => a.sceneId !== sceneId);
  const current = clips.filter((a) => a.sceneId === sceneId);
  const packed = packClipsSequential(current, sceneDuration, 0.4, preserveOrder);
  return [...others, ...packed];
}

function scopeTimelineClips<T extends { id: string; start: number; end: number; sceneId?: string }>(
  clips: T[],
  scenes: SceneItem[],
  alreadyScoped: boolean
): T[] {
  return clips.flatMap((clip) => {
    if (alreadyScoped && clip.sceneId) return [clip];
    const matchingScenes = scenes.filter(
      (scene) => clip.start < scene.end && clip.end > scene.start
    );
    const targets = matchingScenes.length
      ? matchingScenes
      : [scenes.find((scene) => clip.start >= scene.start && clip.start < scene.end) ?? scenes[0]];
    return targets.map((scene, index) => ({
      ...clip,
      id: index === 0 ? clip.id : `${clip.id}-${scene.id}`,
      sceneId: scene.id,
      start: Number(Math.max(clip.start, scene.start) - scene.start > 0
        ? Math.max(clip.start, scene.start) - scene.start
        : 0),
      end: Number(Math.min(clip.end, scene.end) - scene.start),
    }));
  });
}

function cloneSceneTimelineContent(
  project: StudioProject,
  sourceSceneId: string,
  targetSceneId: string
): Partial<StudioProject> {
  const cloneClips = <T extends { id: string; sceneId?: string }>(clips: T[]) =>
    clips
      .filter((clip) => clip.sceneId === sourceSceneId)
      .map((clip) => ({
        ...clip,
        id: `${clip.id}-${targetSceneId}`,
        sceneId: targetSceneId,
      }));
  return {
    characters: project.characters.map((character) => ({
      ...character,
      actionClips: [...character.actionClips, ...cloneClips(character.actionClips)],
    })),
    subtitles: [...project.subtitles, ...cloneClips(project.subtitles)],
    audioClips: [
      ...project.audioClips,
      ...cloneClips(project.audioClips.filter((clip) => !isGlobalAudioClip(clip))),
    ],
    vfxClips: [...project.vfxClips, ...cloneClips(project.vfxClips)],
    cameraKeyframes: [...project.cameraKeyframes, ...cloneClips(project.cameraKeyframes)],
    cameraShots: [...(project.cameraShots || []), ...cloneClips(project.cameraShots || [])],
    sceneObjects: [...project.sceneObjects, ...cloneClips(project.sceneObjects)],
  };
}

function splitSceneTimelineContent(
  project: StudioProject,
  sourceSceneId: string,
  targetSceneId: string,
  splitTime: number
): Partial<StudioProject> {
  const splitClips = <T extends { id: string; sceneId?: string; start: number; end: number }>(
    clips: T[]
  ): T[] =>
    clips.flatMap((clip) => {
      if (clip.sceneId !== sourceSceneId) return [clip];
      const next: T[] = [];
      if (clip.start < splitTime) {
        next.push({ ...clip, end: Math.min(clip.end, splitTime) });
      }
      if (clip.end > splitTime) {
        const right = {
          ...clip,
          id: clip.start >= splitTime ? clip.id : `${clip.id}-${targetSceneId}`,
          sceneId: targetSceneId,
          start: Math.max(0, clip.start - splitTime),
          end: clip.end - splitTime,
        } as T;
        if ('offset' in clip && typeof clip.offset === 'number') {
          (right as T & { offset: number }).offset =
            clip.offset + Math.max(0, splitTime - clip.start);
        }
        next.push(right);
      }
      return next;
    });
  return {
    characters: project.characters.map((character) => ({
      ...character,
      actionClips: splitClips(character.actionClips),
    })),
    subtitles: splitClips(project.subtitles),
    audioClips: [
      ...project.audioClips.filter(isGlobalAudioClip),
      ...splitClips(project.audioClips.filter((clip) => !isGlobalAudioClip(clip))),
    ],
    vfxClips: splitClips(project.vfxClips),
    cameraKeyframes: project.cameraKeyframes.map((keyframe) =>
      keyframe.sceneId === sourceSceneId && keyframe.time >= splitTime
        ? {
            ...keyframe,
            id: `${keyframe.id}-${targetSceneId}`,
            sceneId: targetSceneId,
            time: keyframe.time - splitTime,
          }
        : keyframe
    ),
    cameraShots: splitClips(project.cameraShots || []),
    sceneObjects: [
      ...project.sceneObjects,
      ...project.sceneObjects
        .filter((object) => object.sceneId === sourceSceneId)
        .map((object) => ({
          ...object,
          id: `${object.id}-${targetSceneId}`,
          sceneId: targetSceneId,
        })),
    ],
  };
}

function hydrateProject(raw: Partial<StudioProject> | null | undefined): StudioProject {
  const base = JSON.parse(JSON.stringify(DEFAULT_PROJECT)) as StudioProject;
  if (!raw || typeof raw !== 'object') {
    const packed = packScenesTight(
      base.scenes.map((s) => ({
        ...s,
        characterStates: buildDefaultCharacterStates(base.characters),
      }))
    );
    base.scenes = packed.scenes.map((scene) => ({
      ...scene,
      camera: scene.camera ?? { ...DEFAULT_SCENE_CAMERA },
    }));
    base.duration = Math.max(base.duration, packed.duration);
    return hydrateProject(base);
  }
  const now = Date.now();
  const baseCharacters: CharacterConfig[] =
    Array.isArray(raw.characters) && raw.characters.length > 0
      ? raw.characters.map((c) => ({
          ...c,
          hat: c.hat ?? 'none',
          glasses: c.glasses ?? 'none',
          prop: c.prop ?? 'none',
          actionClips: Array.isArray(c.actionClips) ? c.actionClips : [],
        }))
      : base.characters;

  const duration = Math.min(
    MAX_VIDEO_DURATION,
    Number(raw.duration) > 0 ? Number(raw.duration) : base.duration
  );
  const scenes: SceneItem[] =
    Array.isArray(raw.scenes) && raw.scenes.length > 0
      ? raw.scenes.map((s) => {
          const states: Record<string, SceneCharacterState> = {};
          if (s.characterStates && typeof s.characterStates === 'object') {
            for (const [cid, st] of Object.entries(s.characterStates)) {
              if (st) states[cid] = { ...st };
            }
          } else {
            // Legacy project without per-scene states: give each scene its own independent copy
            Object.assign(states, buildDefaultCharacterStates(baseCharacters));
          }
          return {
            ...s,
            camera: s.camera ?? { ...DEFAULT_SCENE_CAMERA },
            transition: s.transition ?? 'fade',
            transitionDuration: s.transitionDuration ?? 0.45,
            busEnabled: s.busEnabled ?? true,
            motoEnabled: s.motoEnabled ?? true,
            carEnabled: s.carEnabled ?? true,
            crowdEnabled: s.crowdEnabled ?? true,
            characterStates: states,
          };
        })
      : [
          {
            id: `sc-${now}`,
            name: 'Scène principale',
            start: 0,
            end: duration,
            scenePreset: raw.scenePreset ?? 'avenue',
            lighting: raw.lighting ?? 'sun',
            weather: raw.weather ?? 'clear',
            transition: 'fade',
            transitionDuration: 0.45,
            camera: { ...DEFAULT_SCENE_CAMERA },
            busEnabled: raw.busEnabled ?? true,
            motoEnabled: raw.motoEnabled ?? true,
            carEnabled: raw.carEnabled ?? true,
            crowdEnabled: raw.crowdEnabled ?? true,
            characterStates: buildDefaultCharacterStates(baseCharacters),
          },
        ];

  const alreadyScoped = raw.timelineVersion === 2;
  const audioClips: AudioClip[] = Array.isArray(raw.audioClips)
    ? raw.audioClips
    : base.audioClips;
  const packedScenes = packScenesTight([...scenes].sort((a, b) => a.start - b.start));
  const cameraKeyframes: CameraKeyframe[] = (
    Array.isArray(raw.cameraKeyframes) ? raw.cameraKeyframes : base.cameraKeyframes
  ).map((keyframe) => {
    const scene =
      packedScenes.scenes.find((item) => item.id === keyframe.sceneId) ??
      packedScenes.scenes.find((item) => keyframe.time >= item.start && keyframe.time < item.end) ??
      packedScenes.scenes[packedScenes.scenes.length - 1];
    return {
      ...keyframe,
      sceneId: scene?.id,
      time: alreadyScoped || !scene ? keyframe.time : Number(Math.max(0, keyframe.time - scene.start).toFixed(2)),
    };
  });
  const subtitles = scopeTimelineClips(
    Array.isArray(raw.subtitles) ? raw.subtitles : base.subtitles,
    packedScenes.scenes,
    alreadyScoped
  );
  const rawGlobalAudio = audioClips.filter(isGlobalAudioClip).map((clip) => ({
    ...clip,
    scope: 'global' as const,
    sceneId: undefined,
  }));
  const scopedLocalAudio = scopeTimelineClips(
    audioClips.filter((clip) => !isGlobalAudioClip(clip)),
    packedScenes.scenes,
    alreadyScoped
  ).map((clip) => ({ ...clip, scope: clip.scope ?? ('scene' as const) }));
  const scopedAudioClips = [...rawGlobalAudio, ...scopedLocalAudio];
  const vfxClips = scopeTimelineClips(
    Array.isArray(raw.vfxClips) ? raw.vfxClips : [],
    packedScenes.scenes,
    alreadyScoped
  );
  const rawCameraShots: CameraShot[] = Array.isArray(raw.cameraShots)
    ? raw.cameraShots.filter((shot) => shot && packedScenes.scenes.some((s) => s.id === shot.sceneId))
    : [];
  const cameraShots: CameraShot[] = packedScenes.scenes.flatMap((scene) => {
    const scDur = Math.max(1, scene.end - scene.start);
    return packClipsSequential(
      rawCameraShots.filter((s) => s.sceneId === scene.id),
      scDur,
      0.6
    );
  });
  const scopedCharacters = alreadyScoped
    ? baseCharacters
    : baseCharacters.map((character) => ({
        ...character,
        actionClips: scopeTimelineClips(character.actionClips, packedScenes.scenes, false),
      }));
  const characters = scopedCharacters.map((character) => {
    const packedActions = packedScenes.scenes.flatMap((scene) => {
      const scDur = Math.max(1, scene.end - scene.start);
      return packClipsSequential(
        character.actionClips.filter((a) => a.sceneId === scene.id),
        scDur,
        0.4
      );
    });
    const unscoped = character.actionClips.filter(
      (a) => !a.sceneId || !packedScenes.scenes.some((s) => s.id === a.sceneId)
    );
    return { ...character, actionClips: [...unscoped, ...packedActions] };
  });
  const sceneObjects = alreadyScoped && Array.isArray(raw.sceneObjects)
    ? raw.sceneObjects
    : (Array.isArray(raw.sceneObjects) ? raw.sceneObjects : []).flatMap((object) =>
        packedScenes.scenes.map((scene, index) => ({
          ...object,
          id: index === 0 ? object.id : `${object.id}-${scene.id}`,
          sceneId: scene.id,
        }))
      );

  return {
    ...base,
    ...raw,
    timelineVersion: 2,
    id: raw.id || `proj-${now}`,
    title: raw.title || base.title,
    createdAt: raw.createdAt || now,
    updatedAt: raw.updatedAt || now,
    duration: packedScenes.duration,
    musicDuckingEnabled: raw.musicDuckingEnabled ?? true,
    bubblesEnabled: raw.bubblesEnabled ?? true,
    subtitlesEnabled: raw.subtitlesEnabled ?? true,
    subtitleScale: raw.subtitleScale ?? 1.0,
    subtitlePositionY: raw.subtitlePositionY ?? 72,
    filterPreset: raw.filterPreset ?? 'none',
    brightness: raw.brightness ?? 1.0,
    contrast: raw.contrast ?? 1.0,
    saturation: raw.saturation ?? 1.0,
    vignette: raw.vignette ?? 0,
    exportQuality: raw.exportQuality ?? '720p',
    exportFps: raw.exportFps ?? 30,
    exportBitrateQuality: raw.exportBitrateQuality ?? 'high',
    scenes: packedScenes.scenes,
    sceneObjects,
    characters,
    audioClips: scopedAudioClips,
    vfxClips,
    subtitles,
    cameraKeyframes,
    cameraShots,
  };
}

function measureAudioDuration(file: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const el = new Audio();
    el.preload = 'metadata';
    el.onloadedmetadata = () => {
      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 4;
      URL.revokeObjectURL(url);
      resolve(Number(dur.toFixed(2)));
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(4);
    };
    el.src = url;
  });
}

export default function App() {
  const [screen, setScreen] = useState<'home' | 'studio'>('home');
  const [authReady, setAuthReady] = useState(!AUTH_ENABLED);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState('');
  const activeOwnerId = AUTH_ENABLED ? (authUser?.id ?? null) : LOCAL_OWNER_ID;
  const [studioMode, setStudioMode] = useState<'editor' | 'render'>('editor');
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('montage');
  const isRenderMode = studioMode === 'render';
  const isModelingMode = workspaceMode === 'scene' && !isRenderMode;

  const [projects, setProjects] = useState<StudioProject[]>([]);
  const [savedCharacters, setSavedCharacters] = useState<SavedCharacterRecord[]>([]);
  const [savedAssets, setSavedAssets] = useState<SavedAssetRecord[]>([]);
  const [savedTextures, setSavedTextures] = useState<SavedTextureRecord[]>([]);
  const [dbReady, setDbReady] = useState(false);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<'syncing' | 'synced' | 'offline' | 'error'>('syncing');
  const [syncError, setSyncError] = useState('');
  const [isOnline, setIsOnline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine
  );

  const [project, setProject] = useState<StudioProject>(DEFAULT_PROJECT);
  const [historyPast, setHistoryPast] = useState<StudioProject[]>([]);
  const [historyFuture, setHistoryFuture] = useState<StudioProject[]>([]);

  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [viewerMode, setViewerMode] = useState<boolean>(() => isVsCodeViewerMode());
  const [aiFollowEnabled, setAiFollowEnabled] = useState<boolean>(true);
  const [lastActivity, setLastActivity] = useState<AiActivityEvent | null>(null);
  const [viewerNotes, setViewerNotes] = useState<ViewerFeedbackNote[]>([]);
  const [timelineOpen, setTimelineOpen] = useState(true);
  const [dragMode, setDragMode] = useState(false);
  const [modelingView, setModelingView] = useState<ModelingView>('perspective');

  const [selectedId, setSelectedId] = useState<string | null>(DEFAULT_PROJECT.characters[0]?.id ?? null);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const [selectedClip, setSelectedClip] = useState<TimelineClipRef | null>(null);
  const [editingSceneId, setEditingSceneId] = useState<string | null>(DEFAULT_PROJECT.scenes[0]?.id ?? null);
  const currentTimeRef = useRef(0);
  currentTimeRef.current = currentTime;
  const dragHistorySnapshotRef = useRef<StudioProject | null>(null);
  const transitionPreviewTimerRef = useRef<number | null>(null);
  const [clipboard, setClipboard] = useState<ClipboardClip | null>(null);
  const [mobileDrawer, setMobileDrawer] = useState<'none' | 'left' | 'right'>('none');
  const [voiceRecording, setVoiceRecording] = useState<VoiceRecordingState>({
    phase: 'idle',
    countdown: 0,
    startTime: 0,
    elapsed: 0,
  });
  const [bubble, setBubble] = useState<BubbleScreenProjection | null>(null);
  const [transitionOverlay, setTransitionOverlay] = useState<TransitionOverlayState>({
    type: 'none',
    amount: 0,
  });

  const [exportOpen, setExportOpen] = useState(false);
  const [mcpOpen, setMcpOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const engineRef = useRef<StudioEngine | null>(null);
  const projectRef = useRef<StudioProject>(project);
  const toastTimerRef = useRef<number | null>(null);
  const lastSpokenSubRef = useRef<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const syncLockRef = useRef(false);

  projectRef.current = project;

  useEffect(() => {
    if (isModelingMode) {
      setDragMode(true);
      setSelectedClip(null);
      if (playing) {
        engineRef.current?.setPlaying(false);
        setPlaying(false);
      }
    } else if (workspaceMode !== 'scene') {
      setDragMode(false);
    }
  }, [isModelingMode, playing, workspaceMode]);

  const handleWorkspaceModeChange = (mode: WorkspaceMode) => {
    setWorkspaceMode(mode);
    setDragMode(mode === 'scene');
    if (mode === 'scene') {
      setSelectedClip(null);
      if (playing) {
        engineRef.current?.setPlaying(false);
        setPlaying(false);
      }
    } else if (mode === 'scenes') {
      const scene = project.scenes.find(
        (item) => currentTime >= item.start && currentTime < item.end
      ) ?? project.scenes[0];
      setEditingSceneId(scene?.id ?? null);
      setSelectedClip(null);
    } else {
      setSelectedClip(null);
    }
  };

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const persistLibraryRecord = async (
    operation: () => Promise<void>,
    failureMessage: string
  ): Promise<boolean> => {
    try {
      await operation();
      return true;
    } catch (error) {
      setSyncStatus('error');
      setSyncError(error instanceof Error ? error.message : failureMessage);
      notify(failureMessage);
      return false;
    }
  };

  useEffect(() => {
    if (!AUTH_ENABLED) {
      setAuthReady(true);
      return;
    }
    if (!supabaseClient) {
      setAuthReady(true);
      return;
    }
    let active = true;
    const applySession = (session: { user: User } | null) => {
      if (!active) return;
      setAuthUser(session?.user ?? null);
      if (session?.user) setAuthError('');
      setAuthReady(true);
    };

    const { data: { subscription } } = supabaseClient.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      // Avoid flashing login screen if a transient refresh event lacks a session before sign-out
      if (event === 'SIGNED_OUT') {
        applySession(null);
        return;
      }
      if (session || event === 'INITIAL_SESSION') {
        applySession(session);
      }
    });

    void supabaseClient.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) throw error;
      applySession(data.session);
    }).catch((error: unknown) => {
      if (!active) return;
      setAuthError(error instanceof Error ? error.message : 'La session Supabase est inaccessible.');
      setAuthReady(true);
    });

    const handleVisibility = () => {
      if (document.visibilityState !== 'visible' || !supabaseClient) return;
      void supabaseClient.auth.getSession().then(({ data }) => {
        if (!active || !data.session) return;
        setAuthUser((prev) => (prev?.id === data.session?.user.id ? prev : data.session?.user ?? null));
      });
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      subscription.unsubscribe();
    };
  }, []);

  const persistActiveProject = useCallback(async (ownerId: string) => {
    const current = { ...projectRef.current, updatedAt: Date.now() };
    await saveProject(current, ownerId);
    setProjects((prev) => {
      const exists = prev.some((saved) => saved.id === current.id);
      const next = exists
        ? prev.map((saved) => (saved.id === current.id ? current : saved))
        : [current, ...prev];
      return next.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    });
    if (!AUTH_ENABLED) {
      setSyncStatus('synced');
      setSyncError('');
      return;
    }
    if (!navigator.onLine) {
      setSyncStatus('offline');
      return;
    }
    setSyncStatus('syncing');
    try {
      await pushProjectToCloud(ownerId, current);
      setSyncStatus('synced');
      setSyncError('');
    } catch (error) {
      setSyncStatus(navigator.onLine ? 'error' : 'offline');
      setSyncError(error instanceof Error ? error.message : 'La synchronisation a échoué.');
    }
  }, []);

  const syncNow = useCallback(async (ownerId: string) => {
    if (!AUTH_ENABLED) {
      setSyncStatus('synced');
      setSyncError('');
      return;
    }
    if (!navigator.onLine) {
      setSyncStatus('offline');
      return;
    }
    if (syncLockRef.current) return;
    syncLockRef.current = true;
    setSyncStatus('syncing');
    setSyncError('');
    try {
      if (screen === 'studio') await persistActiveProject(ownerId);
      const syncedProjects = await syncProjectsWithCloud(ownerId);
      if (activeOwnerId === ownerId) {
        setProjects(syncedProjects);
        setSyncStatus('synced');
      }
    } catch (error) {
      if (activeOwnerId === ownerId) {
        setSyncStatus(navigator.onLine ? 'error' : 'offline');
        setSyncError(error instanceof Error ? error.message : 'La synchronisation a échoué.');
      }
    } finally {
      syncLockRef.current = false;
    }
  }, [activeOwnerId, persistActiveProject, screen]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (AUTH_ENABLED && activeOwnerId) void syncNow(activeOwnerId);
    };
    const handleOffline = () => {
      setIsOnline(false);
      if (AUTH_ENABLED && activeOwnerId) setSyncStatus('offline');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [activeOwnerId, syncNow]);

  // Load this user's local cache first, then reconcile it with their cloud projects.
  useEffect(() => {
    const ownerId = activeOwnerId;
    setDbReady(false);
    setLoadedUserId(null);
    setProjects([]);
    setScreen('home');
    if (!ownerId) return;
    let active = true;
    (async () => {
      try {
        let projs = await listProjects(ownerId);
        if (!active) return;
        if (AUTH_ENABLED && navigator.onLine) {
          setSyncStatus('syncing');
          setSyncError('');
          try {
            projs = await syncProjectsWithCloud(ownerId);
            if (!active) return;
            setSyncStatus('synced');
          } catch (error) {
            if (!active) return;
            setSyncStatus(navigator.onLine ? 'error' : 'offline');
            setSyncError(error instanceof Error ? error.message : 'La synchronisation a échoué.');
          }
        } else {
          setSyncStatus(AUTH_ENABLED ? 'offline' : 'synced');
        }
        if (projs.length === 0) {
          let legacyRaw: string | null = null;
          try {
            legacyRaw =
              localStorage.getItem('kinoblok_studio_project_v2') ||
              localStorage.getItem('kinoblok_studio_project_v1');
          } catch {
            // IndexedDB remains available when browser storage policies block localStorage.
          }
          const seed = legacyRaw
            ? hydrateProject(JSON.parse(legacyRaw))
            : hydrateProject(DEFAULT_PROJECT);
          await saveProject(seed, ownerId);
          if (!active) return;
          projs = [seed];
          if (AUTH_ENABLED && navigator.onLine) {
            try {
              await pushProjectToCloud(ownerId, seed);
              setSyncStatus('synced');
              setSyncError('');
            } catch (error) {
              if (!active) return;
              setSyncStatus(navigator.onLine ? 'error' : 'offline');
              setSyncError(error instanceof Error ? error.message : 'La synchronisation a échoué.');
            }
          } else {
            setSyncStatus(AUTH_ENABLED ? 'offline' : 'synced');
          }
        }
        projs = projs.map((p) => hydrateProject(p));
        const chars = await listSavedCharacters(ownerId);
        const assets = await listSavedAssets(ownerId);
        const texs = await listSavedTextures(ownerId);
        if (!active) return;
        setProjects(projs);
        setProject(projs[0]);
        setSelectedId(projs[0].characters[0]?.id ?? null);
        setSavedCharacters(chars);
        setSavedAssets(assets);
        setSavedTextures(texs);
        setLoadedUserId(ownerId);
        setDbReady(true);
      } catch (error) {
        if (!active) return;
        setProjects([hydrateProject(DEFAULT_PROJECT)]);
        setLoadedUserId(ownerId);
        setSyncStatus('error');
        setSyncError(error instanceof Error ? error.message : 'Impossible de charger les données locales.');
        setDbReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeOwnerId]);

  useEffect(() => {
    if (!AUTH_ENABLED || !activeOwnerId || !dbReady || loadedUserId !== activeOwnerId || screen !== 'home' || !isOnline) return;
    void syncNow(activeOwnerId);
  }, [activeOwnerId, dbReady, isOnline, loadedUserId, screen, syncNow]);

  // Save locally first; a failed cloud request is retried by the next sync.
  useEffect(() => {
    const ownerId = activeOwnerId;
    if (!ownerId || !dbReady || loadedUserId !== ownerId || screen !== 'studio') return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(async () => {
      const updated = { ...projectRef.current, updatedAt: Date.now() };
      try {
        await saveProject(updated, ownerId);
        setProjects((prev) => {
          const exists = prev.some((p) => p.id === updated.id);
          const next = exists
            ? prev.map((p) => (p.id === updated.id ? updated : p))
            : [updated, ...prev];
          return [...next].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        });
        if (!AUTH_ENABLED) {
          setSyncStatus('synced');
          return;
        }
        if (!navigator.onLine) {
          setSyncStatus('offline');
          return;
        }
        setSyncStatus('syncing');
        await pushProjectToCloud(ownerId, updated);
        setSyncStatus('synced');
        setSyncError('');
      } catch (error) {
        setSyncStatus(navigator.onLine ? 'error' : 'offline');
        setSyncError(error instanceof Error ? error.message : 'La sauvegarde du projet a échoué.');
      }
    }, 350);
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [activeOwnerId, dbReady, loadedUserId, project, screen]);

  // Preload media blobs into engine audio cache when opening a project
  const preloadProjectMedia = useCallback(async (proj: StudioProject) => {
    const engine = engineRef.current;
    if (!engine || !activeOwnerId) return;
    const ids = Array.from(new Set(proj.audioClips.map((c) => c.mediaId).filter(Boolean) as string[]));
    for (const id of ids) {
      try {
        const rec = await getMediaBlob(id, activeOwnerId);
        if (!rec) {
          notify(`Le média audio « ${id} » est absent de cette bibliothèque locale.`);
          continue;
        }
        await engine.preloadMediaBlob(id, rec.blob);
      } catch (error) {
        setSyncStatus('error');
        setSyncError(error instanceof Error ? error.message : 'Le média audio n’a pas pu être chargé.');
        notify(`Le média audio « ${id} » n’a pas pu être chargé.`);
      }
    }
  }, [activeOwnerId, notify]);

  const handleEngineReady = useCallback(
    (engine: StudioEngine | null) => {
      engineRef.current = engine;
      if (engine) {
        engine.setLoop(loop);
        void preloadProjectMedia(projectRef.current);
      }
    },
    [loop, preloadProjectMedia]
  );

  // Commit project changes with Undo/Redo snapshot
  const commitProject = useCallback((updater: (prev: StudioProject) => StudioProject, trackHistory = true) => {
    setProject((prev) => {
      const updated = updater(prev);
      const next = updated.duration > MAX_VIDEO_DURATION
        ? { ...updated, duration: MAX_VIDEO_DURATION }
        : updated;
      if (trackHistory) {
        setHistoryPast((past) => [...past.slice(-24), prev]);
        setHistoryFuture([]);
      }
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setHistoryFuture((f) => [projectRef.current, ...f.slice(0, 24)]);
      setProject(previous);
      return past.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistoryFuture((future) => {
      if (future.length === 0) return future;
      const next = future[0];
      setHistoryPast((p) => [...p.slice(-24), projectRef.current]);
      setProject(next);
      return future.slice(1);
    });
  }, []);

  // Optional French TTS during live playback if enabled
  useEffect(() => {
    if (!playing || !project.speechEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    const activeScene = project.scenes.find(
      (scene) => currentTime >= scene.start && currentTime < scene.end
    ) ?? project.scenes[project.scenes.length - 1];
    const sceneTime = activeScene ? currentTime - activeScene.start : currentTime;
    const activeSub = project.subtitles.find(
      (subtitle) =>
        subtitle.sceneId === activeScene?.id &&
        sceneTime >= subtitle.start &&
        sceneTime <= subtitle.end
    );
    if (activeSub && activeSub.id !== lastSpokenSubRef.current && activeSub.text.trim()) {
      lastSpokenSubRef.current = activeSub.id;
      window.speechSynthesis.cancel();
      const speaker = activeSub.speakerId
        ? project.characters.find((c) => c.id === activeSub.speakerId)
        : undefined;
      const vp = speaker?.voiceProfile;
      const utter = new SpeechSynthesisUtterance(activeSub.text);
      utter.lang = 'fr-FR';
      utter.rate = vp?.rate ?? 1.04;
      utter.pitch = vp?.pitch ?? 1.0;
      window.speechSynthesis.speak(utter);
    }
  }, [currentTime, playing, project.characters, project.scenes, project.speechEnabled, project.subtitles]);

  const handleSelectCharacter = useCallback((id: string | null) => {
    if (id) {
      setSelectedId(id);
      setSelectedClip(null);
    }
  }, []);

  const handleMoveCharacter = useCallback((id: string, x: number, z: number, sceneId?: string) => {
    setProject((prev) => {
      const targetScene =
        (sceneId ? prev.scenes.find((s) => s.id === sceneId) : undefined) ||
        prev.scenes.find((s) => currentTimeRef.current >= s.start && currentTimeRef.current < s.end) ||
        prev.scenes[prev.scenes.length - 1];
      if (!targetScene) {
        return {
          ...prev,
          characters: prev.characters.map((c) => (c.id === id ? { ...c, x, z } : c)),
        };
      }
      const ch = prev.characters.find((c) => c.id === id);
      if (!ch) return prev;
      return {
        ...prev,
        scenes: prev.scenes.map((s) => {
          if (s.id !== targetScene.id) return s;
          const prevStates = s.characterStates ? { ...s.characterStates } : buildDefaultCharacterStates(prev.characters);
          const cur = prevStates[id] ?? buildCharacterState(ch, true);
          prevStates[id] = { ...cur, x, z, visible: true };
          return { ...s, characterStates: prevStates };
        }),
      };
    });
  }, []);

  const handleExportComplete = useCallback(
    (blob: Blob, filename: string) => {
      setExporting(false);
      setExportProgress(1);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setExportOpen(false);
      notify('Vidéo exportée avec succès.');
    },
    [notify]
  );

  const handleSelectSceneObject = useCallback((id: string | null) => {
    setSelectedObjectId(id);
    if (id) {
      setSelectedId(null);
      setSelectedClip(null);
    }
  }, []);

  const handleMoveSceneObject = useCallback((id: string, x: number, z: number) => {
    setProject((prev) => ({
      ...prev,
      sceneObjects: (prev.sceneObjects || []).map((o) => (o.id === id ? { ...o, x, z } : o)),
    }));
  }, []);

  const handleSceneCameraChange = useCallback(
    (sceneId: string, camera: CameraSnapshot) => {
      commitProject((prev) => ({
        ...prev,
        scenes: prev.scenes.map((scene) =>
          scene.id === sceneId ? { ...scene, camera } : scene
        ),
      }), false);
    },
    [commitProject]
  );

  const engineCallbacks: EngineCallbacks = useMemo(
    () => ({
      onTimeUpdate: (t) => setCurrentTime(t),
      onPlayingChange: (p) => setPlaying(p),
      onSelectCharacter: (id) => {
        if (id) setSelectedObjectId(null);
        handleSelectCharacter(id);
      },
      onMoveCharacter: handleMoveCharacter,
      onSelectSceneObject: handleSelectSceneObject,
      onMoveSceneObject: handleMoveSceneObject,
      onCameraChange: handleSceneCameraChange,
      onBubbleUpdate: (b) => setBubble(b),
      onTransitionUpdate: (tr) => setTransitionOverlay(tr),
      onExportProgress: (p) => setExportProgress(p),
      onExportComplete: handleExportComplete,
      onExportError: (m) => {
        setExporting(false);
        setExportError(m);
      },
    }),
    [handleExportComplete, handleMoveCharacter, handleMoveSceneObject, handleSceneCameraChange, handleSelectCharacter, handleSelectSceneObject]
  );

  // Home Hub actions
  const handleGoHome = async () => {
    engineRef.current?.setPlaying(false);
    setPlaying(false);
    if (activeOwnerId) {
      try {
        await persistActiveProject(activeOwnerId);
      } catch (error) {
        setSyncStatus('error');
        setSyncError(error instanceof Error ? error.message : 'La sauvegarde locale a échoué.');
        notify('Le projet n’a pas pu être sauvegardé localement.');
        return;
      }
    }
    setScreen('home');
  };

  const handleSignOut = async () => {
    if (!AUTH_ENABLED || !supabaseClient) return;
    if (authUser && screen === 'studio') {
      try {
        await persistActiveProject(authUser.id);
      } catch (error) {
        setSyncStatus('error');
        setSyncError(error instanceof Error ? error.message : 'La sauvegarde locale a échoué.');
        return;
      }
    }
    const { error } = await supabaseClient.auth.signOut({ scope: 'local' });
    if (error) {
      notify(`Déconnexion impossible : ${error.message}`);
      return;
    }
    setScreen('home');
    setProjects([]);
  };

  const openProject = (proj: StudioProject) => {
    const hydrated = hydrateProject(proj);
    setProject(hydrated);
    setSelectedId(hydrated.characters[0]?.id ?? null);
    setEditingSceneId(hydrated.scenes[0]?.id ?? null);
    setSelectedClip(null);
    setCurrentTime(0);
    setPlaying(false);
    setHistoryPast([]);
    setHistoryFuture([]);
    setWorkspaceMode('montage');
    setScreen('studio');
  };

  useEffect(() => {
    return attachVsCodePreviewBridge({
      onLoadProject: (incoming, activity) => {
        const hydrated = hydrateProject(incoming);
        setProject(hydrated);
        setSelectedId((prev) =>
          prev && hydrated.characters.some((c) => c.id === prev)
            ? prev
            : hydrated.characters[0]?.id ?? null
        );
        setEditingSceneId((prev) =>
          prev && hydrated.scenes.some((s) => s.id === prev)
            ? prev
            : hydrated.scenes[0]?.id ?? null
        );
        setScreen('studio');
        if (activity) {
          setLastActivity(activity);
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
              engineRef.current?.focusOnActivity(activity);
            });
          });
        }
      },
      onActivity: (activity) => {
        setLastActivity(activity);
        engineRef.current?.focusOnActivity(activity);
      },
      onFocusPart: (charId, part, angle) => {
        engineRef.current?.focusCharacterPart(charId, part, angle ?? 'three_quarter', false);
      },
      onSetFollowAi: (enabled) => {
        setAiFollowEnabled(enabled);
        engineRef.current?.setAiFollowEnabled(enabled);
      },
      onSetViewerMode: (enabled) => {
        setViewerMode(enabled);
      },
      onInspectCharacter: (charId) => {
        return engineRef.current?.inspectCharacterRig(charId) ?? null;
      },
      onCaptureAngles: (targetId, angles) => {
        return engineRef.current?.captureMultiAngleSnapshots(targetId, angles) ?? [];
      },
      onCapturePng: () => engineRef.current?.capturePng(),
      onSeek: (time) => {
        engineRef.current?.setPlaying(false);
        engineRef.current?.seek(time);
      },
    });
  }, []);

  const handleCreateProject = async (title: string, format: AspectFormat, templateId: string) => {
    if (!activeOwnerId) return;
    const created = createNewProjectFromScratch(title, format, templateId);
    try {
      await saveProject(created, activeOwnerId);
    } catch (error) {
      setSyncStatus('error');
      setSyncError(error instanceof Error ? error.message : 'Impossible de sauvegarder le projet localement.');
      return;
    }
    setProjects((prev) => [created, ...prev]);
    openProject(created);
    notify(`Projet « ${created.title} » créé.`);
  };

  const handleDuplicateProject = async (proj: StudioProject) => {
    if (!activeOwnerId) return;
    const now = Date.now();
    const copy: StudioProject = {
      ...JSON.parse(JSON.stringify(proj)),
      id: `proj-${now}-${Math.floor(Math.random() * 1000)}`,
      title: `${proj.title} (copie)`,
      createdAt: now,
      updatedAt: now,
    };
    try {
      await saveProject(copy, activeOwnerId);
    } catch (error) {
      setSyncStatus('error');
      setSyncError(error instanceof Error ? error.message : 'Impossible de sauvegarder la copie localement.');
      return;
    }
    setProjects((prev) => [copy, ...prev]);
    notify('Projet dupliqué.');
    if (!AUTH_ENABLED) {
      setSyncStatus('synced');
    } else if (navigator.onLine) {
      try {
        setSyncStatus('syncing');
        await pushProjectToCloud(activeOwnerId, copy);
        setSyncStatus('synced');
        setSyncError('');
      } catch (error) {
        setSyncStatus(navigator.onLine ? 'error' : 'offline');
        setSyncError(error instanceof Error ? error.message : 'La copie n’a pas pu être synchronisée.');
      }
    } else {
      setSyncStatus('offline');
    }
  };

  const handleDeleteProject = async (id: string) => {
    if (!activeOwnerId) return;
    try {
      await deleteProject(id, activeOwnerId);
    } catch (error) {
      setSyncStatus('error');
      setSyncError(error instanceof Error ? error.message : 'Impossible de supprimer le projet localement.');
      return;
    }
    setProjects((prev) => prev.filter((p) => p.id !== id));
    if (AUTH_ENABLED) {
      if (navigator.onLine) void syncNow(activeOwnerId);
      else setSyncStatus('offline');
    }
    notify('Projet supprimé.');
  };

  const handleImportJsonProject = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      if (!activeOwnerId) return;
      let parsed: StudioProject;
      try {
        parsed = hydrateProject(JSON.parse(String(reader.result)));
        parsed.id = `proj-${Date.now()}`;
      } catch {
        notify('Fichier JSON invalide.');
        return;
      }
      try {
        await saveProject(parsed, activeOwnerId);
        setProjects((prev) => [parsed, ...prev]);
        openProject(parsed);
        notify('Projet JSON importé.');
      } catch (error) {
        setSyncStatus('error');
        setSyncError(error instanceof Error ? error.message : 'Impossible de sauvegarder le projet importé.');
      }
    };
    reader.readAsText(file);
  };

  const handleExportProjectJson = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'neobloc'}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    notify('Sauvegarde JSON téléchargée.');
  };

  // Scene editing is pinned to one scene; the montage follows the playhead.
  const activeScene = useMemo<SceneItem | undefined>(() => {
    if (workspaceMode === 'scenes') {
      return project.scenes.find((scene) => scene.id === editingSceneId) ?? project.scenes[0];
    }
    return (
      project.scenes.find((s) => currentTime >= s.start && currentTime < s.end) ||
      project.scenes[project.scenes.length - 1]
    );
  }, [project.scenes, workspaceMode, editingSceneId, currentTime]);
  const playheadScene =
    project.scenes.find((scene) => currentTime >= scene.start && currentTime < scene.end) ??
    project.scenes[project.scenes.length - 1];
  const sceneDuration = activeScene ? activeScene.end - activeScene.start : project.duration;
  const sceneLocalTime = activeScene
    ? Math.min(sceneDuration, Math.max(0, currentTime - activeScene.start))
    : currentTime;

  useEffect(() => {
    engineRef.current?.setPlaybackRange(
      workspaceMode === 'scenes' && activeScene
        ? { start: activeScene.start, end: activeScene.end }
        : null
    );
  }, [workspaceMode, activeScene?.id, activeScene?.start, activeScene?.end]);

  // Character CRUD & IndexedDB Library (appearance is shared; position/pose/presence are per-scene!)
  const selectedChar = project.characters.find((c) => c.id === selectedId);
  const activeCharState = selectedChar ? getSceneCharState(activeScene, selectedChar) : undefined;

  const updateChar = (id: string, patch: Partial<CharacterConfig>) => {
    commitProject((prev) => ({
      ...prev,
      characters: prev.characters.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const updateSceneChar = (sceneId: string, charId: string, patch: Partial<SceneCharacterState>) => {
    commitProject((prev) => {
      const ch = prev.characters.find((c) => c.id === charId);
      if (!ch) return prev;
      return {
        ...prev,
        scenes: prev.scenes.map((s) => {
          if (s.id !== sceneId) return s;
          const nextStates = s.characterStates ? { ...s.characterStates } : buildDefaultCharacterStates(prev.characters);
          const cur = nextStates[charId] ?? buildCharacterState(ch, true);
          nextStates[charId] = { ...cur, ...patch };
          return { ...s, characterStates: nextStates };
        }),
      };
    });
  };

  const importCharacterIntoScene = (charId: string, targetSceneId: string, fromSceneId?: string) => {
    const ch = project.characters.find((c) => c.id === charId);
    const target = project.scenes.find((s) => s.id === targetSceneId);
    if (!ch || !target) return;
    const source = fromSceneId
      ? project.scenes.find((s) => s.id === fromSceneId)
      : project.scenes.find((s) => s.id !== targetSceneId && s.characterStates?.[charId]?.visible);
    const baseState = source?.characterStates?.[charId]
      ? { ...source.characterStates[charId], visible: true }
      : buildCharacterState(ch, true);
    commitProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s) => {
        if (s.id !== targetSceneId) return s;
        const nextStates = s.characterStates ? { ...s.characterStates } : buildDefaultCharacterStates(prev.characters);
        nextStates[charId] = baseState;
        return { ...s, characterStates: nextStates };
      }),
    }));
    setSelectedId(charId);
    notify(`${ch.name} importé dans « ${target.name} » (déplacement indépendant).`);
  };

  const removeCharacterFromScene = (charId: string, targetSceneId: string) => {
    const ch = project.characters.find((c) => c.id === charId);
    const target = project.scenes.find((s) => s.id === targetSceneId);
    if (!ch || !target) return;
    commitProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s) => {
        if (s.id !== targetSceneId) return s;
        const nextStates = s.characterStates ? { ...s.characterStates } : buildDefaultCharacterStates(prev.characters);
        const cur = nextStates[charId] ?? buildCharacterState(ch, true);
        nextStates[charId] = { ...cur, visible: false };
        return { ...s, characterStates: nextStates };
      }),
    }));
    notify(`${ch.name} retiré de « ${target.name} » (gardé dans les autres scènes).`);
  };

  const addCharacter = () => {
    const ch = createNewCharacter(project.characters.length);
    const targetSceneId = activeScene?.id;
    commitProject((prev) => ({
      ...prev,
      characters: [...prev.characters, ch],
      scenes: prev.scenes.map((s) => {
        const nextStates = s.characterStates ? { ...s.characterStates } : buildDefaultCharacterStates(prev.characters);
        nextStates[ch.id] = buildCharacterState(ch, s.id === targetSceneId);
        return { ...s, characterStates: nextStates };
      }),
    }));
    setSelectedId(ch.id);
    setSelectedClip(null);
    notify(`${ch.name} ajouté à « ${activeScene?.name ?? 'la scène'} ».`);
  };

  const duplicateCharacter = (ch: CharacterConfig) => {
    const curState = getSceneCharState(activeScene, ch);
    const copy: CharacterConfig = {
      ...JSON.parse(JSON.stringify(ch)),
      id: `char-${Date.now()}`,
      name: `${ch.name} 2`,
      x: Number((curState.x + 1.2).toFixed(2)),
      z: curState.z,
      rotationY: curState.rotationY,
      scale: curState.scale,
      animation: curState.animation,
      expression: curState.expression,
    };
    const targetSceneId = activeScene?.id;
    commitProject((prev) => ({
      ...prev,
      characters: [...prev.characters, copy],
      scenes: prev.scenes.map((s) => {
        const nextStates = s.characterStates ? { ...s.characterStates } : buildDefaultCharacterStates(prev.characters);
        nextStates[copy.id] = buildCharacterState(copy, s.id === targetSceneId);
        return { ...s, characterStates: nextStates };
      }),
    }));
    setSelectedId(copy.id);
    notify('Acteur dupliqué dans cette scène.');
  };

  const removeCharacter = (id: string) => {
    if (project.characters.length <= 1) return;
    commitProject((prev) => {
      const next = prev.characters.filter((c) => c.id !== id);
      if (selectedId === id) setSelectedId(next[0]?.id ?? null);
      return {
        ...prev,
        characters: next,
        scenes: prev.scenes.map((s) => {
          if (!s.characterStates) return s;
          const nextStates = { ...s.characterStates };
          delete nextStates[id];
          return { ...s, characterStates: nextStates };
        }),
      };
    });
  };

  const saveCharToDb = async (ch: CharacterConfig) => {
    const rec: SavedCharacterRecord = {
      id: `lib-char-${Date.now()}`,
      name: ch.name,
      savedAt: Date.now(),
      config: JSON.parse(JSON.stringify(ch)),
    };
    if (!activeOwnerId) return;
    if (
      !(await persistLibraryRecord(
        () => saveCharacterToLibrary(rec, activeOwnerId),
        'Le personnage n’a pas pu être enregistré.'
      ))
    ) {
      return;
    }
    setSavedCharacters((prev) => [rec, ...prev]);
    notify(`${ch.name} enregistré dans votre bibliothèque.`);
  };

  const importSavedCharToScene = (rec: SavedCharacterRecord) => {
    const ch: CharacterConfig = {
      ...JSON.parse(JSON.stringify(rec.config)),
      id: `char-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      x: 0.4,
      z: 2.2,
    };
    const targetSceneId = activeScene?.id;
    commitProject((prev) => ({
      ...prev,
      characters: [...prev.characters, ch],
      scenes: prev.scenes.map((s) => {
        const nextStates = s.characterStates ? { ...s.characterStates } : buildDefaultCharacterStates(prev.characters);
        nextStates[ch.id] = buildCharacterState(ch, s.id === targetSceneId);
        return { ...s, characterStates: nextStates };
      }),
    }));
    setSelectedId(ch.id);
    notify(`${rec.name} ajouté à « ${activeScene?.name ?? 'la scène'} ».`);
  };

  const handleDeleteSavedChar = async (id: string) => {
    if (!activeOwnerId) return;
    if (
      !(await persistLibraryRecord(
        () => deleteSavedCharacter(id, activeOwnerId),
        'Le personnage n’a pas pu être supprimé.'
      ))
    ) {
      return;
    }
    setSavedCharacters((prev) => prev.filter((c) => c.id !== id));
  };

  const handleSaveCharacterRecord = async (record: SavedCharacterRecord) => {
    if (!activeOwnerId) return;
    if (
      !(await persistLibraryRecord(
        () => saveCharacterToLibrary(record, activeOwnerId),
        'Le personnage n’a pas pu être enregistré.'
      ))
    ) {
      return;
    }
    setSavedCharacters((prev) => {
      const exists = prev.some((c) => c.id === record.id);
      return exists ? prev.map((c) => (c.id === record.id ? record : c)) : [record, ...prev];
    });
  };

  const handleSaveAssetRecord = async (record: SavedAssetRecord) => {
    if (!activeOwnerId) return;
    if (
      !(await persistLibraryRecord(
        () => saveAssetToLibrary(record, activeOwnerId),
        'La ressource n’a pas pu être enregistrée.'
      ))
    ) {
      return;
    }
    setSavedAssets((prev) => {
      const exists = prev.some((a) => a.id === record.id);
      return exists ? prev.map((a) => (a.id === record.id ? record : a)) : [record, ...prev];
    });
  };

  const handleDeleteSavedAsset = async (id: string) => {
    if (!activeOwnerId) return;
    if (
      !(await persistLibraryRecord(
        () => deleteSavedAsset(id, activeOwnerId),
        'La ressource n’a pas pu être supprimée.'
      ))
    ) {
      return;
    }
    setSavedAssets((prev) => prev.filter((a) => a.id !== id));
  };

  // Texture Studio IndexedDB handlers
  const handleApplyCustomTexture = (dataUrl: string, primaryColor: string) => {
    if (!selectedChar) return;
    updateChar(selectedChar.id, {
      shirtPattern: 'custom',
      shirtColor: primaryColor,
      customShirtDataUrl: dataUrl,
    });
  };

  const handleSaveTextureToDb = async (name: string, dataUrl: string, primaryColor: string) => {
    const rec: SavedTextureRecord = {
      id: `tex-${Date.now()}`,
      name,
      savedAt: Date.now(),
      dataUrl,
      primaryColor,
    };
    if (!activeOwnerId) return;
    if (
      !(await persistLibraryRecord(
        () => saveTextureToLibrary(rec, activeOwnerId),
        'La texture n’a pas pu être enregistrée.'
      ))
    ) {
      return;
    }
    setSavedTextures((prev) => [rec, ...prev]);
    notify(`Texture « ${name} » enregistrée.`);
  };

  const handleDeleteSavedTexture = async (id: string) => {
    if (!activeOwnerId) return;
    if (
      !(await persistLibraryRecord(
        () => deleteSavedTexture(id, activeOwnerId),
        'La texture n’a pas pu être supprimée.'
      ))
    ) {
      return;
    }
    setSavedTextures((prev) => prev.filter((t) => t.id !== id));
  };

  // Voiceover & Audio Clip handlers
  const handleImportAudioClip = async (
    file: File,
    kind: 'music' | 'voiceover',
    scope: 'scene' | 'global' = kind === 'music' ? 'global' : 'scene',
    speakerId?: string
  ) => {
    if (!activeOwnerId) return;
    const mediaId = `med-${Date.now()}`;
    const dur = await measureAudioDuration(file);
    if (
      !(await persistLibraryRecord(
        () => saveMediaBlob({
      id: mediaId,
      name: file.name,
      mimeType: file.type || 'audio/mpeg',
      duration: dur,
      blob: file,
      savedAt: Date.now(),
        }, activeOwnerId),
        'Le fichier audio n’a pas pu être enregistré localement.'
      ))
    ) {
      return;
    }
    await engineRef.current?.preloadMediaBlob(mediaId, file);

    const isGlobal = kind === 'music' && scope === 'global';
    const maxDur = isGlobal ? project.duration : sceneDuration;
    const baseTime = isGlobal ? Math.max(0, currentTime) : Math.max(0, sceneLocalTime);
    const start = Number(Math.min(baseTime, Math.max(0, maxDur - 0.5)).toFixed(2));
    const end = Number(Math.min(maxDur, start + dur).toFixed(2));
    const clip: AudioClip = {
      id: `aud-${Date.now()}`,
      sceneId: isGlobal ? undefined : activeScene?.id,
      scope: isGlobal ? 'global' : 'scene',
      speakerId: kind === 'voiceover' ? speakerId || undefined : undefined,
      name: file.name.replace(/\.[^.]+$/, ''),
      kind,
      start,
      end: Math.max(start + 0.5, end),
      offset: 0,
      volume: kind === 'voiceover' ? 0.95 : 0.65,
      fadeIn: isGlobal ? 0.35 : 0.05,
      fadeOut: isGlobal ? 0.8 : 0.08,
      mediaId,
      color: kind === 'voiceover' ? '#14b8a6' : '#0ea5e9',
    };
    commitProject((prev) => ({
      ...prev,
      audioEnabled: true,
      audioClips: [...prev.audioClips, clip],
    }));
    setSelectedClip({ kind: 'audio', id: clip.id });
    notify(
      isGlobal
        ? `Musique globale « ${clip.name} » ajoutée au montage.`
        : `Audio « ${clip.name} » ajouté à la scène.`
    );
  };

  const handleSaveRecordedVoiceover = async (
    blob: Blob,
    dur: number,
    startAt: number,
    speakerId?: string
  ) => {
    if (!activeOwnerId) return;
    const mediaId = `vo-${Date.now()}`;
    if (
      !(await persistLibraryRecord(
        () => saveMediaBlob({
      id: mediaId,
      name: 'Voix off micro',
      mimeType: blob.type || 'audio/webm',
      duration: dur,
      blob,
      savedAt: Date.now(),
        }, activeOwnerId),
        'La voix off n’a pas pu être enregistrée localement.'
      ))
    ) {
      return;
    }
    await engineRef.current?.preloadMediaBlob(mediaId, blob);

    const start = Number(Math.max(0, Math.min(sceneDuration - 0.5, startAt)).toFixed(2));
    const end = Number(Math.min(sceneDuration, start + dur).toFixed(2));
    const speakerName = speakerId
      ? project.characters.find((c) => c.id === speakerId)?.name
      : undefined;
    const clip: AudioClip = {
      id: `aud-${Date.now()}`,
      sceneId: activeScene?.id,
      scope: 'scene',
      speakerId: speakerId || undefined,
      name: speakerName ? `Voix ${speakerName} (${start}s)` : `Voix off (${start}s)`,
      kind: 'voiceover',
      start,
      end: Math.min(sceneDuration, Math.max(start + 0.6, end)),
      offset: 0,
      volume: 1.0,
      fadeIn: 0.04,
      fadeOut: 0.08,
      mediaId,
      color: '#14b8a6',
    };
    commitProject((prev) => ({
      ...prev,
      audioEnabled: true,
      audioClips: [...prev.audioClips, clip],
    }));
    setSelectedClip({ kind: 'audio', id: clip.id });
    notify('Voix off enregistrée et liée à la synchronisation des lèvres.');
  };

  const handleGenerateAutoSubtitles = (script: string, speakerId: string, startAt: number) => {
    const lines = script
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const startBase = Math.max(0, Math.min(sceneDuration - 1, startAt));
    const remaining = Math.max(1, sceneDuration - startBase);
    const totalChars = lines.reduce((acc, l) => acc + Math.max(8, l.length), 0);
    let cursor = startBase;
    const generated: SubtitleItem[] = lines.map((line, i) => {
      const share = (Math.max(8, line.length) / totalChars) * remaining;
      const segStart = Number(cursor.toFixed(2));
      const segEnd = Number(Math.min(sceneDuration, cursor + share).toFixed(2));
      cursor = segEnd;
      return {
        id: `auto-sub-${Date.now()}-${i}`,
        sceneId: activeScene?.id,
        text: line,
        start: segStart,
        end: Math.min(sceneDuration, Math.max(segStart + 0.3, segEnd)),
        style: i % 2 === 0 ? 'tiktok-yellow' : 'white-pop',
        positionY: 72,
        speakerId: speakerId || undefined,
        showBubble: Boolean(speakerId),
        karaoke: true,
      };
    });

    commitProject((prev) => ({
      ...prev,
      subtitles: [...prev.subtitles, ...generated],
    }));
    notify(`${generated.length} sous-titres karaoké générés.`);
  };

  const handlePreviewTts = (text: string, speakerId?: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      notify('Synthèse vocale indisponible sur ce navigateur.');
      return;
    }
    const speaker = speakerId ? project.characters.find((c) => c.id === speakerId) : undefined;
    const vp = speaker?.voiceProfile;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'fr-FR';
    utter.rate = vp?.rate ?? 1.02;
    utter.pitch = vp?.pitch ?? 1.0;
    window.speechSynthesis.speak(utter);
  };

  // Timeline CRUD & Clip Tools (Split, Copy, Paste, Duplicate, Center, Delete, Move, Resize)
  const addSceneAtPlayhead = () => {
    const sceneIndex = project.scenes.findIndex(
      (scene) => currentTime >= scene.start && currentTime < scene.end
    );
    const newSceneStart =
      sceneIndex >= 0 ? project.scenes[sceneIndex].end : project.duration;
    const clonedStates: Record<string, SceneCharacterState> = {};
    for (const c of project.characters) {
      clonedStates[c.id] = { ...getSceneCharState(activeScene, c) };
    }
    const sc: SceneItem = {
      id: `scene-${Date.now()}`,
      name: `Scène ${project.scenes.length + 1}`,
      start: 0,
      end: 4,
      scenePreset: activeScene?.scenePreset ?? project.scenePreset,
      lighting: activeScene?.lighting ?? project.lighting,
      weather: activeScene?.weather ?? project.weather,
      transition: 'fade',
      transitionDuration: 0.45,
      camera: engineRef.current?.getCameraSnapshot() ?? { ...DEFAULT_SCENE_CAMERA },
      busEnabled: activeScene?.busEnabled ?? project.busEnabled,
      motoEnabled: activeScene?.motoEnabled ?? project.motoEnabled,
      carEnabled: activeScene?.carEnabled ?? project.carEnabled,
      crowdEnabled: activeScene?.crowdEnabled ?? project.crowdEnabled,
      characterStates: clonedStates,
    };
    commitProject((prev) => {
      const activeIdx = prev.scenes.findIndex(
        (s) => currentTime >= s.start && currentTime < s.end
      );
      const insertAt = activeIdx >= 0 ? activeIdx + 1 : prev.scenes.length;
      const list = [...prev.scenes];
      list.splice(insertAt, 0, sc);
      const packed = packScenesTight(list);
      return {
        ...prev,
        duration: packed.duration,
        scenes: packed.scenes,
      };
    });
    if (workspaceMode === 'scenes') {
      setEditingSceneId(sc.id);
      setSelectedClip(null);
      engineRef.current?.seek(newSceneStart);
    } else {
      setSelectedClip({ kind: 'scene', id: sc.id });
    }
    notify('Nouvelle scène collée à la suite.');
  };

  const addSceneFromPreviousEnd = () => {
    const prevScene = project.scenes[project.scenes.length - 1];
    const clonedStates: Record<string, SceneCharacterState> = {};
    for (const c of project.characters) {
      const baseState = { ...getSceneCharState(prevScene, c) };
      // Carry forward end-of-scene action clip destination if present
      const lastAction = [...c.actionClips]
        .filter((a) => a.sceneId === prevScene?.id)
        .sort((a, b) => b.end - a.end)[0];
      if (lastAction) {
        if (typeof lastAction.targetX === 'number') baseState.x = lastAction.targetX;
        if (typeof lastAction.targetZ === 'number') baseState.z = lastAction.targetZ;
        baseState.expression = lastAction.expression;
        baseState.animation = 'idle';
      }
      clonedStates[c.id] = baseState;
    }
    const newId = `scene-${Date.now()}`;
    const sc: SceneItem = {
      id: newId,
      name: `Scène ${project.scenes.length + 1} (suite)`,
      start: 0,
      end: 4.5,
      scenePreset: prevScene?.scenePreset ?? project.scenePreset,
      lighting: prevScene?.lighting ?? project.lighting,
      weather: prevScene?.weather ?? project.weather,
      transition: 'none',
      transitionDuration: 0.35,
      camera: prevScene?.camera ? { ...prevScene.camera } : { ...DEFAULT_SCENE_CAMERA },
      busEnabled: prevScene?.busEnabled ?? project.busEnabled,
      motoEnabled: prevScene?.motoEnabled ?? project.motoEnabled,
      carEnabled: prevScene?.carEnabled ?? project.carEnabled,
      crowdEnabled: prevScene?.crowdEnabled ?? project.crowdEnabled,
      characterStates: clonedStates,
    };
    const clonedObjects = prevScene
      ? project.sceneObjects
          .filter((obj) => obj.sceneId === prevScene.id)
          .map((obj) => ({ ...obj, id: `${obj.id}-${newId}`, sceneId: newId }))
      : [];
    commitProject((prev) => {
      const packed = packScenesTight([...prev.scenes, sc]);
      return {
        ...prev,
        duration: packed.duration,
        scenes: packed.scenes,
        sceneObjects: [...prev.sceneObjects, ...clonedObjects],
      };
    });
    if (workspaceMode === 'scenes') {
      setEditingSceneId(sc.id);
      setSelectedClip(null);
      engineRef.current?.seek(project.duration);
    } else {
      setSelectedClip({ kind: 'scene', id: sc.id });
    }
    notify('Nouvelle scène créée en raccord avec la fin précédente.');
  };

  const addCameraShotAtPlayhead = (presetType: CameraShotType = 'medium') => {
    if (!activeScene) return;
    const typeMeta = CAMERA_SHOT_TYPES.find((t) => t.id === presetType) ?? CAMERA_SHOT_TYPES[0];
    const snap = engineRef.current?.getCameraSnapshot() ?? { ...DEFAULT_SCENE_CAMERA };
    const existing = getSceneShots(project, activeScene.id);
    const defaultSpan = Math.min(sceneDuration, Math.max(1.8, Math.min(3.0, sceneDuration * 0.4)));
    const lastEnd = existing.length > 0 ? existing[existing.length - 1].end : 0;
    const start = Number(lastEnd.toFixed(2));
    const end = Number((start + defaultSpan).toFixed(2));

    const visibleChars = project.characters.filter(
      (c) => getSceneCharState(activeScene, c).visible
    );
    const primaryCharId =
      (selectedId && visibleChars.some((c) => c.id === selectedId) ? selectedId : undefined) ??
      visibleChars[0]?.id ??
      project.characters[0]?.id;
    const secondaryCharId =
      visibleChars.find((c) => c.id !== primaryCharId)?.id ??
      project.characters.find((c) => c.id !== primaryCharId)?.id;

    const shot = createShotFromPreset(
      activeScene.id,
      start,
      end,
      presetType,
      `${typeMeta.short} ${existing.length + 1}`,
      snap.position,
      snap.target,
      snap.fov || typeMeta.defaultFov,
      primaryCharId,
      secondaryCharId
    );
    commitProject((prev) => ({
      ...prev,
      autoCamera: true,
      cameraShots: packSceneShotsInProject(
        [...(prev.cameraShots || []), shot],
        activeScene.id,
        sceneDuration,
        true
      ),
    }));
    setSelectedClip({ kind: 'shot', id: shot.id });
    notify(`Plan « ${shot.label} » ajouté.`);
  };

  const handleUpdateSceneVideoOverrides = (
    sceneId: string,
    overrides: SceneVideoOverrides | undefined
  ) => {
    commitProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s) =>
        s.id === sceneId ? { ...s, videoOverrides: overrides } : s
      ),
    }), false);
  };

  const addCameraKeyframeAtPlayhead = () => {
    const sceneAtPlayhead = activeScene;
    const snap = engineRef.current?.getCameraSnapshot() ?? {
      position: [0.3, 3.0, 14.5] as [number, number, number],
      target: [0, 1.85, -4] as [number, number, number],
      fov: 48,
    };
    const kf: CameraKeyframe = {
      id: `cam-${Date.now()}`,
      label: `Plan ${project.cameraKeyframes.length + 1}`,
      time: Number(sceneLocalTime.toFixed(2)),
      position: snap.position,
      target: snap.target,
      fov: snap.fov,
      sceneId: sceneAtPlayhead?.id,
    };
    commitProject((prev) => ({
      ...prev,
      autoCamera: true,
      cameraKeyframes: [...prev.cameraKeyframes, kf].sort((a, b) => a.time - b.time),
    }));
    setSelectedClip({ kind: 'camera', id: kf.id });
    notify(`Clé caméra ajoutée à ${kf.time}s.`);
  };

  const saveSceneCamera = (camera: CameraSnapshot, sceneId = activeScene?.id) => {
    const targetScene = project.scenes.find((scene) => scene.id === sceneId);
    if (!targetScene) return;
    commitProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((scene) =>
        scene.id === targetScene.id ? { ...scene, camera: { ...camera } } : scene
      ),
    }), false);
  };

  const applyCameraPresetToScene = (camera: CameraSnapshot, sceneId = activeScene?.id) => {
    if (!sceneId) return;
    engineRef.current?.goToCameraPreset(camera.position, camera.target, camera.fov);
    saveSceneCamera(camera, sceneId);
  };

  const addActionClipAtPlayhead = () => {
    if (!selectedChar) return;
    const scId = activeScene?.id;
    const existingInScene = selectedChar.actionClips
      .filter((a) => a.sceneId === scId)
      .sort((a, b) => a.start - b.start);
    const lastEnd = existingInScene.length > 0 ? existingInScene[existingInScene.length - 1].end : 0;
    const defaultSpan = Math.min(sceneDuration, Math.max(1.6, Math.min(2.5, sceneDuration * 0.35)));
    const start = Number(lastEnd.toFixed(2));
    const clip: CharacterActionClip = {
      id: `act-${Date.now()}`,
      sceneId: scId,
      start,
      end: Number((start + defaultSpan).toFixed(2)),
      animation: selectedChar.animation,
      expression: selectedChar.expression,
      walkSpeed: selectedChar.walkSpeed,
    };
    commitProject((prev) => ({
      ...prev,
      characters: prev.characters.map((c) =>
        c.id === selectedChar.id
          ? {
              ...c,
              actionClips: packCharacterActionsInScene(
                [...c.actionClips, clip],
                scId,
                sceneDuration,
                true
              ),
            }
          : c
      ),
    }));
    setSelectedClip({ kind: 'action', charId: selectedChar.id, id: clip.id });
  };

  const addSubtitleAtPlayhead = () => {
    const start = Number(Math.min(sceneDuration - 0.5, sceneLocalTime).toFixed(2));
    const sub: SubtitleItem = {
      id: `sub-${Date.now()}`,
      sceneId: activeScene?.id,
      text: 'Nouveau sous-titre',
      start,
      end: Number(Math.min(sceneDuration, start + 2.6).toFixed(2)),
      style: 'tiktok-yellow',
      positionY: 72,
      speakerId: selectedChar?.id,
      showBubble: true,
      karaoke: true,
    };
    commitProject((prev) => ({ ...prev, subtitles: [...prev.subtitles, sub] }));
    setSelectedClip({ kind: 'subtitle', id: sub.id });
  };

  const addProceduralMusicClip = () => {
    const start = Number(Math.min(sceneDuration - 0.5, sceneLocalTime).toFixed(2));
    const clip: AudioClip = {
      id: `aud-${Date.now()}`,
      sceneId: activeScene?.id,
      scope: 'scene',
      name: 'Ambiance scène',
      kind: 'music',
      start,
      end: Number(Math.min(sceneDuration, start + 4).toFixed(2)),
      offset: 0,
      volume: 0.55,
      fadeIn: 0.2,
      fadeOut: 0.4,
      color: '#0ea5e9',
    };
    commitProject((prev) => ({
      ...prev,
      audioEnabled: true,
      audioClips: [...prev.audioClips, clip],
    }));
    setSelectedClip({ kind: 'audio', id: clip.id });
  };

  const addGlobalMusicClip = () => {
    const clip: AudioClip = {
      id: `aud-global-${Date.now()}`,
      sceneId: undefined,
      scope: 'global',
      name: 'Groove Rumba (Global)',
      kind: 'music',
      start: 0,
      end: project.duration,
      offset: 0,
      volume: 0.55,
      fadeIn: 0.4,
      fadeOut: 0.85,
      color: '#0ea5e9',
    };
    commitProject((prev) => ({
      ...prev,
      audioEnabled: true,
      audioClips: [...prev.audioClips, clip],
    }));
    setSelectedClip({ kind: 'audio', id: clip.id });
    notify('Musique globale ajoutée sur tout le montage.');
  };

  const handleSplitClip = useCallback(() => {
    if (!selectedClip) return;
    const t = Number((workspaceMode === 'montage' ? currentTime : sceneLocalTime).toFixed(2));
    if (selectedClip.kind === 'scene') {
      commitProject((prev) => {
        const target = prev.scenes.find((s) => s.id === selectedClip.id);
        if (!target) return prev;
        const cut = t > target.start + 0.5 && t < target.end - 0.5 ? t : Number(((target.start + target.end) / 2).toFixed(2));
        const left: SceneItem = { ...target, end: cut };
        const rightId = `scene-${Date.now()}`;
        const right: SceneItem = { ...target, id: rightId, name: `${target.name} B`, start: cut };
        const sceneContents = splitSceneTimelineContent(
          prev,
          target.id,
          rightId,
          cut - target.start
        );
        const packed = packScenesTight(
          prev.scenes.flatMap((s) => (s.id === target.id ? [left, right] : [s]))
        );
        return {
          ...prev,
          ...sceneContents,
          duration: packed.duration,
          scenes: packed.scenes,
        };
      });
      notify('Scène coupée en deux.');
    } else if (selectedClip.kind === 'subtitle') {
      commitProject((prev) => {
        const target = prev.subtitles.find((s) => s.id === selectedClip.id);
        if (!target) return prev;
        const cut = t > target.start + 0.3 && t < target.end - 0.3 ? t : Number(((target.start + target.end) / 2).toFixed(2));
        const words = target.text.split(/\s+/);
        const mid = Math.max(1, Math.floor(words.length / 2));
        const left: SubtitleItem = { ...target, end: cut, text: words.slice(0, mid).join(' ') };
        const right: SubtitleItem = { ...target, id: `sub-${Date.now()}`, start: cut, text: words.slice(mid).join(' ') || target.text };
        return {
          ...prev,
          subtitles: prev.subtitles.flatMap((s) => (s.id === target.id ? [left, right] : [s])),
        };
      });
      notify('Sous-titre coupé.');
    } else if (selectedClip.kind === 'audio') {
      commitProject((prev) => {
        const target = prev.audioClips.find((a) => a.id === selectedClip.id);
        if (!target) return prev;
        const cut = t > target.start + 0.3 && t < target.end - 0.3 ? t : Number(((target.start + target.end) / 2).toFixed(2));
        const left: AudioClip = { ...target, end: cut };
        const right: AudioClip = {
          ...target,
          id: `aud-${Date.now()}`,
          name: `${target.name} (suite)`,
          start: cut,
          offset: Number((target.offset + (cut - target.start)).toFixed(2)),
        };
        return {
          ...prev,
          audioClips: prev.audioClips.flatMap((a) => (a.id === target.id ? [left, right] : [a])),
        };
      });
      notify('Piste audio coupée.');
    } else if (selectedClip.kind === 'action') {
      commitProject((prev) => ({
        ...prev,
        characters: prev.characters.map((c) => {
          if (c.id !== selectedClip.charId) return c;
          const target = c.actionClips.find((a) => a.id === selectedClip.id);
          if (!target) return c;
          const cut = t > target.start + 0.3 && t < target.end - 0.3 ? t : Number(((target.start + target.end) / 2).toFixed(2));
          const left = { ...target, end: cut };
          const right = { ...target, id: `act-${Date.now()}`, start: cut };
          const nextList = c.actionClips.flatMap((a) => (a.id === target.id ? [left, right] : [a]));
          return {
            ...c,
            actionClips: packCharacterActionsInScene(nextList, target.sceneId, sceneDuration),
          };
        }),
      }));
      notify('Action coupée.');
    } else if (selectedClip.kind === 'shot' && activeScene) {
      commitProject((prev) => {
        const shots = getSceneShots(prev, activeScene.id);
        const target = shots.find((s) => s.id === selectedClip.id);
        if (!target) return prev;
        const cut =
          t > target.start + 0.6 && t < target.end - 0.6
            ? t
            : Number(((target.start + target.end) / 2).toFixed(2));
        const left: CameraShot = { ...target, end: cut };
        const right: CameraShot = {
          ...target,
          id: `shot-${Date.now()}`,
          label: `${target.label} B`,
          start: cut,
        };
        const nextSceneShots = shots.flatMap((s) => (s.id === target.id ? [left, right] : [s]));
        const others = (prev.cameraShots || []).filter((s) => s.sceneId !== activeScene.id);
        return {
          ...prev,
          cameraShots: packSceneShotsInProject(
            [...others, ...nextSceneShots],
            activeScene.id,
            sceneDuration
          ),
        };
      });
      notify('Plan caméra coupé en deux.');
    }
  }, [activeScene, commitProject, currentTime, notify, sceneDuration, sceneLocalTime, selectedClip, workspaceMode]);

  const handleCopyClip = useCallback(() => {
    if (!selectedClip) return;
    const p = projectRef.current;
    if (selectedClip.kind === 'scene') {
      const item = p.scenes.find((s) => s.id === selectedClip.id);
      if (item) setClipboard({ kind: 'scene', payload: JSON.parse(JSON.stringify(item)) });
    } else if (selectedClip.kind === 'subtitle') {
      const item = p.subtitles.find((s) => s.id === selectedClip.id);
      if (item) setClipboard({ kind: 'subtitle', payload: JSON.parse(JSON.stringify(item)) });
    } else if (selectedClip.kind === 'audio') {
      const item = p.audioClips.find((a) => a.id === selectedClip.id);
      if (item) setClipboard({ kind: 'audio', payload: JSON.parse(JSON.stringify(item)) });
    } else if (selectedClip.kind === 'camera') {
      const item = p.cameraKeyframes.find((k) => k.id === selectedClip.id);
      if (item) setClipboard({ kind: 'camera', payload: JSON.parse(JSON.stringify(item)) });
    } else if (selectedClip.kind === 'vfx') {
      const item = (p.vfxClips || []).find((v) => v.id === selectedClip.id);
      if (item) setClipboard({ kind: 'vfx', payload: JSON.parse(JSON.stringify(item)) });
    } else if (selectedClip.kind === 'shot') {
      const item = (p.cameraShots || []).find((s) => s.id === selectedClip.id);
      if (item) setClipboard({ kind: 'shot', payload: JSON.parse(JSON.stringify(item)) });
    } else if (selectedClip.kind === 'action') {
      const ch = p.characters.find((c) => c.id === selectedClip.charId);
      const item = ch?.actionClips.find((a) => a.id === selectedClip.id);
      if (item) setClipboard({ kind: 'action', sourceCharId: selectedClip.charId, payload: JSON.parse(JSON.stringify(item)) });
    }
    notify('Clip copié.');
  }, [notify, selectedClip]);

  const handlePasteClip = useCallback(() => {
    if (!clipboard) return;
    const pasteDuration = workspaceMode === 'scenes' ? sceneDuration : projectRef.current.duration;
    const t = Number(
      Math.max(0, Math.min(pasteDuration - 0.5, workspaceMode === 'scenes' ? sceneLocalTime : currentTime)).toFixed(2)
    );
    if (clipboard.kind === 'scene') {
      const base = clipboard.payload as SceneItem;
      const span = Math.max(1.0, base.end - base.start);
      const next: SceneItem = { ...base, id: `scene-${Date.now()}`, name: `${base.name} (collée)`, start: 0, end: span };
      commitProject((prev) => {
        const activeIdx = prev.scenes.findIndex((s) => currentTime >= s.start && currentTime < s.end);
        const list = [...prev.scenes];
        list.splice(activeIdx >= 0 ? activeIdx + 1 : list.length, 0, next);
        const packed = packScenesTight(list);
        return {
          ...prev,
          ...cloneSceneTimelineContent(prev, base.id, next.id),
          duration: packed.duration,
          scenes: packed.scenes,
        };
      });
      setSelectedClip({ kind: 'scene', id: next.id });
    } else if (clipboard.kind === 'subtitle') {
      const base = clipboard.payload as SubtitleItem;
      const span = Math.max(0.8, base.end - base.start);
      const next: SubtitleItem = {
        ...base,
        id: `sub-${Date.now()}`,
        sceneId: activeScene?.id,
        start: t,
        end: Number(Math.min(pasteDuration, t + span).toFixed(2)),
      };
      commitProject((prev) => ({ ...prev, subtitles: [...prev.subtitles, next] }));
      setSelectedClip({ kind: 'subtitle', id: next.id });
    } else if (clipboard.kind === 'audio') {
      const base = clipboard.payload as AudioClip;
      const span = Math.max(0.6, base.end - base.start);
      const next: AudioClip = {
        ...base,
        id: `aud-${Date.now()}`,
        sceneId: activeScene?.id,
        start: t,
        end: Number(Math.min(pasteDuration, t + span).toFixed(2)),
      };
      commitProject((prev) => ({ ...prev, audioClips: [...prev.audioClips, next] }));
      setSelectedClip({ kind: 'audio', id: next.id });
    } else if (clipboard.kind === 'camera') {
      const base = clipboard.payload as CameraKeyframe;
      const next: CameraKeyframe = {
        ...base,
        id: `cam-${Date.now()}`,
        time: t,
        sceneId: activeScene?.id,
      };
      commitProject((prev) => ({ ...prev, cameraKeyframes: [...prev.cameraKeyframes, next].sort((a, b) => a.time - b.time) }));
      setSelectedClip({ kind: 'camera', id: next.id });
    } else if (clipboard.kind === 'shot' && activeScene) {
      const base = clipboard.payload as CameraShot;
      const span = Math.max(0.8, base.end - base.start);
      const existingShots = getSceneShots(projectRef.current, activeScene.id);
      const lastEnd = existingShots.length > 0 ? existingShots[existingShots.length - 1].end : 0;
      const next: CameraShot = {
        ...base,
        id: `shot-${Date.now()}`,
        sceneId: activeScene.id,
        label: `${base.label} (collé)`,
        start: lastEnd,
        end: Number((lastEnd + span).toFixed(2)),
      };
      commitProject((prev) => ({
        ...prev,
        autoCamera: true,
        cameraShots: packSceneShotsInProject(
          [...(prev.cameraShots || []), next],
          activeScene.id,
          sceneDuration,
          true
        ),
      }));
      setSelectedClip({ kind: 'shot', id: next.id });
    } else if (clipboard.kind === 'vfx') {
      const base = clipboard.payload as VfxClip;
      const span = Math.max(0.6, base.end - base.start);
      const next: VfxClip = {
        ...base,
        id: `vfx-${Date.now()}`,
        sceneId: activeScene?.id,
        start: t,
        end: Number(Math.min(pasteDuration, t + span).toFixed(2)),
      };
      commitProject((prev) => ({ ...prev, vfxClips: [...(prev.vfxClips || []), next] }));
      setSelectedClip({ kind: 'vfx', id: next.id });
    } else if (clipboard.kind === 'action') {
      const base = clipboard.payload as CharacterActionClip;
      const targetCharId = selectedId || clipboard.sourceCharId;
      if (!targetCharId) return;
      const span = Math.max(0.6, base.end - base.start);
      const targetChar = projectRef.current.characters.find((c) => c.id === targetCharId);
      const existingInScene = (targetChar?.actionClips || [])
        .filter((a) => a.sceneId === activeScene?.id)
        .sort((a, b) => a.start - b.start);
      const lastEnd = existingInScene.length > 0 ? existingInScene[existingInScene.length - 1].end : 0;
      const next: CharacterActionClip = {
        ...base,
        id: `act-${Date.now()}`,
        sceneId: activeScene?.id,
        start: lastEnd,
        end: Number((lastEnd + span).toFixed(2)),
      };
      commitProject((prev) => ({
        ...prev,
        characters: prev.characters.map((c) =>
          c.id === targetCharId
            ? {
                ...c,
                actionClips: packCharacterActionsInScene(
                  [...c.actionClips, next],
                  activeScene?.id,
                  sceneDuration,
                  true
                ),
              }
            : c
        ),
      }));
      setSelectedClip({ kind: 'action', charId: targetCharId, id: next.id });
    }
    notify('Clip collé au curseur.');
  }, [activeScene, clipboard, commitProject, currentTime, notify, sceneDuration, sceneLocalTime, selectedId, workspaceMode]);

  const handleDuplicateClip = useCallback(() => {
    if (!selectedClip) return;
    handleCopyClip();
    const p = projectRef.current;
    const clipDuration = workspaceMode === 'scenes' ? sceneDuration : p.duration;
    if (selectedClip.kind === 'audio') {
      const item = p.audioClips.find((a) => a.id === selectedClip.id);
      if (!item) return;
      const span = Math.max(0.6, item.end - item.start);
      const start = Number(Math.min(clipDuration - 0.5, item.end).toFixed(2));
      const next: AudioClip = {
        ...item,
        id: `aud-${Date.now()}`,
        sceneId: activeScene?.id,
        start,
        end: Number(Math.min(clipDuration, start + span).toFixed(2)),
      };
      commitProject((prev) => ({ ...prev, audioClips: [...prev.audioClips, next] }));
      setSelectedClip({ kind: 'audio', id: next.id });
    } else if (selectedClip.kind === 'subtitle') {
      const item = p.subtitles.find((s) => s.id === selectedClip.id);
      if (!item) return;
      const span = Math.max(0.6, item.end - item.start);
      const start = Number(Math.min(clipDuration - 0.5, item.end).toFixed(2));
      const next: SubtitleItem = {
        ...item,
        id: `sub-${Date.now()}`,
        sceneId: activeScene?.id,
        start,
        end: Number(Math.min(clipDuration, start + span).toFixed(2)),
      };
      commitProject((prev) => ({ ...prev, subtitles: [...prev.subtitles, next] }));
      setSelectedClip({ kind: 'subtitle', id: next.id });
    } else if (selectedClip.kind === 'scene') {
      const item = p.scenes.find((s) => s.id === selectedClip.id);
      if (!item) return;
      const span = Math.max(1.0, item.end - item.start);
      const next: SceneItem = { ...item, id: `scene-${Date.now()}`, name: `${item.name} (copie)`, start: 0, end: span };
      commitProject((prev) => {
        const idx = prev.scenes.findIndex((s) => s.id === item.id);
        const list = [...prev.scenes];
        list.splice(idx >= 0 ? idx + 1 : list.length, 0, next);
        const packed = packScenesTight(list);
        return {
          ...prev,
          ...cloneSceneTimelineContent(prev, item.id, next.id),
          duration: packed.duration,
          scenes: packed.scenes,
        };
      });
      setSelectedClip({ kind: 'scene', id: next.id });
    } else if (selectedClip.kind === 'shot' && activeScene) {
      const item = (p.cameraShots || []).find((s) => s.id === selectedClip.id);
      if (!item) return;
      const span = Math.max(0.6, item.end - item.start);
      const next: CameraShot = {
        ...item,
        id: `shot-${Date.now()}`,
        label: `${item.label} (copie)`,
        start: item.end,
        end: Number((item.end + span).toFixed(2)),
      };
      commitProject((prev) => {
        const current = getSceneShots(prev, activeScene.id);
        const idx = current.findIndex((s) => s.id === item.id);
        const inserted = [...current];
        inserted.splice(idx >= 0 ? idx + 1 : inserted.length, 0, next);
        const others = (prev.cameraShots || []).filter((s) => s.sceneId !== activeScene.id);
        return {
          ...prev,
          cameraShots: packSceneShotsInProject(
            [...others, ...inserted],
            activeScene.id,
            sceneDuration,
            true
          ),
        };
      });
      setSelectedClip({ kind: 'shot', id: next.id });
    } else if (selectedClip.kind === 'action' && activeScene) {
      const ch = p.characters.find((c) => c.id === selectedClip.charId);
      const item = ch?.actionClips.find((a) => a.id === selectedClip.id);
      if (!item) return;
      const span = Math.max(0.4, item.end - item.start);
      const next: CharacterActionClip = {
        ...item,
        id: `act-${Date.now()}`,
        sceneId: activeScene.id,
        start: item.end,
        end: Number((item.end + span).toFixed(2)),
      };
      commitProject((prev) => ({
        ...prev,
        characters: prev.characters.map((c) => {
          if (c.id !== selectedClip.charId) return c;
          const current = c.actionClips
            .filter((a) => a.sceneId === activeScene.id)
            .sort((a, b) => a.start - b.start);
          const idx = current.findIndex((a) => a.id === item.id);
          const inserted = [...current];
          inserted.splice(idx >= 0 ? idx + 1 : inserted.length, 0, next);
          const others = c.actionClips.filter((a) => a.sceneId !== activeScene.id);
          return {
            ...c,
            actionClips: packCharacterActionsInScene(
              [...others, ...inserted],
              activeScene.id,
              sceneDuration,
              true
            ),
          };
        }),
      }));
      setSelectedClip({ kind: 'action', charId: selectedClip.charId, id: next.id });
    }
    notify('Clip dupliqué.');
  }, [activeScene, commitProject, handleCopyClip, notify, sceneDuration, selectedClip, workspaceMode]);

  const handleCenterClip = useCallback(() => {
    if (!selectedClip) return;
    commitProject((prev) => {
      const dur = workspaceMode === 'scenes' ? sceneDuration : prev.duration;
      if (selectedClip.kind === 'scene') {
        return {
          ...prev,
          scenes: prev.scenes.map((s) => {
            if (s.id !== selectedClip.id) return s;
            const span = s.end - s.start;
            const start = Number(Math.max(0, (dur - span) / 2).toFixed(2));
            return { ...s, start, end: Number((start + span).toFixed(2)) };
          }),
        };
      }
      if (selectedClip.kind === 'subtitle') {
        return {
          ...prev,
          subtitles: prev.subtitles.map((s) => {
            if (s.id !== selectedClip.id) return s;
            const span = s.end - s.start;
            const start = Number(Math.max(0, (dur - span) / 2).toFixed(2));
            return { ...s, start, end: Number((start + span).toFixed(2)) };
          }),
        };
      }
      if (selectedClip.kind === 'audio') {
        return {
          ...prev,
          audioClips: prev.audioClips.map((a) => {
            if (a.id !== selectedClip.id) return a;
            const span = a.end - a.start;
            const start = Number(Math.max(0, (dur - span) / 2).toFixed(2));
            return { ...a, start, end: Number((start + span).toFixed(2)) };
          }),
        };
      }
      if (selectedClip.kind === 'camera') {
        const time = Number((dur / 2).toFixed(2));
        return {
          ...prev,
          cameraKeyframes: prev.cameraKeyframes.map((k) =>
            k.id === selectedClip.id ? { ...k, time, sceneId: activeScene?.id } : k
          ),
        };
      }
      if (selectedClip.kind === 'vfx') {
        return {
          ...prev,
          vfxClips: (prev.vfxClips || []).map((v) => {
            if (v.id !== selectedClip.id) return v;
            const span = v.end - v.start;
            const start = Number(Math.max(0, (dur - span) / 2).toFixed(2));
            return { ...v, start, end: Number((start + span).toFixed(2)) };
          }),
        };
      }
      if (selectedClip.kind === 'action' || selectedClip.kind === 'shot') {
        return prev;
      }
      return prev;
    });
    if (selectedClip.kind === 'action' || selectedClip.kind === 'shot') {
      notify('Les plans et actions restent collés sans espace vide.');
      return;
    }
    notify('Clip centré sur la timeline.');
  }, [activeScene?.id, commitProject, notify, sceneDuration, selectedClip, workspaceMode]);

  const handleDeleteClip = useCallback(() => {
    if (!selectedClip) return;
    commitProject((prev) => {
      if (selectedClip.kind === 'scene') {
        if (prev.scenes.length <= 1) return prev;
        const packed = packScenesTight(prev.scenes.filter((s) => s.id !== selectedClip.id));
        return {
          ...prev,
          duration: packed.duration,
          scenes: packed.scenes,
          cameraKeyframes: prev.cameraKeyframes.filter((keyframe) => keyframe.sceneId !== selectedClip.id),
          cameraShots: (prev.cameraShots || []).filter((shot) => shot.sceneId !== selectedClip.id),
          subtitles: prev.subtitles.filter((subtitle) => subtitle.sceneId !== selectedClip.id),
          audioClips: prev.audioClips.filter(
            (clip) => isGlobalAudioClip(clip) || clip.sceneId !== selectedClip.id
          ),
          vfxClips: prev.vfxClips.filter((clip) => clip.sceneId !== selectedClip.id),
          sceneObjects: prev.sceneObjects.filter((object) => object.sceneId !== selectedClip.id),
          characters: prev.characters.map((character) => ({
            ...character,
            actionClips: character.actionClips.filter((clip) => clip.sceneId !== selectedClip.id),
          })),
        };
      }
      if (selectedClip.kind === 'shot') {
        const target = (prev.cameraShots || []).find((s) => s.id === selectedClip.id);
        const remaining = (prev.cameraShots || []).filter((s) => s.id !== selectedClip.id);
        if (!target) return { ...prev, cameraShots: remaining };
        const sc = prev.scenes.find((s) => s.id === target.sceneId);
        const scDur = sc ? Math.max(1, sc.end - sc.start) : sceneDuration;
        return {
          ...prev,
          cameraShots: packSceneShotsInProject(remaining, target.sceneId, scDur),
        };
      }
      if (selectedClip.kind === 'subtitle') {
        return { ...prev, subtitles: prev.subtitles.filter((s) => s.id !== selectedClip.id) };
      }
      if (selectedClip.kind === 'audio') {
        return { ...prev, audioClips: prev.audioClips.filter((a) => a.id !== selectedClip.id) };
      }
      if (selectedClip.kind === 'camera') {
        return { ...prev, cameraKeyframes: prev.cameraKeyframes.filter((k) => k.id !== selectedClip.id) };
      }
      if (selectedClip.kind === 'vfx') {
        return { ...prev, vfxClips: (prev.vfxClips || []).filter((v) => v.id !== selectedClip.id) };
      }
      return {
        ...prev,
        characters: prev.characters.map((c) => {
          if (c.id !== selectedClip.charId) return c;
          const target = c.actionClips.find((a) => a.id === selectedClip.id);
          const remaining = c.actionClips.filter((a) => a.id !== selectedClip.id);
          if (!target?.sceneId) return { ...c, actionClips: remaining };
          const sc = prev.scenes.find((s) => s.id === target.sceneId);
          const scDur = sc ? Math.max(1, sc.end - sc.start) : sceneDuration;
          return {
            ...c,
            actionClips: packCharacterActionsInScene(remaining, target.sceneId, scDur),
          };
        }),
      };
    });
    setSelectedClip(null);
  }, [commitProject, sceneDuration, selectedClip]);

  const handleMoveClip = useCallback((clip: TimelineClipRef, newStart: number) => {
    setProject((prev) => {
      if (!dragHistorySnapshotRef.current) {
        dragHistorySnapshotRef.current = prev;
      }
      const dur = workspaceMode === 'scenes' ? sceneDuration : prev.duration;
      if (clip.kind === 'scene') {
        // Reorder dragged scene smoothly among neighbors and re-pack tightly with zero gaps
        const list = [...prev.scenes];
        const idx = list.findIndex((s) => s.id === clip.id);
        if (idx === -1) return prev;
        const moving = list[idx];
        const span = Math.max(1.0, moving.end - moving.start);
        const dragCenter = newStart + span / 2;
        const others = list.filter((s) => s.id !== clip.id);
        let insertIdx = 0;
        for (let i = 0; i < others.length; i++) {
          const mid = (others[i].start + others[i].end) / 2;
          if (dragCenter > mid) insertIdx = i + 1;
        }
        if (insertIdx === idx) return prev;
        others.splice(insertIdx, 0, moving);
        const packed = packScenesTight(others);
        return {
          ...prev,
          duration: packed.duration,
          scenes: packed.scenes,
        };
      }
      if (clip.kind === 'shot' && activeScene) {
        const list = getSceneShots(prev, activeScene.id);
        const idx = list.findIndex((s) => s.id === clip.id);
        if (idx === -1) return prev;
        const moving = list[idx];
        const span = Math.max(0.6, moving.end - moving.start);
        const dragCenter = newStart + span / 2;
        const othersInScene = list.filter((s) => s.id !== clip.id);
        let insertIdx = 0;
        for (let i = 0; i < othersInScene.length; i++) {
          const mid = (othersInScene[i].start + othersInScene[i].end) / 2;
          if (dragCenter > mid) insertIdx = i + 1;
        }
        if (insertIdx === idx) return prev;
        othersInScene.splice(insertIdx, 0, moving);
        const outside = (prev.cameraShots || []).filter((s) => s.sceneId !== activeScene.id);
        return {
          ...prev,
          cameraShots: packSceneShotsInProject(
            [...outside, ...othersInScene],
            activeScene.id,
            sceneDuration,
            true
          ),
        };
      }
      if (clip.kind === 'subtitle') {
        return {
          ...prev,
          subtitles: prev.subtitles.map((s) => {
            if (s.id !== clip.id) return s;
            const span = Math.max(0.4, s.end - s.start);
            const start = Math.max(0, Math.min(dur - 0.4, newStart));
            return { ...s, start, end: Number(Math.min(dur, start + span).toFixed(2)) };
          }),
        };
      }
      if (clip.kind === 'audio') {
        return {
          ...prev,
          audioClips: prev.audioClips.map((a) => {
            if (a.id !== clip.id) return a;
            const maxDur = isGlobalAudioClip(a) ? prev.duration : dur;
            const span = Math.max(0.4, a.end - a.start);
            const start = Math.max(0, Math.min(maxDur - 0.4, newStart));
            return { ...a, start, end: Number(Math.min(maxDur, start + span).toFixed(2)) };
          }),
        };
      }
      if (clip.kind === 'camera') {
        return {
          ...prev,
          cameraKeyframes: prev.cameraKeyframes.map((k) =>
            k.id === clip.id ? { ...k, time: Number(Math.max(0, Math.min(dur, newStart)).toFixed(2)) } : k
          ),
        };
      }
      if (clip.kind === 'vfx') {
        return {
          ...prev,
          vfxClips: (prev.vfxClips || []).map((v) => {
            if (v.id !== clip.id) return v;
            const span = Math.max(0.4, v.end - v.start);
            const start = Math.max(0, Math.min(dur - 0.4, newStart));
            return { ...v, start, end: Number(Math.min(dur, start + span).toFixed(2)) };
          }),
        };
      }
      if (clip.kind === 'action' && activeScene) {
        return {
          ...prev,
          characters: prev.characters.map((c) => {
            if (c.id !== clip.charId) return c;
            const list = c.actionClips
              .filter((a) => a.sceneId === activeScene.id)
              .sort((a, b) => a.start - b.start);
            const idx = list.findIndex((a) => a.id === clip.id);
            if (idx === -1) return c;
            const moving = list[idx];
            const span = Math.max(0.4, moving.end - moving.start);
            const dragCenter = newStart + span / 2;
            const othersInScene = list.filter((a) => a.id !== clip.id);
            let insertIdx = 0;
            for (let i = 0; i < othersInScene.length; i++) {
              const mid = (othersInScene[i].start + othersInScene[i].end) / 2;
              if (dragCenter > mid) insertIdx = i + 1;
            }
            if (insertIdx === idx) return c;
            othersInScene.splice(insertIdx, 0, moving);
            const outside = c.actionClips.filter((a) => a.sceneId !== activeScene.id);
            return {
              ...c,
              actionClips: packCharacterActionsInScene(
                [...outside, ...othersInScene],
                activeScene.id,
                sceneDuration,
                true
              ),
            };
          }),
        };
      }
      return prev;
    });
  }, [activeScene, sceneDuration, workspaceMode]);

  const handleResizeClip = useCallback((clip: TimelineClipRef, newStart: number, newEnd: number) => {
    setProject((prev) => {
      if (!dragHistorySnapshotRef.current) {
        dragHistorySnapshotRef.current = prev;
      }
      const dur = workspaceMode === 'scenes' ? sceneDuration : prev.duration;
      if (clip.kind === 'scene') {
        const list = prev.scenes.map((s) => ({ ...s }));
        const idx = list.findIndex((s) => s.id === clip.id);
        if (idx === -1) return prev;
        const curr = list[idx];
        if (Math.abs(newStart - curr.start) > 0.01 && idx > 0) {
          const prevScene = list[idx - 1];
          const clampedSeam = Number(
            Math.max(prevScene.start + 1.0, Math.min(curr.end - 1.0, newStart)).toFixed(2)
          );
          prevScene.end = clampedSeam;
          curr.start = clampedSeam;
          const packed = packScenesTight(list);
          return {
            ...prev,
            duration: packed.duration,
            scenes: packed.scenes,
          };
        }
        const nextSpan = Math.max(1.0, Number((newEnd - curr.start).toFixed(2)));
        curr.end = Number((curr.start + nextSpan).toFixed(2));
        const packed = packScenesTight(list);
        return {
          ...prev,
          duration: packed.duration,
          scenes: packed.scenes,
        };
      }
      if (clip.kind === 'shot' && activeScene) {
        const list = getSceneShots(prev, activeScene.id).map((s) => ({ ...s }));
        const idx = list.findIndex((s) => s.id === clip.id);
        if (idx === -1) return prev;
        const curr = list[idx];
        const minSpan = 0.6;
        if (Math.abs(newStart - curr.start) > 0.01 && idx > 0) {
          const prevShot = list[idx - 1];
          const seam = Number(
            Math.max(prevShot.start + minSpan, Math.min(curr.end - minSpan, newStart)).toFixed(2)
          );
          prevShot.end = seam;
          curr.start = seam;
        } else {
          curr.end = Number(
            Math.min(sceneDuration, Math.max(curr.start + minSpan, newEnd)).toFixed(2)
          );
        }
        const outside = (prev.cameraShots || []).filter((s) => s.sceneId !== activeScene.id);
        return {
          ...prev,
          cameraShots: packSceneShotsInProject(
            [...outside, ...list],
            activeScene.id,
            sceneDuration,
            true
          ),
        };
      }
      if (clip.kind === 'subtitle') {
        return {
          ...prev,
          subtitles: prev.subtitles.map((s) =>
            s.id === clip.id
              ? {
                  ...s,
                  start: Number(Math.max(0, Math.min(dur - 0.4, newStart)).toFixed(2)),
                  end: Number(Math.min(dur, Math.max(newStart + 0.4, newEnd)).toFixed(2)),
                }
              : s
          ),
        };
      }
      if (clip.kind === 'audio') {
        return {
          ...prev,
          audioClips: prev.audioClips.map((a) => {
            if (a.id !== clip.id) return a;
            const maxDur = isGlobalAudioClip(a) ? prev.duration : dur;
            return {
              ...a,
              start: Number(Math.max(0, Math.min(maxDur - 0.4, newStart)).toFixed(2)),
              end: Number(Math.min(maxDur, Math.max(newStart + 0.4, newEnd)).toFixed(2)),
            };
          }),
        };
      }
      if (clip.kind === 'vfx') {
        return {
          ...prev,
          vfxClips: (prev.vfxClips || []).map((v) =>
            v.id === clip.id
              ? {
                  ...v,
                  start: Number(Math.max(0, Math.min(dur - 0.4, newStart)).toFixed(2)),
                  end: Number(Math.min(dur, Math.max(newStart + 0.4, newEnd)).toFixed(2)),
                }
              : v
          ),
        };
      }
      if (clip.kind === 'action' && activeScene) {
        return {
          ...prev,
          characters: prev.characters.map((c) => {
            if (c.id !== clip.charId) return c;
            const list = c.actionClips
              .filter((a) => a.sceneId === activeScene.id)
              .sort((a, b) => a.start - b.start)
              .map((a) => ({ ...a }));
            const idx = list.findIndex((a) => a.id === clip.id);
            if (idx === -1) return c;
            const curr = list[idx];
            const minSpan = 0.4;
            if (Math.abs(newStart - curr.start) > 0.01 && idx > 0) {
              const prevAct = list[idx - 1];
              const seam = Number(
                Math.max(prevAct.start + minSpan, Math.min(curr.end - minSpan, newStart)).toFixed(2)
              );
              prevAct.end = seam;
              curr.start = seam;
            } else {
              curr.end = Number(
                Math.min(sceneDuration, Math.max(curr.start + minSpan, newEnd)).toFixed(2)
              );
            }
            const outside = c.actionClips.filter((a) => a.sceneId !== activeScene.id);
            return {
              ...c,
              actionClips: packCharacterActionsInScene(
                [...outside, ...list],
                activeScene.id,
                sceneDuration,
                true
              ),
            };
          }),
        };
      }
      return prev;
    });
  }, [activeScene, sceneDuration, workspaceMode]);

  const handleCommitDragHistory = useCallback(() => {
    const snap = dragHistorySnapshotRef.current;
    if (!snap) return;
    dragHistorySnapshotRef.current = null;
    setHistoryPast((past) => [...past.slice(-24), snap]);
    setHistoryFuture([]);
  }, []);

  const handleUpdateSceneTransition = useCallback(
    (sceneId: string, transition: TransitionType, transitionDuration: number) => {
      commitProject((prev) => ({
        ...prev,
        scenes: prev.scenes.map((s) =>
          s.id === sceneId
            ? {
                ...s,
                transition,
                transitionDuration: Number(Math.max(0.2, Math.min(1.5, transitionDuration)).toFixed(2)),
              }
            : s
        ),
      }), false);
    },
    [commitProject]
  );

  const handleReorderScene = useCallback(
    (sceneId: string, dir: -1 | 1) => {
      commitProject((prev) => {
        const list = [...prev.scenes];
        const idx = list.findIndex((s) => s.id === sceneId);
        const targetIdx = idx + dir;
        if (idx === -1 || targetIdx < 0 || targetIdx >= list.length) return prev;
        const [item] = list.splice(idx, 1);
        list.splice(targetIdx, 0, item);
        const packed = packScenesTight(list);
        return {
          ...prev,
          duration: packed.duration,
          scenes: packed.scenes,
        };
      });
    },
    [commitProject]
  );

  const handleTestTransition = useCallback((sceneStartTime: number, transitionDuration: number) => {
    if (transitionPreviewTimerRef.current !== null) {
      window.clearTimeout(transitionPreviewTimerRef.current);
      transitionPreviewTimerRef.current = null;
    }
    const leadIn = 0.55;
    const seekTime = Math.max(0, Number((sceneStartTime - leadIn).toFixed(2)));
    engineRef.current?.seek(seekTime);
    engineRef.current?.setPlaying(true);
    const playMs = Math.round((leadIn + Math.max(0.45, transitionDuration) + 0.55) * 1000);
    transitionPreviewTimerRef.current = window.setTimeout(() => {
      engineRef.current?.setPlaying(false);
      transitionPreviewTimerRef.current = null;
    }, playMs);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    if (screen !== 'studio') return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (typing) return;

      if (e.code === 'Space') {
        e.preventDefault();
        engineRef.current?.setPlaying(!playing);
      } else if (e.key === 'h' || e.key === 'H') {
        setTimelineOpen((v) => !v);
      } else if (e.key === 's' || e.key === 'S') {
        handleSplitClip();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleCopyClip();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        handlePasteClip();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicateClip();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedClip) handleDeleteClip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    handleCopyClip,
    handleDeleteClip,
    handleDuplicateClip,
    handlePasteClip,
    handleRedo,
    handleSplitClip,
    handleUndo,
    playing,
    screen,
    selectedClip,
  ]);

  const handleCapturePng = () => {
    const url = engineRef.current?.capturePng();
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'neobloc'}.png`;
    a.click();
    notify('Capture PNG enregistrée.');
  };

  const handleCaptureThumbnail = () => {
    const url = engineRef.current?.captureThumbnail(project.title);
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'neobloc'}-miniature.png`;
    a.click();
    notify('Miniature titrée téléchargée.');
  };

  const handleAddSceneObject = (type: SceneObjectType) => {
    const obj = createSceneObject(type, (project.sceneObjects || []).length);
    obj.sceneId = activeScene?.id;
    commitProject((p) => ({ ...p, sceneObjects: [...(p.sceneObjects || []), obj] }));
    setSelectedObjectId(obj.id);
    setSelectedId(null);
    setSelectedClip(null);
    setDragMode(true);
    window.requestAnimationFrame(() => engineRef.current?.focusSceneObject(obj.id));
    notify(`${obj.name} ajouté à la scène.`);
  };

  const handleAddSavedAsset = (asset: SavedAssetRecord) => {
    const obj = createSceneObjectFromAsset(asset, (project.sceneObjects || []).length);
    obj.sceneId = activeScene?.id;
    commitProject((p) => ({ ...p, sceneObjects: [...(p.sceneObjects || []), obj] }));
    setSelectedObjectId(obj.id);
    setSelectedId(null);
    setSelectedClip(null);
    setDragMode(true);
    window.requestAnimationFrame(() => engineRef.current?.focusSceneObject(obj.id));
    notify(`« ${asset.name} » intégré dans la scène.`);
  };

  const handleUpdateSceneObject = (id: string, patch: Partial<SceneObject>) => {
    commitProject((p) => ({
      ...p,
      sceneObjects: (p.sceneObjects || []).map((o) => (o.id === id ? { ...o, ...patch } : o)),
    }), false);
  };

  const handleDuplicateSceneObject = (obj: SceneObject) => {
    const copy: SceneObject = {
      ...obj,
      id: `obj-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: `${obj.name} (copie)`,
      x: Number((obj.x + 1.4).toFixed(1)),
    };
    commitProject((p) => ({ ...p, sceneObjects: [...(p.sceneObjects || []), copy] }));
    setSelectedObjectId(copy.id);
    notify('Objet dupliqué.');
  };

  const handleDeleteSceneObject = (id: string) => {
    commitProject((p) => ({ ...p, sceneObjects: (p.sceneObjects || []).filter((o) => o.id !== id) }));
    if (selectedObjectId === id) setSelectedObjectId(null);
  };

  const handleAddSfxClip = (sfxId: SfxId) => {
    const meta = SFX_CATALOG.find((s) => s.id === sfxId) ?? SFX_CATALOG[0];
    const start = Number(Math.max(0, Math.min(sceneDuration - 0.3, sceneLocalTime)).toFixed(2));
    const end = Number(Math.min(sceneDuration, start + meta.duration).toFixed(2));
    const clip: AudioClip = {
      id: `sfx-${Date.now()}`,
      sceneId: activeScene?.id,
      name: `SFX · ${meta.label}`,
      kind: 'sfx',
      sfxId,
      start,
      end,
      offset: 0,
      volume: 0.9,
      color: meta.color,
    };
    commitProject((p) => ({ ...p, audioClips: [...p.audioClips, clip] }));
    engineRef.current?.previewSfx(sfxId);
    setSelectedClip({ kind: 'audio', id: clip.id });
    notify(`Bruitage « ${meta.label} » posé à ${start}s.`);
  };

  const handleAddVfxClip = (type: VfxType) => {
    const meta = VFX_CATALOG.find((v) => v.id === type) ?? VFX_CATALOG[0];
    const start = Number(Math.max(0, Math.min(sceneDuration - 0.5, sceneLocalTime)).toFixed(2));
    const end = Number(Math.min(sceneDuration, start + meta.duration).toFixed(2));
    const clip: VfxClip = {
      id: `vfx-${Date.now()}`,
      sceneId: activeScene?.id,
      type,
      name: meta.label,
      start,
      end,
      targetCharId: selectedId ?? undefined,
      intensity: 1,
    };
    commitProject((p) => ({ ...p, vfxClips: [...(p.vfxClips || []), clip] }));
    setSelectedClip({ kind: 'vfx', id: clip.id });
    notify(`Effet « ${meta.label} » posé sur la piste Effets 3D.`);
  };

  const handlePrepareVoiceover = () => {
    engineRef.current?.setPlaying(false);
    engineRef.current?.stopAllAudio();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPlaying(false);
  };

  if (AUTH_ENABLED && !authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0D11] text-sm text-white/60">
        Vérification de la session…
      </div>
    );
  }

  if (viewerMode) {
    const handleToggleFollow = () => {
      setAiFollowEnabled((prev) => {
        const next = !prev;
        engineRef.current?.setAiFollowEnabled(next);
        return next;
      });
    };
    const handleFocusAngle = (
      angle: 'front' | 'three_quarter' | 'side_left' | 'side_right' | 'back',
      part: CameraFocusPart
    ) => {
      const charId = selectedId ?? project.characters[0]?.id;
      if (charId) {
        engineRef.current?.focusCharacterPart(charId, part, angle, false);
      }
    };
    const handleCaptureForAi = () => {
      const png = engineRef.current?.capturePng();
      if (png) {
        sendCapturedPngToVsCode(png, false, lastActivity?.label ?? 'capture-manuelle');
      }
    };
    const handleSubmitFeedback = (
      text: string,
      includeScreenshot: boolean,
      part?: CameraFocusPart
    ) => {
      const shot = includeScreenshot ? engineRef.current?.capturePng() : undefined;
      const note: ViewerFeedbackNote = {
        id: `fb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        text,
        targetPart: part,
        targetId: selectedId ?? project.characters[0]?.id,
        time: Number(currentTime.toFixed(2)),
        screenshotDataUrl: shot,
        createdAt: Date.now(),
        status: 'pending',
      };
      setViewerNotes((prev) => [...prev.slice(-19), note]);
      sendFeedbackToVsCode(note);
    };

    return (
      <ViewerShell
        project={project}
        currentTime={currentTime}
        isPlaying={playing}
        aiFollowEnabled={aiFollowEnabled}
        lastActivity={lastActivity}
        onTogglePlay={() => engineRef.current?.setPlaying(!playing)}
        onSeek={(time) => engineRef.current?.seek(time)}
        onToggleAiFollow={handleToggleFollow}
        onFocusAngle={handleFocusAngle}
        onCaptureForAi={handleCaptureForAi}
        onSubmitFeedback={handleSubmitFeedback}
        onOpenFullStudio={() => setViewerMode(false)}
        recentNotes={viewerNotes}
      >
        <StudioViewport
          ownerId={activeOwnerId ?? LOCAL_OWNER_ID}
          project={project}
          currentTime={currentTime}
          selectedId={null}
          selectedObjectId={null}
          dragMode={false}
          modelingMode={false}
          renderMode={true}
          bubble={bubble}
          transitionOverlay={transitionOverlay}
          voiceRecording={voiceRecording}
          onEngineReady={handleEngineReady}
          callbacks={engineCallbacks}
        />
      </ViewerShell>
    );
  }

  if (AUTH_ENABLED && !authUser) return <AuthPage initialError={authError} />;

  if (!dbReady || loadedUserId !== activeOwnerId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0D11] text-sm text-white/60">
        Chargement des projets…
      </div>
    );
  }

  // Render HOME HUB first on open
  if (screen === 'home') {
    return (
      <>
        <HomeHub
          projects={projects}
          savedCharacters={savedCharacters}
          savedAssets={savedAssets}
          userEmail={authUser?.email ?? ''}
          authEnabled={AUTH_ENABLED}
          syncStatus={syncStatus}
          syncError={syncError}
          onOpenProject={openProject}
          onSignOut={handleSignOut}
          onCreateProject={handleCreateProject}
          onDuplicateProject={handleDuplicateProject}
          onDeleteProject={handleDeleteProject}
          onSaveCharacter={handleSaveCharacterRecord}
          onDeleteSavedCharacter={handleDeleteSavedChar}
          onSaveAsset={handleSaveAssetRecord}
          onDeleteSavedAsset={handleDeleteSavedAsset}
          onImportJson={handleImportJsonProject}
        />
        <OfflineIndicator />
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 rounded-lg border border-amber-500/40 bg-[#171B24] px-3.5 py-2 text-xs font-medium text-amber-200 shadow-xl">
            {toast}
          </div>
        )}
      </>
    );
  }

  // Active selected clip objects for the Right Inspector
  const selScene =
    selectedClip?.kind === 'scene'
      ? project.scenes.find((s) => s.id === selectedClip.id)
      : workspaceMode === 'scenes'
      ? activeScene
      : undefined;
  const selShot =
    selectedClip?.kind === 'shot'
      ? (project.cameraShots || []).find((s) => s.id === selectedClip.id)
      : undefined;
  const selSub =
    selectedClip?.kind === 'subtitle'
      ? project.subtitles.find((s) => s.id === selectedClip.id)
      : undefined;
  const selAudio =
    selectedClip?.kind === 'audio'
      ? project.audioClips.find((a) => a.id === selectedClip.id)
      : undefined;
  const selCam =
    selectedClip?.kind === 'camera'
      ? project.cameraKeyframes.find((k) => k.id === selectedClip.id)
      : undefined;
  const selVfx =
    selectedClip?.kind === 'vfx'
      ? (project.vfxClips || []).find((v) => v.id === selectedClip.id)
      : undefined;
  const selSceneObj = selectedObjectId
    ? (project.sceneObjects || []).find((o) => o.id === selectedObjectId)
    : undefined;
  const selActionChar =
    selectedClip?.kind === 'action'
      ? project.characters.find((c) => c.id === selectedClip.charId)
      : undefined;
  const selAction =
    selectedClip?.kind === 'action'
      ? selActionChar?.actionClips.find((a) => a.id === selectedClip.id)
      : undefined;
  const sceneTimelineProject: StudioProject = activeScene
    ? {
        ...project,
        duration: sceneDuration,
        scenes: [],
        characters: project.characters
          .filter((character) => getSceneCharState(activeScene, character).visible)
          .map((character) => ({
            ...character,
            actionClips: character.actionClips.filter((clip) => clip.sceneId === activeScene.id),
          })),
        subtitles: project.subtitles.filter((subtitle) => subtitle.sceneId === activeScene.id),
        audioClips: project.audioClips.filter(
          (clip) => !isGlobalAudioClip(clip) && clip.sceneId === activeScene.id
        ),
        vfxClips: project.vfxClips.filter((clip) => clip.sceneId === activeScene.id),
        cameraKeyframes: project.cameraKeyframes.filter(
          (keyframe) => keyframe.sceneId === activeScene.id
        ),
        cameraShots: getSceneShots(project, activeScene.id),
      }
    : project;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0B0D11] text-[#F1F3F6]">
      <OfflineIndicator />
      {/* Compact Pro Workstation Top Bar (48px) */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#101319] px-3">
        {/* Left: Home + Project Title */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => void handleGoHome()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.1] px-2.5 text-xs font-medium text-white/85 cursor-pointer shrink-0"
          >
            <Home className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden sm:inline">Accueil</span>
          </button>

          <input
            type="text"
            value={project.title}
            onChange={(e) => commitProject((p) => ({ ...p, title: e.target.value }), false)}
            aria-label="Nom du projet"
            className="w-36 sm:w-48 truncate rounded border border-transparent hover:border-white/15 focus:border-amber-500 bg-transparent px-2 py-1 font-[var(--font-display)] text-sm font-bold text-white focus:outline-none"
          />
        </div>

        {/* Center: Editor / Render mode switch + Editor Workspace Tabs */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center rounded-lg border border-white/12 bg-black/45 p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setStudioMode('editor')}
              className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                !isRenderMode ? 'bg-white/15 text-white' : 'text-white/55 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-amber-400" />
              <span>Éditeur</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDragMode(false);
                setStudioMode('render');
              }}
              className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                isRenderMode ? 'bg-emerald-500 text-[#0B0D11]' : 'text-white/55 hover:text-white'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Rendu</span>
            </button>
          </div>

          {!isRenderMode && (
            <nav className="hidden sm:flex items-center gap-1 rounded-lg bg-black/35 p-0.5 border border-white/8 overflow-x-auto">
              {[
                { id: 'montage' as const, label: 'Montage', icon: Film },
                { id: 'scenes' as const, label: 'Scènes', icon: Camera },
                { id: 'scene' as const, label: 'Modéliser', icon: Box },
                { id: 'characters' as const, label: 'Personnages', icon: Users },
                { id: 'textures' as const, label: 'Textures', icon: Palette },
                { id: 'voice' as const, label: 'Voix off', icon: Mic },
                { id: 'effects' as const, label: 'Effets & SFX', icon: Sparkles },
              ].map((m) => {
                const Icon = m.icon;
                const active = workspaceMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleWorkspaceModeChange(m.id)}
                    className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? m.id === 'scene'
                          ? 'bg-sky-400 text-[#07121b] font-bold'
                          : 'bg-amber-500 text-[#111318] font-bold'
                        : 'text-white/65 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden lg:inline">{m.label}</span>
                  </button>
                );
              })}
            </nav>
          )}
        </div>

        {/* Right: Quick Tools & Export */}
        <div className="flex items-center gap-1.5 shrink-0">
          {!isRenderMode && !isModelingMode && (
            <button
              type="button"
              onClick={() => setDragMode((d) => !d)}
              title="Déplacer un personnage directement dans la scène"
              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-medium cursor-pointer ${
                dragMode
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                  : 'border-white/10 bg-white/[0.04] text-white/75 hover:text-white'
              }`}
            >
              <Move className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Déplacer</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => commitProject((p) => ({ ...p, audioEnabled: !p.audioEnabled }), false)}
            title={project.audioEnabled ? 'Couper le son' : 'Activer le son'}
            aria-label="Audio"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/75 hover:text-white cursor-pointer"
          >
            {project.audioEnabled ? <Volume2 className="h-3.5 w-3.5 text-sky-400" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() =>
              commitProject(
                (p) => ({
                  ...p,
                  format:
                    p.format === '9:16'
                      ? '16:9'
                      : p.format === '16:9'
                      ? '1:1'
                      : '9:16',
                }),
                false
              )
            }
            title="Changer le format vidéo (9:16 / 16:9 / 1:1)"
            className="h-8 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 font-mono text-[11px] font-semibold text-white/85 hover:bg-white/[0.1] cursor-pointer"
          >
            {project.format}
          </button>

          <PWAInstallButton compact />

          {AUTH_ENABLED && (
            <>
              <span
                title={syncError || undefined}
                className={`hidden xl:inline-flex h-8 items-center rounded-lg border px-2 text-[10px] ${
                  syncStatus === 'error'
                    ? 'border-red-400/25 text-red-200'
                    : syncStatus === 'offline'
                    ? 'border-amber-400/25 text-amber-200'
                    : syncStatus === 'syncing'
                    ? 'border-sky-400/25 text-sky-200'
                    : 'border-emerald-400/25 text-emerald-200'
                }`}
              >
                {syncStatus === 'error'
                  ? 'Sync en erreur'
                  : syncStatus === 'offline'
                  ? 'Hors ligne'
                  : syncStatus === 'syncing'
                  ? 'Synchronisation…'
                  : 'Synchronisé'}
              </span>

              <button
                type="button"
                onClick={() => void handleSignOut()}
                title={`Se déconnecter (${authUser?.email ?? ''})`}
                aria-label="Se déconnecter"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/75 hover:text-white cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setMcpOpen(true)}
            title="Connecteur et outils MCP"
            aria-label="MCP"
            className="hidden sm:inline-flex h-8 items-center gap-1 rounded-lg border border-sky-400/25 bg-sky-500/10 px-2 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/20 cursor-pointer"
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>MCP</span>
          </button>

          <button
            type="button"
            onClick={handleExportProjectJson}
            title="Télécharger le projet JSON"
            aria-label="Sauvegarder JSON"
            className="hidden sm:flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/75 hover:text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setExportError(null);
              setExportOpen(true);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 text-xs font-bold text-[#111318] cursor-pointer"
          >
            <span>Exporter</span>
          </button>
        </div>
      </header>

      {/* Main Docked 3-Pane Studio Workspace (or Clean Cinema Render Stage) */}
      <div className={`flex flex-1 min-h-0 overflow-hidden ${isRenderMode ? 'bg-[#07080B]' : ''}`}>
        {/* LEFT PANE (~276px desktop, slide-over drawer mobile) */}
        {!isRenderMode && (
        <aside
          className={`${
            mobileDrawer === 'left'
              ? 'fixed inset-y-12 left-0 z-40 flex w-[86vw] max-w-[300px] shadow-2xl'
              : 'hidden lg:flex w-[276px]'
          } shrink-0 flex-col border-r border-white/10 bg-[#101319] overflow-hidden`}
        >
          {mobileDrawer === 'left' && (
            <div className="flex items-center justify-between border-b border-white/10 px-3 py-2 lg:hidden">
              <span className="text-xs font-semibold text-amber-300">Outils studio</span>
              <button
                type="button"
                onClick={() => setMobileDrawer('none')}
                className="rounded p-1 text-white/60 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          {workspaceMode === 'scene' && (
            <SceneModelerPanel
              activePreset={activeScene?.scenePreset ?? project.scenePreset}
              sceneObjects={(project.sceneObjects || []).filter(
                (object) => object.sceneId === activeScene?.id
              )}
              savedAssets={savedAssets}
              selectedObjectId={selectedObjectId}
              dragMode={dragMode}
              onSetDragMode={setDragMode}
              onChangePreset={(preset) =>
                commitProject((p) => {
                  const selIdx =
                    selectedClip?.kind === 'scene'
                      ? p.scenes.findIndex((s) => s.id === selectedClip.id)
                      : -1;
                  const activeIndex =
                    selIdx >= 0
                      ? selIdx
                      : p.scenes.findIndex(
                          (scene) => currentTime >= scene.start && currentTime < scene.end
                        );
                  const targetIndex = activeIndex >= 0 ? activeIndex : p.scenes.length - 1;
                  return {
                    ...p,
                    scenePreset: targetIndex === 0 ? preset : p.scenePreset,
                    scenes: p.scenes.map((scene, index) => {
                      if (index !== targetIndex) return scene;
                      const nextLighting =
                        preset === 'fete_nuit'
                          ? 'night'
                          : scene.lighting === 'night' &&
                            (preset === 'classe' ||
                              preset === 'boulangerie' ||
                              preset === 'mairie' ||
                              preset === 'palais' ||
                              preset === 'rue_marchande' ||
                              preset === 'snack')
                          ? 'sun'
                          : scene.lighting;
                      return { ...scene, scenePreset: preset, lighting: nextLighting };
                    }),
                  };
                })
              }
              onAddObject={handleAddSceneObject}
              onAddSavedAsset={handleAddSavedAsset}
              onSelectObject={(id) => {
                handleSelectSceneObject(id);
                if (id) setMobileDrawer('right');
              }}
              onFocusObject={(id) => engineRef.current?.focusSceneObject(id)}
              onDuplicateObject={handleDuplicateSceneObject}
              onDeleteObject={handleDeleteSceneObject}
            />
          )}
          {workspaceMode === 'montage' && (
            <div className="flex h-full flex-col gap-3 overflow-y-auto studio-scroll p-3 text-xs">
              <span className="font-semibold text-white">Montage vidéo</span>
              <p className="text-[11px] leading-relaxed text-white/50">
                Assemblez les scènes, ajustez les transitions et étalonnez chaque plan individuellement.
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  onClick={addSceneAtPlayhead}
                  className="inline-flex items-center justify-center gap-1 rounded bg-amber-500/20 px-2 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/30 cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Ajouter une scène
                </button>
                <button
                  type="button"
                  onClick={addSceneFromPreviousEnd}
                  className="inline-flex items-center justify-center gap-1 rounded border border-white/12 bg-white/[0.04] px-2 py-1.5 text-[11px] font-medium text-white/85 hover:bg-white/[0.08] cursor-pointer"
                >
                  Reprendre la fin précédente
                </button>
                <button
                  type="button"
                  onClick={addGlobalMusicClip}
                  className="inline-flex items-center justify-center gap-1 rounded border border-sky-400/30 bg-sky-500/15 px-2 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                >
                  Ajouter musique globale
                </button>
              </div>

              <label className="flex items-center justify-between rounded-lg border border-white/10 bg-black/25 px-2.5 py-2 text-[11px] text-white/80 cursor-pointer">
                <span>Baisser musique sous les voix</span>
                <input
                  type="checkbox"
                  checked={project.musicDuckingEnabled !== false}
                  onChange={(e) =>
                    commitProject((p) => ({ ...p, musicDuckingEnabled: e.target.checked }), false)
                  }
                  className="accent-sky-400"
                />
              </label>

              <div className="border-t border-white/10 pt-2.5 space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-white/45">
                  Scènes ({project.scenes.length})
                </div>
                {project.scenes.map((scene, index) => {
                  const selected = selectedClip?.kind === 'scene' && selectedClip.id === scene.id;
                  const ov = hasSceneVideoOverride(scene);
                  return (
                    <button
                      key={`m-${scene.id}`}
                      type="button"
                      onClick={() => {
                        setSelectedClip({ kind: 'scene', id: scene.id });
                        engineRef.current?.seek(scene.start);
                      }}
                      className={`w-full rounded-lg border px-2.5 py-1.5 text-left cursor-pointer ${
                        selected
                          ? 'border-amber-400/70 bg-amber-500/15 text-white'
                          : 'border-white/10 bg-white/[0.025] text-white/75 hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate font-semibold">{index + 1}. {scene.name}</span>
                        {ov && (
                          <span
                            title="Filtre spécifique"
                            className="h-2 w-2 shrink-0 rounded-full bg-sky-300"
                          />
                        )}
                      </div>
                      <span className="mt-0.5 block font-mono text-[10px] text-white/45">
                        {(scene.end - scene.start).toFixed(1)} s · {TRANSITION_OPTIONS.find((t) => t.id === scene.transition)?.label || 'Coupe sèche'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {workspaceMode === 'scenes' && (
            <div className="flex h-full flex-col gap-3 overflow-y-auto studio-scroll p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">Éditeur de scène</span>
                <button
                  type="button"
                  onClick={addSceneAtPlayhead}
                  className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/30 cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Ajouter
                </button>
              </div>
              <p className="text-[10px] leading-relaxed text-white/45">
                Chaque scène possède sa durée, ses personnages et ses pistes indépendantes.
              </p>
              <div className="space-y-1.5">
                {project.scenes.map((scene, index) => {
                  const selected = activeScene?.id === scene.id;
                  return (
                    <button
                      key={scene.id}
                      type="button"
                      onClick={() => {
                        setEditingSceneId(scene.id);
                        setSelectedClip(null);
                        engineRef.current?.seek(scene.start);
                      }}
                      className={`w-full rounded-lg border p-2 text-left cursor-pointer ${
                        selected
                          ? 'border-violet-400/70 bg-violet-500/15 text-white'
                          : 'border-white/10 bg-white/[0.025] text-white/75 hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="font-semibold">{index + 1}. {scene.name}</span>
                      <span className="mt-0.5 block font-mono text-[10px] text-white/45">
                        Durée : {(scene.end - scene.start).toFixed(1)} s
                      </span>
                    </button>
                  );
                })}
              </div>
              {activeScene && (
                <div className="border-t border-white/10 pt-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-white/70">Plans caméra</span>
                    <button
                      type="button"
                      onClick={() => addCameraShotAtPlayhead('medium')}
                      className="inline-flex items-center gap-1 rounded bg-indigo-500/25 px-2 py-1 text-[10px] font-semibold text-indigo-200 hover:bg-indigo-500/35 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" /> Nouveau plan
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => addCameraShotAtPlayhead('custom')}
                    className="w-full rounded border border-indigo-400/50 bg-indigo-500/20 hover:bg-indigo-500/30 py-1.5 text-[11px] font-semibold text-indigo-100 cursor-pointer"
                  >
                    + Plan depuis l’angle actuel
                  </button>
                  <div className="grid grid-cols-2 gap-1">
                    {CAMERA_SHOT_TYPES.slice(0, 6).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => addCameraShotAtPlayhead(st.id)}
                        className="rounded border border-white/10 bg-white/[0.03] px-2 py-1 text-[10px] text-white/75 hover:border-indigo-400/50 hover:bg-indigo-500/15 hover:text-white cursor-pointer truncate"
                      >
                        + {st.short}
                      </button>
                    ))}
                  </div>
                  <div className="pt-1 border-t border-white/8">
                    <div className="mb-1.5 text-[11px] font-medium text-white/70">Cadrages rapides</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {CAMERA_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            applyCameraPresetToScene({
                              position: preset.position,
                              target: preset.target,
                              fov: preset.fov,
                            }, activeScene.id)
                          }
                          className="rounded border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-white/75 hover:bg-white/[0.08] cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {workspaceMode === 'characters' && (
            <div className="flex h-full flex-col gap-3 overflow-y-auto studio-scroll p-3 text-xs">
              {activeScene && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                  <div className="font-semibold truncate">Scène active : {activeScene.name}</div>
                  <div className="text-[10px] text-amber-200/70">Positions indépendantes par scène</div>
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">
                  Dans cette scène ({project.characters.filter((c) => getSceneCharState(activeScene, c).visible).length})
                </span>
                <button
                  type="button"
                  onClick={addCharacter}
                  className="inline-flex items-center gap-1 rounded bg-amber-500 hover:bg-amber-400 px-2 py-1 text-[11px] font-bold text-[#111318] cursor-pointer"
                >
                  <UserPlus className="h-3 w-3" /> Nouveau
                </button>
              </div>

              <div className="space-y-1.5">
                {project.characters
                  .filter((ch) => getSceneCharState(activeScene, ch).visible)
                  .map((ch) => {
                    const sel = ch.id === selectedId;
                    const st = getSceneCharState(activeScene, ch);
                    return (
                      <div
                        key={ch.id}
                        className={`flex w-full items-center gap-2 rounded-lg border p-2 ${
                          sel
                            ? 'border-amber-500 bg-amber-500/15 text-white'
                            : 'border-white/8 bg-white/[0.025] text-white/80 hover:bg-white/[0.06]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(ch.id);
                            setSelectedClip(null);
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                        >
                          <div className="flex flex-col items-center shrink-0">
                            <div className="h-3.5 w-3.5 rounded-[3px]" style={{ backgroundColor: ch.skinColor }} />
                            <div className="h-4 w-4 rounded-[2px]" style={{ backgroundColor: ch.shirtColor }} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-semibold">{ch.name}</div>
                            <div className="text-[10px] text-white/45">
                              {ANIMATION_OPTIONS.find((a) => a.id === st.animation)?.label} · ({st.x}, {st.z})
                            </div>
                          </div>
                        </button>
                        {activeScene && (
                          <button
                            type="button"
                            onClick={() => removeCharacterFromScene(ch.id, activeScene.id)}
                            title="Retirer uniquement de cette scène"
                            className="rounded p-1 text-white/40 hover:bg-white/10 hover:text-rose-300 cursor-pointer shrink-0"
                          >
                            <EyeOff className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>

              {/* Importer un personnage depuis une autre scène */}
              {activeScene &&
                project.characters.some((ch) => !getSceneCharState(activeScene, ch).visible) && (
                  <div className="border-t border-white/8 pt-3 space-y-2">
                    <div className="font-medium text-sky-300">
                      Importer d’une autre scène
                    </div>
                    <div className="space-y-1.5">
                      {project.characters
                        .filter((ch) => !getSceneCharState(activeScene, ch).visible)
                        .map((ch) => {
                          const fromScene = project.scenes.find(
                            (s) => s.id !== activeScene.id && s.characterStates?.[ch.id]?.visible
                          );
                          return (
                            <div
                              key={ch.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-sky-500/20 bg-sky-500/5 px-2 py-1.5"
                            >
                              <div className="min-w-0 flex-1 flex items-center gap-2">
                                <div className="flex flex-col items-center shrink-0">
                                  <div className="h-2.5 w-2.5 rounded-[2px]" style={{ backgroundColor: ch.skinColor }} />
                                  <div className="h-3 w-3 rounded-[2px]" style={{ backgroundColor: ch.shirtColor }} />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="truncate font-medium text-white">{ch.name}</div>
                                  <div className="truncate text-[10px] text-white/45">
                                    {fromScene ? `Depuis : ${fromScene.name}` : 'Masqué dans ce projet'}
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => importCharacterIntoScene(ch.id, activeScene.id, fromScene?.id)}
                                className="rounded bg-sky-500/25 hover:bg-sky-500 hover:text-white px-2 py-1 text-[10px] font-semibold text-sky-200 cursor-pointer shrink-0"
                              >
                                Importer ici
                              </button>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}

              {/* Saved Characters Library (IndexedDB) */}
              <div className="border-t border-white/8 pt-3 space-y-2">
                <div className="font-medium text-white/75">Bibliothèque IndexedDB ({savedCharacters.length})</div>
                {savedCharacters.length === 0 ? (
                  <p className="text-[11px] text-white/40 leading-relaxed">
                    Cliquez sur « Sauver » dans l’inspecteur à droite pour réutiliser un personnage dans d’autres projets.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {savedCharacters.map((rec) => (
                      <div
                        key={rec.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium text-white">{rec.name}</div>
                          <div className="text-[10px] text-white/40">{rec.config.shirtPattern}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => importSavedCharToScene(rec)}
                          className="rounded bg-white/10 hover:bg-amber-500 hover:text-[#111318] px-2 py-1 text-[10px] font-semibold cursor-pointer"
                        >
                          Ajouter
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedChar(rec.id)}
                          aria-label="Supprimer"
                          className="text-white/40 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Saved Custom Houses & Objects (IndexedDB) */}
              {savedAssets.length > 0 && (
                <div className="border-t border-white/8 pt-3 space-y-2">
                  <div className="font-medium text-amber-200/90">
                    Mes maisons &amp; objets ({savedAssets.length})
                  </div>
                  <div className="space-y-1.5">
                    {savedAssets.map((asset) => (
                      <div
                        key={asset.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/25 bg-amber-500/[0.05] px-2 py-1.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium text-white">{asset.name}</div>
                          <div className="text-[10px] text-white/45">
                            {asset.category === 'house' ? 'Maison' : 'Objet'} · {asset.parts.length} pièces
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAddSavedAsset(asset)}
                          className="rounded bg-amber-500/25 hover:bg-amber-500 hover:text-[#111318] px-2 py-1 text-[10px] font-semibold text-amber-200 cursor-pointer"
                        >
                          Intégrer
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {workspaceMode === 'textures' && (
            <TextureStudio
              character={selectedChar}
              savedTextures={savedTextures}
              onApplyTexture={handleApplyCustomTexture}
              onSaveTextureToDb={handleSaveTextureToDb}
              onDeleteSavedTexture={handleDeleteSavedTexture}
            />
          )}

          {workspaceMode === 'voice' && (
            <VoiceSubtitleStudio
              characters={project.characters}
              selectedSpeakerId={selectedChar?.id ?? ''}
              currentTime={sceneLocalTime}
              duration={sceneDuration}
              voiceRecording={voiceRecording}
              onVoiceStateChange={setVoiceRecording}
              onPrepareVoiceover={handlePrepareVoiceover}
              onCountdownBeep={(isGo) => engineRef.current?.playCountdownBeep(isGo)}
              onImportAudioClip={handleImportAudioClip}
              onSaveRecordedVoiceover={handleSaveRecordedVoiceover}
              onGenerateAutoSubtitles={handleGenerateAutoSubtitles}
              onPreviewTts={handlePreviewTts}
            />
          )}

          {workspaceMode === 'effects' && (
            <EffectsPanel
              project={project}
              activeScene={activeScene}
              onUpdate={(patch) => commitProject((p) => ({ ...p, ...patch }), false)}
              onUpdateSceneVideoOverrides={handleUpdateSceneVideoOverrides}
              onPreviewSfx={(sfxId) => engineRef.current?.previewSfx(sfxId)}
              onAddSfxClip={handleAddSfxClip}
              onAddVfxClip={handleAddVfxClip}
            />
          )}
        </aside>
        )}

        {/* CENTER 3D VIEWPORT */}
        <main
          className={`relative flex-1 min-w-0 ${
            isRenderMode
              ? 'flex flex-col items-center justify-center gap-4 bg-[#07080B] p-4 sm:p-6 overflow-hidden'
              : isModelingMode
              ? 'flex flex-col bg-[#090d14]'
              : 'bg-[#080A0E]'
          }`}
        >
          {isModelingMode && (
            <div className="z-10 flex min-h-11 shrink-0 items-center justify-between gap-2 border-b border-sky-400/20 bg-[#0d141e] px-3 sm:px-4">
              <div className="flex min-w-0 items-center gap-2">
                <Box className="h-4 w-4 shrink-0 text-sky-300" />
                <span className="hidden text-[10px] font-bold uppercase tracking-[0.14em] text-sky-100 sm:inline">
                  Espace 3D
                </span>
                <span className="truncate text-[10px] text-white/45">
                  {selectedObjectId
                    ? project.sceneObjects.find((object) => object.id === selectedObjectId)?.name ?? 'Objet sélectionné'
                    : 'Ajoutez un modèle depuis la bibliothèque'}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="hidden font-mono text-[10px] tabular-nums text-white/35 sm:inline">
                  {currentTime.toFixed(2)} s · aperçu figé
                </span>
                <button
                  type="button"
                  onClick={() => setDragMode(true)}
                  aria-pressed={dragMode}
                  className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[10px] font-semibold ${
                    dragMode
                      ? 'border-sky-300/60 bg-sky-400 text-[#07121b]'
                      : 'border-white/10 bg-white/[0.04] text-white/65 hover:text-white'
                  }`}
                >
                  <Move className="h-3 w-3" />
                  <span className="hidden sm:inline">Déplacer</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDragMode(false)}
                  aria-pressed={!dragMode}
                  className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[10px] font-semibold ${
                    !dragMode
                      ? 'border-sky-300/60 bg-sky-400 text-[#07121b]'
                      : 'border-white/10 bg-white/[0.04] text-white/65 hover:text-white'
                  }`}
                >
                  <Orbit className="h-3 w-3" />
                  <span className="hidden sm:inline">Caméra</span>
                </button>
                <div
                  role="group"
                  aria-label="Vues de modélisation"
                  className="flex items-center gap-0.5 rounded-md border border-white/10 bg-black/20 p-0.5"
                >
                  {([
                    ['perspective', '3D'],
                    ['top', 'Dessus'],
                    ['front', 'Face'],
                    ['side', 'Côté'],
                  ] as const).map(([view, label]) => (
                    <button
                      key={view}
                      type="button"
                      onClick={() => {
                        setModelingView(view);
                        setDragMode(true);
                        engineRef.current?.setModelingView(view);
                      }}
                      aria-label={`Vue ${label.toLowerCase()}`}
                      aria-pressed={modelingView === view}
                      title={`Vue ${label}`}
                      className={`inline-flex h-6 items-center justify-center rounded px-1.5 text-[9px] font-semibold ${
                        modelingView === view
                          ? 'bg-sky-400 text-[#07121b]'
                          : 'text-white/55 hover:bg-white/[0.08] hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={!selectedObjectId}
                  onClick={() => {
                    if (selectedObjectId) engineRef.current?.focusSceneObject(selectedObjectId);
                  }}
                  title="Cadrer l’objet sélectionné"
                  aria-label="Cadrer l’objet sélectionné"
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 text-[10px] font-medium text-white/65 hover:text-white disabled:opacity-30"
                >
                  <Focus className="h-3 w-3" />
                  <span className="hidden sm:inline">Cadrer</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleWorkspaceModeChange('montage')}
                  className="hidden h-7 items-center rounded-md border border-white/10 bg-white/[0.04] px-2 text-[10px] font-medium text-white/65 hover:text-white sm:inline-flex"
                >
                  Retour au montage
                </button>
              </div>
            </div>
          )}
          <div
            className={
              isRenderMode
                ? 'relative overflow-hidden rounded-xl border border-white/15 bg-black shadow-2xl'
                : isModelingMode
                ? 'relative min-h-0 w-full flex-1'
                : 'relative h-full w-full'
            }
            style={
              isRenderMode
                ? project.format === '9:16'
                  ? { aspectRatio: '9 / 16', height: 'calc(100% - 62px)', maxWidth: '100%' }
                  : project.format === '1:1'
                  ? { aspectRatio: '1 / 1', height: 'calc(100% - 62px)', maxWidth: '100%' }
                  : { aspectRatio: '16 / 9', width: '100%', maxHeight: 'calc(100% - 62px)' }
                : undefined
            }
          >
            <StudioViewport
              ownerId={activeOwnerId ?? LOCAL_OWNER_ID}
              project={project}
              currentTime={currentTime}
              selectedId={selectedId}
              selectedObjectId={selectedObjectId}
              dragMode={dragMode}
              modelingMode={isModelingMode}
              renderMode={isRenderMode}
              bubble={bubble}
              transitionOverlay={
                workspaceMode === 'scenes'
                  ? { type: 'none', amount: 0 }
                  : transitionOverlay
              }
              voiceRecording={voiceRecording}
              onEngineReady={handleEngineReady}
              callbacks={engineCallbacks}
            />
          </div>

          {isRenderMode && (
            <div className="flex w-full max-w-2xl items-center gap-3 rounded-xl border border-white/12 bg-[#12161E] px-3.5 py-2 shadow-xl">
              <button
                type="button"
                onClick={() => engineRef.current?.seek(0)}
                title="Retour au début"
                aria-label="Retour au début"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/75 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <SkipBack className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.setPlaying(!playing)}
                title="Lecture / Pause (Espace)"
                aria-label={playing ? 'Pause' : 'Lecture'}
                className="flex h-8 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-[#0B0D11] hover:bg-emerald-400 cursor-pointer"
              >
                {playing ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 fill-current ml-0.5" />
                )}
              </button>
              <span className="shrink-0 font-mono tabular-nums text-xs text-white/85">
                {currentTime.toFixed(1)}s
              </span>
              <input
                type="range"
                min={0}
                max={project.duration}
                step={0.05}
                value={currentTime}
                onChange={(e) => engineRef.current?.seek(Number(e.target.value))}
                className="studio-slider flex-1"
              />
              <span className="shrink-0 font-mono tabular-nums text-xs text-white/45">
                {project.duration}s
              </span>
              <div className="h-4 w-px bg-white/12" />
              <button
                type="button"
                onClick={() =>
                  commitProject((p) => ({ ...p, bubblesEnabled: !(p.bubblesEnabled !== false) }), false)
                }
                title={project.bubblesEnabled !== false ? 'Masquer les bulles' : 'Afficher les bulles'}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border cursor-pointer ${
                  project.bubblesEnabled !== false
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/10 bg-white/[0.03] text-white/40 hover:text-white'
                }`}
              >
                {project.bubblesEnabled !== false ? (
                  <MessageSquare className="h-3.5 w-3.5" />
                ) : (
                  <MessageSquareOff className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  commitProject((p) => ({ ...p, subtitlesEnabled: !(p.subtitlesEnabled !== false) }), false)
                }
                title={project.subtitlesEnabled !== false ? 'Masquer les sous-titres' : 'Afficher les sous-titres'}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border cursor-pointer ${
                  project.subtitlesEnabled !== false
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                    : 'border-white/10 bg-white/[0.03] text-white/40 hover:text-white'
                }`}
              >
                <Subtitles className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleCapturePng}
                className="hidden sm:inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.05] hover:bg-white/[0.1] px-2.5 text-xs font-medium text-white cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>PNG</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportError(null);
                  setExportOpen(true);
                }}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 text-xs font-bold text-[#111318] cursor-pointer"
              >
                <span>Exporter</span>
              </button>
            </div>
          )}
        </main>

        {/* RIGHT PANE: CONTEXT-SENSITIVE INSPECTOR (~280px desktop, drawer mobile) */}
        {!isRenderMode && (
        <aside
          className={`${
            mobileDrawer === 'right'
              ? 'fixed inset-y-12 right-0 z-40 flex w-[86vw] max-w-[300px] shadow-2xl'
              : 'hidden md:flex w-[280px]'
          } shrink-0 flex-col border-l border-white/10 bg-[#101319] overflow-y-auto studio-scroll p-3 text-xs`}
        >
          {mobileDrawer === 'right' && (
            <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2 md:hidden">
              <span className="text-xs font-semibold text-amber-300">Inspecteur</span>
              <button
                type="button"
                onClick={() => setMobileDrawer('none')}
                className="rounded p-1 text-white/60 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Placed 3D Scene Object Inspector */}
          {selSceneObj && (
            <div className="space-y-3 mb-4 pb-3 border-b border-white/10">
              <div className="flex items-center justify-between border-b border-white/8 pb-2">
                <div className="min-w-0">
                  <div className="text-[9px] font-semibold uppercase tracking-[0.12em] text-sky-300/65">Inspecteur 3D</div>
                  <div className="truncate font-semibold text-sky-100">{selSceneObj.name}</div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleDuplicateSceneObject(selSceneObj)}
                    className="rounded p-1 text-white/60 hover:bg-white/10 hover:text-white cursor-pointer"
                    title="Dupliquer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSceneObject(selSceneObj.id)}
                    className="rounded p-1 text-white/60 hover:bg-rose-500/20 hover:text-rose-300 cursor-pointer"
                    title="Supprimer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <label className="block">
                <span className="mb-1 block text-[10px] text-white/50">Nom de l’objet</span>
                <input
                  type="text"
                  value={selSceneObj.name}
                  onChange={(e) => handleUpdateSceneObject(selSceneObj.id, { name: e.target.value })}
                  className="w-full rounded border border-white/12 bg-black/35 px-2 py-1.5 text-white outline-none focus:border-sky-400/50"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="mb-1 flex items-center justify-between gap-1 text-[10px] text-white/50">
                    <span>Position X</span>
                    <input
                      type="number"
                      min={-12}
                      max={12}
                      step={0.1}
                      value={selSceneObj.x}
                      onChange={(e) => handleUpdateSceneObject(selSceneObj.id, { x: Number(e.target.value) })}
                      className="w-14 rounded border border-white/10 bg-black/30 px-1 py-0.5 text-right font-mono text-[10px] text-white/80"
                    />
                  </div>
                  <input type="range" min={-12} max={12} step={0.2} value={selSceneObj.x} onChange={(e) => handleUpdateSceneObject(selSceneObj.id, { x: Number(e.target.value) })} className="studio-slider w-full" />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between gap-1 text-[10px] text-white/50">
                    <span>Position Z</span>
                    <input
                      type="number"
                      min={-16}
                      max={10}
                      step={0.1}
                      value={selSceneObj.z}
                      onChange={(e) => handleUpdateSceneObject(selSceneObj.id, { z: Number(e.target.value) })}
                      className="w-14 rounded border border-white/10 bg-black/30 px-1 py-0.5 text-right font-mono text-[10px] text-white/80"
                    />
                  </div>
                  <input type="range" min={-16} max={10} step={0.2} value={selSceneObj.z} onChange={(e) => handleUpdateSceneObject(selSceneObj.id, { z: Number(e.target.value) })} className="studio-slider w-full" />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between gap-1 text-[10px] text-white/50">
                    <span>Position Y</span>
                    <input
                      type="number"
                      min={-3}
                      max={10}
                      step={0.1}
                      value={selSceneObj.y}
                      onChange={(e) => handleUpdateSceneObject(selSceneObj.id, { y: Number(e.target.value) })}
                      className="w-14 rounded border border-white/10 bg-black/30 px-1 py-0.5 text-right font-mono text-[10px] text-white/80"
                    />
                  </div>
                  <input type="range" min={-3} max={10} step={0.2} value={selSceneObj.y} onChange={(e) => handleUpdateSceneObject(selSceneObj.id, { y: Number(e.target.value) })} className="studio-slider w-full" />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between gap-1 text-[10px] text-white/50">
                    <span>Échelle</span>
                    <input
                      type="number"
                      min={0.4}
                      max={2.4}
                      step={0.1}
                      value={selSceneObj.scale}
                      onChange={(e) => handleUpdateSceneObject(selSceneObj.id, { scale: Number(e.target.value) })}
                      className="w-14 rounded border border-white/10 bg-black/30 px-1 py-0.5 text-right font-mono text-[10px] text-white/80"
                    />
                  </div>
                  <input type="range" min={0.4} max={2.4} step={0.1} value={selSceneObj.scale} onChange={(e) => handleUpdateSceneObject(selSceneObj.id, { scale: Number(e.target.value) })} className="studio-slider w-full" />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between gap-1 text-[10px] text-white/50">
                    <span>Rotation</span>
                    <input
                      type="number"
                      min={-180}
                      max={180}
                      step={1}
                      value={Math.round((selSceneObj.rotationY * 180) / Math.PI)}
                      onChange={(e) => handleUpdateSceneObject(selSceneObj.id, { rotationY: (Number(e.target.value) * Math.PI) / 180 })}
                      className="w-14 rounded border border-white/10 bg-black/30 px-1 py-0.5 text-right font-mono text-[10px] text-white/80"
                    />
                  </div>
                  <input type="range" min={-Math.PI} max={Math.PI} step={0.1} value={selSceneObj.rotationY} onChange={(e) => handleUpdateSceneObject(selSceneObj.id, { rotationY: Number(e.target.value) })} className="studio-slider w-full" />
                </div>
              </div>
              <div>
                <div className="mb-1 text-[10px] text-white/55">Couleur du modèle</div>
                <div className="flex flex-wrap gap-1.5">
                  {['#ef4444', '#facc15', '#38bdf8', '#22c55e', '#a855f7', '#f97316', '#f8fafc', '#18181b', '#92400e'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => handleUpdateSceneObject(selSceneObj.id, { color: c })}
                      className={`h-5 w-5 rounded border cursor-pointer ${selSceneObj.color === c ? 'border-white scale-110' : 'border-white/20'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedObjectId(null)}
                className="w-full rounded border border-white/10 bg-white/[0.04] py-1.5 text-[10.5px] text-white/75 hover:text-white cursor-pointer"
              >
                Fermer l’objet
              </button>
            </div>
          )}

          {/* VFX Clip Inspector */}
          {selVfx && (
            <div className="space-y-3 mb-4 pb-3 border-b border-white/10">
              <div className="flex items-center justify-between border-b border-white/8 pb-2">
                <span className="font-semibold text-fuchsia-300">Effet 3D · {selVfx.name}</span>
                <button type="button" onClick={() => setSelectedClip(null)} className="text-[10px] text-white/50 hover:text-white cursor-pointer">
                  Fermer
                </button>
              </div>
              <div>
                <div className="mb-1 text-[10px] text-white/55">Ancrer au personnage</div>
                <select
                  value={selVfx.targetCharId || ''}
                  onChange={(e) =>
                    commitProject((p) => ({
                      ...p,
                      vfxClips: (p.vfxClips || []).map((v) =>
                        v.id === selVfx.id ? { ...v, targetCharId: e.target.value || undefined } : v
                      ),
                    }))
                  }
                  className="w-full rounded border border-white/12 bg-[#1A1E28] px-2 py-1.5 text-[11px] text-white"
                >
                  <option value="">Centre de la scène</option>
                  {project.characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-white/55 mb-1">
                  <span>Intensité</span>
                  <span className="font-mono">{Math.round(selVfx.intensity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={1.5}
                  step={0.1}
                  value={selVfx.intensity}
                  onChange={(e) =>
                    commitProject((p) => ({
                      ...p,
                      vfxClips: (p.vfxClips || []).map((v) =>
                        v.id === selVfx.id ? { ...v, intensity: Number(e.target.value) } : v
                      ),
                    }), false)
                  }
                  className="studio-slider w-full"
                />
              </div>
            </div>
          )}

          {/* Scene Inspector */}
          {selScene && (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-white/8 pb-2">
                <span className="font-semibold text-amber-300">Inspecteur de scène</span>
                <button
                  type="button"
                  onClick={() => setSelectedClip(null)}
                  className="text-[10px] text-white/50 hover:text-white cursor-pointer"
                >
                  Fermer
                </button>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-white/55">Nom</label>
                <input
                  type="text"
                  value={selScene.name}
                  onChange={(e) =>
                    commitProject((p) => ({
                      ...p,
                      scenes: p.scenes.map((s) => (s.id === selScene.id ? { ...s, name: e.target.value } : s)),
                    }), false)
                  }
                  className="w-full rounded border border-white/12 bg-black/35 px-2 py-1.5 text-white"
                />
              </div>
              <div className="space-y-2 rounded-lg border border-white/10 bg-black/25 p-2">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-white/55">Durée de cette scène</span>
                  <span className="font-mono tabular-nums text-amber-300">
                    {(selScene.end - selScene.start).toFixed(1)} s
                  </span>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-white/55">Décor 3D ({SCENE_OPTIONS.length})</label>
                <div className="flex max-h-56 flex-col gap-1 overflow-y-auto studio-scroll pr-0.5">
                  {SCENE_OPTIONS.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() =>
                        commitProject((p) => ({
                          ...p,
                          scenes: p.scenes.map((s) => {
                            if (s.id !== selScene.id) return s;
                            const nextLighting =
                              o.id === 'fete_nuit'
                                ? 'night'
                                : s.lighting === 'night' &&
                                  (o.id === 'classe' ||
                                    o.id === 'boulangerie' ||
                                    o.id === 'mairie' ||
                                    o.id === 'palais' ||
                                    o.id === 'rue_marchande' ||
                                    o.id === 'snack')
                                ? 'sun'
                                : s.lighting;
                            return { ...s, scenePreset: o.id, lighting: nextLighting };
                          }),
                        }))
                      }
                      className={`rounded border px-2.5 py-1.5 text-left cursor-pointer ${
                        selScene.scenePreset === o.id
                          ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                          : 'border-white/10 bg-white/[0.03] text-white/75'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-white/55">Ambiance lumineuse</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {LIGHTING_OPTIONS.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() =>
                        commitProject((p) => ({
                          ...p,
                          scenes: p.scenes.map((s) => (s.id === selScene.id ? { ...s, lighting: l.id } : s)),
                        }))
                      }
                      className={`flex items-center gap-1.5 rounded border px-2 py-1.5 text-[11px] cursor-pointer ${
                        selScene.lighting === l.id
                          ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                          : 'border-white/10 bg-white/[0.03] text-white/75'
                      }`}
                    >
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: l.swatch }} />
                      <span className="truncate">{l.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-white/55">Météo</label>
                <div className="grid grid-cols-3 gap-1">
                  {WEATHER_OPTIONS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() =>
                        commitProject((p) => ({
                          ...p,
                          scenes: p.scenes.map((s) => (s.id === selScene.id ? { ...s, weather: w.id } : s)),
                        }))
                      }
                      className={`rounded border py-1 text-[11px] cursor-pointer ${
                        selScene.weather === w.id
                          ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                          : 'border-white/10 bg-white/[0.03] text-white/75'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5 pt-1 border-t border-white/8">
                {[
                  { key: 'busEnabled' as const, label: 'Minibus' },
                  { key: 'motoEnabled' as const, label: 'Moto-Taxi' },
                  { key: 'carEnabled' as const, label: 'Voiture' },
                  { key: 'crowdEnabled' as const, label: 'Foule' },
                ].map((t) => (
                  <label key={t.key} className="flex items-center justify-between cursor-pointer text-white/80">
                    <span>{t.label}</span>
                    <input
                      type="checkbox"
                      checked={selScene[t.key]}
                      onChange={(e) =>
                        commitProject((p) => ({
                          ...p,
                          scenes: p.scenes.map((s) =>
                            s.id === selScene.id ? { ...s, [t.key]: e.target.checked } : s
                          ),
                        }), false)
                      }
                      className="accent-amber-500"
                    />
                  </label>
                ))}
              </div>
              <div className="space-y-1.5 pt-2 border-t border-white/8">
                <div className="text-[11px] font-medium text-white/70">Personnages présents dans cette scène</div>
                <div className="space-y-1">
                  {project.characters.map((ch) => {
                    const st = getSceneCharState(selScene, ch);
                    return (
                      <div key={ch.id} className="flex items-center justify-between gap-2 rounded border border-white/8 bg-white/[0.025] px-2 py-1">
                        <span className="truncate text-[11px] text-white/85">{ch.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            st.visible
                              ? removeCharacterFromScene(ch.id, selScene.id)
                              : importCharacterIntoScene(ch.id, selScene.id)
                          }
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                            st.visible
                              ? 'bg-emerald-500/20 text-emerald-300 hover:bg-rose-500/20 hover:text-rose-300'
                              : 'bg-sky-500/20 text-sky-300 hover:bg-sky-500 hover:text-white'
                          }`}
                        >
                          {st.visible ? 'Présent' : 'Importer'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Per-Scene Video Grading & Transition Overrides */}
              {(() => {
                const eff = resolveEffectiveVisualSettings(project, selScene);
                const patchOv = (patch: SceneVideoOverrides) =>
                  handleUpdateSceneVideoOverrides(selScene.id, {
                    ...(selScene.videoOverrides ?? {}),
                    ...patch,
                  });
                return (
                  <div className="space-y-2.5 pt-2 border-t border-white/10">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-sky-300">
                        Étalonnage vidéo (scène)
                      </span>
                      {hasSceneVideoOverride(selScene) && (
                        <button
                          type="button"
                          onClick={() => handleUpdateSceneVideoOverrides(selScene.id, undefined)}
                          className="text-[10px] text-white/50 hover:text-amber-300 cursor-pointer"
                        >
                          Hériter global
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {FILTER_OPTIONS.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => patchOv({ filterPreset: f.id })}
                          className={`rounded border px-1.5 py-1 text-[10px] cursor-pointer truncate ${
                            eff.filterPreset === f.id
                              ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                              : 'border-white/10 bg-white/[0.03] text-white/70'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="flex justify-between text-[9.5px] text-white/55">
                          <span>Lumière</span>
                          <span className="font-mono">{Math.round(eff.brightness * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0.6}
                          max={1.45}
                          step={0.05}
                          value={eff.brightness}
                          onChange={(e) => patchOv({ brightness: Number(e.target.value) })}
                          className="studio-slider w-full"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[9.5px] text-white/55">
                          <span>Contraste</span>
                          <span className="font-mono">{Math.round(eff.contrast * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0.65}
                          max={1.5}
                          step={0.05}
                          value={eff.contrast}
                          onChange={(e) => patchOv({ contrast: Number(e.target.value) })}
                          className="studio-slider w-full"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[9.5px] text-white/55">
                          <span>Saturation</span>
                          <span className="font-mono">{Math.round(eff.saturation * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1.65}
                          step={0.05}
                          value={eff.saturation}
                          onChange={(e) => patchOv({ saturation: Number(e.target.value) })}
                          className="studio-slider w-full"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[9.5px] text-white/55">
                          <span>Vignette</span>
                          <span className="font-mono">{Math.round(eff.vignette * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={0.85}
                          step={0.05}
                          value={eff.vignette}
                          onChange={(e) => patchOv({ vignette: Number(e.target.value) })}
                          className="studio-slider w-full"
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Subtitle Inspector */}
          {selSub && (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-white/8 pb-2">
                <span className="font-semibold text-yellow-300">Inspecteur sous-titre</span>
                <button type="button" onClick={() => setSelectedClip(null)} className="text-[10px] text-white/50 hover:text-white cursor-pointer">
                  Fermer
                </button>
              </div>
              <textarea
                rows={3}
                value={selSub.text}
                onChange={(e) =>
                  commitProject((p) => ({
                    ...p,
                    subtitles: p.subtitles.map((s) => (s.id === selSub.id ? { ...s, text: e.target.value } : s)),
                  }), false)
                }
                className="w-full rounded border border-white/12 bg-black/35 p-2 text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-white/55">Début (s)</label>
                  <input
                    type="number"
                    step={0.1}
                    value={selSub.start}
                    onChange={(e) =>
                      commitProject((p) => ({
                        ...p,
                        subtitles: p.subtitles.map((s) =>
                          s.id === selSub.id ? { ...s, start: Number(e.target.value) } : s
                        ),
                      }), false)
                    }
                    className="w-full rounded border border-white/12 bg-black/35 px-2 py-1 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-white/55">Fin (s)</label>
                  <input
                    type="number"
                    step={0.1}
                    value={selSub.end}
                    onChange={(e) =>
                      commitProject((p) => ({
                        ...p,
                        subtitles: p.subtitles.map((s) =>
                          s.id === selSub.id ? { ...s, end: Number(e.target.value) } : s
                        ),
                      }), false)
                    }
                    className="w-full rounded border border-white/12 bg-black/35 px-2 py-1 font-mono text-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-white/55">Orateur (bulle 3D)</label>
                <select
                  value={selSub.speakerId || ''}
                  onChange={(e) =>
                    commitProject((p) => ({
                      ...p,
                      subtitles: p.subtitles.map((s) =>
                        s.id === selSub.id ? { ...s, speakerId: e.target.value || undefined } : s
                      ),
                    }), false)
                  }
                  className="w-full rounded border border-white/12 bg-[#1A1E28] px-2 py-1.5 text-white"
                >
                  <option value="">Narrateur</option>
                  {project.characters.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SUBTITLE_STYLE_OPTIONS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() =>
                      commitProject((p) => ({
                        ...p,
                        subtitles: p.subtitles.map((s) => (s.id === selSub.id ? { ...s, style: st.id } : s)),
                      }))
                    }
                    className={`rounded border py-1 text-[11px] cursor-pointer ${
                      selSub.style === st.id
                        ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                        : 'border-white/10 bg-white/[0.03] text-white/75'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
              <label className="flex items-center justify-between text-white/80 cursor-pointer">
                <span>Effet karaoké mot par mot</span>
                <input
                  type="checkbox"
                  checked={Boolean(selSub.karaoke)}
                  onChange={(e) =>
                    commitProject((p) => ({
                      ...p,
                      subtitles: p.subtitles.map((s) =>
                        s.id === selSub.id ? { ...s, karaoke: e.target.checked } : s
                      ),
                    }), false)
                  }
                  className="accent-amber-500"
                />
              </label>
              <label className="flex items-center justify-between text-white/80 cursor-pointer">
                <span>Bulle BD 3D au-dessus</span>
                <input
                  type="checkbox"
                  checked={Boolean(selSub.showBubble)}
                  onChange={(e) =>
                    commitProject((p) => ({
                      ...p,
                      subtitles: p.subtitles.map((s) =>
                        s.id === selSub.id ? { ...s, showBubble: e.target.checked } : s
                      ),
                    }), false)
                  }
                  className="accent-amber-500"
                />
              </label>
            </div>
          )}

          {/* Audio Clip Inspector */}
          {selAudio && (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-white/8 pb-2">
                <span className="font-semibold text-sky-300">Inspecteur audio</span>
                <button type="button" onClick={() => setSelectedClip(null)} className="text-[10px] text-white/50 hover:text-white cursor-pointer">
                  Fermer
                </button>
              </div>
              <input
                type="text"
                value={selAudio.name}
                onChange={(e) =>
                  commitProject((p) => ({
                    ...p,
                    audioClips: p.audioClips.map((a) => (a.id === selAudio.id ? { ...a, name: e.target.value } : a)),
                  }), false)
                }
                className="w-full rounded border border-white/12 bg-black/35 px-2 py-1.5 text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-white/55">Début (s)</label>
                  <input
                    type="number"
                    step={0.1}
                    value={selAudio.start}
                    onChange={(e) =>
                      commitProject((p) => ({
                        ...p,
                        audioClips: p.audioClips.map((a) =>
                          a.id === selAudio.id ? { ...a, start: Math.max(0, Number(e.target.value)) } : a
                        ),
                      }), false)
                    }
                    className="w-full rounded border border-white/12 bg-black/35 px-2 py-1 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-white/55">Fin (s)</label>
                  <input
                    type="number"
                    step={0.1}
                    value={selAudio.end}
                    onChange={(e) =>
                      commitProject((p) => ({
                        ...p,
                        audioClips: p.audioClips.map((a) =>
                          a.id === selAudio.id ? { ...a, end: Math.max(a.start + 0.3, Number(e.target.value)) } : a
                        ),
                      }), false)
                    }
                    className="w-full rounded border border-white/12 bg-black/35 px-2 py-1 font-mono text-white"
                  />
                </div>
              </div>
              <div>
                <div className="mb-1 flex justify-between text-[11px] text-white/60">
                  <span>Volume du clip</span>
                  <span className="font-mono tabular-nums">{Math.round(selAudio.volume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={selAudio.volume}
                  onChange={(e) =>
                    commitProject((p) => ({
                      ...p,
                      audioClips: p.audioClips.map((a) =>
                        a.id === selAudio.id ? { ...a, volume: Number(e.target.value) } : a
                      ),
                    }), false)
                  }
                  className="studio-slider w-full"
                />
              </div>

              <div className="space-y-2 border-t border-white/8 pt-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-white/60">Portée audio</span>
                  <div className="flex rounded border border-white/10 bg-black/35 p-0.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() =>
                        commitProject((p) => ({
                          ...p,
                          audioClips: p.audioClips.map((a) =>
                            a.id === selAudio.id
                              ? { ...a, scope: 'scene', sceneId: a.sceneId ?? activeScene?.id }
                              : a
                          ),
                        }))
                      }
                      className={`rounded px-2 py-0.5 cursor-pointer ${
                        !isGlobalAudioClip(selAudio) ? 'bg-amber-500 text-[#111318] font-semibold' : 'text-white/60'
                      }`}
                    >
                      Scène
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        commitProject((p) => ({
                          ...p,
                          audioClips: p.audioClips.map((a) =>
                            a.id === selAudio.id
                              ? { ...a, scope: 'global', sceneId: undefined }
                              : a
                          ),
                        }))
                      }
                      className={`rounded px-2 py-0.5 cursor-pointer ${
                        isGlobalAudioClip(selAudio) ? 'bg-sky-400 text-[#0b1018] font-semibold' : 'text-white/60'
                      }`}
                    >
                      Globale
                    </button>
                  </div>
                </div>

                {selAudio.kind === 'voiceover' && (
                  <div>
                    <label className="mb-1 block text-[10px] text-white/55">
                      Personnage qui parle (synchro lèvres)
                    </label>
                    <select
                      value={selAudio.speakerId || ''}
                      onChange={(e) =>
                        commitProject((p) => ({
                          ...p,
                          audioClips: p.audioClips.map((a) =>
                            a.id === selAudio.id ? { ...a, speakerId: e.target.value || undefined } : a
                          ),
                        }), false)
                      }
                      className="w-full rounded border border-white/12 bg-[#1A1E28] px-2 py-1.5 text-white"
                    >
                      <option value="">Narrateur (hors champ)</option>
                      {project.characters.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex justify-between text-[9.5px] text-white/55">
                      <span>Fondu entrée</span>
                      <span className="font-mono">{(selAudio.fadeIn ?? 0).toFixed(1)}s</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={selAudio.fadeIn ?? 0}
                      onChange={(e) =>
                        commitProject((p) => ({
                          ...p,
                          audioClips: p.audioClips.map((a) =>
                            a.id === selAudio.id ? { ...a, fadeIn: Number(e.target.value) } : a
                          ),
                        }), false)
                      }
                      className="studio-slider w-full"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[9.5px] text-white/55">
                      <span>Fondu sortie</span>
                      <span className="font-mono">{(selAudio.fadeOut ?? 0).toFixed(1)}s</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2.5}
                      step={0.05}
                      value={selAudio.fadeOut ?? 0}
                      onChange={(e) =>
                        commitProject((p) => ({
                          ...p,
                          audioClips: p.audioClips.map((a) =>
                            a.id === selAudio.id ? { ...a, fadeOut: Number(e.target.value) } : a
                          ),
                        }), false)
                      }
                      className="studio-slider w-full"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Camera Keyframe Inspector */}
          {selCam && (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-white/8 pb-2">
                <span className="font-semibold text-violet-300">Clé caméra</span>
                <button type="button" onClick={() => setSelectedClip(null)} className="text-[10px] text-white/50 hover:text-white cursor-pointer">
                  Fermer
                </button>
              </div>
              <input
                type="text"
                value={selCam.label}
                onChange={(e) =>
                  commitProject((p) => ({
                    ...p,
                    cameraKeyframes: p.cameraKeyframes.map((k) =>
                      k.id === selCam.id ? { ...k, label: e.target.value } : k
                    ),
                  }), false)
                }
                className="w-full rounded border border-white/12 bg-black/35 px-2 py-1.5 text-white"
              />
              <div>
                <label className="text-[10px] text-white/55">Temps (s)</label>
                <input
                  type="number"
                  step={0.1}
                  value={selCam.time}
                  onChange={(e) =>
                    commitProject((p) => {
                      const time = Math.max(0, Math.min(p.duration, Number(e.target.value) || 0));
                      const sceneAtTime = p.scenes.find(
                        (scene) => time >= scene.start && time < scene.end
                      );
                      return {
                        ...p,
                        cameraKeyframes: p.cameraKeyframes.map((k) =>
                          k.id === selCam.id ? { ...k, time, sceneId: sceneAtTime?.id } : k
                        ),
                      };
                    }, false)
                  }
                  className="w-full rounded border border-white/12 bg-black/35 px-2 py-1 font-mono text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const snap = engineRef.current?.getCameraSnapshot();
                  if (!snap) return;
                  commitProject((p) => ({
                    ...p,
                    cameraKeyframes: p.cameraKeyframes.map((k) =>
                      k.id === selCam.id ? { ...k, ...snap } : k
                    ),
                  }));
                  notify('Angle caméra mis à jour.');
                }}
                className="w-full rounded bg-violet-500/25 hover:bg-violet-500/35 py-2 text-xs font-semibold text-violet-100 cursor-pointer"
              >
                Enregistrer la vue actuelle
              </button>
            </div>
          )}

          {/* Camera Shot (Plan) Inspector */}
          {selShot && (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-white/8 pb-2">
                <span className="font-semibold text-indigo-300">Plan caméra</span>
                <button
                  type="button"
                  onClick={() => setSelectedClip(null)}
                  className="text-[10px] text-white/50 hover:text-white cursor-pointer"
                >
                  Fermer
                </button>
              </div>
              <input
                type="text"
                value={selShot.label}
                onChange={(e) =>
                  commitProject((p) => ({
                    ...p,
                    cameraShots: (p.cameraShots || []).map((s) =>
                      s.id === selShot.id ? { ...s, label: e.target.value } : s
                    ),
                  }), false)
                }
                className="w-full rounded border border-white/12 bg-black/35 px-2 py-1.5 text-white"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="mb-0.5 block text-[10px] text-white/55">Début (s)</label>
                  <input
                    type="number"
                    min={0}
                    max={Math.max(0, Number((selShot.end - 0.6).toFixed(2)))}
                    step={0.1}
                    disabled={selShot.start <= 0.001}
                    value={selShot.start}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (!Number.isFinite(v) || !activeScene) return;
                      commitProject((p) => {
                        const list = getSceneShots(p, activeScene.id).map((s) => ({ ...s }));
                        const idx = list.findIndex((s) => s.id === selShot.id);
                        if (idx <= 0) return p;
                        const prevShot = list[idx - 1];
                        const curr = list[idx];
                        const seam = Number(
                          Math.max(prevShot.start + 0.6, Math.min(curr.end - 0.6, v)).toFixed(2)
                        );
                        prevShot.end = seam;
                        curr.start = seam;
                        const outside = (p.cameraShots || []).filter((s) => s.sceneId !== activeScene.id);
                        return {
                          ...p,
                          cameraShots: packSceneShotsInProject(
                            [...outside, ...list],
                            activeScene.id,
                            sceneDuration,
                            true
                          ),
                        };
                      }, false);
                    }}
                    className="w-full rounded border border-white/12 bg-black/35 px-2 py-1 text-[11px] font-mono text-white disabled:opacity-45"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] text-white/55">
                    Fin (s) · {(selShot.end - selShot.start).toFixed(1)}s
                  </label>
                  <input
                    type="number"
                    min={Number((selShot.start + 0.6).toFixed(2))}
                    max={Number(sceneDuration.toFixed(2))}
                    step={0.1}
                    value={selShot.end}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (!Number.isFinite(v) || !activeScene) return;
                      commitProject((p) => {
                        const list = getSceneShots(p, activeScene.id).map((s) =>
                          s.id === selShot.id
                            ? {
                                ...s,
                                end: Number(
                                  Math.min(sceneDuration, Math.max(s.start + 0.6, v)).toFixed(2)
                                ),
                              }
                            : s
                        );
                        const outside = (p.cameraShots || []).filter((s) => s.sceneId !== activeScene.id);
                        return {
                          ...p,
                          cameraShots: packSceneShotsInProject(
                            [...outside, ...list],
                            activeScene.id,
                            sceneDuration,
                            true
                          ),
                        };
                      }, false);
                    }}
                    className="w-full rounded border border-white/12 bg-black/35 px-2 py-1 text-[11px] font-mono text-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[10px] text-white/55">Remplacer le type de plan</label>
                <div className="grid grid-cols-2 gap-1">
                  {CAMERA_SHOT_TYPES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        commitProject((p) => {
                          const visibleChars = activeScene
                            ? p.characters.filter((c) => getSceneCharState(activeScene, c).visible)
                            : p.characters;
                          const fallbackPrimary =
                            (selectedId && visibleChars.some((c) => c.id === selectedId)
                              ? selectedId
                              : undefined) ??
                            visibleChars[0]?.id ??
                            p.characters[0]?.id;
                          return {
                            ...p,
                            cameraShots: (p.cameraShots || []).map((s) => {
                              if (s.id !== selShot.id) return s;
                              const nextPrimary = s.targetCharId || fallbackPrimary;
                              const nextSecondary =
                                s.secondaryCharId && s.secondaryCharId !== nextPrimary
                                  ? s.secondaryCharId
                                  : visibleChars.find((c) => c.id !== nextPrimary)?.id ??
                                    p.characters.find((c) => c.id !== nextPrimary)?.id;
                              const nextTargetMode: CameraShot['targetMode'] =
                                st.id === 'over_shoulder'
                                  ? 'character'
                                  : st.id === 'two_shot'
                                  ? 'duo'
                                  : st.id === 'closeup' ||
                                    st.id === 'extreme_closeup' ||
                                    st.id === 'medium' ||
                                    st.id === 'american'
                                  ? s.targetMode === 'fixed'
                                    ? 'character'
                                    : s.targetMode
                                  : s.targetMode;
                              const labelMatch = s.label.match(AUTO_SHOT_LABEL_RE);
                              const nextLabel = labelMatch
                                ? `${st.short} ${labelMatch[2]}`
                                : s.label;
                              return {
                                ...s,
                                label: nextLabel,
                                type: st.id,
                                fov: st.defaultFov,
                                targetMode: nextTargetMode,
                                targetCharId: nextPrimary,
                                secondaryCharId:
                                  st.id === 'over_shoulder' || st.id === 'two_shot'
                                    ? nextSecondary
                                    : s.secondaryCharId,
                                shoulderSide:
                                  st.id === 'over_shoulder'
                                    ? s.shoulderSide ?? 'right'
                                    : s.shoulderSide,
                              };
                            }),
                          };
                        });
                        notify(`Plan remplacé par « ${st.label} ».`);
                      }}
                      className={`rounded border px-1.5 py-1 text-[10px] cursor-pointer truncate ${
                        selShot.type === st.id
                          ? 'border-indigo-400 bg-indigo-500/25 text-indigo-100'
                          : 'border-white/10 bg-white/[0.03] text-white/75'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[10px] text-white/55">Cadrage / Suivi</label>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'fixed', label: 'Fixe' },
                      { id: 'character', label: 'Acteur' },
                      { id: 'duo', label: 'Duo' },
                    ] as const
                  ).map((tm) => (
                    <button
                      key={tm.id}
                      type="button"
                      onClick={() =>
                        commitProject((p) => {
                          const visibleChars = activeScene
                            ? p.characters.filter((c) => getSceneCharState(activeScene, c).visible)
                            : p.characters;
                          return {
                            ...p,
                            cameraShots: (p.cameraShots || []).map((s) => {
                              if (s.id !== selShot.id) return s;
                              const nextPrimary =
                                s.targetCharId ||
                                selectedId ||
                                visibleChars[0]?.id ||
                                p.characters[0]?.id;
                              const nextSecondary =
                                s.secondaryCharId && s.secondaryCharId !== nextPrimary
                                  ? s.secondaryCharId
                                  : visibleChars.find((c) => c.id !== nextPrimary)?.id ??
                                    p.characters.find((c) => c.id !== nextPrimary)?.id;
                              return {
                                ...s,
                                targetMode: tm.id,
                                targetCharId: nextPrimary,
                                secondaryCharId:
                                  tm.id === 'duo' || s.type === 'over_shoulder'
                                    ? nextSecondary
                                    : s.secondaryCharId,
                              };
                            }),
                          };
                        })
                      }
                      className={`rounded border py-1 text-[10px] cursor-pointer ${
                        selShot.targetMode === tm.id
                          ? 'border-indigo-400 bg-indigo-500/25 text-indigo-100'
                          : 'border-white/10 bg-white/[0.03] text-white/70'
                      }`}
                    >
                      {tm.label}
                    </button>
                  ))}
                </div>
              </div>
              {selShot.targetMode !== 'fixed' && (
                <div className="grid grid-cols-1 gap-2">
                  <div>
                    <label className="mb-0.5 block text-[10px] text-white/55">
                      {selShot.type === 'over_shoulder'
                        ? 'Épaule de (premier plan)'
                        : 'Sujet principal'}
                    </label>
                    <select
                      value={selShot.targetCharId || ''}
                      onChange={(e) =>
                        commitProject((p) => ({
                          ...p,
                          cameraShots: (p.cameraShots || []).map((s) =>
                            s.id === selShot.id
                              ? { ...s, targetCharId: e.target.value || undefined }
                              : s
                          ),
                        }), false)
                      }
                      className="w-full rounded border border-white/12 bg-[#1A1E28] px-2 py-1 text-[11px] text-white"
                    >
                      {project.characters.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  {(selShot.targetMode === 'duo' || selShot.type === 'over_shoulder') && (
                    <div>
                      <label className="mb-0.5 block text-[10px] text-white/55">
                        {selShot.type === 'over_shoulder'
                          ? 'Regarde vers (sujet)'
                          : 'Second sujet'}
                      </label>
                      <select
                        value={selShot.secondaryCharId || ''}
                        onChange={(e) =>
                          commitProject((p) => ({
                            ...p,
                            cameraShots: (p.cameraShots || []).map((s) =>
                              s.id === selShot.id
                                ? { ...s, secondaryCharId: e.target.value || undefined }
                                : s
                            ),
                          }), false)
                        }
                        className="w-full rounded border border-white/12 bg-[#1A1E28] px-2 py-1 text-[11px] text-white"
                      >
                        <option value="">Automatique (autre acteur visible)</option>
                        {project.characters
                          .filter((c) => c.id !== selShot.targetCharId)
                          .map((c) => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                          ))}
                      </select>
                    </div>
                  )}
                  {selShot.type === 'over_shoulder' && (
                    <>
                      <div>
                        <label className="mb-1 block text-[10px] text-white/55">
                          Côté de l’épaule
                        </label>
                        <div className="grid grid-cols-2 gap-1">
                          {(
                            [
                              { id: 'left', label: 'Épaule gauche' },
                              { id: 'right', label: 'Épaule droite' },
                            ] as const
                          ).map((side) => (
                            <button
                              key={side.id}
                              type="button"
                              onClick={() =>
                                commitProject((p) => ({
                                  ...p,
                                  cameraShots: (p.cameraShots || []).map((s) =>
                                    s.id === selShot.id ? { ...s, shoulderSide: side.id } : s
                                  ),
                                }))
                              }
                              className={`rounded border py-1 text-[10px] cursor-pointer ${
                                (selShot.shoulderSide ?? 'right') === side.id
                                  ? 'border-sky-400 bg-sky-500/25 text-sky-100'
                                  : 'border-white/10 bg-white/[0.03] text-white/70'
                              }`}
                            >
                              {side.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          commitProject((p) => ({
                            ...p,
                            cameraShots: (p.cameraShots || []).map((s) => {
                              if (s.id !== selShot.id) return s;
                              const visibleChars = activeScene
                                ? p.characters.filter(
                                    (c) => getSceneCharState(activeScene, c).visible
                                  )
                                : p.characters;
                              const curPrimary = s.targetCharId || visibleChars[0]?.id;
                              const curSecondary =
                                s.secondaryCharId ||
                                visibleChars.find((c) => c.id !== curPrimary)?.id;
                              if (!curPrimary || !curSecondary) return s;
                              return {
                                ...s,
                                targetCharId: curSecondary,
                                secondaryCharId: curPrimary,
                                shoulderSide: (s.shoulderSide ?? 'right') === 'right' ? 'left' : 'right',
                              };
                            }),
                          }))
                        }
                        className="w-full rounded border border-sky-400/35 bg-sky-500/15 hover:bg-sky-500/25 py-1.5 text-[10px] font-semibold text-sky-100 cursor-pointer"
                      >
                        Inverser champ / contre-champ
                      </button>
                    </>
                  )}
                </div>
              )}
              <div>
                <label className="mb-1 block text-[10px] text-white/55">Mouvement</label>
                <select
                  value={selShot.move}
                  onChange={(e) =>
                    commitProject((p) => ({
                      ...p,
                      cameraShots: (p.cameraShots || []).map((s) =>
                        s.id === selShot.id
                          ? { ...s, move: e.target.value as CameraMoveType }
                          : s
                      ),
                    }))
                  }
                  className="w-full rounded border border-white/12 bg-[#1A1E28] px-2 py-1.5 text-[11px] text-white"
                >
                  {CAMERA_MOVE_OPTIONS.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
              </div>
              {selShot.move !== 'static' && (
                <div>
                  <div className="mb-1 flex justify-between text-[10px] text-white/55">
                    <span>Intensité mouvement</span>
                    <span className="font-mono">{Math.round((selShot.moveIntensity ?? 0.65) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1.5}
                    step={0.05}
                    value={selShot.moveIntensity ?? 0.65}
                    onChange={(e) =>
                      commitProject((p) => ({
                        ...p,
                        cameraShots: (p.cameraShots || []).map((s) =>
                          s.id === selShot.id ? { ...s, moveIntensity: Number(e.target.value) } : s
                        ),
                      }), false)
                    }
                    className="studio-slider w-full"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-[10px] text-white/55">Transition d’entrée</label>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'cut', label: 'Coupe' },
                      { id: 'smooth', label: 'Fluide' },
                      { id: 'fade', label: 'Fondu' },
                    ] as const
                  ).map((tr) => (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() =>
                        commitProject((p) => ({
                          ...p,
                          cameraShots: (p.cameraShots || []).map((s) =>
                            s.id === selShot.id
                              ? { ...s, transitionIn: tr.id as CameraShotTransition }
                              : s
                          ),
                        }))
                      }
                      className={`rounded border py-1 text-[10px] cursor-pointer ${
                        selShot.transitionIn === tr.id
                          ? 'border-indigo-400 bg-indigo-500/25 text-indigo-100'
                          : 'border-white/10 bg-white/[0.03] text-white/70'
                      }`}
                    >
                      {tr.label}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const snap = engineRef.current?.getCameraSnapshot();
                  if (!snap) return;
                  commitProject((p) => ({
                    ...p,
                    cameraShots: (p.cameraShots || []).map((s) =>
                      s.id === selShot.id
                        ? { ...s, ...snap, targetMode: 'fixed' }
                        : s
                    ),
                  }));
                  notify('Plan remplacé par l’angle actuel.');
                }}
                className="w-full rounded bg-indigo-500/25 hover:bg-indigo-500/35 py-2 text-xs font-semibold text-indigo-100 cursor-pointer"
              >
                Remplacer par l’angle actuel
              </button>
            </div>
          )}

          {/* Action Clip Inspector */}
          {selAction && selActionChar && (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-white/8 pb-2">
                <span className="font-semibold text-emerald-300">Action · {selActionChar.name}</span>
                <button type="button" onClick={() => setSelectedClip(null)} className="text-[10px] text-white/50 hover:text-white cursor-pointer">
                  Fermer
                </button>
              </div>
              <AnimationPicker
                value={selAction.animation}
                accent="emerald"
                onChange={(animation) =>
                  commitProject((p) => ({
                    ...p,
                    characters: p.characters.map((c) =>
                      c.id === selActionChar.id
                        ? {
                            ...c,
                            actionClips: c.actionClips.map((ac) =>
                              ac.id === selAction.id ? { ...ac, animation } : ac
                            ),
                          }
                        : c
                    ),
                  }))
                }
              />
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[10px] text-white/55">
                  <span>Expression</span>
                  <span className="font-mono text-white/40">{EXPRESSION_OPTIONS.length}</span>
                </div>
                <div className="grid max-h-36 grid-cols-3 gap-1 overflow-y-auto studio-scroll pr-0.5">
                  {EXPRESSION_OPTIONS.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() =>
                        commitProject((p) => ({
                          ...p,
                          characters: p.characters.map((c) =>
                            c.id === selActionChar.id
                              ? {
                                  ...c,
                                  actionClips: c.actionClips.map((ac) =>
                                    ac.id === selAction.id ? { ...ac, expression: ex.id } : ac
                                  ),
                                }
                              : c
                          ),
                        }))
                      }
                      title={ex.label}
                      className={`truncate rounded border px-1 py-1 text-[10px] cursor-pointer ${
                        selAction.expression === ex.id
                          ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                          : 'border-white/10 bg-white/[0.03] text-white/75 hover:bg-white/[0.06]'
                      }`}
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>
              </div>
              {/* Trajectoire A -> B, Duo & Parole superposée */}
              <div className="space-y-2 rounded-lg border border-white/10 bg-black/25 p-2">
                <div className="text-[10px] font-semibold text-emerald-300">
                  Trajectoire A → B & Interaction
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="text-[9.5px] text-white/50">Cible X (option.)</label>
                    <input
                      type="number"
                      step={0.5}
                      value={selAction.targetX ?? ''}
                      placeholder="auto"
                      onChange={(e) =>
                        commitProject((p) => ({
                          ...p,
                          characters: p.characters.map((c) =>
                            c.id === selActionChar.id
                              ? {
                                  ...c,
                                  actionClips: c.actionClips.map((ac) =>
                                    ac.id === selAction.id
                                      ? { ...ac, targetX: e.target.value === '' ? undefined : Number(e.target.value) }
                                      : ac
                                  ),
                                }
                              : c
                          ),
                        }))
                      }
                      className="w-full rounded border border-white/12 bg-black/40 px-1.5 py-1 text-[10.5px] text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[9.5px] text-white/50">Cible Z (option.)</label>
                    <input
                      type="number"
                      step={0.5}
                      value={selAction.targetZ ?? ''}
                      placeholder="auto"
                      onChange={(e) =>
                        commitProject((p) => ({
                          ...p,
                          characters: p.characters.map((c) =>
                            c.id === selActionChar.id
                              ? {
                                  ...c,
                                  actionClips: c.actionClips.map((ac) =>
                                    ac.id === selAction.id
                                      ? { ...ac, targetZ: e.target.value === '' ? undefined : Number(e.target.value) }
                                      : ac
                                  ),
                                }
                              : c
                          ),
                        }))
                      }
                      className="w-full rounded border border-white/12 bg-black/40 px-1.5 py-1 text-[10.5px] text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[9.5px] text-white/50">Se tourner vers (duo / sketch)</label>
                  <select
                    value={selAction.interactWithId ?? ''}
                    onChange={(e) =>
                      commitProject((p) => ({
                        ...p,
                        characters: p.characters.map((c) =>
                          c.id === selActionChar.id
                            ? {
                                ...c,
                                actionClips: c.actionClips.map((ac) =>
                                  ac.id === selAction.id
                                    ? { ...ac, interactWithId: e.target.value || undefined }
                                    : ac
                                ),
                              }
                            : c
                        ),
                      }))
                    }
                    className="w-full rounded border border-white/12 bg-[#1A1E28] px-1.5 py-1 text-[10.5px] text-white"
                  >
                    <option value="">Libre</option>
                    {project.characters
                      .filter((ch) => ch.id !== selActionChar.id)
                      .map((ch) => (
                        <option key={ch.id} value={ch.id}>{ch.name}</option>
                      ))}
                  </select>
                </div>
                <label className="flex items-center justify-between text-[10.5px] text-white/80 cursor-pointer pt-0.5">
                  <span>Parler en gardant le mouvement</span>
                  <input
                    type="checkbox"
                    checked={Boolean(selAction.talkOverlay)}
                    onChange={(e) =>
                      commitProject((p) => ({
                        ...p,
                        characters: p.characters.map((c) =>
                          c.id === selActionChar.id
                            ? {
                                ...c,
                                actionClips: c.actionClips.map((ac) =>
                                  ac.id === selAction.id ? { ...ac, talkOverlay: e.target.checked } : ac
                                ),
                              }
                            : c
                        ),
                      }))
                    }
                    className="accent-emerald-400"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Default: Selected Character Full Inspector */}
          {isModelingMode && !selSceneObj && (
            <div className="space-y-2 rounded-lg border border-sky-400/15 bg-sky-500/[0.04] p-3">
              <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-sky-200">Inspecteur d’objet</div>
              <p className="text-[10px] leading-relaxed text-white/50">
                Ajoutez un modèle ou sélectionnez un objet dans la vue 3D ou la hiérarchie pour modifier sa position, sa taille et sa couleur.
              </p>
            </div>
          )}

          {!isModelingMode && !selScene && !selShot && !selSub && !selAudio && !selCam && !selVfx && !selSceneObj && !selAction && selectedChar && (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-white/8 pb-2">
                <span className="font-semibold text-white">Acteur · {selectedChar.name}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.focusCharacter(selectedChar.id)}
                    title="Focaliser la caméra"
                    className="rounded p-1 text-white/60 hover:bg-white/10 hover:text-white cursor-pointer"
                  >
                    <Focus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => saveCharToDb(selectedChar)}
                    title="Sauver en bibliothèque IndexedDB"
                    className="rounded p-1 text-amber-400 hover:bg-amber-500/20 cursor-pointer"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateCharacter(selectedChar)}
                    title="Dupliquer"
                    className="rounded p-1 text-white/60 hover:bg-white/10 hover:text-white cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  {project.characters.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeCharacter(selectedChar.id)}
                      title="Supprimer"
                      className="rounded p-1 text-white/60 hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[10px] text-white/55">Nom du personnage</label>
                <input
                  type="text"
                  value={selectedChar.name}
                  onChange={(e) => updateChar(selectedChar.id, { name: e.target.value })}
                  className="w-full rounded border border-white/12 bg-black/35 px-2 py-1.5 text-white"
                />
              </div>

              {/* Transform (Indépendant par scène!) */}
              {activeScene && activeCharState && (
                <div className="rounded-lg border border-white/8 bg-white/[0.02] p-2 space-y-2">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-medium text-amber-300 truncate">Scène : {activeScene.name}</span>
                    {!activeCharState.visible && (
                      <button
                        type="button"
                        onClick={() => importCharacterIntoScene(selectedChar.id, activeScene.id)}
                        className="rounded bg-sky-500/25 px-1.5 py-0.5 text-sky-200 font-semibold cursor-pointer"
                      >
                        Afficher ici
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="flex justify-between text-[10px] text-white/50 mb-0.5">
                        <span>Pos X</span><span className="font-mono">{activeCharState.x}</span>
                      </div>
                      <input type="range" min={-9} max={9} step={0.1} value={activeCharState.x} onChange={(e) => updateSceneChar(activeScene.id, selectedChar.id, { x: Number(e.target.value), visible: true })} className="studio-slider w-full" />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] text-white/50 mb-0.5">
                        <span>Pos Z</span><span className="font-mono">{activeCharState.z}</span>
                      </div>
                      <input type="range" min={-10} max={8} step={0.1} value={activeCharState.z} onChange={(e) => updateSceneChar(activeScene.id, selectedChar.id, { z: Number(e.target.value), visible: true })} className="studio-slider w-full" />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] text-white/50 mb-0.5">
                        <span>Taille</span><span className="font-mono">{activeCharState.scale.toFixed(2)}</span>
                      </div>
                      <input type="range" min={0.75} max={1.35} step={0.02} value={activeCharState.scale} onChange={(e) => updateSceneChar(activeScene.id, selectedChar.id, { scale: Number(e.target.value) })} className="studio-slider w-full" />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] text-white/50 mb-0.5">
                        <span>Rotation</span><span className="font-mono">{Math.round((activeCharState.rotationY * 180) / Math.PI)}°</span>
                      </div>
                      <input type="range" min={-Math.PI} max={Math.PI} step={0.08} value={activeCharState.rotationY} onChange={(e) => updateSceneChar(activeScene.id, selectedChar.id, { rotationY: Number(e.target.value) })} className="studio-slider w-full" />
                    </div>
                  </div>
                </div>
              )}

              {/* Base Animation & Expression (Indépendants par scène) */}
              <div>
                <div className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-white/45">
                  Animation dans cette scène
                </div>
                <AnimationPicker
                  value={activeCharState?.animation ?? selectedChar.animation}
                  onChange={(animation) =>
                    activeScene
                      ? updateSceneChar(activeScene.id, selectedChar.id, { animation })
                      : updateChar(selectedChar.id, { animation })
                  }
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-[10px] text-white/55">
                  <span>Expression</span>
                  <span className="font-mono text-white/40">{EXPRESSION_OPTIONS.length}</span>
                </div>
                <div className="grid max-h-36 grid-cols-3 gap-1 overflow-y-auto studio-scroll pr-0.5">
                  {EXPRESSION_OPTIONS.map((ex) => {
                    const curExpr = activeCharState?.expression ?? selectedChar.expression;
                    return (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() =>
                          activeScene
                            ? updateSceneChar(activeScene.id, selectedChar.id, { expression: ex.id })
                            : updateChar(selectedChar.id, { expression: ex.id })
                        }
                        title={ex.label}
                        className={`truncate rounded border px-1 py-1 text-[10px] cursor-pointer ${
                          curExpr === ex.id
                            ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                            : 'border-white/10 bg-white/[0.03] text-white/70 hover:bg-white/[0.06]'
                        }`}
                      >
                        {ex.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Skin & Hair */}
              <div>
                <div className="mb-1 flex items-center justify-between text-[10px] text-white/55">
                  <span>Peau</span>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <span className="font-mono text-[9px] uppercase text-white/45">{selectedChar.skinColor}</span>
                    <input
                      type="color"
                      value={selectedChar.skinColor}
                      onChange={(e) => updateChar(selectedChar.id, { skinColor: e.target.value })}
                      className="h-4 w-5 cursor-pointer rounded border border-white/20 bg-transparent p-0"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SKIN_PALETTE.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => updateChar(selectedChar.id, { skinColor: c })}
                      className={`h-5 w-5 rounded-full border cursor-pointer ${selectedChar.skinColor === c ? 'border-white scale-110' : 'border-white/20'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 text-[10px] text-white/55">Coiffure</div>
                <div className="grid grid-cols-3 gap-1">
                  {HAIR_OPTIONS.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => updateChar(selectedChar.id, { hairStyle: h.id })}
                      className={`rounded border py-1 text-[10px] cursor-pointer ${
                        selectedChar.hairStyle === h.id
                          ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                          : 'border-white/10 bg-white/[0.03] text-white/70'
                      }`}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Accessories */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] text-white/55">Chapeau</label>
                  <select
                    value={selectedChar.hat}
                    onChange={(e) => updateChar(selectedChar.id, { hat: e.target.value as CharacterConfig['hat'] })}
                    className="w-full rounded border border-white/12 bg-[#1A1E28] px-1.5 py-1 text-[11px] text-white"
                  >
                    {HAT_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-white/55">Lunettes</label>
                  <select
                    value={selectedChar.glasses}
                    onChange={(e) => updateChar(selectedChar.id, { glasses: e.target.value as CharacterConfig['glasses'] })}
                    className="w-full rounded border border-white/12 bg-[#1A1E28] px-1.5 py-1 text-[11px] text-white"
                  >
                    {GLASSES_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[10px] text-white/55">Accessoire en main</label>
                <select
                  value={selectedChar.prop}
                  onChange={(e) => updateChar(selectedChar.id, { prop: e.target.value as CharacterConfig['prop'] })}
                  className="w-full rounded border border-white/12 bg-[#1A1E28] px-1.5 py-1 text-[11px] text-white"
                >
                  {PROP_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
              </div>

              {/* Outfit */}
              <div>
                <div className="mb-1 flex items-center justify-between text-[10px] text-white/55">
                  <span>Tenue &amp; style ({PATTERN_OPTIONS.length})</span>
                  <button
                    type="button"
                    onClick={() => setWorkspaceMode('textures')}
                    className="text-amber-400 hover:underline cursor-pointer"
                  >
                    Peindre →
                  </button>
                </div>
                <div className="grid max-h-40 grid-cols-3 gap-1 overflow-y-auto studio-scroll pr-0.5">
                  {PATTERN_OPTIONS.map((pt) => (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => {
                        const patch: Partial<CharacterConfig> = { shirtPattern: pt.id };
                        if (pt.id === 'wedding_dress') patch.bottomStyle = 'wedding_dress';
                        else if (pt.id === 'dress') patch.bottomStyle = 'dress';
                        else if (pt.id === 'suit' || pt.id === 'tuxedo') patch.bottomStyle = 'suit_pants';
                        updateChar(selectedChar.id, patch);
                      }}
                      className={`rounded border px-1 py-1 text-[10px] leading-tight cursor-pointer ${
                        selectedChar.shirtPattern === pt.id
                          ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                          : 'border-white/10 bg-white/[0.03] text-white/70 hover:text-white'
                      }`}
                    >
                      {pt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Bottom / Culotte / Robe */}
              <div>
                <div className="mb-1 text-[10px] text-white/55">Bas / Culotte / Robe</div>
                <div className="grid grid-cols-3 gap-1">
                  {BOTTOM_STYLE_OPTIONS.map((b) => {
                    const active = (selectedChar.bottomStyle ?? 'pants') === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => updateChar(selectedChar.id, { bottomStyle: b.id })}
                        className={`rounded border px-1 py-1 text-[10px] leading-tight cursor-pointer ${
                          active
                            ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                            : 'border-white/10 bg-white/[0.03] text-white/70 hover:text-white'
                        }`}
                      >
                        {b.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Color Pickers */}
              <div>
                <div className="mb-1 flex items-center justify-between text-[10px] text-white/55">
                  <span>Couleur tenue principale</span>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <span className="font-mono text-[9px] uppercase text-white/45">{selectedChar.shirtColor}</span>
                    <input
                      type="color"
                      value={selectedChar.shirtColor}
                      onChange={(e) => updateChar(selectedChar.id, { shirtColor: e.target.value })}
                      className="h-4 w-5 cursor-pointer rounded border border-white/20 bg-transparent p-0"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SHIRT_PALETTE.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => updateChar(selectedChar.id, { shirtColor: c })}
                      className={`h-5 w-5 rounded border cursor-pointer ${selectedChar.shirtColor === c ? 'border-white scale-110' : 'border-white/20'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[10px] text-white/55">
                  <span>Accent / Cravate / Nœud</span>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <span className="font-mono text-[9px] uppercase text-white/45">{selectedChar.shirtAccentColor || '#D97706'}</span>
                    <input
                      type="color"
                      value={selectedChar.shirtAccentColor || '#D97706'}
                      onChange={(e) => updateChar(selectedChar.id, { shirtAccentColor: e.target.value })}
                      className="h-4 w-5 cursor-pointer rounded border border-white/20 bg-transparent p-0"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SHIRT_PALETTE.slice(0, 10).map((c) => (
                    <button
                      key={`acc-${c}`}
                      type="button"
                      onClick={() => updateChar(selectedChar.id, { shirtAccentColor: c })}
                      className={`h-4 w-4 rounded border cursor-pointer ${selectedChar.shirtAccentColor === c ? 'border-white scale-110' : 'border-white/20'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[10px] text-white/55">
                  <span>Bas / Robe / Culotte</span>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <span className="font-mono text-[9px] uppercase text-white/45">{selectedChar.pantsColor}</span>
                    <input
                      type="color"
                      value={selectedChar.pantsColor}
                      onChange={(e) => updateChar(selectedChar.id, { pantsColor: e.target.value })}
                      className="h-4 w-5 cursor-pointer rounded border border-white/20 bg-transparent p-0"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PANTS_PALETTE.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => updateChar(selectedChar.id, { pantsColor: c })}
                      className={`h-5 w-5 rounded border cursor-pointer ${selectedChar.pantsColor === c ? 'border-white scale-110' : 'border-white/20'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="mb-1 flex items-center justify-between text-[10px] text-white/55">
                    <span>Cheveux</span>
                    <input
                      type="color"
                      value={selectedChar.hairColor}
                      onChange={(e) => updateChar(selectedChar.id, { hairColor: e.target.value })}
                      className="h-4 w-5 cursor-pointer rounded border border-white/20 bg-transparent p-0"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {HAIR_COLOR_PALETTE.slice(0, 6).map((c) => (
                      <button
                        key={`hc-${c}`}
                        type="button"
                        onClick={() => updateChar(selectedChar.id, { hairColor: c })}
                        className={`h-4 w-4 rounded-full border cursor-pointer ${selectedChar.hairColor === c ? 'border-white scale-110' : 'border-white/20'}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between text-[10px] text-white/55">
                    <span>Chaussures</span>
                    <input
                      type="color"
                      value={selectedChar.shoeColor}
                      onChange={(e) => updateChar(selectedChar.id, { shoeColor: e.target.value })}
                      className="h-4 w-5 cursor-pointer rounded border border-white/20 bg-transparent p-0"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {SHOE_PALETTE.slice(0, 6).map((c) => (
                      <button
                        key={`sc-${c}`}
                        type="button"
                        onClick={() => updateChar(selectedChar.id, { shoeColor: c })}
                        className={`h-4 w-4 rounded-full border cursor-pointer ${selectedChar.shoeColor === c ? 'border-white scale-110' : 'border-white/20'}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Character Voice Profile (TTS) */}
              <div className="space-y-2 rounded-lg border border-white/8 bg-white/[0.02] p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold text-sky-300">Profil vocal (TTS)</span>
                  <button
                    type="button"
                    onClick={() =>
                      handlePreviewTts(
                        `Bonjour, je suis ${selectedChar.name}.`,
                        selectedChar.id
                      )
                    }
                    className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[9.5px] font-semibold text-sky-200 hover:bg-sky-500/30 cursor-pointer"
                  >
                    Tester
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex justify-between text-[9.5px] text-white/50">
                      <span>Hauteur</span>
                      <span className="font-mono">{(selectedChar.voiceProfile?.pitch ?? 1).toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.65}
                      max={1.5}
                      step={0.05}
                      value={selectedChar.voiceProfile?.pitch ?? 1}
                      onChange={(e) => {
                        const prevVp: CharacterVoiceProfile = selectedChar.voiceProfile ?? {
                          pitch: 1,
                          rate: 1.02,
                          timbre: 'warm',
                        };
                        updateChar(selectedChar.id, {
                          voiceProfile: { ...prevVp, pitch: Number(e.target.value) },
                        });
                      }}
                      className="studio-slider w-full"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[9.5px] text-white/50">
                      <span>Vitesse</span>
                      <span className="font-mono">{(selectedChar.voiceProfile?.rate ?? 1.02).toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.75}
                      max={1.35}
                      step={0.03}
                      value={selectedChar.voiceProfile?.rate ?? 1.02}
                      onChange={(e) => {
                        const prevVp: CharacterVoiceProfile = selectedChar.voiceProfile ?? {
                          pitch: 1,
                          rate: 1.02,
                          timbre: 'warm',
                        };
                        updateChar(selectedChar.id, {
                          voiceProfile: { ...prevVp, rate: Number(e.target.value) },
                        });
                      }}
                      className="studio-slider w-full"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </aside>
        )}
      </div>

      {/* Mobile Tactile Quick Bar (< lg) */}
      {!isRenderMode && (
        <nav className="flex lg:hidden shrink-0 items-center justify-around border-t border-white/10 bg-[#101319] px-1 py-1.5">
          {[
            { id: 'montage' as const, label: 'Montage', icon: Film },
            { id: 'scenes' as const, label: 'Scènes', icon: Camera },
            { id: 'scene' as const, label: '3D', icon: Box },
            { id: 'characters' as const, label: 'Acteurs', icon: Users },
            { id: 'voice' as const, label: 'Voix', icon: Mic },
            { id: 'effects' as const, label: 'Effets', icon: Sparkles },
          ].map((m) => {
            const Icon = m.icon;
            const active = mobileDrawer === 'left' && workspaceMode === m.id;
            return (
              <button
                key={`mob-${m.id}`}
                type="button"
                onClick={() => {
                  handleWorkspaceModeChange(m.id);
                  setMobileDrawer(active ? 'none' : 'left');
                }}
                className={`flex min-h-[38px] flex-1 flex-col items-center justify-center rounded-lg text-[10px] font-medium cursor-pointer ${
                  active ? 'bg-amber-500/20 text-amber-300' : 'text-white/65'
                }`}
              >
                <Icon className="h-4 w-4 mb-0.5" />
                <span>{m.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileDrawer((d) => (d === 'right' ? 'none' : 'right'))}
            className={`flex min-h-[38px] flex-1 flex-col items-center justify-center rounded-lg text-[10px] font-medium cursor-pointer md:hidden ${
              mobileDrawer === 'right' ? 'bg-sky-500/20 text-sky-300' : 'text-white/65'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4 mb-0.5" />
            <span>Réglages</span>
          </button>
        </nav>
      )}

      {/* Bottom Docked Pro Multi-track Timeline */}
      {!isRenderMode && !isModelingMode && (
      <TimelinePro
        mode={workspaceMode === 'scenes' ? 'scene' : 'montage'}
        project={workspaceMode === 'scenes' ? sceneTimelineProject : project}
        currentTime={workspaceMode === 'scenes' ? sceneLocalTime : currentTime}
        playing={playing}
        loop={loop}
        open={timelineOpen}
        selectedCharId={selectedId}
        selectedClip={selectedClip}
        clipboard={clipboard}
        canUndo={historyPast.length > 0}
        canRedo={historyFuture.length > 0}
        onToggleOpen={() => setTimelineOpen((v) => !v)}
        onTogglePlay={() => engineRef.current?.setPlaying(!playing)}
        onRewind={() => engineRef.current?.seek(workspaceMode === 'scenes' ? activeScene?.start ?? 0 : 0)}
        onToggleLoop={() => {
          const next = !loop;
          setLoop(next);
          engineRef.current?.setLoop(next);
        }}
        onSeek={(t) =>
          engineRef.current?.seek(workspaceMode === 'scenes' ? (activeScene?.start ?? 0) + t : t)
        }
        onUndo={handleUndo}
        onRedo={handleRedo}
        onSelectClip={setSelectedClip}
        onSplitClip={handleSplitClip}
        onCopyClip={handleCopyClip}
        onPasteClip={handlePasteClip}
        onDuplicateClip={handleDuplicateClip}
        onCenterClip={handleCenterClip}
        onDeleteClip={handleDeleteClip}
        onMoveClip={handleMoveClip}
        onResizeClip={handleResizeClip}
        onCommitHistory={handleCommitDragHistory}
        onUpdateSceneTransition={handleUpdateSceneTransition}
        onTestTransition={handleTestTransition}
        onAddScene={addSceneAtPlayhead}
        onAddSceneFromPrevEnd={addSceneFromPreviousEnd}
        onAddCameraShot={() => addCameraShotAtPlayhead('custom')}
        onAddCameraKey={addCameraKeyframeAtPlayhead}
        onAddActionClip={addActionClipAtPlayhead}
        onAddSubtitle={addSubtitleAtPlayhead}
        onAddMusicPlaceholder={addProceduralMusicClip}
        onAddGlobalMusic={addGlobalMusicClip}
        onAddVfxClip={() => handleAddVfxClip('confetti')}
        voiceRecording={voiceRecording}
      />
      )}

      {/* Export Modal */}
      <ExportModal
        open={exportOpen}
        format={project.format}
        quality={project.exportQuality ?? '720p'}
        fps={(project.exportFps ?? 30) as ExportFps}
        bitrateQuality={(project.exportBitrateQuality ?? 'high') as ExportBitrateQuality}
        duration={project.duration}
        exporting={exporting}
        progress={exportProgress}
        error={exportError}
        onClose={() => setExportOpen(false)}
        onChangeFormat={(fmt) => commitProject((p) => ({ ...p, format: fmt }), false)}
        onChangeQuality={(q) => commitProject((p) => ({ ...p, exportQuality: q }), false)}
        onChangeFps={(fps) => commitProject((p) => ({ ...p, exportFps: fps }), false)}
        onChangeBitrateQuality={(bitrateQuality) =>
          commitProject((p) => ({ ...p, exportBitrateQuality: bitrateQuality }), false)
        }
        onStartVideoExport={(preferMp4) => {
          setExportError(null);
          setExportProgress(0);
          setExporting(true);
          engineRef.current?.startVideoExport(preferMp4 ?? true);
        }}
        onCancelExport={() => {
          engineRef.current?.cancelExport();
          setExporting(false);
        }}
        onCapturePng={handleCapturePng}
        onCaptureThumbnail={handleCaptureThumbnail}
        onExportProjectJson={handleExportProjectJson}
      />

      {/* MCP Modal */}
      <McpModal
        open={mcpOpen}
        onClose={() => setMcpOpen(false)}
        project={project}
        onApplyProject={(nextProject) => commitProject(() => nextProject)}
        onNotify={notify}
      />

      {/* Subtle Toast */}
      {toast && (
        <div className="fixed bottom-12 right-5 z-50 inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-[#171B24] px-3.5 py-2 text-xs font-medium text-amber-200 shadow-2xl">
          <Check className="h-3.5 w-3.5 text-amber-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
