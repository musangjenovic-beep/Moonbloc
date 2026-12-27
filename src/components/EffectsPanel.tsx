import {
  MessageSquare,
  MessageSquareOff,
  Play,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  Subtitles,
  Volume2,
} from 'lucide-react';
import { useState } from 'react';
import { FILTER_OPTIONS, SFX_CATALOG, VFX_CATALOG } from '../data/presets';
import { resolveEffectiveVisualSettings } from '../lib/projectHelpers';
import type {
  SceneItem,
  SceneVideoOverrides,
  SfxId,
  StudioProject,
  VfxType,
  VideoFilterPreset,
} from '../types/studio';

interface EffectsPanelProps {
  project: StudioProject;
  activeScene?: SceneItem;
  onUpdate: (patch: Partial<StudioProject>) => void;
  onUpdateSceneVideoOverrides?: (sceneId: string, overrides: SceneVideoOverrides | undefined) => void;
  onPreviewSfx?: (sfxId: SfxId) => void;
  onAddSfxClip?: (sfxId: SfxId) => void;
  onAddVfxClip?: (type: VfxType) => void;
}

export function EffectsPanel({
  project,
  activeScene,
  onUpdate,
  onUpdateSceneVideoOverrides,
  onPreviewSfx,
  onAddSfxClip,
  onAddVfxClip,
}: EffectsPanelProps) {
  const [targetScope, setTargetScope] = useState<'global' | 'scene'>('scene');
  const editingScene = targetScope === 'scene' && Boolean(activeScene && onUpdateSceneVideoOverrides);
  const eff = resolveEffectiveVisualSettings(project, editingScene ? activeScene : undefined);
  const bubblesOn = eff.bubblesEnabled;
  const subsOn = eff.subtitlesEnabled;
  const activeFilter: VideoFilterPreset = eff.filterPreset;

  const applyVisualPatch = (patch: SceneVideoOverrides) => {
    if (editingScene && activeScene && onUpdateSceneVideoOverrides) {
      onUpdateSceneVideoOverrides(activeScene.id, {
        ...(activeScene.videoOverrides ?? {}),
        ...patch,
      });
    } else {
      onUpdate(patch);
    }
  };

  const resetFilters = () => {
    if (editingScene && activeScene && onUpdateSceneVideoOverrides) {
      onUpdateSceneVideoOverrides(activeScene.id, undefined);
    } else {
      onUpdate({
        filterPreset: 'none',
        brightness: 1,
        contrast: 1,
        saturation: 1,
        vignette: 0,
      });
    }
  };

  return (
    <div className="flex h-full flex-col gap-3.5 overflow-y-auto studio-scroll p-3 text-xs">
      <div>
        <div className="font-semibold text-white">Filtres, Bulles & Sous-titres</div>
        <div className="text-[11px] text-white/50">
          Personnalisez l’image globalement ou scène par scène comme dans un montage vidéo.
        </div>
      </div>

      {/* Scope Switcher: Scene vs Global */}
      {activeScene && onUpdateSceneVideoOverrides && (
        <div className="rounded-lg border border-white/10 bg-black/25 p-1 grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => setTargetScope('scene')}
            className={`rounded-md px-2 py-1.5 text-[10.5px] font-semibold truncate cursor-pointer ${
              editingScene
                ? 'bg-amber-500 text-[#111318]'
                : 'text-white/65 hover:text-white hover:bg-white/5'
            }`}
          >
            {activeScene.name}
          </button>
          <button
            type="button"
            onClick={() => setTargetScope('global')}
            className={`rounded-md px-2 py-1.5 text-[10.5px] font-semibold cursor-pointer ${
              !editingScene
                ? 'bg-sky-500 text-[#08121c]'
                : 'text-white/65 hover:text-white hover:bg-white/5'
            }`}
          >
            Tout le projet
          </button>
        </div>
      )}

      {/* Master toggles: Bubbles & Subtitles */}
      <div className="space-y-2 rounded-lg border border-white/10 bg-white/[0.025] p-2.5">
        <div className="text-[11px] font-medium text-white/75">
          Affichage à l’écran {editingScene ? '(cette scène)' : '(global)'}
        </div>

        <button
          type="button"
          onClick={() => applyVisualPatch({ bubblesEnabled: !bubblesOn })}
          className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
            bubblesOn
              ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-100'
              : 'border-white/10 bg-black/25 text-white/55 hover:text-white'
          }`}
        >
          <span className="inline-flex items-center gap-2 font-medium">
            {bubblesOn ? (
              <MessageSquare className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <MessageSquareOff className="h-3.5 w-3.5 text-white/40" />
            )}
            <span>Bulles de messages</span>
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wide">
            {bubblesOn ? 'Activé' : 'Désactivé'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => applyVisualPatch({ subtitlesEnabled: !subsOn })}
          className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
            subsOn
              ? 'border-amber-500/60 bg-amber-500/15 text-amber-100'
              : 'border-white/10 bg-black/25 text-white/55 hover:text-white'
          }`}
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <Subtitles className={`h-3.5 w-3.5 ${subsOn ? 'text-amber-400' : 'text-white/40'}`} />
            <span>Sous-titres</span>
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wide">
            {subsOn ? 'Activé' : 'Désactivé'}
          </span>
        </button>

        {subsOn && (
          <div className="space-y-2 pt-2 border-t border-white/8">
            <div>
              <div className="mb-1 flex justify-between text-[10px] text-white/55">
                <span>Taille des sous-titres</span>
                <span className="font-mono tabular-nums">
                  {Math.round((project.subtitleScale ?? 1) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.7}
                max={1.4}
                step={0.05}
                value={project.subtitleScale ?? 1}
                onChange={(e) => onUpdate({ subtitleScale: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between text-[10px] text-white/55">
                <span>Position verticale</span>
                <span className="font-mono tabular-nums">
                  {project.subtitlePositionY ?? 72}%
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={88}
                step={1}
                value={project.subtitlePositionY ?? 72}
                onChange={(e) => onUpdate({ subtitlePositionY: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>
          </div>
        )}
      </div>

      {/* Color Filters */}
      <div className="space-y-2.5 rounded-lg border border-white/10 bg-white/[0.025] p-2.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-white/75">
            <Sliders className="h-3.5 w-3.5 text-sky-400" />
            <span>Filtres vidéo</span>
          </span>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 text-[10px] text-white/50 hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" /> {editingScene ? 'Hériter global' : 'Réinitialiser'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {FILTER_OPTIONS.map((f) => {
            const active = activeFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => applyVisualPatch({ filterPreset: f.id })}
                className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-[11px] cursor-pointer ${
                  active
                    ? 'border-amber-500 bg-amber-500/15 text-amber-100 font-semibold'
                    : 'border-white/10 bg-black/20 text-white/75 hover:bg-white/[0.06]'
                }`}
              >
                <span
                  className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
                  style={{ background: f.preview }}
                />
                <span className="truncate">{f.label}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-2 pt-2 border-t border-white/8">
          <div>
            <div className="mb-1 flex justify-between text-[10px] text-white/55">
              <span>Luminosité</span>
              <span className="font-mono tabular-nums">
                {Math.round(eff.brightness * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.7}
              max={1.4}
              step={0.02}
              value={eff.brightness}
              onChange={(e) => applyVisualPatch({ brightness: Number(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>
          <div>
            <div className="mb-1 flex justify-between text-[10px] text-white/55">
              <span>Contraste</span>
              <span className="font-mono tabular-nums">
                {Math.round(eff.contrast * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.7}
              max={1.5}
              step={0.02}
              value={eff.contrast}
              onChange={(e) => applyVisualPatch({ contrast: Number(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>
          <div>
            <div className="mb-1 flex justify-between text-[10px] text-white/55">
              <span>Saturation</span>
              <span className="font-mono tabular-nums">
                {Math.round(eff.saturation * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1.8}
              step={0.05}
              value={eff.saturation}
              onChange={(e) => applyVisualPatch({ saturation: Number(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>
          <div>
            <div className="mb-1 flex justify-between text-[10px] text-white/55">
              <span>Vignettage cinéma</span>
              <span className="font-mono tabular-nums">
                {Math.round(eff.vignette * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={0.75}
              step={0.05}
              value={eff.vignette}
              onChange={(e) => applyVisualPatch({ vignette: Number(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>
        </div>
      </div>

      {/* 3D VFX Library */}
      {onAddVfxClip && (
        <div className="space-y-2 rounded-lg border border-white/10 bg-white/[0.025] p-2.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-white/75">
            <Sparkles className="h-3.5 w-3.5 text-fuchsia-400" />
            <span>Effets visuels 3D (VFX)</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {VFX_CATALOG.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => onAddVfxClip(v.id)}
                className="flex items-center justify-between gap-1.5 rounded-lg border border-white/10 bg-black/25 hover:border-fuchsia-400/60 hover:bg-fuchsia-500/10 px-2 py-2 text-left text-[10.5px] text-white/90 cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: v.color }}
                  />
                  <span className="truncate">{v.label}</span>
                </span>
                <Plus className="h-3 w-3 shrink-0 text-fuchsia-300" />
              </button>
            ))}
          </div>
          <div className="text-[10px] text-white/45">
            Ajouté au curseur sur la piste Effets 3D (ancré au personnage sélectionné).
          </div>
        </div>
      )}

      {/* Procedural SFX Soundboard */}
      {onAddSfxClip && (
        <div className="space-y-2 rounded-lg border border-white/10 bg-white/[0.025] p-2.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-white/75">
            <Volume2 className="h-3.5 w-3.5 text-amber-400" />
            <span>Banque de bruitages (SFX)</span>
          </div>
          <div className="space-y-1 max-h-52 overflow-y-auto studio-scroll pr-0.5">
            {SFX_CATALOG.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-1.5 rounded-lg border border-white/10 bg-black/25 px-2 py-1.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="truncate text-[10.5px] text-white/90">{s.label}</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {onPreviewSfx && (
                    <button
                      type="button"
                      onClick={() => onPreviewSfx(s.id)}
                      title="Écouter"
                      className="rounded p-1 text-white/60 hover:bg-white/10 hover:text-amber-300 cursor-pointer"
                    >
                      <Play className="h-3 w-3 fill-current" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onAddSfxClip(s.id)}
                    title="Ajouter sur la timeline"
                    className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Poser</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Subtitle & audio ducking */}
      <div className="rounded-lg border border-white/10 bg-white/[0.025] p-2.5 space-y-2">
        <div className="text-[11px] font-medium text-white/75">Voix, lèvres & mixage</div>
        <label className="flex items-center justify-between text-[11px] text-white/80 cursor-pointer">
          <span>Bouche multi-visèmes sur dialogues</span>
          <input
            type="checkbox"
            checked={project.lipSyncEnabled}
            onChange={(e) => onUpdate({ lipSyncEnabled: e.target.checked })}
            className="accent-amber-500"
          />
        </label>
        <label className="flex items-center justify-between text-[11px] text-white/80 cursor-pointer">
          <span>Baisser la musique sous les voix</span>
          <input
            type="checkbox"
            checked={project.musicDuckingEnabled !== false}
            onChange={(e) => onUpdate({ musicDuckingEnabled: e.target.checked })}
            className="accent-amber-500"
          />
        </label>
        <label className="flex items-center justify-between text-[11px] text-white/80 cursor-pointer">
          <span>Voix de lecture (TTS FR)</span>
          <input
            type="checkbox"
            checked={project.speechEnabled}
            onChange={(e) => onUpdate({ speechEnabled: e.target.checked })}
            className="accent-amber-500"
          />
        </label>
      </div>
    </div>
  );
}
