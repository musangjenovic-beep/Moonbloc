import { useRef, useState } from 'react';
import {
  Box,
  Clapperboard,
  Copy,
  FolderOpen,
  Home,
  LayoutGrid,
  LogOut,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { STORY_TEMPLATES } from '../data/presets';
import { CreationStudio } from './CreationStudio';
import { PWAInstallButton } from './PWAControls';
import { VantaSkyBackground } from './VantaSkyBackground';
import type {
  AspectFormat,
  HomeTab,
  SavedAssetRecord,
  SavedCharacterRecord,
  StudioProject,
} from '../types/studio';

interface HomeHubProps {
  projects: StudioProject[];
  savedCharacters: SavedCharacterRecord[];
  savedAssets: SavedAssetRecord[];
  userEmail: string;
  authEnabled?: boolean;
  syncStatus: 'syncing' | 'synced' | 'offline' | 'error';
  syncError: string;
  onOpenProject: (project: StudioProject) => void;
  onSignOut: () => void;
  onCreateProject: (title: string, format: AspectFormat, templateId: string) => void;
  onDuplicateProject: (project: StudioProject) => void;
  onDeleteProject: (id: string) => void;
  onSaveCharacter: (record: SavedCharacterRecord) => void;
  onDeleteSavedCharacter: (id: string) => void;
  onSaveAsset: (record: SavedAssetRecord) => void;
  onDeleteSavedAsset: (id: string) => void;
  onImportJson: (file: File) => void;
}

function formatRelative(ts: number): string {
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 2) return 'À l’instant';
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const h = Math.round(diffMin / 60);
  if (h < 24) return `Il y a ${h} h`;
  const d = Math.round(h / 24);
  return `Il y a ${d} j`;
}

export function HomeHub({
  projects,
  savedCharacters,
  savedAssets,
  userEmail,
  authEnabled = true,
  syncStatus,
  syncError,
  onOpenProject,
  onSignOut,
  onCreateProject,
  onDuplicateProject,
  onDeleteProject,
  onSaveCharacter,
  onDeleteSavedCharacter,
  onSaveAsset,
  onDeleteSavedAsset,
  onImportJson,
}: HomeHubProps) {
  const [tab, setTab] = useState<HomeTab>('projects');
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('Mon histoire 3D');
  const [newFormat, setNewFormat] = useState<AspectFormat>('9:16');
  const [newTemplate, setNewTemplate] = useState<string>('vide');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleConfirmCreate = () => {
    onCreateProject(newTitle, newFormat, newTemplate);
    setCreateOpen(false);
  };

  return (
    <div
      className="relative flex h-screen w-screen overflow-hidden text-[#F1F3F6]"
      style={
        tab === 'creation'
          ? { background: 'linear-gradient(155deg, #0d111a 0%, #151d2d 55%, #0e131d 100%)' }
          : undefined
      }
    >
      {tab !== 'creation' && <VantaSkyBackground />}

      {/* Docked Left Studio Sidebar (slim rail in Creation mode for full-width 3D workbench) */}
      <aside
        className={`relative z-10 flex shrink-0 flex-col border-r border-white/15 transition-all ${
          tab === 'creation'
            ? 'w-14 sm:w-16 items-center bg-[#0b101b] p-2'
            : 'w-60 bg-[#0b1322]/65 p-4 backdrop-blur-md'
        }`}
      >
        <div className={`mb-5 flex items-center gap-2.5 ${tab === 'creation' ? 'justify-center px-0' : 'px-2'}`}>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-[#111318]">
            <Clapperboard className="h-4.5 w-4.5" />
          </div>
          {tab !== 'creation' && (
            <div className="font-[var(--font-display)] text-xl font-extrabold tracking-tight text-white">
              neobloc
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          title="Nouveau projet"
          className={`mb-4 flex items-center justify-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 font-bold text-[#111318] transition-colors cursor-pointer ${
            tab === 'creation' ? 'h-9 w-9 p-0' : 'w-full px-3 py-2.5 text-sm'
          }`}
        >
          <Plus className="h-4 w-4 shrink-0" />
          {tab !== 'creation' && <span>Nouveau projet</span>}
        </button>

        <nav className="flex w-full flex-col gap-1">
          {[
            { id: 'projects' as const, label: 'Mes projets', icon: FolderOpen, count: projects.length },
            { id: 'templates' as const, label: 'Modèles 3D', icon: LayoutGrid, count: STORY_TEMPLATES.length },
            { id: 'creation' as const, label: 'Création', icon: Sparkles, count: savedCharacters.length + savedAssets.length },
            { id: 'characters' as const, label: 'Bibliothèque', icon: Users, count: savedCharacters.length + savedAssets.length },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                title={item.label}
                className={`flex items-center rounded-lg transition-colors cursor-pointer ${
                  tab === 'creation'
                    ? 'h-9 w-full justify-center px-0'
                    : 'justify-between px-3 py-2.5 text-sm font-medium'
                } ${active ? 'bg-white/15 text-white' : 'text-white/75 hover:bg-white/[0.08] hover:text-white'}`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-amber-400' : ''}`} />
                  {tab !== 'creation' && <span>{item.label}</span>}
                </span>
                {tab !== 'creation' && (
                  <span className="font-mono tabular-nums text-xs text-white/55">{item.count}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className={`mt-auto border-t border-white/15 pt-3 space-y-2 ${tab === 'creation' ? 'flex w-full flex-col items-center' : ''}`}>
          {tab !== 'creation' && authEnabled && (
            <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-2">
              <div className="truncate text-[11px] font-medium text-white/80">{userEmail}</div>
              <div
                className={`mt-1 text-[10px] ${
                  syncStatus === 'error'
                    ? 'text-red-300'
                    : syncStatus === 'offline'
                    ? 'text-amber-200'
                    : syncStatus === 'syncing'
                    ? 'text-sky-200'
                    : 'text-emerald-300'
                }`}
                title={syncError || undefined}
              >
                {syncStatus === 'error'
                  ? 'Erreur de synchronisation'
                  : syncStatus === 'offline'
                  ? 'Hors ligne · sauvegardé localement'
                  : syncStatus === 'syncing'
                  ? 'Synchronisation…'
                  : 'Projets synchronisés'}
              </div>
              {syncError && syncStatus === 'error' && (
                <p className="mt-1 line-clamp-2 text-[9px] text-red-200/70">{syncError}</p>
              )}
            </div>
          )}
          {tab !== 'creation' && <PWAInstallButton />}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            title="Importer un projet JSON"
            className={`flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.08] hover:bg-white/[0.14] text-white/90 cursor-pointer ${
              tab === 'creation' ? 'h-9 w-9 p-0' : 'w-full px-3 py-2 text-xs font-medium'
            }`}
          >
            <Upload className="h-3.5 w-3.5 shrink-0" />
            {tab !== 'creation' && <span>Importer un projet JSON</span>}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportJson(f);
              e.target.value = '';
            }}
          />
          {tab !== 'creation' && (
            <p className="px-1 text-[11px] text-white/50 leading-relaxed">
              Les projets restent disponibles hors ligne. Les fichiers audio et la bibliothèque sont conservés sur cet appareil.
            </p>
          )}
          {authEnabled && (
            <button
              type="button"
              onClick={onSignOut}
              title="Se déconnecter"
              className={`flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.08] hover:bg-white/[0.14] text-white/80 cursor-pointer ${
                tab === 'creation' ? 'h-9 w-9 p-0' : 'w-full px-3 py-2 text-xs font-medium'
              }`}
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              {tab !== 'creation' && <span>Se déconnecter</span>}
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <main
        className={`relative z-10 flex-1 overflow-y-auto studio-scroll ${
          tab === 'creation' ? 'px-3 py-3' : 'px-8 py-8'
        }`}
      >
        <div className={tab === 'creation' ? 'w-full' : 'mx-auto max-w-5xl'}>
          {/* Header Row */}
          {tab === 'creation' ? (
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/12 pb-2">
              <div className="flex items-baseline gap-3">
                <h1 className="font-[var(--font-display)] text-lg font-extrabold tracking-tight text-white">
                  Atelier 3D
                </h1>
                <span className="hidden sm:inline text-xs text-white/55">
                  Modélisez, groupez et assemblez vos pièces, roues et personnages
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTab('characters')}
                className="rounded-md border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] px-3 py-1 text-xs font-semibold text-white cursor-pointer"
              >
                Voir la bibliothèque
              </button>
            </div>
          ) : (
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-white/15 pb-5">
              <div>
                <h1 className="font-[var(--font-display)] text-3xl font-extrabold tracking-tight text-white drop-shadow-sm">
                  {tab === 'projects' && 'Vos projets de studio'}
                  {tab === 'templates' && 'Modèles de scènes 3D'}
                  {tab === 'characters' && 'Bibliothèque de créations'}
                </h1>
                <p className="mt-1 text-sm text-white/80 drop-shadow-sm">
                  {tab === 'projects' && 'Reprenez un montage multi-scènes ou lancez une nouvelle vidéo interactive.'}
                  {tab === 'templates' && 'Des histoires déjà chorégraphiées avec transitions, caméras et sous-titres.'}
                  {tab === 'characters' && 'Tous vos personnages, maisons et objets sauvegardés en local.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => (tab === 'characters' ? setTab('creation') : setCreateOpen(true))}
                className="rounded-lg border border-white/20 bg-[#0b1322]/60 backdrop-blur-md hover:bg-[#0b1322]/80 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                {tab === 'characters' ? 'Créer un élément 3D' : 'Créer à partir d’un modèle'}
              </button>
            </div>
          )}

          {/* PROJECTS GRID */}
          {tab === 'projects' && (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {/* New Project Card */}
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="flex min-h-[210px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/35 bg-[#0b1322]/45 backdrop-blur-md hover:border-amber-400 hover:bg-[#0b1322]/65 transition-colors cursor-pointer"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white/12 text-amber-400">
                  <Plus className="h-5 w-5" />
                </div>
                <span className="text-sm font-semibold text-white">Nouveau projet</span>
                <span className="text-xs text-white/65">Format 9:16 ou 16:9</span>
              </button>

              {projects.map((p) => (
                <div
                  key={p.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0d1424]/75 backdrop-blur-md hover:border-amber-400/70 transition-colors shadow-lg"
                >
                  {/* Visual Scene Preview Header */}
                  <button
                    type="button"
                    onClick={() => onOpenProject(p)}
                    className="relative flex h-32 w-full flex-col justify-between p-4 text-left cursor-pointer"
                    style={{
                      background:
                        p.lighting === 'golden'
                          ? 'linear-gradient(155deg, #2d558e 0%, #c88743 68%, #3c2618 100%)'
                          : p.lighting === 'sunset'
                          ? 'linear-gradient(155deg, #281f4e 0%, #b94f63 62%, #f59b5c 100%)'
                          : p.lighting === 'night'
                          ? 'linear-gradient(155deg, #070d1f 0%, #17274d 72%, #2b3863 100%)'
                          : 'linear-gradient(155deg, #1d5ed1 0%, #6cb2f7 68%, #2e3440 100%)',
                    }}
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-white/90">
                      <span>{p.format}</span>
                      <span>{p.duration}s</span>
                    </div>
                    <div className="flex items-end gap-1.5">
                      {p.characters.slice(0, 5).map((ch) => (
                        <div key={ch.id} className="flex flex-col items-center">
                          <div className="h-3.5 w-3.5 rounded-[3px]" style={{ backgroundColor: ch.skinColor }} />
                          <div className="h-5 w-4 rounded-[3px]" style={{ backgroundColor: ch.shirtColor }} />
                        </div>
                      ))}
                    </div>
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <button
                        type="button"
                        onClick={() => onOpenProject(p)}
                        className="text-left font-[var(--font-display)] text-base font-bold text-white hover:text-amber-300 cursor-pointer truncate block w-full"
                      >
                        {p.title}
                      </button>
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-white/55">
                        <span>{(p.scenes?.length || 1) > 1 ? `${p.scenes?.length} scènes` : '1 scène'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{p.characters.length > 1 ? `${p.characters.length} acteurs` : `${p.characters.length} acteur`}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelative(p.updatedAt)}</span>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenProject(p)}
                        className="flex-1 rounded-lg bg-white/10 hover:bg-amber-500 hover:text-[#111318] px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
                      >
                        Ouvrir
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicateProject(p)}
                        title="Dupliquer"
                        aria-label="Dupliquer le projet"
                        className="rounded-lg border border-white/10 p-1.5 text-white/60 hover:text-white hover:bg-white/10 cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      {projects.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteProject(p.id)}
                          title="Supprimer"
                          aria-label="Supprimer le projet"
                          className="rounded-lg border border-white/10 p-1.5 text-white/60 hover:text-rose-400 hover:border-rose-400/40 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TEMPLATES GRID */}
          {tab === 'templates' && (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {STORY_TEMPLATES.map((tpl) => (
                <div key={tpl.id} className="flex flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0d1424]/75 backdrop-blur-md shadow-lg">
                  <div
                    className="flex h-36 flex-col justify-between p-4"
                    style={{
                      background:
                        tpl.id === 'vide'
                          ? 'linear-gradient(150deg, #0f2547 0%, #2a5f96 58%, #5ca6ca 100%)'
                          : tpl.id === 'battle'
                          ? 'linear-gradient(150deg, #3b5998 0%, #e0913d 65%, #3a2315 100%)'
                          : tpl.id === 'pluie'
                          ? 'linear-gradient(150deg, #1b1e4b 0%, #b8566e 60%, #1c2438 100%)'
                          : 'linear-gradient(150deg, #1d60d8 0%, #73b6fa 65%, #2f3542 100%)',
                    }}
                  >
                    <span className="text-xs font-medium text-white/90">{tpl.category}</span>
                    <div className="font-[var(--font-display)] text-xl font-extrabold text-white drop-shadow">
                      {tpl.label}
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <p className="text-xs text-white/70 leading-relaxed">{tpl.desc}</p>
                    <button
                      type="button"
                      onClick={() => onCreateProject(tpl.label, '9:16', tpl.id)}
                      className="mt-4 w-full rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-2 text-xs font-bold text-[#111318] cursor-pointer"
                    >
                      Utiliser ce modèle
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* CREATION STUDIO TAB */}
          {tab === 'creation' && (
            <CreationStudio
              savedCharacters={savedCharacters}
              savedAssets={savedAssets}
              onSaveCharacter={onSaveCharacter}
              onDeleteCharacter={onDeleteSavedCharacter}
              onSaveAsset={onSaveAsset}
              onDeleteAsset={onDeleteSavedAsset}
            />
          )}

          {/* SAVED LIBRARY (CHARACTERS + HOUSES + OBJECTS) */}
          {tab === 'characters' && (
            savedCharacters.length === 0 && savedAssets.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/25 bg-[#0b1322]/55 backdrop-blur-md p-12 text-center">
                <Sparkles className="mx-auto mb-3 h-8 w-8 text-amber-400/70" />
                <div className="text-sm font-semibold text-white/90">Aucune création sauvegardée</div>
                <p className="mt-1 text-xs text-white/60">
                  Utilisez l’onglet « Création » pour fabriquer des personnages, maisons et objets réutilisables dans l’éditeur.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('creation')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-bold text-[#111318] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Ouvrir la Création
                </button>
              </div>
            ) : (
              <div className="space-y-8">
                {savedCharacters.length > 0 && (
                  <section>
                    <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/65">
                      Personnages ({savedCharacters.length})
                    </h2>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      {savedCharacters.map((rec) => (
                        <div key={rec.id} className="flex flex-col rounded-xl border border-white/15 bg-[#0d1424]/75 backdrop-blur-md p-4 shadow-lg">
                          <div className="mb-3 flex h-24 items-center justify-center rounded-lg bg-[#090d16]/75">
                            <div className="flex flex-col items-center">
                              <div className="h-7 w-7 rounded-[4px]" style={{ backgroundColor: rec.config.skinColor }} />
                              <div className="h-9 w-9 rounded-[4px]" style={{ backgroundColor: rec.config.shirtColor }} />
                              <div className="flex gap-1 mt-0.5">
                                <div className="h-5 w-3.5 rounded-[2px]" style={{ backgroundColor: rec.config.pantsColor }} />
                                <div className="h-5 w-3.5 rounded-[2px]" style={{ backgroundColor: rec.config.pantsColor }} />
                              </div>
                            </div>
                          </div>
                          <div className="font-semibold text-sm text-white truncate">{rec.name}</div>
                          <div className="text-[11px] text-white/55 mb-3">
                            {rec.config.hairStyle} · {rec.config.shirtPattern}
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteSavedCharacter(rec.id)}
                            className="mt-auto inline-flex items-center justify-center gap-1 rounded-lg border border-white/15 py-1.5 text-xs text-white/75 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" /> Supprimer
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {savedAssets.length > 0 && (
                  <section>
                    <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/65">
                      Maisons &amp; objets 3D ({savedAssets.length})
                    </h2>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      {savedAssets.map((rec) => (
                        <div key={rec.id} className="flex flex-col rounded-xl border border-white/15 bg-[#0d1424]/75 backdrop-blur-md p-4 shadow-lg">
                          <div className="mb-3 flex h-24 items-center justify-center overflow-hidden rounded-lg bg-[#090d16]/75">
                            {rec.thumbnailDataUrl ? (
                              <img src={rec.thumbnailDataUrl} alt={rec.name} className="h-full w-full object-cover" />
                            ) : rec.category === 'house' ? (
                              <Home className="h-9 w-9" style={{ color: rec.primaryColor }} />
                            ) : (
                              <Box className="h-9 w-9" style={{ color: rec.primaryColor }} />
                            )}
                          </div>
                          <div className="font-semibold text-sm text-white truncate">{rec.name}</div>
                          <div className="text-[11px] text-white/55 mb-3">
                            {rec.category === 'house' ? 'Maison / Bâtiment' : 'Objet 3D'} · {rec.parts.length} pièces
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteSavedAsset(rec.id)}
                            className="mt-auto inline-flex items-center justify-center gap-1 rounded-lg border border-white/15 py-1.5 text-xs text-white/75 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" /> Supprimer
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )
          )}
        </div>
      </main>

      {/* New Project Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl border border-white/15 bg-[#151923] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-[var(--font-display)] text-lg font-bold text-white">Créer un projet</h2>
              <button type="button" onClick={() => setCreateOpen(false)} aria-label="Fermer" className="p-1 text-white/50 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 text-xs">
              <div>
                <label className="mb-1.5 block font-medium text-white/70">Nom du projet</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full rounded-lg border border-white/12 bg-black/35 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <div className="mb-1.5 font-medium text-white/70">Format vidéo</div>
                <div className="grid grid-cols-2 gap-2">
                  {(['9:16', '16:9'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setNewFormat(fmt)}
                      className={`rounded-lg border px-3 py-2 text-left cursor-pointer ${
                        newFormat === fmt
                          ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                          : 'border-white/10 bg-white/[0.03] text-white/75'
                      }`}
                    >
                      <div className="font-semibold">{fmt === '9:16' ? 'Vertical 9:16' : 'Paysage 16:9'}</div>
                      <div className="text-[11px] text-white/45">{fmt === '9:16' ? 'TikTok / Reels' : 'YouTube / Web'}</div>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1.5 font-medium text-white/70">Base de départ</div>
                <div className="flex flex-col gap-1.5">
                  {STORY_TEMPLATES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setNewTemplate(t.id)}
                      className={`rounded-lg border px-3 py-2 text-left cursor-pointer ${
                        newTemplate === t.id
                          ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                          : 'border-white/10 bg-white/[0.03] text-white/80'
                      }`}
                    >
                      <div className="font-semibold">{t.label}</div>
                      <div className="text-[11px] text-white/50">{t.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={handleConfirmCreate}
                className="w-full rounded-lg bg-amber-500 hover:bg-amber-400 py-2.5 text-sm font-bold text-[#111318] cursor-pointer"
              >
                Ouvrir le studio
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
