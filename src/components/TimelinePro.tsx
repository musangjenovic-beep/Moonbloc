import { useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardPaste,
  Copy,
  Files,
  Film,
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
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ANIMATION_OPTIONS, TRANSITION_OPTIONS } from '../data/presets';
import type {
  ClipboardClip,
  StudioProject,
  TimelineClipRef,
  VoiceRecordingState,
} from '../types/studio';

interface TimelineProProps {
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
  onAddScene: () => void;
  onAddCameraKey: () => void;
  onAddActionClip: () => void;
  onAddSubtitle: () => void;
  onAddMusicPlaceholder: () => void;
  onAddVfxClip?: () => void;
  voiceRecording?: VoiceRecordingState;
}

const TRACK_HEADER_W = 136;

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
  onAddScene,
  onAddCameraKey,
  onAddActionClip,
  onAddSubtitle,
  onAddMusicPlaceholder,
  onAddVfxClip,
  voiceRecording,
}: TimelineProProps) {
  const [zoom, setZoom] = useState(1);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const draggingPlayheadRef = useRef(false);
  const clipDragRef = useRef<{
    clip: TimelineClipRef;
    startX: number;
    originStart: number;
    laneWidth: number;
  } | null>(null);

  const duration = Math.max(4, project.duration);
  const fps = project.exportQuality === '1080p' ? 24 : 30;
  const frameDuration = 1 / fps;
  const trackWidthPx = Math.max(760, Math.round(duration * 72 * zoom));
  const selectedChar = project.characters.find((c) => c.id === selectedCharId);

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
    e: React.PointerEvent<HTMLButtonElement>,
    clip: TimelineClipRef,
    originStart: number
  ) => {
    e.stopPropagation();
    onSelectClip(clip);
    clipDragRef.current = {
      clip,
      startX: e.clientX,
      originStart,
      laneWidth: trackWidthPx,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleClipDragMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = clipDragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dt = (dx / Math.max(1, drag.laneWidth)) * duration;
    const maxStart = Math.max(0, duration - 0.3);
    const nextStart = Math.min(maxStart, Math.round(Math.max(0, drag.originStart + dt) * fps) / fps);
    onMoveClip(drag.clip, nextStart);
  };

  const endClipDrag = () => {
    clipDragRef.current = null;
  };

  const isSelected = (ref: TimelineClipRef) => {
    if (!selectedClip) return false;
    if (selectedClip.kind !== ref.kind || selectedClip.id !== ref.id) return false;
    if (ref.kind === 'action' && selectedClip.kind === 'action') {
      return selectedClip.charId === ref.charId;
    }
    return true;
  };

  const pct = (t: number) => `${Math.max(0, Math.min(100, (t / duration) * 100))}%`;
  const widthPct = (start: number, end: number) =>
    `${Math.max(1.5, Math.min(100, ((Math.max(start + 0.2, end) - start) / duration) * 100))}%`;

  const ticks: number[] = [];
  const tickStep = zoom >= 2.5 ? 0.25 : zoom >= 1.5 ? 0.5 : duration > 22 ? 2 : 1;
  for (let t = 0; t <= duration + 0.001; t += tickStep) {
    ticks.push(Number(t.toFixed(1)));
  }

  return (
    <section
      className="flex shrink-0 flex-col border-t border-white/10 bg-[#0E1117] text-[#E6E9EF] select-none"
      style={{ height: open ? 268 : 44 }}
      aria-label="Timeline multipiste"
    >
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

        {/* Center: Clip Editing Tools (Couper, Copier, Coller, Dupliquer, Centrer, Supprimer) */}
        <div className="flex items-center gap-1 overflow-x-auto">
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
            disabled={!selectedClip}
            onClick={onCenterClip}
            title="Centrer le clip sur la timeline"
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
          {/* Fixed Track Headers */}
          <div
            className="flex shrink-0 flex-col border-r border-white/10 bg-[#11151D]"
            style={{ width: TRACK_HEADER_W }}
          >
            <div className="h-6 shrink-0 border-b border-white/8 px-2.5 flex items-center text-[10px] font-medium text-white/40 uppercase tracking-wider">
              Pistes
            </div>
            {[
              { label: 'Scènes', icon: Film, color: 'text-amber-400', onAdd: onAddScene },
              { label: 'Caméra', icon: Camera, color: 'text-violet-400', onAdd: onAddCameraKey },
              {
                label: selectedChar ? selectedChar.name : 'Acteur',
                icon: User,
                color: 'text-emerald-400',
                onAdd: onAddActionClip,
              },
              { label: 'Sous-titres', icon: Subtitles, color: 'text-yellow-300', onAdd: onAddSubtitle },
              { label: 'Effets 3D', icon: Sparkles, color: 'text-fuchsia-400', onAdd: () => onAddVfxClip?.() },
              { label: 'Audio / Voix', icon: Volume2, color: 'text-sky-400', onAdd: onAddMusicPlaceholder },
            ].map((track) => {
              const Icon = track.icon;
              return (
                <div
                  key={track.label}
                  className="flex h-[32px] shrink-0 items-center justify-between border-b border-white/6 px-2.5 text-[11px] text-white/80"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Icon className={`h-3.5 w-3.5 shrink-0 ${track.color}`} />
                    <span className="truncate font-medium">{track.label}</span>
                  </span>
                  <button
                    type="button"
                    onClick={track.onAdd}
                    title={`Ajouter sur ${track.label}`}
                    className="rounded p-0.5 text-white/45 hover:bg-white/10 hover:text-white cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Scrollable Tracks Canvas */}
          <div
            ref={scrollRef}
            className="relative flex-1 overflow-x-auto overflow-y-hidden studio-scroll bg-[#0B0E13]"
          >
            <div className="relative h-full" style={{ width: trackWidthPx }}>
              {/* Time Ruler */}
              <div
                onPointerDown={handleRulerPointerDown}
                onPointerMove={handleRulerPointerMove}
                onPointerUp={handleRulerPointerUp}
                onPointerCancel={handleRulerPointerUp}
                className="relative h-6 border-b border-white/10 bg-[#141821] cursor-ew-resize"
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

              {/* Lane 1: Scenes */}
              <div className="relative h-[32px] border-b border-white/6">
                {project.scenes.map((sc, idx) => {
                  const sel = isSelected({ kind: 'scene', id: sc.id });
                  const trLabel = TRANSITION_OPTIONS.find((o) => o.id === sc.transition)?.label || '';
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onPointerDown={(e) => startClipDrag(e, { kind: 'scene', id: sc.id }, sc.start)}
                      onPointerMove={handleClipDragMove}
                      onPointerUp={endClipDrag}
                      onPointerCancel={endClipDrag}
                      style={{ left: pct(sc.start), width: widthPct(sc.start, sc.end) }}
                      className={`absolute top-1 bottom-1 flex items-center justify-between gap-1 overflow-hidden rounded px-2 text-left text-[10px] font-semibold cursor-grab active:cursor-grabbing ${
                        idx % 2 === 0
                          ? 'bg-amber-600/35 text-amber-100'
                          : 'bg-orange-600/35 text-orange-100'
                      } ${sel ? 'ring-2 ring-amber-400 z-10' : 'border border-amber-400/30'}`}
                    >
                      <span className="truncate">{sc.name}</span>
                      {sc.transition !== 'none' && (
                        <span className="shrink-0 rounded bg-black/40 px-1 text-[9px] text-amber-300">
                          {trLabel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Lane 2: Camera Keyframes */}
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

              {/* Lane 3: Selected Character Action Clips */}
              <div className="relative h-[32px] border-b border-white/6">
                {selectedChar?.actionClips.map((clip) => {
                  const sel = isSelected({ kind: 'action', charId: selectedChar.id, id: clip.id });
                  const animLabel = ANIMATION_OPTIONS.find((a) => a.id === clip.animation)?.label || clip.animation;
                  return (
                    <button
                      key={clip.id}
                      type="button"
                      onPointerDown={(e) =>
                        startClipDrag(e, { kind: 'action', charId: selectedChar.id, id: clip.id }, clip.start)
                      }
                      onPointerMove={handleClipDragMove}
                      onPointerUp={endClipDrag}
                      onPointerCancel={endClipDrag}
                      style={{ left: pct(clip.start), width: widthPct(clip.start, clip.end) }}
                      className={`absolute top-1 bottom-1 flex items-center overflow-hidden rounded px-2 text-[10px] font-semibold bg-emerald-600/35 text-emerald-100 cursor-grab active:cursor-grabbing ${
                        sel ? 'ring-2 ring-emerald-300 z-10' : 'border border-emerald-400/35'
                      }`}
                    >
                      <span className="truncate">{animLabel}</span>
                    </button>
                  );
                })}
              </div>

              {/* Lane 4: Subtitles */}
              <div className="relative h-[32px] border-b border-white/6">
                {project.subtitles.map((sub) => {
                  const sel = isSelected({ kind: 'subtitle', id: sub.id });
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onPointerDown={(e) => startClipDrag(e, { kind: 'subtitle', id: sub.id }, sub.start)}
                      onPointerMove={handleClipDragMove}
                      onPointerUp={endClipDrag}
                      onPointerCancel={endClipDrag}
                      style={{ left: pct(sub.start), width: widthPct(sub.start, sub.end) }}
                      className={`absolute top-1 bottom-1 flex items-center overflow-hidden rounded px-2 text-[10px] font-medium bg-yellow-500/25 text-yellow-100 cursor-grab active:cursor-grabbing ${
                        sel ? 'ring-2 ring-yellow-300 z-10' : 'border border-yellow-400/30'
                      }`}
                    >
                      <span className="truncate">{sub.text}</span>
                    </button>
                  );
                })}
              </div>

              {/* Lane 5: 3D VFX Clips */}
              <div className="relative h-[32px] border-b border-white/6">
                {(project.vfxClips || []).map((vfx) => {
                  const sel = isSelected({ kind: 'vfx', id: vfx.id });
                  return (
                    <button
                      key={vfx.id}
                      type="button"
                      onPointerDown={(e) => startClipDrag(e, { kind: 'vfx', id: vfx.id }, vfx.start)}
                      onPointerMove={handleClipDragMove}
                      onPointerUp={endClipDrag}
                      onPointerCancel={endClipDrag}
                      style={{ left: pct(vfx.start), width: widthPct(vfx.start, vfx.end) }}
                      className={`absolute top-1 bottom-1 flex items-center overflow-hidden rounded border border-fuchsia-400/40 bg-fuchsia-600/35 px-2 text-[10px] font-medium text-fuchsia-100 cursor-grab active:cursor-grabbing ${
                        sel ? 'ring-2 ring-fuchsia-300 z-10' : ''
                      }`}
                    >
                      <span className="truncate">{vfx.name}</span>
                    </button>
                  );
                })}
              </div>

              {/* Lane 6: Audio / Music / Voiceover / SFX + LIVE recording bar */}
              <div className="relative h-[32px] border-b border-white/6">
                {project.audioClips.map((aud) => {
                  const sel = isSelected({ kind: 'audio', id: aud.id });
                  const bg =
                    aud.kind === 'voiceover'
                      ? 'bg-teal-600/40 text-teal-100 border-teal-400/40'
                      : aud.kind === 'sfx'
                      ? 'bg-rose-600/40 text-rose-100 border-rose-400/40'
                      : 'bg-sky-600/35 text-sky-100 border-sky-400/35';
                  return (
                    <button
                      key={aud.id}
                      type="button"
                      onPointerDown={(e) => startClipDrag(e, { kind: 'audio', id: aud.id }, aud.start)}
                      onPointerMove={handleClipDragMove}
                      onPointerUp={endClipDrag}
                      onPointerCancel={endClipDrag}
                      style={{ left: pct(aud.start), width: widthPct(aud.start, aud.end) }}
                      className={`absolute top-1 bottom-1 flex items-center gap-1.5 overflow-hidden rounded border px-2 text-[10px] font-medium cursor-grab active:cursor-grabbing ${bg} ${
                        sel ? 'ring-2 ring-sky-300 z-10' : ''
                      }`}
                    >
                      <span className="truncate">{aud.name}</span>
                    </button>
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

              {/* Playhead Needle (turns red & follows voiceover recording!) */}
              {voiceRecording && voiceRecording.phase === 'recording' ? (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-20 w-[2.5px] bg-rose-500"
                  style={{ left: pct(Math.min(duration, voiceRecording.startTime + voiceRecording.elapsed)) }}
                >
                  <div className="absolute -top-0.5 -left-[5px] h-2.5 w-3 rounded-b-sm bg-rose-500" />
                </div>
              ) : (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-20 w-[2px] bg-amber-400"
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
