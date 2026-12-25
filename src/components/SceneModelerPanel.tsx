import { useMemo, useState } from 'react';
import {
  Box,
  Car,
  Copy,
  Focus,
  Home,
  Lamp,
  Move,
  Orbit,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Trees,
} from 'lucide-react';
import { SCENE_OBJECT_CATALOG, SCENE_OPTIONS } from '../data/presets';
import type { SavedAssetRecord, SceneObject, SceneObjectType, ScenePresetId } from '../types/studio';

interface SceneModelerPanelProps {
  activePreset: ScenePresetId;
  sceneObjects: SceneObject[];
  savedAssets: SavedAssetRecord[];
  selectedObjectId: string | null;
  dragMode: boolean;
  onChangePreset: (preset: ScenePresetId) => void;
  onAddObject: (type: SceneObjectType) => void;
  onAddSavedAsset: (asset: SavedAssetRecord) => void;
  onSelectObject: (id: string | null) => void;
  onFocusObject: (id: string) => void;
  onDuplicateObject: (obj: SceneObject) => void;
  onDeleteObject: (id: string) => void;
  onSetDragMode: (enabled: boolean) => void;
}

type FilterCat = 'Tous' | 'Véhicules' | 'Bâtiments' | 'Nature' | 'Mobilier' | 'Scène';
const CATS: FilterCat[] = ['Tous', 'Véhicules', 'Bâtiments', 'Nature', 'Mobilier', 'Scène'];

const SCENE_ART: Record<ScenePresetId, string> = {
  avenue: 'linear-gradient(135deg, #172b45, #d99348 72%, #3b251d)',
  marche: 'linear-gradient(135deg, #164357, #46a88a 60%, #f3b34c)',
  lagune: 'linear-gradient(135deg, #183d58, #28a6b5 58%, #82d0bd)',
  classe: 'linear-gradient(135deg, #14472c, #2f7d57 52%, #e2d9c5)',
  boulangerie: 'linear-gradient(135deg, #7c2d12, #d97706 58%, #fef2f2)',
  mairie: 'linear-gradient(135deg, #1e3a8a, #cbd5e1 52%, #f5f0e1)',
  palais: 'linear-gradient(135deg, #7f1d1d, #f59e0b 50%, #f8fafc)',
  rue_marchande: 'linear-gradient(135deg, #0284c7, #22c55e 52%, #e2e8f0)',
  fete_nuit: 'linear-gradient(135deg, #0f172a, #6366f1 55%, #f59e0b)',
  snack: 'linear-gradient(135deg, #9a3412, #f59e0b 58%, #fef3c7)',
  salon: 'linear-gradient(135deg, #34405d, #957b68 60%, #d6b68b)',
  concert: 'linear-gradient(135deg, #261c51, #7754bd 58%, #ef6290)',
  foot: 'linear-gradient(135deg, #194136, #458856 58%, #91ba65)',
};

function catIcon(cat: FilterCat) {
  const iconClass = 'h-3.5 w-3.5';
  switch (cat) {
    case 'Véhicules':
      return <Car className={`${iconClass} text-amber-300`} />;
    case 'Bâtiments':
      return <Home className={`${iconClass} text-sky-300`} />;
    case 'Nature':
      return <Trees className={`${iconClass} text-emerald-300`} />;
    case 'Scène':
      return <Lamp className={`${iconClass} text-violet-300`} />;
    default:
      return <Box className={`${iconClass} text-white/65`} />;
  }
}

export function SceneModelerPanel({
  activePreset,
  sceneObjects,
  savedAssets,
  selectedObjectId,
  dragMode,
  onChangePreset,
  onAddObject,
  onAddSavedAsset,
  onSelectObject,
  onFocusObject,
  onDuplicateObject,
  onDeleteObject,
  onSetDragMode,
}: SceneModelerPanelProps) {
  const [category, setCategory] = useState<FilterCat>('Tous');
  const [query, setQuery] = useState('');
  const items = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return SCENE_OBJECT_CATALOG.filter((item) => {
      const matchesCategory = category === 'Tous' || item.category === category;
      const matchesQuery = !normalizedQuery || item.label.toLocaleLowerCase().includes(normalizedQuery);
      return matchesCategory && matchesQuery;
    });
  }, [category, query]);
  const filteredSavedAssets = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return savedAssets.filter((asset) => {
      const assetCat: FilterCat = asset.category === 'house' ? 'Bâtiments' : 'Mobilier';
      const matchesCategory = category === 'Tous' || category === assetCat;
      const matchesQuery = !normalizedQuery || asset.name.toLocaleLowerCase().includes(normalizedQuery);
      return matchesCategory && matchesQuery;
    });
  }, [savedAssets, category, query]);

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto studio-scroll p-3 text-xs">
      <header className="border-b border-white/8 pb-3">
        <div className="mb-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-sky-300/75">
          Espace de travail · 3D
        </div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-[var(--font-display)] text-base font-bold text-white">Modélisation de scène</h2>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 font-mono text-[9px] text-white/55">
            {sceneObjects.length} objets
          </span>
        </div>
        <p className="mt-1 text-[10px] leading-relaxed text-white/45">
          Composez le décor et ajustez chaque objet directement dans la vue 3D.
        </p>
      </header>

      <div className="rounded-lg border border-sky-400/20 bg-sky-500/[0.06] p-2.5">
        <div className="mb-1 text-[10px] font-semibold text-sky-100">Comment modéliser ?</div>
        <ol className="space-y-1 text-[9px] leading-relaxed text-white/60">
          <li><span className="font-mono text-sky-300">01</span> Cliquez un modèle pour l’ajouter.</li>
          <li><span className="font-mono text-sky-300">02</span> Glissez-le dans la vue 3D pour le placer.</li>
          <li><span className="font-mono text-sky-300">03</span> Réglez position, taille et couleur à droite.</li>
        </ol>
      </div>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/55">Décor de la scène</h3>
          <span className="text-[9px] text-white/35">{SCENE_OPTIONS.length} environnements</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {SCENE_OPTIONS.map((scene) => {
            const active = activePreset === scene.id;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => onChangePreset(scene.id)}
                aria-pressed={active}
                className={`group overflow-hidden rounded-lg border text-left transition-colors ${
                  active
                    ? 'border-sky-400/70 bg-sky-500/[0.09]'
                    : 'border-white/8 bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.05]'
                }`}
              >
                <div
                  className="h-9 border-b border-white/10"
                  style={{ backgroundImage: SCENE_ART[scene.id] }}
                />
                <div className="p-1.5">
                  <div className={`truncate text-[10px] font-semibold ${active ? 'text-sky-100' : 'text-white/85'}`}>
                    {scene.label}
                  </div>
                  <div className="mt-0.5 truncate text-[9px] text-white/40">{scene.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-2 border-t border-white/8 pt-3">
        <div className="flex items-center justify-between">
          <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/55">Bibliothèque d’objets</h3>
          <span className="font-mono text-[9px] text-white/35">{items.length} modèles</span>
        </div>
        <label className="flex items-center gap-2 rounded-md border border-white/10 bg-black/25 px-2.5 focus-within:border-sky-400/50">
          <Search className="h-3.5 w-3.5 shrink-0 text-white/40" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Rechercher un modèle…"
            aria-label="Rechercher un modèle 3D"
            className="w-full bg-transparent py-2 text-[10px] text-white outline-none placeholder:text-white/35"
          />
        </label>
        <div className="flex flex-wrap gap-1">
          {CATS.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              aria-pressed={category === cat}
              className={`rounded-full border px-2 py-1 text-[9px] transition-colors ${
                category === cat
                  ? 'border-sky-400/50 bg-sky-500/15 text-sky-100'
                  : 'border-white/8 bg-white/[0.025] text-white/50 hover:text-white/80'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="grid max-h-52 grid-cols-2 gap-1.5 overflow-y-auto studio-scroll pr-0.5">
          {items.map((item) => (
            <button
              key={item.type}
              type="button"
              onClick={() => onAddObject(item.type)}
              title={`Ajouter ${item.label}`}
              className="group flex min-h-[58px] min-w-0 flex-col justify-between rounded-lg border border-white/8 bg-[#0d1016] p-2 text-left transition-colors hover:border-sky-400/40 hover:bg-sky-500/[0.07]"
            >
              <div className="flex w-full items-center justify-between">
                {catIcon(item.category)}
                <span
                  className="h-3.5 w-3.5 rounded border border-white/20 shadow-inner"
                  style={{ backgroundColor: item.defaultColor }}
                />
              </div>
              <span className="mt-2 flex w-full items-center justify-between gap-1 truncate text-[10px] font-medium text-white/80">
                <span className="truncate">{item.label}</span>
                <Plus className="h-3 w-3 shrink-0 text-sky-300 opacity-60 transition-opacity group-hover:opacity-100" />
              </span>
            </button>
          ))}
          {items.length === 0 && (
            <p className="col-span-2 py-4 text-center text-[10px] text-white/40">
              Aucun modèle ne correspond à cette recherche.
            </p>
          )}
        </div>
      </section>

      <section className="space-y-2 border-t border-white/8 pt-3">
        <div className="flex items-center justify-between">
          <h3 className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-300/90">
            <Sparkles className="h-3 w-3" /> Mes créations
          </h3>
          <span className="font-mono text-[9px] text-amber-200/70">{filteredSavedAssets.length} éléments</span>
        </div>
        {savedAssets.length === 0 ? (
          <p className="rounded-lg border border-dashed border-white/12 bg-white/[0.02] px-2.5 py-2.5 text-[10px] leading-relaxed text-white/45">
            Créez des maisons et objets dans l’onglet « Création » de l’Accueil pour les intégrer ici.
          </p>
        ) : filteredSavedAssets.length === 0 ? (
          <p className="text-[10px] text-white/40">Aucune création ne correspond au filtre.</p>
        ) : (
          <div className="grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto studio-scroll pr-0.5">
            {filteredSavedAssets.map((asset) => (
              <button
                key={asset.id}
                type="button"
                onClick={() => onAddSavedAsset(asset)}
                title={`Intégrer ${asset.name} dans la scène`}
                className="group flex min-h-[56px] min-w-0 flex-col justify-between rounded-lg border border-amber-500/30 bg-amber-500/[0.06] p-2 text-left transition-colors hover:border-amber-400 hover:bg-amber-500/[0.14] cursor-pointer"
              >
                {asset.thumbnailDataUrl ? (
                  <img
                    src={asset.thumbnailDataUrl}
                    alt={asset.name}
                    className="h-12 w-full rounded object-cover"
                  />
                ) : (
                  <div className="flex w-full items-center justify-between">
                    {asset.category === 'house' ? (
                      <Home className="h-3.5 w-3.5 text-amber-300" />
                    ) : (
                      <Box className="h-3.5 w-3.5 text-amber-300" />
                    )}
                    <span
                      className="h-3.5 w-3.5 rounded border border-white/20"
                      style={{ backgroundColor: asset.primaryColor }}
                    />
                  </div>
                )}
                <span className="mt-1.5 flex w-full items-center justify-between gap-1 truncate text-[10px] font-semibold text-amber-100">
                  <span className="truncate">{asset.name}</span>
                  <Plus className="h-3 w-3 shrink-0 text-amber-300" />
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2 border-t border-white/8 pt-3">
        <div className="flex items-center justify-between">
          <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/55">Hiérarchie de scène</h3>
          <span className="font-mono text-[9px] text-white/35">{sceneObjects.length} objets</span>
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/8 bg-black/20 p-1">
          <button
            type="button"
            onClick={() => onSetDragMode(true)}
            aria-pressed={dragMode}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[9px] font-semibold transition-colors ${
              dragMode ? 'bg-sky-400 text-[#07121b]' : 'text-white/55 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Move className="h-3 w-3" />
            Sélection / déplacement
          </button>
          <button
            type="button"
            onClick={() => onSetDragMode(false)}
            aria-pressed={!dragMode}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[9px] font-semibold transition-colors ${
              !dragMode ? 'bg-sky-400 text-[#07121b]' : 'text-white/55 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Orbit className="h-3 w-3" />
            Navigation caméra
          </button>
        </div>
        <p className="text-[9px] leading-relaxed text-white/40">
          En mode déplacement, glissez l’objet. La vue Dessus aide à le placer au sol. En mode caméra, glissez le fond pour tourner la vue.
        </p>

        {sceneObjects.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/10 bg-white/[0.02] px-3 py-4 text-center">
            <Box className="mx-auto mb-1.5 h-4 w-4 text-white/30" />
            <p className="text-[10px] text-white/45">La scène est vide.</p>
            <p className="mt-0.5 text-[9px] text-white/30">Ajoutez un modèle depuis la bibliothèque.</p>
          </div>
        ) : (
          <div className="space-y-1">
            {sceneObjects.map((object, index) => {
              const selected = selectedObjectId === object.id;
              return (
                <div
                  key={object.id}
                  className={`flex items-center gap-1.5 rounded-md border p-1 ${
                    selected
                      ? 'border-sky-400/50 bg-sky-500/[0.09]'
                      : 'border-white/8 bg-black/20 hover:bg-white/[0.04]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectObject(object.id)}
                    aria-pressed={selected}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-1 text-left"
                  >
                    <span className="font-mono text-[9px] text-white/30">{String(index + 1).padStart(2, '0')}</span>
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm border border-white/20"
                      style={{ backgroundColor: object.color }}
                    />
                    <span className={`truncate text-[10px] font-medium ${selected ? 'text-sky-100' : 'text-white/75'}`}>
                      {object.name}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectObject(object.id);
                      onFocusObject(object.id);
                    }}
                    aria-label={`Cadrer ${object.name} dans la vue`}
                    title="Cadrer dans la vue"
                    className="rounded p-1 text-white/40 hover:bg-sky-500/15 hover:text-sky-200"
                  >
                    <Focus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateObject(object)}
                    aria-label={`Dupliquer ${object.name}`}
                    title="Dupliquer"
                    className="rounded p-1 text-white/40 hover:bg-white/10 hover:text-white"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteObject(object.id)}
                    aria-label={`Supprimer ${object.name}`}
                    title="Supprimer"
                    className="rounded p-1 text-white/40 hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
