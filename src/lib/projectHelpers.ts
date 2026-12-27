import type {
  AudioClip,
  CameraShot,
  CameraShotType,
  ExpressionType,
  MouthViseme,
  SceneItem,
  StudioProject,
  VideoFilterPreset,
  AspectFormat,
  ExportQuality,
  ExportBitrateQuality,
} from '../types/studio';

export interface EffectiveVisualSettings {
  filterPreset: VideoFilterPreset;
  brightness: number;
  contrast: number;
  saturation: number;
  vignette: number;
  bubblesEnabled: boolean;
  subtitlesEnabled: boolean;
  hasSceneOverrides: boolean;
}

export function resolveEffectiveVisualSettings(
  project: StudioProject,
  scene?: SceneItem
): EffectiveVisualSettings {
  const ov = scene?.videoOverrides;
  const hasSceneOverrides = Boolean(
    ov &&
      (ov.filterPreset !== undefined ||
        ov.brightness !== undefined ||
        ov.contrast !== undefined ||
        ov.saturation !== undefined ||
        ov.vignette !== undefined ||
        ov.bubblesEnabled !== undefined ||
        ov.subtitlesEnabled !== undefined)
  );
  return {
    filterPreset: ov?.filterPreset ?? project.filterPreset ?? 'none',
    brightness: ov?.brightness ?? project.brightness ?? 1,
    contrast: ov?.contrast ?? project.contrast ?? 1,
    saturation: ov?.saturation ?? project.saturation ?? 1,
    vignette: ov?.vignette ?? project.vignette ?? 0,
    bubblesEnabled: ov?.bubblesEnabled ?? project.bubblesEnabled !== false,
    subtitlesEnabled: ov?.subtitlesEnabled ?? project.subtitlesEnabled !== false,
    hasSceneOverrides,
  };
}

export function hasSceneVideoOverride(scene?: SceneItem): boolean {
  const ov = scene?.videoOverrides;
  if (!ov) return false;
  return (
    ov.filterPreset !== undefined ||
    ov.brightness !== undefined ||
    ov.contrast !== undefined ||
    ov.saturation !== undefined ||
    ov.vignette !== undefined ||
    ov.bubblesEnabled !== undefined ||
    ov.subtitlesEnabled !== undefined
  );
}

export function getExportDimensionsForFormat(
  format: AspectFormat,
  quality: ExportQuality,
  isSoftwareGl = false
): { w: number; h: number } {
  const want1080 = quality === '1080p' && !isSoftwareGl;
  if (format === '1:1') {
    return want1080 ? { w: 1080, h: 1080 } : { w: 720, h: 720 };
  }
  if (format === '9:16') {
    return want1080 ? { w: 1080, h: 1920 } : { w: 720, h: 1280 };
  }
  return want1080 ? { w: 1920, h: 1080 } : { w: 1280, h: 720 };
}

export function getExportBitrate(
  quality: ExportQuality,
  bitrateQuality: ExportBitrateQuality = 'high',
  fps = 30
): number {
  const base = quality === '1080p' ? 7_500_000 : 4_800_000;
  const qMult = bitrateQuality === 'master' ? 1.55 : bitrateQuality === 'standard' ? 0.72 : 1.0;
  const fpsMult = fps >= 60 ? 1.35 : fps <= 24 ? 0.88 : 1.0;
  return Math.round(base * qMult * fpsMult);
}

export function estimateExportSizeMb(
  durationSec: number,
  quality: ExportQuality,
  bitrateQuality: ExportBitrateQuality = 'high',
  fps = 30
): number {
  const videoBps = getExportBitrate(quality, bitrateQuality, fps);
  const audioBps = 128_000;
  const bytes = ((videoBps + audioBps) / 8) * Math.max(1, durationSec);
  return Number((bytes / (1024 * 1024)).toFixed(1));
}

export function isGlobalAudioClip(clip: AudioClip): boolean {
  return clip.scope === 'global' || (!clip.sceneId && clip.kind === 'music');
}

export function packShotsTight(shots: CameraShot[], sceneDuration: number): CameraShot[] {
  if (shots.length === 0) return [];
  const sorted = [...shots].sort((a, b) => a.start - b.start);
  const dur = Math.max(1, sceneDuration);
  const minSpan = 0.6;
  let cursor = 0;
  return sorted.map((shot, idx) => {
    const rawSpan = Math.max(minSpan, shot.end - shot.start);
    const start = Number(cursor.toFixed(2));
    const end =
      idx === sorted.length - 1
        ? Number(dur.toFixed(2))
        : Number(Math.min(dur - minSpan * (sorted.length - 1 - idx), cursor + rawSpan).toFixed(2));
    cursor = Math.max(start + minSpan * 0.5, end);
    return { ...shot, start, end };
  });
}

/**
 * Packs clips flush back-to-back starting at 0 with ZERO empty gaps,
 * while preserving each clip's own duration (never stretches the last clip to maxDuration).
 */
export function packClipsSequential<T extends { start: number; end: number }>(
  clips: T[],
  maxDuration: number,
  minSpan = 0.4,
  preserveOrder = false
): T[] {
  if (clips.length === 0) return [];
  const ordered = preserveOrder ? [...clips] : [...clips].sort((a, b) => a.start - b.start);
  const dur = Math.max(minSpan, maxDuration);
  const effectiveMin = Math.min(minSpan, dur / Math.max(1, ordered.length));
  let cursor = 0;

  return ordered.map((clip, idx) => {
    const start = Number(cursor.toFixed(2));
    const rawSpan = Math.max(effectiveMin, clip.end - clip.start);
    const minTail = effectiveMin * (ordered.length - 1 - idx);
    const maxEnd = Math.max(start + effectiveMin, dur - minTail);
    const end = Number(Math.min(maxEnd, start + rawSpan).toFixed(2));
    cursor = end;
    return { ...clip, start, end };
  });
}

export function getSceneShots(project: StudioProject, sceneId?: string): CameraShot[] {
  if (!sceneId) return [];
  return (project.cameraShots || [])
    .filter((s) => s.sceneId === sceneId)
    .sort((a, b) => a.start - b.start);
}

export function createShotFromPreset(
  sceneId: string,
  start: number,
  end: number,
  type: CameraShotType,
  label: string,
  position: [number, number, number],
  target: [number, number, number],
  fov: number,
  targetCharId?: string,
  secondaryCharId?: string
): CameraShot {
  const needsCharacter =
    type === 'closeup' ||
    type === 'extreme_closeup' ||
    type === 'medium' ||
    type === 'american' ||
    type === 'over_shoulder';
  const targetMode: CameraShot['targetMode'] =
    type === 'two_shot' && targetCharId
      ? 'duo'
      : needsCharacter && targetCharId
      ? 'character'
      : 'fixed';
  return {
    id: `shot-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    sceneId,
    label,
    type,
    start: Number(start.toFixed(2)),
    end: Number(end.toFixed(2)),
    targetMode,
    targetCharId,
    secondaryCharId:
      type === 'over_shoulder' || type === 'two_shot' ? secondaryCharId : undefined,
    shoulderSide: type === 'over_shoulder' ? 'right' : undefined,
    move: type === 'closeup' || type === 'medium' ? 'push_in' : 'static',
    moveIntensity: 0.65,
    easing: 'ease_in_out',
    transitionIn: 'cut',
    position: [...position] as [number, number, number],
    target: [...target] as [number, number, number],
    fov,
  };
}

export function shouldUseMouthOverlay(viseme: MouthViseme): boolean {
  return viseme !== 'rest';
}

export function expressionPrefersLoudMouth(expr: ExpressionType): boolean {
  return expr === 'angry' || expr === 'shocked' || expr === 'laugh' || expr === 'scared';
}

export function expressionPrefersSmileMouth(expr: ExpressionType): boolean {
  return expr === 'happy' || expr === 'excited' || expr === 'love' || expr === 'cool';
}
