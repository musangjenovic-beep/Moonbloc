import { useEffect, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  ArrowLeftRight,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clapperboard,
  ClipboardPaste,
  Copy,
  Files,
  Film,
  Link2,
  Minus,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  Repeat,
  Scissors,
  SkipBack,
  Sparkles,
  Subtitles,
  Trash2,
  Undo2,
  User,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ANIMATION_OPTIONS, TRANSITION_OPTIONS } from '../data/presets';
import { CAMERA_MOVE_OPTIONS, CAMERA_SHOT_TYPES } from '../lib/cameraShots';
import { hasSceneVideoOverride, isGlobalAudioClip } from '../lib/projectHelpers';
import type {
  ClipboardClip,
  StudioProject,
  TimelineClipRef,
  TransitionType,
  VoiceRecordingState,
} from '../types/studio';

interface TimelineProProps {
  mode?: 'montage' | 'scene';
  project: StudioProject;
  currentTime: number;
  playing: boolean;
  loop: boolean;
  open: boolean;
  selectedCharId: string | null;
  selectedClip: TimelineClipRef | null;
  clipboard: ClipboardClip | null;
  canUndo: boolean;
  canRedo: boolean;
  onToggleOpen: () => void;
  onTogglePlay: () => void;
  onRewind: () => void;
  onToggleLoop: () => void;
  onSeek: (time: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  onSelectClip: (clip: TimelineClipRef | null) => void;
  onSplitClip: () => void;
  onCopyClip: () => void;
  onPasteClip: () => void;
  onDuplicateClip: () => void;
  onCenterClip: () => void;
  onDeleteClip: () => void;
  onMoveClip: (clip: TimelineClipRef, newStart: number) => void;
  onResizeClip: (clip: TimelineClipRef, newStart: number, newEnd: number) => void;
  onCommitHistory?: () => void;
  onUpdateSceneTransition: (sceneId: string, transition: TransitionType, duration: number) => void;
  onTestTransition: (sceneStartTime: number, transitionDuration: number) => void;
  onAddScene: () => void;
  onAddSceneFromPrevEnd?: () => void;
  onAddCameraShot?: () => void;
  onAddCameraKey: () => void;
  onAddActionClip: () => void;
  onAddSubtitle: () => void;
  onAddMusicPlaceholder: () => void;
  onAddGlobalMusic?: () => void;
  onAddVfxClip?: () => void;
  voiceRecording?: VoiceRecordingState;
}

const TRACK_HEADER_W = 148;
const LANE_H = 32;

function formatTimecode(sec: number, fps: number): string {
  const totalFrames = Math.round(Math.max(0, sec) * fps);
  const totalSeconds = Math.floor(totalFrames / fps);
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const frames = totalFrames % fps;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(seconds).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
}

export function TimelinePro({
  mode = 'montage',
  project,
  currentTime,
  playing,
  loop,
  open,
  selectedCharId,
  selectedClip,
  clipboard,
  canUndo,
  canRedo,
  onToggleOpen,
  onTogglePlay,
  onRewind,
  onToggleLoop,
  onSeek,
  onUndo,
  onRedo,
  onSelectClip,
  onSplitClip,
  onCopyClip,
  onPasteClip,
  onDuplicateClip,
  onCenterClip,
  onDeleteClip,
  onMoveClip,
  onResizeClip,
  onCommitHistory,
  onUpdateSceneTransition,
  onTestTransition,
  onAddScene,
  onAddSceneFromPrevEnd,
  onAddCameraShot,
  onAddCameraKey,
  onAddActionClip,
  onAddSubtitle,
  onAddMusicPlaceholder,
  onAddGlobalMusic,
  onAddVfxClip,
  voiceRecording,
}: TimelineProProps) {
  const [zoom, setZoom] = useState(1);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [transitionPopover, setTransitionPopover] = useState<{
    sceneId: string;
    x: number;
  } | null>(null);

  const sectionRef = useRef<HTMLElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const headerScrollRef = useRef<HTMLDivElement | null>(null);
  const addMenuRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const draggingPlayheadRef = useRef(false);
  const gestureMutatedRef = useRef(false);

  const clipDragRef = useRef<{
    clip: TimelineClipRef;
    startX: number;
    originStart: number;
    laneWidth: number;
  } | null>(null);

  const clipResizeRef = useRef<{
    clip: TimelineClipRef;
    edge: 'left' | 'right';
    startX: number;
    originStart: number;
    originEnd: number;
    laneWidth: number;
  } | null>(null);

  const duration = Math.max(1, project.duration);
  const fps = project.exportFps ?? (project.exportQuality === '1080p' ? 24 : 30);
  const frameDuration = 1 / fps;
  const trackWidthPx = Math.max(760, Math.round(duration * 72 * zoom));
  const selectedChar = project.characters.find((c) => c.id === selectedCharId);

  // Actors shown in scene mode: every character in the scoped project (already visible in activeScene)
  const actorLanes = mode === 'scene' ? project.characters : [];
  const shots = mode === 'scene' ? [...(project.cameraShots || [])].sort((a, b) => a.start - b.start) : [];
  const globalAudioClips = mode === 'montage' ? project.audioClips.filter(isGlobalAudioClip) : [];
  const sceneAudioClips = mode === 'scene' ? project.audioClips.filter((c) => !isGlobalAudioClip(c)) : [];

  // Dynamic height: compact in montage, scales smoothly in scene mode for multi-actor tracks
  const sceneRowCount = 5 + Math.max(1, actorLanes.length); // Plans, Clés, Acteurs..., ST, VFX, Audio
  const desiredHeight = !open
    ? 44
    : mode === 'montage'
    ? 162
    : Math.min(344, 42 + 24 + sceneRowCount * LANE_H + 6);

  // Sync vertical scroll between fixed track headers and lanes canvas
  const handleCanvasScroll = () => {
    if (headerScrollRef.current && scrollRef.current) {
      headerScrollRef.current.scrollTop = scrollRef.current.scrollTop;
    }
  };

  // Close popovers on outside click / Escape
  useEffect(() => {
    if (!addMenuOpen && !transitionPopover) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (addMenuOpen && addMenuRef.current && !addMenuRef.current.contains(target)) {
        setAddMenuOpen(false);
      }
      if (transitionPopover && popoverRef.current && !popoverRef.current.contains(target)) {
        const el = e.target as HTMLElement | null;
        if (!el?.closest('[data-transition-diamond="true"]')) {
          setTransitionPopover(null);
        }
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAddMenuOpen(false);
        setTransitionPopover(null);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [addMenuOpen, transitionPopover]);

  const timeFromClientX = (clientX: number, trackEl: HTMLElement) => {
    const rect = trackEl.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
    return Math.min(duration, Math.round(frac * duration * fps) / fps);
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingPlayheadRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    onSeek(timeFromClientX(e.clientX, e.currentTarget));
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingPlayheadRef.current) return;
    onSeek(timeFromClientX(e.clientX, e.currentTarget));
  };

  const handleRulerPointerUp = () => {
    draggingPlayheadRef.current = false;
  };

  const startClipDrag = (
    e: React.PointerEvent<HTMLElement>,
    clip: TimelineClipRef,
    originStart: number
  ) => {
    e.stopPropagation();
    onSelectClip(clip);
    gestureMutatedRef.current = false;
    clipDragRef.current = {
      clip,
      startX: e.clientX,
      originStart,
      laneWidth: trackWidthPx,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleClipDragMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = clipDragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    if (Math.abs(dx) < 2) return;
    gestureMutatedRef.current = true;
    const dt = (dx / Math.max(1, drag.laneWidth)) * duration;
    const maxStart = Math.max(0, duration - 0.3);
    const nextStart = Math.min(maxStart, Math.round(Math.max(0, drag.originStart + dt) * fps) / fps);
    onMoveClip(drag.clip, nextStart);
  };

  const endClipDrag = () => {
    if (gestureMutatedRef.current) {
      onCommitHistory?.();
      gestureMutatedRef.current = false;
    }
    clipDragRef.current = null;
  };

  const startClipResize = (
    e: React.PointerEvent<HTMLDivElement>,
    clip: TimelineClipRef,
    edge: 'left' | 'right',
    originStart: number,
    originEnd: number
  ) => {
    e.stopPropagation();
    onSelectClip(clip);
    gestureMutatedRef.current = false;
    clipResizeRef.current = {
      clip,
      edge,
      startX: e.clientX,
      originStart,
      originEnd,
      laneWidth: trackWidthPx,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleClipResizeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const resize = clipResizeRef.current;
    if (!resize) return;
    e.stopPropagation();
    const dx = e.clientX - resize.startX;
    if (Math.abs(dx) < 2) return;
    gestureMutatedRef.current = true;
    const dt = (dx / Math.max(1, resize.laneWidth)) * duration;
    const minSpan = resize.clip.kind === 'scene' ? 1.0 : resize.clip.kind === 'shot' ? 0.6 : 0.4;
    if (resize.edge === 'left') {
      const nextStart = Number(
        Math.max(0, Math.min(resize.originEnd - minSpan, resize.originStart + dt)).toFixed(2)
      );
      onResizeClip(resize.clip, nextStart, resize.originEnd);
    } else {
      const maxEnd = resize.clip.kind === 'scene' ? 65 : duration;
      const nextEnd = Number(
        Math.min(maxEnd, Math.max(resize.originStart + minSpan, resize.originEnd + dt)).toFixed(2)
      );
      onResizeClip(resize.clip, resize.originStart, nextEnd);
    }
  };

  const endClipResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (gestureMutatedRef.current) {
      onCommitHistory?.();
      gestureMutatedRef.current = false;
    }
    clipResizeRef.current = null;
  };

  const isSelected = (ref: TimelineClipRef) => {
    if (!selectedClip) return false;
    if (selectedClip.kind !== ref.kind || selectedClip.id !== ref.id) return false;
    if (ref.kind === 'action' && selectedClip.kind === 'action') {
      return selectedClip.charId === ref.charId;
    }
    return true;
  };

  // Resolve selected ranged clip for quick numeric duration stepper
  const selectedRange = (() => {
    if (!selectedClip || selectedClip.kind === 'camera') return null;
    if (selectedClip.kind === 'scene') {
      const s = project.scenes.find((x) => x.id === selectedClip.id);
      return s ? { start: s.start, end: s.end, min: 1.0, max: 65 } : null;
    }
    if (selectedClip.kind === 'shot') {
      const s = (project.cameraShots || []).find((x) => x.id === selectedClip.id);
      return s ? { start: s.start, end: s.end, min: 0.6, max: duration } : null;
    }
    if (selectedClip.kind === 'subtitle') {
      const s = project.subtitles.find((x) => x.id === selectedClip.id);
      return s ? { start: s.start, end: s.end, min: 0.4, max: duration } : null;
    }
    if (selectedClip.kind === 'vfx') {
      const s = (project.vfxClips || []).find((x) => x.id === selectedClip.id);
      return s ? { start: s.start, end: s.end, min: 0.4, max: duration } : null;
    }
    if (selectedClip.kind === 'audio') {
      const s = project.audioClips.find((x) => x.id === selectedClip.id);
      return s ? { start: s.start, end: s.end, min: 0.4, max: duration } : null;
    }
    if (selectedClip.kind === 'action') {
      const c = project.characters.find((x) => x.id === selectedClip.charId);
      const a = c?.actionClips.find((x) => x.id === selectedClip.id);
      return a ? { start: a.start, end: a.end, min: 0.4, max: duration } : null;
    }
    return null;
  })();

  const nudgeSelectedDuration = (delta: number) => {
    if (!selectedClip || !selectedRange) return;
    const span = Math.max(selectedRange.min, selectedRange.end - selectedRange.start + delta);
    const nextEnd = Number(
      (selectedClip.kind === 'scene'
        ? Math.min(65, selectedRange.start + span)
        : Math.min(duration, selectedRange.start + span)
      ).toFixed(2)
    );
    onResizeClip(selectedClip, selectedRange.start, nextEnd);
    onCommitHistory?.();
  };

  const pct = (t: number) => `${Math.max(0, Math.min(100, (t / duration) * 100))}%`;
  const widthPct = (start: number, end: number) =>
    `${Math.max(1.5, Math.min(100, ((Math.max(start + 0.2, end) - start) / duration) * 100))}%`;

  const charColor = (charId?: string) => {
    if (!charId) return undefined;
    return project.characters.find((c) => c.id === charId)?.shirtColor;
  };

  const ticks: number[] = [];
  const tickStep = zoom >= 2.5 ? 0.25 : zoom >= 1.5 ? 0.5 : duration > 22 ? 2 : 1;
  for (let t = 0; t <= duration + 0.001; t += tickStep) {
    ticks.push(Number(t.toFixed(1)));
  }

  const activeTransitionSceneIdx = transitionPopover
    ? project.scenes.findIndex((s) => s.id === transitionPopover.sceneId)
    : -1;
  const activeTransitionScene =
    activeTransitionSceneIdx > 0 ? project.scenes[activeTransitionSceneIdx] : null;
  const prevTransitionScene =
    activeTransitionSceneIdx > 0 ? project.scenes[activeTransitionSceneIdx - 1] : null;

  const addMenuItems = [
    ...(mode === 'montage'
      ? [
          { label: 'Scène', desc: 'Nouveau plan collé', icon: Film, color: 'text-amber-400', action: onAddScene },
          ...(onAddSceneFromPrevEnd
            ? [{ label: 'Scène (raccord fin)', desc: 'Reprend décor & positions', icon: Link2, color: 'text-orange-300', action: onAddSceneFromPrevEnd }]
            : []),
          ...(onAddGlobalMusic
            ? [{ label: 'Musique globale', desc: 'Bande-son continue du film', icon: Music, color: 'text-sky-400', action: onAddGlobalMusic }]
            : []),
        ]
      : [
          ...(onAddCameraShot
            ? [{ label: 'Plan caméra', desc: 'Cadrage & mouvement', icon: Clapperboard, color: 'text-indigo-400', action: onAddCameraShot }]
            : []),
          { label: 'Clé caméra', desc: 'Point clé au curseur', icon: Camera, color: 'text-violet-400', action: onAddCameraKey },
          {
            label: selectedChar ? `Action (${selectedChar.name})` : 'Action acteur',
            desc: 'Animation / expression',
            icon: User,
            color: 'text-emerald-400',
            action: onAddActionClip,
          },
          { label: 'Dialogue / Sous-titre', desc: 'Bulle + synchro lèvres', icon: Subtitles, color: 'text-yellow-300', action: onAddSubtitle },
          { label: 'Effet 3D', desc: 'Confettis, pluie, fumée…', icon: Sparkles, color: 'text-fuchsia-400', action: () => onAddVfxClip?.() },
          { label: 'Audio de scène', desc: 'Bruitage ou voix-off', icon: Volume2, color: 'text-sky-400', action: onAddMusicPlaceholder },
        ]),
  ];

  const handleOpenTransitionPopover = (e: React.MouseEvent<HTMLButtonElement>, sceneId: string) => {
    e.stopPropagation();
    const secRect = sectionRef.current?.getBoundingClientRect();
    const btnRect = e.currentTarget.getBoundingClientRect();
    const relX = secRect ? btnRect.left - secRect.left + btnRect.width / 2 : 240;
    const clampedX = secRect ? Math.max(150, Math.min(secRect.width - 150, relX)) : relX;
    setTransitionPopover((prev) =>
      prev?.sceneId === sceneId ? null : { sceneId, x: clampedX }
    );
  };

  return (
    <section
      ref={sectionRef}
      className="relative flex shrink-0 flex-col border-t border-white/10 bg-[#0E1117] text-[#E6E9EF] select-none"
      style={{ height: desiredHeight }}
      aria-label="Timeline multipiste"
    >
      {/* Floating Seam Transition Picker Popover */}
      {mode === 'montage' && open && transitionPopover && activeTransitionScene && prevTransitionScene && (
        <div
          ref={popoverRef}
          style={{ left: transitionPopover.x, transform: 'translateX(-50%)', bottom: desiredHeight - 10 }}
          className="absolute z-50 w-[290px] rounded-xl border border-amber-400/35 bg-[#12161E] p-3 shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between gap-2 border-b border-white/10 pb-2">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-amber-300 flex items-center gap-1.5">
                <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
                <span>Transition entre scènes</span>
              </div>
              <div className="truncate text-[10px] text-white/55">
                {prevTransitionScene.name} → {activeTransitionScene.name}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTransitionPopover(null)}
              className="rounded p-1 text-white/50 hover:bg-white/10 hover:text-white cursor-pointer"
              aria-label="Fermer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 mb-3">
            {TRANSITION_OPTIONS.map((tr) => {
              const active = activeTransitionScene.transition === tr.id;
              return (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() =>
                    onUpdateSceneTransition(
                      activeTransitionScene.id,
                      tr.id,
                      activeTransitionScene.transitionDuration || 0.45
                    )
                  }
                  className={`rounded-md border px-2 py-1.5 text-left text-[11px] font-medium cursor-pointer transition-colors ${
                    active
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-white/10 bg-white/[0.03] text-white/75 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  {tr.label}
                </button>
              );
            })}
          </div>

          {activeTransitionScene.transition !== 'none' && (
            <div className="mb-3 space-y-1">
              <div className="flex items-center justify-between text-[10px] text-white/65">
                <span>Durée</span>
                <span className="font-mono tabular-nums text-amber-300">
                  {(activeTransitionScene.transitionDuration || 0.45).toFixed(2)}s
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1.5}
                step={0.05}
                value={activeTransitionScene.transitionDuration || 0.45}
                onChange={(e) =>
                  onUpdateSceneTransition(
                    activeTransitionScene.id,
                    activeTransitionScene.transition,
                    Number(e.target.value)
                  )
                }
                className="studio-slider w-full"
              />
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onTestTransition(
                  activeTransitionScene.start,
                  activeTransitionScene.transitionDuration || 0.45
                )
              }
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-amber-500 py-1.5 text-[11px] font-semibold text-[#111318] hover:bg-amber-400 cursor-pointer"
            >
              <Play className="h-3 w-3 fill-current" />
              <span>Tester</span>
            </button>
            <button
              type="button"
              onClick={() => setTransitionPopover(null)}
              className="rounded-md border border-white/12 px-3 py-1.5 text-[11px] font-medium text-white/75 hover:bg-white/10 cursor-pointer"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* Pro NLE Transport & Edit Toolbar */}
      <div className="flex h-[42px] shrink-0 items-center justify-between gap-2 border-b border-white/8 bg-[#12161E] px-3">
        {/* Left: Transport */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRewind}
            title="Retour au début"
            aria-label="Retour au début"
            className="flex h-7 w-7 items-center justify-center rounded text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            title="Lecture / Pause (Espace)"
            aria-label={playing ? 'Pause' : 'Lecture'}
            className="flex h-7 w-8 items-center justify-center rounded bg-amber-500 text-[#111318] hover:bg-amber-400 cursor-pointer"
          >
            {playing ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={onToggleLoop}
            title="Lecture en boucle"
            aria-label="Boucle"
            className={`flex h-7 w-7 items-center justify-center rounded cursor-pointer ${
              loop ? 'bg-amber-500/20 text-amber-300' : 'text-white/55 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Repeat className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onSeek(Math.max(0, currentTime - frameDuration))}
            title="Image précédente (1 frame)"
            aria-label="Image précédente"
            className="flex h-7 w-6 items-center justify-center rounded text-white/60 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <div className="mx-1 font-mono tabular-nums text-xs text-white/90" aria-label={`Timecode, ${fps} images par seconde`}>
            <span>{formatTimecode(currentTime, fps)}</span>
            <span className="text-white/35 mx-1">/</span>
            <span className="text-white/50">{formatTimecode(duration, fps)}</span>
          </div>
          <button
            type="button"
            onClick={() => onSeek(Math.min(duration, currentTime + frameDuration))}
            title="Image suivante (1 frame)"
            aria-label="Image suivante"
            className="flex h-7 w-6 items-center justify-center rounded text-white/60 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <span className="hidden rounded border border-white/8 px-1.5 py-0.5 font-mono text-[9px] text-white/40 sm:inline">
            {fps} fps
          </span>

          <div className="h-4 w-px bg-white/10 mx-1" />

          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Annuler (Ctrl+Z)"
            aria-label="Annuler"
            className="flex h-7 w-7 items-center justify-center rounded text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-30 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Rétablir (Ctrl+Y)"
            aria-label="Rétablir"
            className="flex h-7 w-7 items-center justify-center rounded text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-30 cursor-pointer"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Center: Clip Editing Tools + Quick Duration Stepper */}
        <div className="flex items-center gap-1 overflow-x-auto">
          {selectedRange && (
            <div className="mr-1 flex items-center rounded border border-amber-400/35 bg-black/35">
              <button
                type="button"
                onClick={() => nudgeSelectedDuration(-0.5)}
                title="Réduire la durée (-0.5s)"
                aria-label="Réduire la durée"
                className="flex h-6 w-6 items-center justify-center text-white/75 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span
                title="Durée de l'élément sélectionné"
                className="px-1.5 font-mono tabular-nums text-[10px] font-semibold text-amber-300"
              >
                {(selectedRange.end - selectedRange.start).toFixed(1)}s
              </span>
              <button
                type="button"
                onClick={() => nudgeSelectedDuration(0.5)}
                title="Allonger la durée (+0.5s)"
                aria-label="Allonger la durée"
                className="flex h-6 w-6 items-center justify-center text-white/75 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={!selectedClip}
            onClick={onSplitClip}
            title="Couper au curseur (S)"
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-white/80 hover:bg-white/10 disabled:opacity-30 cursor-pointer whitespace-nowrap"
          >
            <Scissors className="h-3.5 w-3.5 text-amber-400" />
            <span>Couper</span>
          </button>
          <button
            type="button"
            disabled={!selectedClip}
            onClick={onCopyClip}
            title="Copier le clip (Ctrl+C)"
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-white/80 hover:bg-white/10 disabled:opacity-30 cursor-pointer whitespace-nowrap"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>Copier</span>
          </button>
          <button
            type="button"
            disabled={!clipboard}
            onClick={onPasteClip}
            title="Coller au curseur (Ctrl+V)"
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-white/80 hover:bg-white/10 disabled:opacity-30 cursor-pointer whitespace-nowrap"
          >
            <ClipboardPaste className="h-3.5 w-3.5 text-sky-400" />
            <span>Coller</span>
          </button>
          <button
            type="button"
            disabled={!selectedClip}
            onClick={onDuplicateClip}
            title="Dupliquer le clip (Ctrl+D)"
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-white/80 hover:bg-white/10 disabled:opacity-30 cursor-pointer whitespace-nowrap"
          >
            <Files className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Dupliquer</span>
          </button>
          <button
            type="button"
            disabled={!selectedClip || selectedClip.kind === 'scene' || selectedClip.kind === 'shot'}
            onClick={onCenterClip}
            title={
              selectedClip?.kind === 'scene' || selectedClip?.kind === 'shot'
                ? 'Les scènes et plans restent collés sans espace'
                : 'Centrer le clip sur la timeline'
            }
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-white/80 hover:bg-white/10 disabled:opacity-30 cursor-pointer whitespace-nowrap"
          >
            <AlignCenterHorizontal className="h-3.5 w-3.5 text-emerald-400" />
            <span>Centrer</span>
          </button>
          <button
            type="button"
            disabled={!selectedClip}
            onClick={onDeleteClip}
            title="Supprimer (Suppr)"
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-white/70 hover:bg-rose-500/20 hover:text-rose-300 disabled:opacity-30 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Right: Zoom & Collapse */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.25).toFixed(2))))}
            title="Dézoomer timeline"
            aria-label="Dézoomer timeline"
            className="flex h-7 w-7 items-center justify-center rounded text-white/65 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-10 text-center font-mono tabular-nums text-[10px] text-white/55">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
            title="Zoomer timeline"
            aria-label="Zoomer timeline"
            className="flex h-7 w-7 items-center justify-center rounded text-white/65 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <div className="h-4 w-px bg-white/10 mx-1" />
          <button
            type="button"
            onClick={onToggleOpen}
            title={open ? 'Réduire timeline (H)' : 'Ouvrir timeline (H)'}
            aria-label="Basculer timeline"
            className="flex h-7 w-7 items-center justify-center rounded text-white/65 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            {open ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Multi-track Scrollable Lanes */}
      {open && (
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* Fixed Track Headers with ONE Single "+" Menu Button */}
          <div
            className="relative flex shrink-0 flex-col border-r border-white/10 bg-[#11151D]"
            style={{ width: TRACK_HEADER_W }}
          >
            <div
              ref={addMenuRef}
              className="relative h-6 shrink-0 border-b border-white/8 px-2.5 flex items-center justify-between"
            >
              <span className="text-[10px] font-medium text-white/45 uppercase tracking-wider">
                Pistes
              </span>
              <button
                type="button"
                onClick={() => setAddMenuOpen((v) => !v)}
                title="Ajouter un élément sur la timeline"
                aria-label="Ajouter un élément sur la timeline"
                aria-expanded={addMenuOpen}
                className="flex h-4.5 w-5 items-center justify-center rounded bg-amber-500 text-[#111318] hover:bg-amber-400 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>

              {addMenuOpen && (
                <div className="absolute left-2 top-full z-50 mt-1 w-56 rounded-lg border border-white/15 bg-[#12161E] p-1 shadow-2xl">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-white/45">
                    Ajouter à la timeline
                  </div>
                  {addMenuItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          setAddMenuOpen(false);
                          item.action();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-white/10 cursor-pointer"
                      >
                        <Icon className={`h-3.5 w-3.5 shrink-0 ${item.color}`} />
                        <div className="min-w-0">
                          <div className="truncate text-[11px] font-medium text-white/90">
                            {item.label}
                          </div>
                          <div className="truncate text-[9px] text-white/45">
                            {item.desc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div
              ref={headerScrollRef}
              className="flex-1 min-h-0 overflow-hidden"
            >
              {mode === 'montage' ? (
                <>
                  <div className="flex h-[32px] shrink-0 items-center border-b border-white/6 px-2.5 text-[11px] text-white/80">
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Film className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span className="truncate font-medium">Scènes</span>
                    </span>
                  </div>
                  <div className="flex h-[32px] shrink-0 items-center border-b border-white/6 px-2.5 text-[11px] text-white/80">
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Music className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                      <span className="truncate font-medium">Musique globale</span>
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex h-[32px] shrink-0 items-center border-b border-white/6 px-2.5 text-[11px] text-white/80">
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Clapperboard className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                      <span className="truncate font-medium">Plans caméra</span>
                    </span>
                  </div>
                  <div className="flex h-[32px] shrink-0 items-center border-b border-white/6 px-2.5 text-[11px] text-white/80">
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Camera className="h-3.5 w-3.5 shrink-0 text-violet-400" />
                      <span className="truncate font-medium">Clés caméra</span>
                    </span>
                  </div>
                  {actorLanes.length === 0 ? (
                    <div className="flex h-[32px] shrink-0 items-center border-b border-white/6 px-2.5 text-[11px] text-white/45">
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <User className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">Aucun acteur</span>
                      </span>
                    </div>
                  ) : (
                    actorLanes.map((ch) => (
                      <div
                        key={`hdr-${ch.id}`}
                        className={`flex h-[32px] shrink-0 items-center border-b border-white/6 px-2.5 text-[11px] ${
                          ch.id === selectedCharId ? 'bg-emerald-500/10 text-white' : 'text-white/75'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/40"
                            style={{ backgroundColor: ch.shirtColor }}
                          />
                          <span className="truncate font-medium">{ch.name}</span>
                        </span>
                      </div>
                    ))
                  )}
                  <div className="flex h-[32px] shrink-0 items-center border-b border-white/6 px-2.5 text-[11px] text-white/80">
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Subtitles className="h-3.5 w-3.5 shrink-0 text-yellow-300" />
                      <span className="truncate font-medium">Dialogues / ST</span>
                    </span>
                  </div>
                  <div className="flex h-[32px] shrink-0 items-center border-b border-white/6 px-2.5 text-[11px] text-white/80">
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-fuchsia-400" />
                      <span className="truncate font-medium">Effets 3D</span>
                    </span>
                  </div>
                  <div className="flex h-[32px] shrink-0 items-center border-b border-white/6 px-2.5 text-[11px] text-white/80">
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Volume2 className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                      <span className="truncate font-medium">Audio / Voix</span>
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Scrollable Tracks Canvas */}
          <div
            ref={scrollRef}
            onScroll={handleCanvasScroll}
            className="relative flex-1 overflow-x-auto overflow-y-auto studio-scroll bg-[#0B0E13]"
          >
            <div className="relative min-h-full" style={{ width: trackWidthPx }}>
              {/* Sticky Time Ruler */}
              <div
                onPointerDown={handleRulerPointerDown}
                onPointerMove={handleRulerPointerMove}
                onPointerUp={handleRulerPointerUp}
                onPointerCancel={handleRulerPointerUp}
                className="sticky top-0 z-20 relative h-6 border-b border-white/10 bg-[#141821] cursor-ew-resize"
              >
                {ticks.map((t) => (
                  <div
                    key={`tk-${t}`}
                    className="pointer-events-none absolute top-0 bottom-0 flex flex-col justify-end border-l border-white/15 pl-1"
                    style={{ left: pct(t) }}
                  >
                    <span className="font-mono tabular-nums text-[9px] text-white/50 pb-0.5">
                      {t}s
                    </span>
                  </div>
                ))}
              </div>

              {mode === 'montage' && (
                <>
                  {/* Montage Lane 1: Scenes (tightly packed + transition diamonds + filter override dot) */}
                  <div className="relative h-[32px] border-b border-white/6">
                    {project.scenes.map((sc, idx) => {
                      const sel = isSelected({ kind: 'scene', id: sc.id });
                      const trMeta = TRANSITION_OPTIONS.find((o) => o.id === sc.transition);
                      const clipRef: TimelineClipRef = { kind: 'scene', id: sc.id };
                      const spanSec = Math.max(0, sc.end - sc.start);
                      const hasOv = hasSceneVideoOverride(sc);
                      return (
                        <div key={sc.id}>
                          <div
                            role="button"
                            tabIndex={0}
                            onPointerDown={(e) => startClipDrag(e, clipRef, sc.start)}
                            onPointerMove={handleClipDragMove}
                            onPointerUp={endClipDrag}
                            onPointerCancel={endClipDrag}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') onSelectClip(clipRef);
                            }}
                            style={{ left: pct(sc.start), width: widthPct(sc.start, sc.end) }}
                            className={`group absolute top-1 bottom-1 flex items-center justify-between gap-1 overflow-hidden rounded-[3px] px-2.5 text-left text-[10px] font-semibold cursor-grab active:cursor-grabbing ${
                              idx % 2 === 0
                                ? 'bg-amber-600/38 text-amber-100'
                                : 'bg-orange-600/38 text-orange-100'
                            } ${sel ? 'ring-2 ring-amber-400 z-10' : 'border border-amber-400/35'}`}
                          >
                            {idx > 0 && (
                              <div
                                title="Glisser pour ajuster la jonction"
                                onPointerDown={(e) => startClipResize(e, clipRef, 'left', sc.start, sc.end)}
                                onPointerMove={handleClipResizeMove}
                                onPointerUp={endClipResize}
                                onPointerCancel={endClipResize}
                                className="absolute left-0 top-0 bottom-0 w-2.5 cursor-ew-resize flex items-center justify-center hover:bg-amber-400/40"
                              >
                                <span className="h-3.5 w-0.5 rounded bg-white/40 group-hover:bg-white/90" />
                              </div>
                            )}

                            <span className="flex min-w-0 items-center gap-1.5 pointer-events-none">
                              {hasOv && (
                                <span
                                  title="Étalonnage spécifique à cette scène"
                                  className="h-2 w-2 shrink-0 rounded-full bg-sky-300 ring-1 ring-black/40"
                                />
                              )}
                              <span className="truncate">{sc.name}</span>
                            </span>
                            <span className="shrink-0 font-mono tabular-nums text-[9px] text-amber-200/80 pointer-events-none">
                              {spanSec.toFixed(1)}s
                            </span>

                            <div
                              title="Glisser pour ajuster la durée"
                              onPointerDown={(e) => startClipResize(e, clipRef, 'right', sc.start, sc.end)}
                              onPointerMove={handleClipResizeMove}
                              onPointerUp={endClipResize}
                              onPointerCancel={endClipResize}
                              className="absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize flex items-center justify-center hover:bg-amber-400/40"
                            >
                              <span className="h-3.5 w-0.5 rounded bg-white/45 group-hover:bg-white/95" />
                            </div>
                          </div>

                          {idx > 0 && (
                            <button
                              type="button"
                              data-transition-diamond="true"
                              onClick={(e) => handleOpenTransitionPopover(e, sc.id)}
                              title={`Transition : ${trMeta?.label || 'Coupe sèche'}${
                                sc.transition !== 'none' ? ` (${(sc.transitionDuration || 0.45).toFixed(2)}s)` : ''
                              } — Cliquer pour modifier`}
                              style={{ left: pct(sc.start) }}
                              className={`absolute top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 flex h-4.5 w-4.5 items-center justify-center rotate-45 rounded-[3px] border shadow cursor-pointer transition-transform hover:scale-110 ${
                                sc.transition !== 'none'
                                  ? 'border-white/90 bg-amber-400 text-[#111318]'
                                  : 'border-white/35 bg-[#181d27] text-white/60 hover:border-amber-400 hover:text-amber-300'
                              } ${transitionPopover?.sceneId === sc.id ? 'ring-2 ring-white scale-115' : ''}`}
                            >
                              <ArrowLeftRight className="h-2.5 w-2.5 -rotate-45 stroke-[2.5]" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Montage Lane 2: Global Continuous Music */}
                  <div className="relative h-[32px] border-b border-white/6">
                    {globalAudioClips.length === 0 && (
                      <div className="pointer-events-none flex h-full items-center px-3 text-[10px] text-white/25">
                        Ajoutez une musique globale via le bouton + pour sonoriser tout le montage
                      </div>
                    )}
                    {globalAudioClips.map((aud) => {
                      const clipRef: TimelineClipRef = { kind: 'audio', id: aud.id };
                      const sel = isSelected(clipRef);
                      return (
                        <div
                          key={aud.id}
                          role="button"
                          tabIndex={0}
                          onPointerDown={(e) => startClipDrag(e, clipRef, aud.start)}
                          onPointerMove={handleClipDragMove}
                          onPointerUp={endClipDrag}
                          onPointerCancel={endClipDrag}
                          style={{ left: pct(aud.start), width: widthPct(aud.start, aud.end) }}
                          className={`group absolute top-1 bottom-1 flex items-center justify-between gap-1.5 overflow-hidden rounded border border-sky-400/45 bg-sky-600/35 px-2.5 text-[10px] font-medium text-sky-100 cursor-grab active:cursor-grabbing ${
                            sel ? 'ring-2 ring-sky-300 z-10' : ''
                          }`}
                        >
                          <div
                            onPointerDown={(e) => startClipResize(e, clipRef, 'left', aud.start, aud.end)}
                            onPointerMove={handleClipResizeMove}
                            onPointerUp={endClipResize}
                            onPointerCancel={endClipResize}
                            className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize flex items-center justify-center hover:bg-sky-300/40"
                          >
                            <span className="h-3 w-0.5 rounded bg-white/35 group-hover:bg-white/95" />
                          </div>
                          <span className="flex min-w-0 items-center gap-1 pointer-events-none">
                            <Music className="h-2.5 w-2.5 shrink-0 text-sky-300" />
                            <span className="truncate">{aud.name}</span>
                          </span>
                          <span className="shrink-0 font-mono text-[9px] text-sky-200/70 pointer-events-none">
                            {Math.round(aud.volume * 100)}%
                          </span>
                          <div
                            onPointerDown={(e) => startClipResize(e, clipRef, 'right', aud.start, aud.end)}
                            onPointerMove={handleClipResizeMove}
                            onPointerUp={endClipResize}
                            onPointerCancel={endClipResize}
                            className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize flex items-center justify-center hover:bg-sky-300/40"
                          >
                            <span className="h-3 w-0.5 rounded bg-white/35 group-hover:bg-white/95" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {mode === 'scene' && (
                <>
                  {/* Scene Lane 1: Camera Shots (contiguous plans) */}
                  <div className="relative h-[32px] border-b border-white/6">
                    {shots.length === 0 && (
                      <div className="pointer-events-none flex h-full items-center px-3 text-[10px] text-white/25">
                        Ajoutez un plan caméra via + pour découper la scène en cadrages
                      </div>
                    )}
                    {shots.map((shot, shotIdx) => {
                      const clipRef: TimelineClipRef = { kind: 'shot', id: shot.id };
                      const sel = isSelected(clipRef);
                      const typeMeta = CAMERA_SHOT_TYPES.find((t) => t.id === shot.type);
                      const moveMeta = CAMERA_MOVE_OPTIONS.find((m) => m.id === shot.move);
                      const tint = typeMeta?.color ?? '#6366f1';
                      const primaryName = shot.targetCharId
                        ? project.characters.find((c) => c.id === shot.targetCharId)?.name
                        : undefined;
                      const secondaryName = shot.secondaryCharId
                        ? project.characters.find((c) => c.id === shot.secondaryCharId)?.name
                        : undefined;
                      const subjectHint =
                        shot.targetMode === 'fixed'
                          ? ''
                          : shot.type === 'over_shoulder' && primaryName
                          ? secondaryName
                            ? `${primaryName} → ${secondaryName}`
                            : primaryName
                          : primaryName ?? '';
                      const shotSpan = Math.max(0, shot.end - shot.start);
                      return (
                        <div
                          key={shot.id}
                          role="button"
                          tabIndex={0}
                          title={`${shot.label}${subjectHint ? ` (${subjectHint})` : ''} · ${shotSpan.toFixed(1)}s`}
                          onPointerDown={(e) => startClipDrag(e, clipRef, shot.start)}
                          onPointerMove={handleClipDragMove}
                          onPointerUp={endClipDrag}
                          onPointerCancel={endClipDrag}
                          style={{
                            left: pct(shot.start),
                            width: widthPct(shot.start, shot.end),
                            backgroundColor: `${tint}55`,
                            borderColor: `${tint}AA`,
                          }}
                          className={`group absolute top-1 bottom-1 flex items-center justify-between gap-1 overflow-hidden rounded-[3px] border px-2.5 text-[10px] font-semibold text-white cursor-grab active:cursor-grabbing ${
                            sel ? 'ring-2 ring-white z-10' : ''
                          }`}
                        >
                          {shotIdx > 0 && (
                            <div
                              title="Glisser pour ajuster la coupe entre les plans"
                              onPointerDown={(e) => startClipResize(e, clipRef, 'left', shot.start, shot.end)}
                              onPointerMove={handleClipResizeMove}
                              onPointerUp={endClipResize}
                              onPointerCancel={endClipResize}
                              className="absolute left-0 top-0 bottom-0 w-2.5 cursor-ew-resize flex items-center justify-center hover:bg-white/25"
                            >
                              <span className="h-3 w-0.5 rounded bg-white/40 group-hover:bg-white" />
                            </div>
                          )}
                          <span className="truncate pointer-events-none">
                            {shot.label}
                            {subjectHint ? (
                              <span className="ml-1 font-normal text-white/75">· {subjectHint}</span>
                            ) : null}
                          </span>
                          <span className="hidden sm:inline shrink-0 font-mono text-[8.5px] text-white/75 pointer-events-none">
                            {shot.move !== 'static' ? `${moveMeta?.label.split(' ')[0]} · ` : ''}
                            {shotSpan.toFixed(1)}s
                          </span>
                          <div
                            title="Glisser pour ajuster la durée du plan"
                            onPointerDown={(e) => startClipResize(e, clipRef, 'right', shot.start, shot.end)}
                            onPointerMove={handleClipResizeMove}
                            onPointerUp={endClipResize}
                            onPointerCancel={endClipResize}
                            className="absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize flex items-center justify-center hover:bg-white/25"
                          >
                            <span className="h-3 w-0.5 rounded bg-white/40 group-hover:bg-white" />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Scene Lane 2: Legacy Camera Keyframes */}
                  <div className="relative h-[32px] border-b border-white/6">
                    {project.cameraKeyframes.map((kf) => {
                      const sel = isSelected({ kind: 'camera', id: kf.id });
                      return (
                        <button
                          key={kf.id}
                          type="button"
                          title={`${kf.label} (${kf.time}s)`}
                          onPointerDown={(e) => startClipDrag(e, { kind: 'camera', id: kf.id }, kf.time)}
                          onPointerMove={handleClipDragMove}
                          onPointerUp={endClipDrag}
                          onPointerCancel={endClipDrag}
                          style={{ left: pct(kf.time) }}
                          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 cursor-grab active:cursor-grabbing group"
                        >
                          <span
                            className={`block h-3 w-3 rotate-45 rounded-[2px] border ${
                              sel
                                ? 'bg-amber-400 border-white scale-110'
                                : 'bg-violet-500 border-violet-200 group-hover:bg-violet-400'
                            }`}
                          />
                          <span className="hidden md:inline whitespace-nowrap text-[9px] text-violet-200/80">
                            {kf.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Scene Lanes 3..N: One Action Lane Per Visible Character */}
                  {actorLanes.length === 0 ? (
                    <div className="relative h-[32px] border-b border-white/6" />
                  ) : (
                    actorLanes.map((ch) => (
                      <div key={`lane-${ch.id}`} className="relative h-[32px] border-b border-white/6">
                        {[...ch.actionClips]
                          .sort((a, b) => a.start - b.start)
                          .map((clip, clipIdx) => {
                            const clipRef: TimelineClipRef = { kind: 'action', charId: ch.id, id: clip.id };
                            const sel = isSelected(clipRef);
                            const animLabel =
                              ANIMATION_OPTIONS.find((a) => a.id === clip.animation)?.label || clip.animation;
                            const actionSpan = Math.max(0, clip.end - clip.start);
                            return (
                              <div
                                key={clip.id}
                                role="button"
                                tabIndex={0}
                                title={`${animLabel} · ${actionSpan.toFixed(1)}s`}
                                onPointerDown={(e) => startClipDrag(e, clipRef, clip.start)}
                                onPointerMove={handleClipDragMove}
                                onPointerUp={endClipDrag}
                                onPointerCancel={endClipDrag}
                                style={{ left: pct(clip.start), width: widthPct(clip.start, clip.end) }}
                                className={`group absolute top-1 bottom-1 flex items-center justify-between gap-1 overflow-hidden rounded-[3px] px-2.5 text-[10px] font-semibold bg-emerald-600/35 text-emerald-100 cursor-grab active:cursor-grabbing ${
                                  sel ? 'ring-2 ring-emerald-300 z-10' : 'border border-emerald-400/35'
                                }`}
                              >
                                {clipIdx > 0 && (
                                  <div
                                    title="Glisser pour ajuster la coupe entre les actions"
                                    onPointerDown={(e) => startClipResize(e, clipRef, 'left', clip.start, clip.end)}
                                    onPointerMove={handleClipResizeMove}
                                    onPointerUp={endClipResize}
                                    onPointerCancel={endClipResize}
                                    className="absolute left-0 top-0 bottom-0 w-2.5 cursor-ew-resize flex items-center justify-center hover:bg-emerald-300/40"
                                  >
                                    <span className="h-3 w-0.5 rounded bg-white/35 group-hover:bg-white/95" />
                                  </div>
                                )}
                                <span className="flex min-w-0 items-center gap-1 pointer-events-none">
                                  <span
                                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: ch.shirtColor }}
                                  />
                                  <span className="truncate">{animLabel}</span>
                                </span>
                                <span className="hidden sm:inline shrink-0 font-mono text-[8.5px] text-emerald-100/75 pointer-events-none">
                                  {actionSpan.toFixed(1)}s
                                </span>
                                <div
                                  title="Glisser pour ajuster la durée de l’action"
                                  onPointerDown={(e) => startClipResize(e, clipRef, 'right', clip.start, clip.end)}
                                  onPointerMove={handleClipResizeMove}
                                  onPointerUp={endClipResize}
                                  onPointerCancel={endClipResize}
                                  className="absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize flex items-center justify-center hover:bg-emerald-300/40"
                                >
                                  <span className="h-3 w-0.5 rounded bg-white/35 group-hover:bg-white/95" />
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    ))
                  )}

                  {/* Scene Lane: Dialogues / Subtitles */}
                  <div className="relative h-[32px] border-b border-white/6">
                    {project.subtitles.map((sub) => {
                      const clipRef: TimelineClipRef = { kind: 'subtitle', id: sub.id };
                      const sel = isSelected(clipRef);
                      const speakerHex = charColor(sub.speakerId);
                      return (
                        <div
                          key={sub.id}
                          role="button"
                          tabIndex={0}
                          onPointerDown={(e) => startClipDrag(e, clipRef, sub.start)}
                          onPointerMove={handleClipDragMove}
                          onPointerUp={endClipDrag}
                          onPointerCancel={endClipDrag}
                          style={{ left: pct(sub.start), width: widthPct(sub.start, sub.end) }}
                          className={`group absolute top-1 bottom-1 flex items-center gap-1.5 overflow-hidden rounded px-2.5 text-[10px] font-medium bg-yellow-500/25 text-yellow-100 cursor-grab active:cursor-grabbing ${
                            sel ? 'ring-2 ring-yellow-300 z-10' : 'border border-yellow-400/30'
                          }`}
                        >
                          <div
                            onPointerDown={(e) => startClipResize(e, clipRef, 'left', sub.start, sub.end)}
                            onPointerMove={handleClipResizeMove}
                            onPointerUp={endClipResize}
                            onPointerCancel={endClipResize}
                            className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize flex items-center justify-center hover:bg-yellow-300/40"
                          >
                            <span className="h-3 w-0.5 rounded bg-white/30 group-hover:bg-white/90" />
                          </div>
                          {speakerHex && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full border border-white/40 pointer-events-none"
                              style={{ backgroundColor: speakerHex }}
                            />
                          )}
                          <span className="truncate pointer-events-none">{sub.text}</span>
                          <div
                            onPointerDown={(e) => startClipResize(e, clipRef, 'right', sub.start, sub.end)}
                            onPointerMove={handleClipResizeMove}
                            onPointerUp={endClipResize}
                            onPointerCancel={endClipResize}
                            className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize flex items-center justify-center hover:bg-yellow-300/40"
                          >
                            <span className="h-3 w-0.5 rounded bg-white/30 group-hover:bg-white/90" />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Scene Lane: 3D VFX Clips */}
                  <div className="relative h-[32px] border-b border-white/6">
                    {(project.vfxClips || []).map((vfx) => {
                      const clipRef: TimelineClipRef = { kind: 'vfx', id: vfx.id };
                      const sel = isSelected(clipRef);
                      return (
                        <div
                          key={vfx.id}
                          role="button"
                          tabIndex={0}
                          onPointerDown={(e) => startClipDrag(e, clipRef, vfx.start)}
                          onPointerMove={handleClipDragMove}
                          onPointerUp={endClipDrag}
                          onPointerCancel={endClipDrag}
                          style={{ left: pct(vfx.start), width: widthPct(vfx.start, vfx.end) }}
                          className={`group absolute top-1 bottom-1 flex items-center overflow-hidden rounded border border-fuchsia-400/40 bg-fuchsia-600/35 px-2.5 text-[10px] font-medium text-fuchsia-100 cursor-grab active:cursor-grabbing ${
                            sel ? 'ring-2 ring-fuchsia-300 z-10' : ''
                          }`}
                        >
                          <div
                            onPointerDown={(e) => startClipResize(e, clipRef, 'left', vfx.start, vfx.end)}
                            onPointerMove={handleClipResizeMove}
                            onPointerUp={endClipResize}
                            onPointerCancel={endClipResize}
                            className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize flex items-center justify-center hover:bg-fuchsia-300/40"
                          >
                            <span className="h-3 w-0.5 rounded bg-white/30 group-hover:bg-white/90" />
                          </div>
                          <span className="truncate pointer-events-none">{vfx.name}</span>
                          <div
                            onPointerDown={(e) => startClipResize(e, clipRef, 'right', vfx.start, vfx.end)}
                            onPointerMove={handleClipResizeMove}
                            onPointerUp={endClipResize}
                            onPointerCancel={endClipResize}
                            className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize flex items-center justify-center hover:bg-fuchsia-300/40"
                          >
                            <span className="h-3 w-0.5 rounded bg-white/30 group-hover:bg-white/90" />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Scene Lane: Scene-local Audio / Voiceover / SFX + LIVE recording bar */}
                  <div className="relative h-[32px] border-b border-white/6">
                    {sceneAudioClips.map((aud) => {
                      const clipRef: TimelineClipRef = { kind: 'audio', id: aud.id };
                      const sel = isSelected(clipRef);
                      const speakerHex = charColor(aud.speakerId);
                      const bg =
                        aud.kind === 'voiceover'
                          ? 'bg-teal-600/40 text-teal-100 border-teal-400/40'
                          : aud.kind === 'sfx'
                          ? 'bg-rose-600/40 text-rose-100 border-rose-400/40'
                          : 'bg-sky-600/35 text-sky-100 border-sky-400/35';
                      return (
                        <div
                          key={aud.id}
                          role="button"
                          tabIndex={0}
                          onPointerDown={(e) => startClipDrag(e, clipRef, aud.start)}
                          onPointerMove={handleClipDragMove}
                          onPointerUp={endClipDrag}
                          onPointerCancel={endClipDrag}
                          style={{ left: pct(aud.start), width: widthPct(aud.start, aud.end) }}
                          className={`group absolute top-1 bottom-1 flex items-center gap-1.5 overflow-hidden rounded border px-2.5 text-[10px] font-medium cursor-grab active:cursor-grabbing ${bg} ${
                            sel ? 'ring-2 ring-sky-300 z-10' : ''
                          }`}
                        >
                          <div
                            onPointerDown={(e) => startClipResize(e, clipRef, 'left', aud.start, aud.end)}
                            onPointerMove={handleClipResizeMove}
                            onPointerUp={endClipResize}
                            onPointerCancel={endClipResize}
                            className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize flex items-center justify-center hover:bg-sky-300/40"
                          >
                            <span className="h-3 w-0.5 rounded bg-white/30 group-hover:bg-white/90" />
                          </div>
                          {speakerHex && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full border border-white/40 pointer-events-none"
                              style={{ backgroundColor: speakerHex }}
                            />
                          )}
                          <span className="truncate pointer-events-none">{aud.name}</span>
                          <div
                            onPointerDown={(e) => startClipResize(e, clipRef, 'right', aud.start, aud.end)}
                            onPointerMove={handleClipResizeMove}
                            onPointerUp={endClipResize}
                            onPointerCancel={endClipResize}
                            className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize flex items-center justify-center hover:bg-sky-300/40"
                          >
                            <span className="h-3 w-0.5 rounded bg-white/30 group-hover:bg-white/90" />
                          </div>
                        </div>
                      );
                    })}

                    {voiceRecording && voiceRecording.phase === 'recording' && (
                      <div
                        className="pointer-events-none absolute top-0.5 bottom-0.5 z-10 flex items-center overflow-hidden rounded border border-rose-300 bg-rose-500/80 px-2 text-[10px] font-bold text-white shadow-sm animate-pulse"
                        style={{
                          left: pct(voiceRecording.startTime),
                          width: widthPct(
                            voiceRecording.startTime,
                            Math.min(duration, voiceRecording.startTime + Math.max(0.2, voiceRecording.elapsed))
                          ),
                        }}
                      >
                        <span className="truncate">● ENR. {voiceRecording.elapsed.toFixed(1)}s</span>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Playhead Needle (turns red & follows voiceover recording!) */}
              {voiceRecording && voiceRecording.phase === 'recording' ? (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-30 w-[2.5px] bg-rose-500"
                  style={{ left: pct(Math.min(duration, voiceRecording.startTime + voiceRecording.elapsed)) }}
                >
                  <div className="absolute -top-0.5 -left-[5px] h-2.5 w-3 rounded-b-sm bg-rose-500" />
                </div>
              ) : (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-30 w-[2px] bg-amber-400"
                  style={{ left: pct(currentTime) }}
                >
                  <div className="absolute -top-0.5 -left-[5px] h-2.5 w-3 rounded-b-sm bg-amber-400" />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
