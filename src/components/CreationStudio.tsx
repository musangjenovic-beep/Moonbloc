import { useMemo, useState } from 'react';
import {
  Box,
  Copy,
  Home,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import {
  ASSET_BLUEPRINTS,
  BOTTOM_STYLE_OPTIONS,
  CUSTOM_ASSET_COLORS,
  CUSTOM_PART_MATERIALS,
  CUSTOM_PART_SHAPES,
  EXPRESSION_OPTIONS,
  GLASSES_OPTIONS,
  HAIR_COLOR_PALETTE,
  HAIR_OPTIONS,
  HAT_OPTIONS,
  PANTS_PALETTE,
  PATTERN_OPTIONS,
  PROP_OPTIONS,
  SHIRT_PALETTE,
  SHOE_PALETTE,
  SKIN_PALETTE,
  cloneBlueprintParts,
  createNewCharacter,
} from '../data/presets';
import { CreationPreview3D } from './CreationPreview3D';
import type {
  BottomStyle,
  CharacterConfig,
  CustomAssetCategory,
  CustomAssetMaterial,
  CustomAssetPart,
  CustomAssetPartShape,
  SavedAssetRecord,
  SavedCharacterRecord,
} from '../types/studio';

interface CreationStudioProps {
  savedCharacters: SavedCharacterRecord[];
  savedAssets: SavedAssetRecord[];
  onSaveCharacter: (record: SavedCharacterRecord) => void;
  onDeleteCharacter: (id: string) => void;
  onSaveAsset: (record: SavedAssetRecord) => void;
  onDeleteAsset: (id: string) => void;
}

type CreationKind = 'character' | 'house' | 'object';

const QUICK_LOOKS: {
  id: string;
  label: string;
  swatch: string;
  patch: Partial<CharacterConfig>;
}[] = [
  {
    id: 'bride',
    label: 'Mariée',
    swatch: '#fffdf7',
    patch: {
      name: 'Mariée',
      shirtPattern: 'wedding_dress',
      bottomStyle: 'wedding_dress',
      shirtColor: '#fffdf7',
      shirtAccentColor: '#e2e8f0',
      pantsColor: '#fffdf7',
      shoeColor: '#f8fafc',
      hat: 'veil',
      glasses: 'none',
      prop: 'bouquet',
      expression: 'love',
    },
  },
  {
    id: 'groom',
    label: 'Marié / Costume',
    swatch: '#1e293b',
    patch: {
      name: 'Marié',
      shirtPattern: 'suit',
      bottomStyle: 'suit_pants',
      shirtColor: '#1e293b',
      shirtAccentColor: '#dc2626',
      pantsColor: '#111827',
      shoeColor: '#111827',
      hat: 'none',
      glasses: 'none',
      prop: 'flower',
      expression: 'happy',
    },
  },
  {
    id: 'tux',
    label: 'Smoking chic',
    swatch: '#09090b',
    patch: {
      name: 'Gentleman',
      shirtPattern: 'tuxedo',
      bottomStyle: 'suit_pants',
      shirtColor: '#0f172a',
      shirtAccentColor: '#b91c1c',
      pantsColor: '#09090b',
      shoeColor: '#09090b',
      hat: 'fedora',
      glasses: 'aviator',
      prop: 'briefcase',
      expression: 'cool',
    },
  },
  {
    id: 'royal',
    label: 'Roi / Reine',
    swatch: '#7e22ce',
    patch: {
      name: 'Souverain',
      shirtPattern: 'royal',
      bottomStyle: 'pants',
      shirtColor: '#6d28d9',
      shirtAccentColor: '#fbbf24',
      pantsColor: '#312e81',
      shoeColor: '#fbbf24',
      hat: 'royal_crown',
      glasses: 'none',
      prop: 'scepter',
      expression: 'happy',
    },
  },
  {
    id: 'summer',
    label: 'Été / Culotte',
    swatch: '#0284c7',
    patch: {
      name: 'Été cool',
      shirtPattern: 'polo',
      bottomStyle: 'shorts',
      shirtColor: '#0284c7',
      shirtAccentColor: '#f8fafc',
      pantsColor: '#d97706',
      shoeColor: '#f8fafc',
      hat: 'cap',
      glasses: 'sunglasses',
      prop: 'phone',
      expression: 'happy',
    },
  },
  {
    id: 'princess',
    label: 'Robe chic',
    swatch: '#ec4899',
    patch: {
      name: 'Princesse',
      shirtPattern: 'dress',
      bottomStyle: 'dress',
      shirtColor: '#db2777',
      shirtAccentColor: '#fbbf24',
      pantsColor: '#db2777',
      shoeColor: '#fbbf24',
      hat: 'tiara',
      glasses: 'heart',
      prop: 'flower',
      expression: 'excited',
    },
  },
];

function makeFreshCharacter(): CharacterConfig {
  const base = createNewCharacter(Math.floor(Math.random() * 8));
  return {
    ...base,
    id: `char-draft-${Date.now()}`,
    name: 'Nouveau perso',
    x: 0,
    z: 0,
    bottomStyle: 'pants',
    animation: 'idle',
  };
}

function makeFreshAsset(category: CustomAssetCategory): {
  name: string;
  parts: CustomAssetPart[];
  primaryColor: string;
} {
  const bp =
    ASSET_BLUEPRINTS.find((b) => b.category === category) ?? ASSET_BLUEPRINTS[0];
  return {
    name: category === 'house' ? 'Ma maison' : 'Mon objet',
    primaryColor: bp.primaryColor,
    parts: cloneBlueprintParts(bp),
  };
}

interface ColorFieldProps {
  label: string;
  value: string;
  palette: string[];
  onChange: (color: string) => void;
}

function ColorField({ label, value, palette, onChange }: ColorFieldProps) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-white/60">
          {label}
        </span>
        <label className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-black/40 px-1.5 py-0.5 text-[10px] text-white/80 cursor-pointer hover:border-amber-400/60">
          <input
            type="color"
            value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#f59e0b'}
            onChange={(e) => onChange(e.target.value)}
            aria-label={`Choisir ${label}`}
            className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
          />
          <span className="font-mono uppercase">{value}</span>
        </label>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {palette.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onChange(c)}
            aria-label={`${label} ${c}`}
            className={`h-5 w-5 rounded border cursor-pointer ${
              value.toLowerCase() === c.toLowerCase()
                ? 'border-white scale-110 ring-1 ring-amber-400'
                : 'border-white/20'
            }`}
            style={{ backgroundColor: c }}
          />
        ))}
      </div>
    </div>
  );
}

export function CreationStudio({
  savedCharacters,
  savedAssets,
  onSaveCharacter,
  onDeleteCharacter,
  onSaveAsset,
  onDeleteAsset,
}: CreationStudioProps) {
  const [kind, setKind] = useState<CreationKind>('character');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Character builder state
  const [charDraft, setCharDraft] = useState<CharacterConfig>(() => makeFreshCharacter());
  const [editingCharId, setEditingCharId] = useState<string | null>(null);

  // House / Object builder state
  const initialHouse = useMemo(() => makeFreshAsset('house'), []);
  const [assetName, setAssetName] = useState(initialHouse.name);
  const [assetPrimaryColor, setAssetPrimaryColor] = useState(initialHouse.primaryColor);
  const [assetParts, setAssetParts] = useState<CustomAssetPart[]>(initialHouse.parts);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(
    initialHouse.parts[0]?.id ?? null
  );
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 2600);
  };

  const switchKind = (next: CreationKind) => {
    setKind(next);
    if (next === 'house' || next === 'object') {
      const fresh = makeFreshAsset(next);
      setAssetName(fresh.name);
      setAssetPrimaryColor(fresh.primaryColor);
      setAssetParts(fresh.parts);
      setSelectedPartId(fresh.parts[0]?.id ?? null);
      setEditingAssetId(null);
    }
  };

  const updateChar = (patch: Partial<CharacterConfig>) => {
    setCharDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleSelectPattern = (pattern: CharacterConfig['shirtPattern']) => {
    if (pattern === 'wedding_dress') {
      updateChar({
        shirtPattern: pattern,
        bottomStyle: 'wedding_dress',
        shirtColor: '#fffdf7',
        pantsColor: '#fffdf7',
        shirtAccentColor: '#e2e8f0',
      });
    } else if (pattern === 'dress') {
      updateChar({
        shirtPattern: pattern,
        bottomStyle: 'dress',
        pantsColor: charDraft.shirtColor,
      });
    } else if (pattern === 'suit' || pattern === 'tuxedo') {
      updateChar({
        shirtPattern: pattern,
        bottomStyle: 'suit_pants',
      });
    } else {
      updateChar({ shirtPattern: pattern });
    }
  };

  const handleSelectBottom = (bottomStyle: BottomStyle) => {
    if (bottomStyle === 'wedding_dress') {
      updateChar({
        bottomStyle,
        shirtPattern: 'wedding_dress',
        shirtColor: '#fffdf7',
        pantsColor: '#fffdf7',
      });
    } else if (bottomStyle === 'dress') {
      updateChar({
        bottomStyle,
        shirtPattern: charDraft.shirtPattern === 'wedding_dress' ? 'dress' : charDraft.shirtPattern,
      });
    } else {
      updateChar({ bottomStyle });
    }
  };

  const handleResetChar = () => {
    setCharDraft(makeFreshCharacter());
    setEditingCharId(null);
  };

  const handleSaveChar = () => {
    const cleanName = charDraft.name.trim() || 'Personnage perso';
    const record: SavedCharacterRecord = {
      id: editingCharId ?? `lib-char-${Date.now()}`,
      name: cleanName,
      savedAt: Date.now(),
      config: { ...JSON.parse(JSON.stringify(charDraft)), name: cleanName },
    };
    onSaveCharacter(record);
    setEditingCharId(record.id);
    showNotice(`« ${cleanName} » enregistré dans votre bibliothèque.`);
  };

  const handleLoadChar = (rec: SavedCharacterRecord) => {
    setKind('character');
    setCharDraft({
      bottomStyle: 'pants',
      ...JSON.parse(JSON.stringify(rec.config)),
    });
    setEditingCharId(rec.id);
  };

  const selectedPart = assetParts.find((p) => p.id === selectedPartId) ?? assetParts[0];

  const handleApplyBlueprint = (blueprintId: string) => {
    const bp = ASSET_BLUEPRINTS.find((b) => b.id === blueprintId);
    if (!bp) return;
    const cloned = cloneBlueprintParts(bp);
    setAssetParts(cloned);
    setAssetPrimaryColor(bp.primaryColor);
    setAssetName(bp.label);
    setSelectedPartId(cloned[0]?.id ?? null);
    setEditingAssetId(null);
  };

  const updatePart = (id: string, patch: Partial<CustomAssetPart>) => {
    setAssetParts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleAddPart = (shape: CustomAssetPartShape = 'box') => {
    const newPart: CustomAssetPart = {
      id: `part-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      label: `Pièce ${assetParts.length + 1}`,
      shape,
      x: 0,
      y: shape === 'roof_gable' ? 3.0 : 1.0,
      z: 0,
      w: shape === 'arch' ? 2.8 : 1.2,
      h: shape === 'roof_gable' ? 1.2 : 1.2,
      d: shape === 'arch' ? 0.5 : 1.2,
      rotY: 0,
      color: assetPrimaryColor || '#f59e0b',
      material: 'matte',
    };
    setAssetParts((prev) => [...prev, newPart]);
    setSelectedPartId(newPart.id);
  };

  const handleDuplicatePart = (part: CustomAssetPart) => {
    const copy: CustomAssetPart = {
      ...part,
      id: `part-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      label: `${part.label} (copie)`,
      x: Number((part.x + 0.6).toFixed(2)),
    };
    setAssetParts((prev) => [...prev, copy]);
    setSelectedPartId(copy.id);
  };

  const handleDeletePart = (id: string) => {
    setAssetParts((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((p) => p.id !== id);
      if (selectedPartId === id) setSelectedPartId(next[0]?.id ?? null);
      return next;
    });
  };

  const handleSaveAsset = () => {
    const category: CustomAssetCategory = kind === 'house' ? 'house' : 'object';
    const cleanName =
      assetName.trim() || (category === 'house' ? 'Maison perso' : 'Objet perso');
    const primary = assetParts[0]?.color ?? assetPrimaryColor;
    const record: SavedAssetRecord = {
      id: editingAssetId ?? `lib-asset-${Date.now()}`,
      name: cleanName,
      category,
      primaryColor: primary,
      savedAt: Date.now(),
      parts: JSON.parse(JSON.stringify(assetParts)),
    };
    onSaveAsset(record);
    setEditingAssetId(record.id);
    showNotice(`« ${cleanName} » enregistré. Disponible dans l’éditeur 3D.`);
  };

  const handleLoadAsset = (rec: SavedAssetRecord) => {
    setKind(rec.category);
    const cloned: CustomAssetPart[] = JSON.parse(JSON.stringify(rec.parts));
    setAssetName(rec.name);
    setAssetPrimaryColor(rec.primaryColor);
    setAssetParts(cloned);
    setSelectedPartId(cloned[0]?.id ?? null);
    setEditingAssetId(rec.id);
  };

  const filteredBlueprints = ASSET_BLUEPRINTS.filter((b) =>
    kind === 'house' ? b.category === 'house' : b.category === 'object'
  );

  const visibleAssets = savedAssets.filter((a) =>
    kind === 'house' ? a.category === 'house' : kind === 'object' ? a.category === 'object' : true
  );

  return (
    <div className="space-y-6">
      {/* Sub-navigation: Character / House / Object */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-white/15 bg-[#101622] p-1">
          {[
            { id: 'character' as const, label: 'Personnage', icon: User, count: savedCharacters.length },
            { id: 'house' as const, label: 'Maison / Bâtiment', icon: Home, count: savedAssets.filter((a) => a.category === 'house').length },
            { id: 'object' as const, label: 'Objet / Décor', icon: Box, count: savedAssets.filter((a) => a.category === 'object').length },
          ].map((tabItem) => {
            const Icon = tabItem.icon;
            const active = kind === tabItem.id;
            return (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => switchKind(tabItem.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-[#111318]'
                    : 'text-white/75 hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tabItem.label}</span>
                <span className={`font-mono text-[10px] ${active ? 'text-[#111318]/75' : 'text-white/45'}`}>
                  {tabItem.count}
                </span>
              </button>
            );
          })}
        </div>

        {feedback && (
          <div className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200">
            {feedback}
          </div>
        )}
      </div>

      {/* Main Split Workspace: Live 3D Preview + Customizer */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: 3D Preview + Name + Save Bar */}
        <div className="flex flex-col gap-3 lg:col-span-5">
          <div className="h-[360px] lg:h-[480px]">
            <CreationPreview3D
              mode={kind === 'character' ? 'character' : 'asset'}
              characterConfig={kind === 'character' ? charDraft : undefined}
              assetParts={kind !== 'character' ? assetParts : undefined}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/15 bg-[#101622] p-3">
            <input
              type="text"
              value={kind === 'character' ? charDraft.name : assetName}
              onChange={(e) =>
                kind === 'character'
                  ? updateChar({ name: e.target.value })
                  : setAssetName(e.target.value)
              }
              placeholder={
                kind === 'character'
                  ? 'Nom du personnage'
                  : kind === 'house'
                  ? 'Nom de la maison / bâtiment'
                  : 'Nom de l’objet'
              }
              className="min-w-[140px] flex-1 rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-amber-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => (kind === 'character' ? handleResetChar() : switchKind(kind))}
              title="Nouveau modèle"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 text-xs font-medium text-white/80 hover:bg-white/[0.12] hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Nouveau</span>
            </button>
            <button
              type="button"
              onClick={kind === 'character' ? handleSaveChar : handleSaveAsset}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-500 px-4 text-xs font-bold text-[#111318] hover:bg-amber-400 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              <span>
                {(kind === 'character' ? editingCharId : editingAssetId)
                  ? 'Mettre à jour'
                  : 'Enregistrer'}
              </span>
            </button>
          </div>
        </div>

        {/* Right: Controls Panel (solid dark card, zero blur for max FPS) */}
        <div className="max-h-[560px] overflow-y-auto studio-scroll rounded-xl border border-white/15 bg-[#101622] p-4 lg:col-span-7 space-y-4 text-xs">
          {kind === 'character' ? (
            <>
              {/* Quick looks */}
              <div>
                <div className="mb-1.5 inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300/85">
                  <Sparkles className="h-3 w-3" /> Styles rapides
                </div>
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                  {QUICK_LOOKS.map((look) => (
                    <button
                      key={look.id}
                      type="button"
                      onClick={() => updateChar(look.patch)}
                      className="flex flex-col items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] hover:border-amber-400/70 hover:bg-amber-500/10 px-1.5 py-2 text-[10px] font-medium text-white/85 cursor-pointer"
                    >
                      <span
                        className="h-4 w-4 rounded-full border border-white/30"
                        style={{ backgroundColor: look.swatch }}
                      />
                      <span className="truncate w-full text-center">{look.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Outfit / Top */}
              <div className="border-t border-white/10 pt-3">
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/60">
                  Tenue &amp; haut ({PATTERN_OPTIONS.length})
                </div>
                <div className="grid max-h-40 grid-cols-3 gap-1 overflow-y-auto studio-scroll pr-0.5 sm:grid-cols-4">
                  {PATTERN_OPTIONS.map((pt) => (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => handleSelectPattern(pt.id)}
                      className={`rounded-md border px-1.5 py-1.5 text-[10px] leading-tight cursor-pointer ${
                        charDraft.shirtPattern === pt.id
                          ? 'border-amber-500 bg-amber-500/20 text-amber-200 font-semibold'
                          : 'border-white/10 bg-white/[0.04] text-white/75 hover:text-white'
                      }`}
                    >
                      {pt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Bottom / Dress / Shorts / Skirt */}
              <div className="border-t border-white/10 pt-3">
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/60">
                  Bas / Culotte / Robe
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {BOTTOM_STYLE_OPTIONS.map((b) => {
                    const active = (charDraft.bottomStyle ?? 'pants') === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => handleSelectBottom(b.id)}
                        className={`rounded-md border px-2 py-1.5 text-[10px] font-medium cursor-pointer ${
                          active
                            ? 'border-sky-400 bg-sky-500/20 text-sky-200 font-semibold'
                            : 'border-white/10 bg-white/[0.04] text-white/75 hover:text-white'
                        }`}
                      >
                        {b.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Accessories selectors */}
              <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-white/60">
                    Coiffure
                  </label>
                  <select
                    value={charDraft.hairStyle}
                    onChange={(e) => updateChar({ hairStyle: e.target.value as CharacterConfig['hairStyle'] })}
                    className="w-full rounded-lg border border-white/15 bg-[#161c2c] px-2 py-1.5 text-xs text-white"
                  >
                    {HAIR_OPTIONS.map((h) => (
                      <option key={h.id} value={h.id}>{h.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-white/60">
                    Couronne / Chapeau
                  </label>
                  <select
                    value={charDraft.hat}
                    onChange={(e) => updateChar({ hat: e.target.value as CharacterConfig['hat'] })}
                    className="w-full rounded-lg border border-white/15 bg-[#161c2c] px-2 py-1.5 text-xs text-white"
                  >
                    {HAT_OPTIONS.map((h) => (
                      <option key={h.id} value={h.id}>{h.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-white/60">
                    Lunettes
                  </label>
                  <select
                    value={charDraft.glasses}
                    onChange={(e) => updateChar({ glasses: e.target.value as CharacterConfig['glasses'] })}
                    className="w-full rounded-lg border border-white/15 bg-[#161c2c] px-2 py-1.5 text-xs text-white"
                  >
                    {GLASSES_OPTIONS.map((g) => (
                      <option key={g.id} value={g.id}>{g.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-white/60">
                    Accessoire main
                  </label>
                  <select
                    value={charDraft.prop}
                    onChange={(e) => updateChar({ prop: e.target.value as CharacterConfig['prop'] })}
                    className="w-full rounded-lg border border-white/15 bg-[#161c2c] px-2 py-1.5 text-xs text-white"
                  >
                    {PROP_OPTIONS.map((p) => (
                      <option key={p.id} value={p.id}>{p.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-white/60">
                    Expression
                  </label>
                  <select
                    value={charDraft.expression}
                    onChange={(e) => updateChar({ expression: e.target.value as CharacterConfig['expression'] })}
                    className="w-full rounded-lg border border-white/15 bg-[#161c2c] px-2 py-1.5 text-xs text-white"
                  >
                    {EXPRESSION_OPTIONS.map((ex) => (
                      <option key={ex.id} value={ex.id}>{ex.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-white/60">
                    <span>Taille</span>
                    <span className="font-mono text-white/85">{charDraft.scale.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    min={0.7}
                    max={1.4}
                    step={0.05}
                    value={charDraft.scale}
                    onChange={(e) => updateChar({ scale: Number(e.target.value) })}
                    className="w-full accent-amber-500 mt-1.5"
                  />
                </div>
              </div>

              {/* Free Color Pickers + Swatches */}
              <div className="space-y-3 border-t border-white/10 pt-3">
                <ColorField
                  label="Couleur de tenue principale"
                  value={charDraft.shirtColor}
                  palette={SHIRT_PALETTE}
                  onChange={(c) => updateChar({ shirtColor: c })}
                />
                <ColorField
                  label="Couleur secondaire / Accent (cravate, nœud, chapeau…)"
                  value={charDraft.shirtAccentColor}
                  palette={SHIRT_PALETTE}
                  onChange={(c) => updateChar({ shirtAccentColor: c })}
                />
                <ColorField
                  label="Bas / Robe / Culotte"
                  value={charDraft.pantsColor}
                  palette={PANTS_PALETTE}
                  onChange={(c) => updateChar({ pantsColor: c })}
                />
                <ColorField
                  label="Peau"
                  value={charDraft.skinColor}
                  palette={SKIN_PALETTE}
                  onChange={(c) => updateChar({ skinColor: c })}
                />
                <ColorField
                  label="Cheveux"
                  value={charDraft.hairColor}
                  palette={HAIR_COLOR_PALETTE}
                  onChange={(c) => updateChar({ hairColor: c })}
                />
                <ColorField
                  label="Chaussures"
                  value={charDraft.shoeColor}
                  palette={SHOE_PALETTE}
                  onChange={(c) => updateChar({ shoeColor: c })}
                />
              </div>
            </>
          ) : (
            <>
              {/* Blueprint starter templates */}
              <div>
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/55">
                  Base de départ
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {filteredBlueprints.map((bp) => (
                    <button
                      key={bp.id}
                      type="button"
                      onClick={() => handleApplyBlueprint(bp.id)}
                      className="flex flex-col rounded-lg border border-white/10 bg-white/[0.04] hover:border-amber-400/60 hover:bg-amber-500/10 p-2 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-3 w-3 rounded-sm border border-white/25"
                          style={{ backgroundColor: bp.primaryColor }}
                        />
                        <span className="truncate font-semibold text-white">{bp.label}</span>
                      </div>
                      <span className="mt-0.5 line-clamp-1 text-[10px] text-white/50">{bp.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Parts List */}
              <div className="border-t border-white/10 pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-white/55">
                    Pièces 3D ({assetParts.length})
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleAddPart('box')}
                      className="inline-flex items-center gap-1 rounded-md bg-sky-500/20 px-2 py-1 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/35 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" /> Bloc
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddPart('cylinder')}
                      className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-[10px] font-medium text-white/80 hover:bg-white/20 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" /> Cyl.
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddPart('roof_gable')}
                      className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-[10px] font-medium text-white/80 hover:bg-white/20 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" /> Toit
                    </button>
                  </div>
                </div>
                <div className="max-h-32 space-y-1 overflow-y-auto studio-scroll pr-0.5">
                  {assetParts.map((part) => {
                    const active = selectedPart?.id === part.id;
                    return (
                      <div
                        key={part.id}
                        className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 ${
                          active
                            ? 'border-amber-400/70 bg-amber-500/15'
                            : 'border-white/10 bg-black/25 hover:bg-white/[0.05]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedPartId(part.id)}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                        >
                          <span
                            className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/25"
                            style={{ backgroundColor: part.color }}
                          />
                          <span className="truncate font-medium text-white">{part.label}</span>
                          <span className="ml-auto text-[10px] text-white/40">{part.shape}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicatePart(part)}
                          title="Dupliquer la pièce"
                          className="p-1 text-white/50 hover:text-white cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePart(part.id)}
                          disabled={assetParts.length <= 1}
                          title="Supprimer la pièce"
                          className="p-1 text-white/50 hover:text-rose-400 disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Selected Part Inspector */}
              {selectedPart && (
                <div className="space-y-3 border-t border-white/10 pt-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[10px] text-white/55">Nom de la pièce</label>
                      <input
                        type="text"
                        value={selectedPart.label}
                        onChange={(e) => updatePart(selectedPart.id, { label: e.target.value })}
                        className="w-full rounded-md border border-white/15 bg-black/35 px-2 py-1 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] text-white/55">Forme 3D</label>
                      <select
                        value={selectedPart.shape}
                        onChange={(e) =>
                          updatePart(selectedPart.id, { shape: e.target.value as CustomAssetPartShape })
                        }
                        className="w-full rounded-md border border-white/15 bg-[#161c2c] px-2 py-1 text-xs text-white"
                      >
                        {CUSTOM_PART_SHAPES.map((s) => (
                          <option key={s.id} value={s.id}>{s.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] text-white/55">Matière</label>
                    <div className="grid grid-cols-3 gap-1">
                      {CUSTOM_PART_MATERIALS.map((mat) => (
                        <button
                          key={mat.id}
                          type="button"
                          onClick={() => updatePart(selectedPart.id, { material: mat.id as CustomAssetMaterial })}
                          className={`rounded border py-1 text-[10px] cursor-pointer ${
                            selectedPart.material === mat.id
                              ? 'border-amber-500 bg-amber-500/20 text-amber-200 font-semibold'
                              : 'border-white/10 bg-white/[0.04] text-white/70 hover:text-white'
                          }`}
                        >
                          {mat.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <ColorField
                    label="Couleur de la pièce"
                    value={selectedPart.color}
                    palette={CUSTOM_ASSET_COLORS}
                    onChange={(c) => updatePart(selectedPart.id, { color: c })}
                  />

                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { label: 'Pos X', key: 'x' as const, min: -6, max: 6, step: 0.1 },
                      { label: 'Pos Y', key: 'y' as const, min: 0, max: 10, step: 0.1 },
                      { label: 'Pos Z', key: 'z' as const, min: -6, max: 6, step: 0.1 },
                      { label: 'Largeur', key: 'w' as const, min: 0.1, max: 8, step: 0.1 },
                      { label: 'Hauteur', key: 'h' as const, min: 0.1, max: 10, step: 0.1 },
                      { label: 'Prof.', key: 'd' as const, min: 0.1, max: 8, step: 0.1 },
                    ].map((ctrl) => (
                      <label key={ctrl.key} className="block">
                        <div className="mb-0.5 flex justify-between text-[10px] text-white/55">
                          <span>{ctrl.label}</span>
                          <span className="font-mono text-white/80">{selectedPart[ctrl.key].toFixed(1)}</span>
                        </div>
                        <input
                          type="range"
                          min={ctrl.min}
                          max={ctrl.max}
                          step={ctrl.step}
                          value={selectedPart[ctrl.key]}
                          onChange={(e) =>
                            updatePart(selectedPart.id, { [ctrl.key]: Number(e.target.value) })
                          }
                          className="w-full accent-amber-500"
                        />
                      </label>
                    ))}
                  </div>

                  <label className="block">
                    <div className="mb-0.5 flex justify-between text-[10px] text-white/55">
                      <span>Rotation</span>
                      <span className="font-mono text-white/80">
                        {Math.round((selectedPart.rotY * 180) / Math.PI)}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-Math.PI}
                      max={Math.PI}
                      step={0.087}
                      value={selectedPart.rotY}
                      onChange={(e) =>
                        updatePart(selectedPart.id, { rotY: Number(e.target.value) })
                      }
                      className="w-full accent-amber-500"
                    />
                  </label>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Saved Items Quick Library */}
      <section className="space-y-3 border-t border-white/15 pt-5">
        <div className="flex items-center justify-between">
          <h2 className="font-[var(--font-display)] text-base font-bold text-white">
            {kind === 'character'
              ? `Personnages enregistrés (${savedCharacters.length})`
              : kind === 'house'
              ? `Maisons & bâtiments enregistrés (${visibleAssets.length})`
              : `Objets enregistrés (${visibleAssets.length})`}
          </h2>
          <span className="text-[11px] text-white/55">
            Disponibles directement dans l’éditeur 3D
          </span>
        </div>

        {kind === 'character' ? (
          savedCharacters.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/20 bg-[#101622] p-6 text-center text-xs text-white/60">
              Personnalisez votre personnage ci-dessus puis cliquez sur « Enregistrer ».
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {savedCharacters.map((rec) => (
                <div
                  key={rec.id}
                  className="flex flex-col rounded-xl border border-white/15 bg-[#101622] p-3"
                >
                  <div className="mb-2 flex h-16 items-center justify-center rounded-lg bg-[#080d17]">
                    <div className="flex flex-col items-center">
                      <div className="h-5 w-5 rounded-[3px]" style={{ backgroundColor: rec.config.skinColor }} />
                      <div className="h-6 w-7 rounded-[3px]" style={{ backgroundColor: rec.config.shirtColor }} />
                    </div>
                  </div>
                  <div className="truncate text-xs font-semibold text-white">{rec.name}</div>
                  <div className="mb-2 text-[10px] text-white/45">
                    {rec.config.shirtPattern}
                    {rec.config.bottomStyle && rec.config.bottomStyle !== 'pants' ? ` · ${rec.config.bottomStyle}` : ''}
                  </div>
                  <div className="mt-auto flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleLoadChar(rec)}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-white/10 hover:bg-amber-500 hover:text-[#111318] py-1 text-[10px] font-semibold cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" /> Modifier
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCharacter(rec.id)}
                      aria-label="Supprimer"
                      className="rounded-md border border-white/15 p-1 text-white/55 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : visibleAssets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/20 bg-[#101622] p-6 text-center text-xs text-white/60">
            Assemblez vos pièces 3D ci-dessus puis cliquez sur « Enregistrer » pour réutiliser ce modèle dans toutes vos scènes.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {visibleAssets.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-col rounded-xl border border-white/15 bg-[#101622] p-3"
              >
                <div className="mb-2 flex h-16 items-center justify-center rounded-lg bg-[#080d17]">
                  {rec.category === 'house' ? (
                    <Home className="h-7 w-7" style={{ color: rec.primaryColor }} />
                  ) : (
                    <Box className="h-7 w-7" style={{ color: rec.primaryColor }} />
                  )}
                </div>
                <div className="truncate text-xs font-semibold text-white">{rec.name}</div>
                <div className="mb-2 text-[10px] text-white/45">{rec.parts.length} pièces</div>
                <div className="mt-auto flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleLoadAsset(rec)}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-white/10 hover:bg-amber-500 hover:text-[#111318] py-1 text-[10px] font-semibold cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" /> Modifier
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteAsset(rec.id)}
                    aria-label="Supprimer"
                    className="rounded-md border border-white/15 p-1 text-white/55 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
