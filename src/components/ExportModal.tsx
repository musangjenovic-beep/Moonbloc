import { Camera, Download, FileJson, Film, Image as ImageIcon, X } from 'lucide-react';
import { estimateExportSizeMb } from '../lib/projectHelpers';
import { StudioEngine } from '../three/StudioEngine';
import type { AspectFormat, ExportBitrateQuality, ExportFps, ExportQuality } from '../types/studio';

interface ExportModalProps {
  open: boolean;
  format: AspectFormat;
  quality: ExportQuality;
  fps?: ExportFps;
  bitrateQuality?: ExportBitrateQuality;
  duration: number;
  exporting: boolean;
  progress: number;
  error: string | null;
  onClose: () => void;
  onChangeFormat: (fmt: AspectFormat) => void;
  onChangeQuality: (q: ExportQuality) => void;
  onChangeFps?: (fps: ExportFps) => void;
  onChangeBitrateQuality?: (q: ExportBitrateQuality) => void;
  onStartVideoExport: (preferMp4?: boolean) => void;
  onCancelExport: () => void;
  onCapturePng: () => void;
  onCaptureThumbnail?: () => void;
  onExportProjectJson?: () => void;
}

export function ExportModal({
  open,
  format,
  quality,
  fps = 30,
  bitrateQuality = 'high',
  duration,
  exporting,
  progress,
  error,
  onClose,
  onChangeFormat,
  onChangeQuality,
  onChangeFps,
  onChangeBitrateQuality,
  onStartVideoExport,
  onCancelExport,
  onCapturePng,
  onCaptureThumbnail,
  onExportProjectJson,
}: ExportModalProps) {
  if (!open) return null;

  const pct = Math.round(Math.min(1, Math.max(0, progress)) * 100);
  const mp4Native = StudioEngine.isMp4Supported();
  const estMb = estimateExportSizeMb(duration, quality, bitrateQuality, fps);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-title"
    >
      <div className="w-full max-w-md rounded-xl border border-white/15 bg-[#161922] p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto studio-scroll">
        <div className="flex items-center justify-between mb-3.5">
          <h2 id="export-title" className="font-[var(--font-display)] text-lg font-bold text-white">
            Exporter votre vidéo Moonbloc
          </h2>
          <button
            type="button"
            onClick={exporting ? onCancelExport : onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-white/65 leading-relaxed mb-4">
          Rendu propre sans cercle de sélection, avec vos filtres par scène, plans caméra, visèmes labiaux, effets 3D, musique continue et voix off.
        </p>

        <div className="mb-3.5">
          <div className="text-[11px] font-medium text-white/60 mb-2">Format de sortie</div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={() => onChangeFormat('9:16')}
              className={`rounded-lg border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                format === '9:16'
                  ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                  : 'border-white/10 bg-white/[0.03] text-white/80 hover:bg-white/[0.07]'
              }`}
            >
              <div className="font-semibold">9:16</div>
              <div className="text-[10px] text-white/50">Vertical</div>
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={() => onChangeFormat('16:9')}
              className={`rounded-lg border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                format === '16:9'
                  ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                  : 'border-white/10 bg-white/[0.03] text-white/80 hover:bg-white/[0.07]'
              }`}
            >
              <div className="font-semibold">16:9</div>
              <div className="text-[10px] text-white/50">Paysage</div>
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={() => onChangeFormat('1:1')}
              className={`rounded-lg border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                format === '1:1'
                  ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                  : 'border-white/10 bg-white/[0.03] text-white/80 hover:bg-white/[0.07]'
              }`}
            >
              <div className="font-semibold">1:1</div>
              <div className="text-[10px] text-white/50">Carré</div>
            </button>
          </div>
        </div>

        <div className="mb-3.5">
          <div className="text-[11px] font-medium text-white/60 mb-2">Résolution</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={() => onChangeQuality('720p')}
              className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                quality === '720p'
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                  : 'border-white/10 bg-white/[0.03] text-white/80 hover:bg-white/[0.07]'
              }`}
            >
              <div className="font-semibold">720p HD</div>
              <div className="text-[10px] text-white/50">Rapide & léger</div>
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={() => onChangeQuality('1080p')}
              className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                quality === '1080p'
                  ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                  : 'border-white/10 bg-white/[0.03] text-white/80 hover:bg-white/[0.07]'
              }`}
            >
              <div className="font-semibold">1080p Full HD</div>
              <div className="text-[10px] text-white/50">Netteté maximale</div>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 mb-4">
          <div>
            <div className="text-[11px] font-medium text-white/60 mb-1.5">Cadence (ips)</div>
            <div className="grid grid-cols-3 gap-1">
              {([24, 30, 60] as ExportFps[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  disabled={exporting}
                  onClick={() => onChangeFps?.(opt)}
                  className={`rounded-md border py-1.5 text-[11px] font-mono font-semibold cursor-pointer ${
                    fps === opt
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'border-white/10 bg-white/[0.03] text-white/70 hover:bg-white/[0.08]'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-white/60 mb-1.5">Qualité encodage</div>
            <div className="grid grid-cols-3 gap-1">
              {([
                { id: 'standard' as const, label: 'Std' },
                { id: 'high' as const, label: 'Haute' },
                { id: 'master' as const, label: 'Master' },
              ]).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={exporting}
                  onClick={() => onChangeBitrateQuality?.(opt.id)}
                  className={`rounded-md border py-1.5 text-[10.5px] font-semibold cursor-pointer ${
                    bitrateQuality === opt.id
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-white/10 bg-white/[0.03] text-white/70 hover:bg-white/[0.08]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-white/60 mb-4 py-2 border-y border-white/8">
          <span>Estimation de sortie</span>
          <span className="font-mono tabular-nums text-white">
            {duration.toFixed(1)}s · {format} · {quality} · {fps}ips · ~{estMb} Mo
          </span>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {exporting ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-amber-300 font-medium inline-flex items-center gap-1.5">
                <Film className="w-3.5 h-3.5" />
                Enregistrement en cours…
              </span>
              <span className="font-mono tabular-nums text-white">{pct}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-amber-500 transition-all duration-150"
                style={{ width: `${pct}%` }}
              />
            </div>
            <button
              type="button"
              onClick={onCancelExport}
              className="w-full rounded-lg border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] px-4 py-2.5 text-xs font-medium text-white cursor-pointer"
            >
              Annuler l’export
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => onStartVideoExport(true)}
                className="flex-1 inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-2.5 text-xs font-bold text-[#111318] transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{mp4Native ? 'Exporter en MP4 (TikTok)' : 'Exporter la vidéo'}</span>
              </button>
              <button
                type="button"
                onClick={onCapturePng}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] px-4 py-2.5 text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                <span>Image PNG</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {onCaptureThumbnail && (
                <button
                  type="button"
                  onClick={onCaptureThumbnail}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/[0.1] px-3 py-2 text-[11px] font-medium text-white/90 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
                  <span>Miniature titre</span>
                </button>
              )}
              {onExportProjectJson && (
                <button
                  type="button"
                  onClick={onExportProjectJson}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/[0.1] px-3 py-2 text-[11px] font-medium text-white/90 cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5 text-sky-400" />
                  <span>Projet (.json)</span>
                </button>
              )}
            </div>
            {!mp4Native && (
              <div className="text-[10.5px] text-white/45 text-center pt-1">
                Votre navigateur exporte en WebM haute qualité (compatible Chrome, CapCut, YouTube et conversion mobile).
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
