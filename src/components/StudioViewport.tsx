import { useEffect, useRef } from 'react';
import { buildCssFilter } from '../data/presets';
import { getSceneShots, resolveEffectiveVisualSettings } from '../lib/projectHelpers';
import { StudioEngine, type EngineCallbacks } from '../three/StudioEngine';
import type {
  BubbleScreenProjection,
  StudioProject,
  SubtitleItem,
  TransitionOverlayState,
  VoiceRecordingState,
} from '../types/studio';

interface StudioViewportProps {
  ownerId: string;
  project: StudioProject;
  currentTime: number;
  selectedId: string | null;
  selectedObjectId?: string | null;
  dragMode: boolean;
  modelingMode: boolean;
  renderMode: boolean;
  bubble: BubbleScreenProjection | null;
  transitionOverlay: TransitionOverlayState;
  voiceRecording?: VoiceRecordingState;
  onEngineReady: (engine: StudioEngine | null) => void;
  callbacks: EngineCallbacks;
}

export function StudioViewport({
  ownerId,
  project,
  currentTime,
  selectedId,
  selectedObjectId = null,
  dragMode,
  modelingMode,
  renderMode,
  bubble,
  transitionOverlay,
  voiceRecording,
  onEngineReady,
  callbacks,
}: StudioViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<StudioEngine | null>(null);
  const callbacksRef = useRef<EngineCallbacks>(callbacks);
  const initialProjectRef = useRef<StudioProject>(project);

  callbacksRef.current = callbacks;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new StudioEngine(el, initialProjectRef.current, {
      onTimeUpdate: (t) => callbacksRef.current.onTimeUpdate(t),
      onPlayingChange: (p) => callbacksRef.current.onPlayingChange(p),
      onSelectCharacter: (id) => callbacksRef.current.onSelectCharacter(id),
      onMoveCharacter: (id, x, z, sceneId) =>
        callbacksRef.current.onMoveCharacter(id, x, z, sceneId),
      onSelectSceneObject: (id) => callbacksRef.current.onSelectSceneObject?.(id),
      onMoveSceneObject: (id, x, z) => callbacksRef.current.onMoveSceneObject?.(id, x, z),
      onCameraChange: (sceneId, camera) =>
        callbacksRef.current.onCameraChange?.(sceneId, camera),
      onBubbleUpdate: (b) => callbacksRef.current.onBubbleUpdate?.(b),
      onTransitionUpdate: (tr) => callbacksRef.current.onTransitionUpdate?.(tr),
      onAudioEnergy: (e) => callbacksRef.current.onAudioEnergy?.(e),
      onExportProgress: (p) => callbacksRef.current.onExportProgress?.(p),
      onExportComplete: (b, f) => callbacksRef.current.onExportComplete?.(b, f),
      onExportError: (m) => callbacksRef.current.onExportError?.(m),
    }, ownerId);

    engineRef.current = engine;
    onEngineReady(engine);

    const ro = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => engine.refreshSize())
      : null;
    ro?.observe(el);

    return () => {
      ro?.disconnect();
      engine.dispose();
      engineRef.current = null;
      onEngineReady(null);
    };
  }, [onEngineReady, ownerId]);

  useEffect(() => {
    engineRef.current?.syncProject(project);
  }, [project]);

  useEffect(() => {
    engineRef.current?.setSelectedCharacter(selectedId);
  }, [selectedId]);

  useEffect(() => {
    engineRef.current?.setSelectedSceneObject(selectedObjectId);
  }, [selectedObjectId]);

  useEffect(() => {
    engineRef.current?.setDragMode(dragMode);
  }, [dragMode]);

  useEffect(() => {
    engineRef.current?.setRenderMode(renderMode);
  }, [renderMode]);

  useEffect(() => {
    engineRef.current?.setModelingMode(modelingMode);
  }, [modelingMode]);

  const activeScene = project.scenes.find(
    (scene) => currentTime >= scene.start && currentTime < scene.end
  ) ?? project.scenes[project.scenes.length - 1];
  const sceneTime = activeScene ? currentTime - activeScene.start : currentTime;
  const activeSub: SubtitleItem | undefined = project.subtitles.find(
    (subtitle) =>
      subtitle.sceneId === activeScene?.id &&
      sceneTime >= subtitle.start &&
      sceneTime <= subtitle.end
  );

  const selectedChar = project.characters.find((c) => c.id === selectedId);
  const effVisual = resolveEffectiveVisualSettings(project, activeScene);
  const sceneShots = getSceneShots(project, activeScene?.id);
  const activeShot = sceneShots.find((s) => sceneTime >= s.start && sceneTime < s.end);
  const showPortraitGuide = !modelingMode && !renderMode && project.format === '9:16' && project.showGuideFrame;
  const showSquareGuide = !modelingMode && !renderMode && project.format === '1:1' && project.showGuideFrame;

  // Compute karaoke word index and pop-in scale
  const renderSubtitleText = (sub: SubtitleItem) => {
    const span = Math.max(0.2, sub.end - sub.start);
    const frac = Math.min(1, Math.max(0, (sceneTime - sub.start) / span));
    if (!sub.karaoke || sub.style === 'banner') {
      return sub.text;
    }
    const words = sub.text.split(/\s+/).filter(Boolean);
    const activeIdx = Math.min(words.length - 1, Math.floor(frac * words.length));
    return (
      <span className="inline-flex flex-wrap justify-center gap-x-2">
        {words.map((word, idx) => (
          <span
            key={`${sub.id}-w-${idx}`}
            className={`inline-block transition-transform duration-100 ${
              idx === activeIdx ? 'text-amber-400 scale-110 -translate-y-0.5' : ''
            }`}
          >
            {word}
          </span>
        ))}
      </span>
    );
  };

  const popScale = activeSub
    ? 0.88 + 0.12 * Math.min(1, Math.max(0, (sceneTime - activeSub.start) / 0.18))
    : 1;

  const zoomScale =
    !modelingMode && transitionOverlay.type === 'zoom' && transitionOverlay.amount > 0
      ? 1 + transitionOverlay.amount * 0.18
      : 1;
  const cssFilter = modelingMode ? '' : buildCssFilter(effVisual);
  const vig = modelingMode ? 0 : effVisual.vignette;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0A0C10]">
      <div
        className="absolute inset-0 w-full h-full"
        style={{
          ...(zoomScale > 1 ? { transform: `scale(${zoomScale})` } : {}),
          ...(cssFilter ? { filter: cssFilter } : {}),
        }}
      >
        <div
          ref={mountRef}
          className={`absolute inset-0 w-full h-full ${dragMode ? 'cursor-move' : 'cursor-grab active:cursor-grabbing'}`}
        />
      </div>

      {/* Vignette overlay */}
      {vig > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0 z-[5]"
          style={{
            background: `radial-gradient(circle, rgba(0,0,0,0) 42%, rgba(0,0,0,${Math.min(0.82, vig)}) 100%)`,
          }}
        />
      )}

      {/* Scene transition visual overlays */}
      {!modelingMode && transitionOverlay.type === 'fade' && transitionOverlay.amount > 0.01 && (
        <div
          className="pointer-events-none absolute inset-0 z-30 bg-black"
          style={{ opacity: Math.min(1, transitionOverlay.amount) }}
        />
      )}
      {!modelingMode && transitionOverlay.type === 'white_fade' && transitionOverlay.amount > 0.01 && (
        <div
          className="pointer-events-none absolute inset-0 z-30 bg-white"
          style={{ opacity: Math.min(1, transitionOverlay.amount) }}
        />
      )}
      {!modelingMode && transitionOverlay.type === 'flash' && transitionOverlay.amount > 0.01 && (
        <div
          className="pointer-events-none absolute inset-0 z-30 bg-white"
          style={{ opacity: Math.min(0.95, transitionOverlay.amount * 1.15) }}
        />
      )}
      {!modelingMode && transitionOverlay.type === 'zoom' && transitionOverlay.amount > 0.01 && (
        <div
          className="pointer-events-none absolute inset-0 z-30"
          style={{
            background: `radial-gradient(circle, rgba(255,255,255,${(transitionOverlay.amount * 0.25).toFixed(2)}) 0%, rgba(11,13,17,${Math.min(0.85, transitionOverlay.amount * 0.9).toFixed(2)}) 100%)`,
          }}
        />
      )}
      {!modelingMode && transitionOverlay.type === 'slide' && transitionOverlay.amount > 0.01 && (
        <div
          className="pointer-events-none absolute inset-y-0 left-0 z-30 bg-[#0B0D11]"
          style={{ width: `${Math.min(100, transitionOverlay.amount * 100)}%` }}
        />
      )}
      {!modelingMode && transitionOverlay.type === 'slide_up' && transitionOverlay.amount > 0.01 && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-30 bg-[#0B0D11]"
          style={{ height: `${Math.min(100, transitionOverlay.amount * 100)}%` }}
        />
      )}
      {!modelingMode && transitionOverlay.type === 'wipe' && transitionOverlay.amount > 0.01 && (
        <div
          className="pointer-events-none absolute inset-0 z-30 bg-[#0B0D11]"
          style={{
            clipPath: `inset(0 ${Math.max(0, (1 - transitionOverlay.amount) * 100)}% 0 0)`,
          }}
        />
      )}

      {showPortraitGuide && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <div
            className="relative h-full border-x border-white/25"
            style={{
              aspectRatio: '9 / 16',
              maxHeight: '100%',
              boxShadow: '0 0 0 9999px rgba(9, 11, 16, 0.38)',
            }}
          >
            <div className="absolute top-2.5 left-1/2 -translate-x-1/2 text-[10px] font-medium tracking-wide text-white/70 whitespace-nowrap">
              Cadrage vertical 9:16
            </div>
          </div>
        </div>
      )}

      {showSquareGuide && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <div
            className="relative h-full border-x border-white/25"
            style={{
              aspectRatio: '1 / 1',
              maxHeight: '100%',
              boxShadow: '0 0 0 9999px rgba(9, 11, 16, 0.38)',
            }}
          >
            <div className="absolute top-2.5 left-1/2 -translate-x-1/2 text-[10px] font-medium tracking-wide text-white/70 whitespace-nowrap">
              Cadrage carré 1:1
            </div>
          </div>
        </div>
      )}

      {/* 3D Projected Comic Speech Bubble over active speaking character */}
      {!modelingMode && effVisual.bubblesEnabled && bubble && bubble.visible && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full transition-opacity duration-150"
          style={{
            left: `${bubble.x * 100}%`,
            top: `${bubble.y * 100}%`,
            transform: `translate(-50%, -100%) scale(${0.8 + 0.2 * bubble.progress})`,
          }}
        >
          <div className="relative max-w-[230px] rounded-2xl border-2 border-zinc-900 bg-white px-3 py-1.5 text-center text-xs font-bold leading-snug text-zinc-900 shadow-lg">
            <div className="text-[10px] font-semibold text-amber-600 mb-0.5">{bubble.speakerName}</div>
            <div>{bubble.text}</div>
            <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rotate-45 border-r-2 border-b-2 border-zinc-900 bg-white" />
          </div>
        </div>
      )}

      {/* Active animated subtitle overlay (karaoke + pop-in) */}
      {!modelingMode && effVisual.subtitlesEnabled && activeSub && activeSub.text.trim() && (
        <div
          className="pointer-events-none absolute inset-x-0 z-20 flex justify-center px-6"
          style={{
            top: `${project.subtitlePositionY ?? activeSub.positionY}%`,
            transform: `translateY(-50%) scale(${popScale * (project.subtitleScale ?? 1)})`,
          }}
        >
          {activeSub.style === 'banner' ? (
            <div className="max-w-[540px] rounded-xl bg-[#0B0D12]/90 px-5 py-2.5 text-center font-[var(--font-display)] text-2xl sm:text-3xl font-extrabold text-amber-300 border border-white/10 shadow-lg">
              {activeSub.text}
            </div>
          ) : (
            <div
              className={`max-w-[580px] text-center font-[var(--font-display)] text-3xl sm:text-4xl font-extrabold leading-tight tracking-tight ${
                activeSub.style === 'white-pop'
                  ? 'subtitle-white-pop'
                  : activeSub.style === 'cyan-glow'
                  ? 'subtitle-cyan-glow'
                  : 'subtitle-tiktok-yellow'
              }`}
            >
              {renderSubtitleText(activeSub)}
            </div>
          )}
        </div>
      )}

      {/* Voice-over 3-2-1 Countdown Overlay */}
      {voiceRecording && voiceRecording.phase === 'countdown' && (
        <div className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/55">
          <div className="text-[11px] font-bold uppercase tracking-widest text-amber-300 mb-2">
            Préparez-vous à parler
          </div>
          <div className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-amber-400 bg-[#101319]/90 font-[var(--font-display)] text-6xl font-black text-white shadow-2xl">
            {voiceRecording.countdown}
          </div>
        </div>
      )}

      {/* Live Voice-over Recording Indicator */}
      {voiceRecording && voiceRecording.phase === 'recording' && (
        <div className="pointer-events-none absolute top-3.5 right-4 z-40 flex items-center gap-2 rounded-full border border-rose-400/70 bg-rose-600/90 px-3 py-1.5 text-xs font-bold text-white shadow-lg">
          <span className="h-2.5 w-2.5 rounded-full bg-white animate-pulse" />
          <span className="font-mono tabular-nums">
            VOIX OFF · {voiceRecording.elapsed.toFixed(1)}s
          </span>
        </div>
      )}

      {!renderMode && !modelingMode && (
        <div className="pointer-events-none absolute top-3.5 left-4 z-20 flex items-center gap-2 text-xs text-white/85 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
          <span className="font-medium">{project.title}</span>
          {selectedChar && (
            <>
              <span aria-hidden="true" className="text-white/45">·</span>
              <span className="text-amber-300 font-medium">{selectedChar.name}</span>
            </>
          )}
          {activeShot && (
            <>
              <span aria-hidden="true" className="text-white/45">·</span>
              <span className="text-violet-300 font-medium">{activeShot.label}</span>
            </>
          )}
          {dragMode && (
            <>
              <span aria-hidden="true" className="text-white/45">·</span>
              <span className="text-sky-300 font-medium">Mode déplacement actif</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
