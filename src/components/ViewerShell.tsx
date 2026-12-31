import React, { useMemo, useState } from 'react';
import {
  Camera,
  Eye,
  Pause,
  Play,
  Send,
  SlidersHorizontal,
  Video,
} from 'lucide-react';
import type {
  AiActivityEvent,
  CameraFocusPart,
  StudioProject,
  ViewerFeedbackNote,
} from '../types/studio';

interface ViewerShellProps {
  project: StudioProject;
  currentTime: number;
  isPlaying: boolean;
  aiFollowEnabled: boolean;
  lastActivity: AiActivityEvent | null;
  children: React.ReactNode;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onToggleAiFollow: () => void;
  onFocusAngle: (angle: 'front' | 'three_quarter' | 'side_left' | 'side_right' | 'back', part: CameraFocusPart) => void;
  onCaptureForAi: () => void;
  onSubmitFeedback: (text: string, includeScreenshot: boolean, part?: CameraFocusPart) => void;
  onOpenFullStudio: () => void;
  recentNotes: ViewerFeedbackNote[];
}

function formatTimecode(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`;
}

/**
 * Clean full-viewport Video Preview Mode for VS Code Extension.
 * Zero editor clutter: the human only watches the live video result, sees where
 * the AI is working in real time, captures screenshots, and writes feedback notes.
 * Avoids backdrop-blur over WebGL and avoids pulsating dot animations.
 */
export const ViewerShell: React.FC<ViewerShellProps> = ({
  project,
  currentTime,
  isPlaying,
  aiFollowEnabled,
  lastActivity,
  children,
  onTogglePlay,
  onSeek,
  onToggleAiFollow,
  onFocusAngle,
  onCaptureForAi,
  onSubmitFeedback,
  onOpenFullStudio,
  recentNotes,
}) => {
  const [feedback, setFeedback] = useState('');
  const [includeShot, setIncludeShot] = useState(true);
  const [justSent, setJustSent] = useState(false);

  const duration = Math.max(1, project.duration || 10);
  const progressPct = Math.min(100, Math.max(0, (currentTime / duration) * 100));

  const activityText = useMemo(() => {
    if (!lastActivity) return 'En attente des commandes MCP';
    return lastActivity.label;
  }, [lastActivity]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = feedback.trim();
    if (!trimmed) return;
    onSubmitFeedback(trimmed, includeShot, lastActivity?.focusPart);
    setFeedback('');
    setJustSent(true);
    window.setTimeout(() => setJustSent(false), 1800);
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#090b0f] text-slate-100 select-none">
      {/* Full-viewport live 3D video canvas */}
      <div className="absolute inset-0 h-full w-full">{children}</div>

      {/* Top minimal chrome (opaque dark surfaces, zero blur over WebGL) */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-3 p-3">
        <div className="pointer-events-auto flex max-w-[60vw] flex-col gap-1">
          <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#0d1118]/92 px-3 py-1.5 shadow-lg">
            <Video className="h-3.5 w-3.5 shrink-0 text-sky-400" />
            <span className="truncate text-xs font-semibold tracking-wide text-slate-100">
              {project.title || 'Aperçu Moonbloc'}
            </span>
            <span className="text-[11px] font-medium text-slate-400">
              {project.format}
            </span>
          </div>
          <div className="rounded-lg border border-white/10 bg-[#0d1118]/90 px-3 py-1 text-[11px] text-slate-300 shadow">
            <span className="font-semibold text-sky-300">IA : </span>
            <span className="truncate">{activityText}</span>
          </div>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={onToggleAiFollow}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
              aiFollowEnabled
                ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                : 'border-white/10 bg-[#0d1118]/92 text-slate-300 hover:bg-[#171d27]'
            }`}
            title="Suivre automatiquement la zone modifiée par l'IA"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{aiFollowEnabled ? 'Suivi IA actif' : 'Caméra libre'}</span>
          </button>

          <div className="hidden items-center overflow-hidden rounded-lg border border-white/10 bg-[#0d1118]/92 sm:flex">
            <button
              type="button"
              onClick={() => onFocusAngle('front', 'face')}
              className="px-2 py-1.5 text-[11px] text-slate-200 hover:bg-white/10"
            >
              Visage
            </button>
            <button
              type="button"
              onClick={() => onFocusAngle('three_quarter', 'head')}
              className="border-l border-white/10 px-2 py-1.5 text-[11px] text-slate-200 hover:bg-white/10"
            >
              3/4
            </button>
            <button
              type="button"
              onClick={() => onFocusAngle('side_right', 'head')}
              className="border-l border-white/10 px-2 py-1.5 text-[11px] text-slate-200 hover:bg-white/10"
            >
              Profil
            </button>
            <button
              type="button"
              onClick={() => onFocusAngle('front', 'full')}
              className="border-l border-white/10 px-2 py-1.5 text-[11px] text-slate-200 hover:bg-white/10"
            >
              Corps
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenFullStudio}
            className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0d1118]/92 px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-[#171d27]"
            title="Ouvrir l'éditeur complet"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Studio</span>
          </button>
        </div>
      </div>

      {/* Bottom compact cinema bar + human feedback prompt */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col gap-2 p-3">
        <div className="pointer-events-auto mx-auto flex w-full max-w-4xl flex-col gap-2 rounded-xl border border-white/10 bg-[#0b0f16]/94 p-2.5 shadow-2xl">
          {/* Transport & capture row */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onTogglePlay}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500 text-slate-950 transition-colors hover:bg-sky-400"
              title={isPlaying ? 'Pause' : 'Lire'}
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
            </button>

            <span className="w-[74px] shrink-0 font-mono text-[11px] text-slate-300 tabular-nums">
              {formatTimecode(currentTime)} / {formatTimecode(duration)}
            </span>

            <div className="relative flex flex-1 items-center">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-sky-400"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={duration}
                step={0.05}
                value={Math.min(duration, Math.max(0, currentTime))}
                onChange={(e) => onSeek(Number(e.target.value))}
                className="absolute inset-0 h-5 w-full cursor-pointer opacity-0"
                aria-label="Position de lecture"
              />
            </div>

            <button
              type="button"
              onClick={onCaptureForAi}
              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-slate-100 transition-colors hover:bg-white/12"
              title="Capturer l'image actuelle et la transmettre à l'IA"
            >
              <Camera className="h-3.5 w-3.5 text-sky-400" />
              <span className="hidden sm:inline">Capturer pour l’IA</span>
            </button>
          </div>

          {/* Human modification / improvement request row */}
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Demander une amélioration à l’IA (ex : affine le nez, lisse la mâchoire, change la lumière)..."
              className="h-8 flex-1 rounded-lg border border-white/10 bg-[#141a24] px-3 text-xs text-slate-100 placeholder:text-slate-400 focus:border-sky-400/60 focus:outline-none"
            />
            <label className="hidden cursor-pointer items-center gap-1.5 text-[11px] text-slate-300 sm:flex">
              <input
                type="checkbox"
                checked={includeShot}
                onChange={(e) => setIncludeShot(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-white/20 bg-[#141a24] accent-sky-400"
              />
              <span>Photo</span>
            </label>
            <button
              type="submit"
              disabled={!feedback.trim()}
              className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-slate-100 px-3 text-xs font-semibold text-slate-950 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{justSent ? 'Envoyé' : 'Envoyer'}</span>
            </button>
          </form>

          {recentNotes.length > 0 && (
            <div className="flex items-center gap-2 overflow-hidden border-t border-white/5 pt-1.5 text-[11px] text-slate-400">
              <span className="shrink-0 font-medium text-slate-300">
                Dernière note ({recentNotes.filter((n) => n.status === 'pending').length} en attente) :
              </span>
              <span className="truncate">{recentNotes[recentNotes.length - 1].text}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
