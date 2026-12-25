import { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWA';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Installer l'app pour l'utiliser hors ligne"
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 font-semibold text-amber-200 transition-colors cursor-pointer ${
          compact ? 'px-2 py-1 text-[11px]' : 'w-full px-3 py-2 text-xs'
        }`}
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>{compact ? 'Installer' : 'Installer hors ligne'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] hover:bg-white/12 font-medium text-white/85 transition-colors cursor-pointer ${
            compact ? 'px-2 py-1 text-[11px]' : 'w-full px-3 py-2 text-xs'
          }`}
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span>{compact ? 'App iOS' : 'Installer sur iPhone / iPad'}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
            <div className="w-full max-w-sm rounded-xl border border-white/12 bg-[#14171D] p-5 text-sm text-white shadow-2xl">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-bold">Mode hors ligne sur iOS</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fermer"
                  className="rounded p-1 text-white/60 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs leading-relaxed text-white/75">
                1. Touchez le bouton <strong>Partager</strong> dans Safari.<br />
                2. Choisissez <strong>Sur l’écran d’accueil</strong>.<br />
                3. Ouvrez <strong>neobloc</strong> même sans connexion internet.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-lg bg-amber-500 py-2 text-xs font-bold text-[#111318] hover:bg-amber-400 cursor-pointer"
              >
                Compris
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-400/50 bg-[#1B160C]/95 px-3 py-1.5 text-xs font-semibold text-amber-200 shadow-lg">
      <WifiOff className="h-3.5 w-3.5 text-amber-400 shrink-0" />
      <span>Mode hors ligne — Projets sauvegardés en local</span>
    </div>
  );
}
