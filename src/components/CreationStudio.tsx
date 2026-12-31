import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  Box,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Copy,
  Download,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FolderPlus,
  Grid3X3,
  Home,
  Lock,
  Maximize2,
  Move,
  Pencil,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Ungroup,
  Unlock,
  Upload,
  User,
} from 'lucide-react';
import {
  ASSET_BLUEPRINTS,
  BODY_BUILD_OPTIONS,
  BOTTOM_STYLE_OPTIONS,
  CUSTOM_ASSET_COLORS,
  CUSTOM_PART_MATERIALS,
  CUSTOM_PART_SHAPES,
  EXPRESSION_OPTIONS,
  EYE_COLOR_PALETTE,
  FACIAL_HAIR_OPTIONS,
  GLASSES_OPTIONS,
  HAIR_COLOR_PALETTE,
  HAIR_OPTIONS,
  HAT_OPTIONS,
  HEAD_SHAPE_OPTIONS,
  NOSE_SHAPE_OPTIONS,
  PANTS_PALETTE,
  PATTERN_OPTIONS,
  PROP_OPTIONS,
  SHIRT_PALETTE,
  SHOE_PALETTE,
  SKIN_DETAIL_OPTIONS,
  SKIN_PALETTE,
  WHEEL_PRESETS,
  buildWheelAssemblyParts,
  cloneBlueprintParts,
  createMirroredPart,
  createNewCharacter,
} from '../data/presets';
import {
  CreationPreview3D,
  type CreationPreview3DHandle,
  type GizmoMode,
  type GizmoSpace,
  type PartTransformUpdate,
} from './CreationPreview3D';
import type {
  BottomStyle,
  CharacterConfig,
  CharacterMorphConfig,
  CustomAssetCategory,
  CustomAssetMaterial,
  CustomAssetPart,
  CustomAssetPartShape,
  CustomAssetSubCategory,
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
type LibraryFilter = 'all' | 'building' | 'vehicle_wheel' | 'other';

const MAX_UNDO_HISTORY = 40;

const QUICK_LOOKS: {
  id: string;
  label: string;
  swatch: string;
  patch: Partial<CharacterConfig>;
}[] = [
  {
    id: 'studio_boucle',
    label: 'Studio Bouclé',
    swatch: '#7b7874',
    patch: {
      name: 'Noé Studio',
      hairStyle: 'curly_afro',
      hairColor: '#2d1c14',
      skinColor: '#c48664',
      shirtPattern: 'sweatshirt',
      shirtColor: '#7b7874',
      shirtAccentColor: '#66635f',
      bottomStyle: 'denim_shorts',
      pantsColor: '#5c80a6',
      shoeColor: '#f5f4f0',
      hat: 'none',
      glasses: 'none',
      prop: 'none',
      expression: 'happy',
      morph: {
        bodyBuild: 'pixar',
        headShape: 'round',
        noseShape: 'button',
        eyeSize: 1.12,
        eyeColor: '#4a2a16',
        browThickness: 1.25,
        earSize: 1.08,
        noseSize: 1.04,
        jawWidth: 0.96,
        lipFullness: 1.02,
        facialHair: 'none',
        skinDetail: 'none',
        shoulderWidth: 1.02,
        waistRatio: 1.0,
        hipWidth: 0.98,
        legLength: 0.95,
        neckLength: 0.96,
      },
    },
  },
  {
    id: 'athlete_elance',
    label: 'Athlète Élancé',
    swatch: '#1f2329',
    patch: {
      name: 'Malik',
      hairStyle: 'buzzed_fade',
      hairColor: '#1d1511',
      skinColor: '#8d5b42',
      shirtPattern: 'tank',
      shirtColor: '#1b1d20',
      shirtAccentColor: '#111315',
      bottomStyle: 'pants',
      pantsColor: '#36393f',
      shoeColor: '#181a1d',
      hat: 'none',
      glasses: 'none',
      prop: 'none',
      expression: 'curious',
      morph: {
        bodyBuild: 'slim_tall',
        headShape: 'angular',
        noseShape: 'wide',
        eyeSize: 1.0,
        eyeColor: '#3b2112',
        browThickness: 1.08,
        earSize: 1.32,
        noseSize: 1.14,
        jawWidth: 1.06,
        lipFullness: 1.22,
        facialHair: 'none',
        skinDetail: 'none',
        shoulderWidth: 1.04,
        waistRatio: 0.9,
        hipWidth: 0.92,
        legLength: 1.14,
        neckLength: 1.2,
      },
    },
  },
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
  subCategory: CustomAssetSubCategory;
} {
  const bp =
    (category === 'object'
      ? ASSET_BLUEPRINTS.find((b) => b.id === 'obj_wheel_suv')
      : ASSET_BLUEPRINTS.find((b) => b.category === category)) ?? ASSET_BLUEPRINTS[0];
  return {
    name: category === 'house' ? 'Ma maison' : bp.label,
    primaryColor: bp.primaryColor,
    subCategory: bp.subCategory,
    parts: cloneBlueprintParts(bp),
  };
}

function cloneParts(parts: CustomAssetPart[]): CustomAssetPart[] {
  return JSON.parse(JSON.stringify(parts));
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function radToDeg(rad: number | undefined): number {
  return Math.round(((rad ?? 0) * 180) / Math.PI);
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
      <div className="flex flex-wrap gap-1">
        {palette.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onChange(c)}
            aria-label={`${label} ${c}`}
            className={`h-4 w-4 rounded border cursor-pointer ${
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
  const [kind, setKind] = useState<CreationKind>('object');
  const [feedback, setFeedback] = useState<string | null>(null);
  const previewRef = useRef<CreationPreview3DHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Character builder state
  const [charDraft, setCharDraft] = useState<CharacterConfig>(() => makeFreshCharacter());
  const [editingCharId, setEditingCharId] = useState<string | null>(null);

  // 3D asset builder state
  const initialAsset = useMemo(() => makeFreshAsset('object'), []);
  const [assetName, setAssetName] = useState(initialAsset.name);
  const [assetPrimaryColor, setAssetPrimaryColor] = useState(initialAsset.primaryColor);
  const [assetSubCategory, setAssetSubCategory] = useState<CustomAssetSubCategory>(
    initialAsset.subCategory
  );
  const [assetParts, setAssetParts] = useState<CustomAssetPart[]>(initialAsset.parts);
  const [selectedPartIds, setSelectedPartIds] = useState<string[]>(
    initialAsset.parts[0] ? [initialAsset.parts[0].id] : []
  );
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [groupNameDraft, setGroupNameDraft] = useState('');
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);

  // Viewport tools
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('translate');
  const [gizmoSpace, setGizmoSpace] = useState<GizmoSpace>('world');
  const [snapStep, setSnapStep] = useState<number>(0.1);
  const [showGrid, setShowGrid] = useState(true);
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>('all');

  // Undo / Redo history
  const [undoStack, setUndoStack] = useState<CustomAssetPart[][]>([]);
  const [redoStack, setRedoStack] = useState<CustomAssetPart[][]>([]);
  const dragSnapshotRef = useRef<CustomAssetPart[] | null>(null);

  const showNotice = useCallback((msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  const commitParts = useCallback(
    (updater: (prev: CustomAssetPart[]) => CustomAssetPart[]) => {
      setAssetParts((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        setUndoStack((hist) => [...hist.slice(-(MAX_UNDO_HISTORY - 1)), cloneParts(prev)]);
        setRedoStack([]);
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setUndoStack((hist) => {
      if (hist.length === 0) return hist;
      const previous = hist[hist.length - 1];
      setAssetParts((curr) => {
        setRedoStack((r) => [...r.slice(-(MAX_UNDO_HISTORY - 1)), cloneParts(curr)]);
        return previous;
      });
      return hist.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((hist) => {
      if (hist.length === 0) return hist;
      const next = hist[hist.length - 1];
      setAssetParts((curr) => {
        setUndoStack((u) => [...u.slice(-(MAX_UNDO_HISTORY - 1)), cloneParts(curr)]);
        return next;
      });
      return hist.slice(0, -1);
    });
  }, []);

  const switchKind = (next: CreationKind) => {
    setKind(next);
    if (next === 'house' || next === 'object') {
      const fresh = makeFreshAsset(next);
      setAssetName(fresh.name);
      setAssetPrimaryColor(fresh.primaryColor);
      setAssetSubCategory(fresh.subCategory);
      setAssetParts(fresh.parts);
      setSelectedPartIds(fresh.parts[0] ? [fresh.parts[0].id] : []);
      setEditingAssetId(null);
      setUndoStack([]);
      setRedoStack([]);
    }
  };

  // Character handlers
  const updateChar = (patch: Partial<CharacterConfig>) => {
    setCharDraft((prev) => ({ ...prev, ...patch }));
  };
  const updateMorph = (patch: Partial<CharacterMorphConfig>) => {
    setCharDraft((prev) => ({
      ...prev,
      morph: { ...(prev.morph ?? {}), ...patch },
    }));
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

  // Selection helpers
  const selectedParts = useMemo(
    () => assetParts.filter((p) => selectedPartIds.includes(p.id)),
    [assetParts, selectedPartIds]
  );
  const selectedPart = selectedParts.length === 1 ? selectedParts[0] : null;
  const isMultiSelected = selectedParts.length >= 2;
  const sharedGroupName = useMemo(() => {
    if (selectedParts.length === 0) return '';
    const first = selectedParts[0].group?.trim() || '';
    return selectedParts.every((p) => (p.group?.trim() || '') === first) ? first : '';
  }, [selectedParts]);

  useEffect(() => {
    setGroupNameDraft(sharedGroupName);
  }, [sharedGroupName, selectedPartIds.join(',')]);

  const handleSelectPart = useCallback((id: string | null, additive = false) => {
    if (!id) {
      setSelectedPartIds([]);
      return;
    }
    setSelectedPartIds((prev) => {
      if (!additive) return [id];
      return prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
    });
  }, []);

  const handleSelectGroup = useCallback(
    (groupName: string, items: CustomAssetPart[], additive = false) => {
      const ids = items.map((p) => p.id);
      setSelectedPartIds((prev) => {
        if (!additive) return ids;
        const allSelected = ids.every((id) => prev.includes(id));
        if (allSelected) return prev.filter((id) => !ids.includes(id));
        return Array.from(new Set([...prev, ...ids]));
      });
      setGroupNameDraft(groupName === 'Sans groupe' ? '' : groupName);
    },
    []
  );

  // Asset handlers
  const handleApplyBlueprint = (blueprintId: string) => {
    const bp = ASSET_BLUEPRINTS.find((b) => b.id === blueprintId);
    if (!bp) return;
    const cloned = cloneBlueprintParts(bp);
    commitParts(() => cloned);
    setAssetPrimaryColor(bp.primaryColor);
    setAssetSubCategory(bp.subCategory);
    setAssetName(bp.label);
    setSelectedPartIds(cloned[0] ? [cloned[0].id] : []);
    setEditingAssetId(null);
    showNotice(`Gabarit « ${bp.label} » chargé.`);
  };

  const updatePart = (id: string, patch: Partial<CustomAssetPart>, pushHistory = false) => {
    if (pushHistory) {
      commitParts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    } else {
      setAssetParts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    }
  };

  const updateSelectedParts = (patch: Partial<CustomAssetPart>, pushHistory = true) => {
    if (selectedPartIds.length === 0) return;
    const idSet = new Set(selectedPartIds);
    const fn = (prev: CustomAssetPart[]) => prev.map((p) => (idSet.has(p.id) ? { ...p, ...patch } : p));
    if (pushHistory) commitParts(fn);
    else setAssetParts(fn);
  };

  const handleViewportTransform = useCallback(
    (updates: PartTransformUpdate[], commit: boolean) => {
      if (updates.length === 0) return;
      const map = new Map(updates.map((u) => [u.id, u.patch]));

      if (!commit) {
        if (!dragSnapshotRef.current) {
          setAssetParts((prev) => {
            dragSnapshotRef.current = cloneParts(prev);
            return prev.map((p) => {
              const patch = map.get(p.id);
              return patch ? { ...p, ...patch } : p;
            });
          });
        } else {
          setAssetParts((prev) =>
            prev.map((p) => {
              const patch = map.get(p.id);
              return patch ? { ...p, ...patch } : p;
            })
          );
        }
        return;
      }

      const snap = dragSnapshotRef.current;
      dragSnapshotRef.current = null;
      if (snap) {
        setUndoStack((hist) => [...hist.slice(-(MAX_UNDO_HISTORY - 1)), snap]);
        setRedoStack([]);
      }
      setAssetParts((prev) =>
        prev.map((p) => {
          const patch = map.get(p.id);
          return patch ? { ...p, ...patch } : p;
        })
      );
    },
    []
  );

  // Grouping / Ungrouping
  const handleGroupSelected = useCallback(
    (explicitName?: string) => {
      if (selectedPartIds.length < 2) {
        showNotice('Sélectionnez au moins 2 pièces (Ctrl+clic ou cases) pour les grouper.');
        return;
      }
      const existingGroups = new Set(
        assetParts.map((p) => p.group?.trim()).filter((g): g is string => Boolean(g))
      );
      let finalName = (explicitName ?? groupNameDraft).trim();
      if (!finalName) {
        let idx = existingGroups.size + 1;
        while (existingGroups.has(`Groupe ${idx}`)) idx++;
        finalName = `Groupe ${idx}`;
      }
      const idSet = new Set(selectedPartIds);
      commitParts((prev) =>
        prev.map((p) => (idSet.has(p.id) ? { ...p, group: finalName } : p))
      );
      setGroupNameDraft(finalName);
      setCollapsedGroups((prev) => ({ ...prev, [finalName]: false }));
      showNotice(`${selectedPartIds.length} pièces regroupées dans « ${finalName} ».`);
    },
    [selectedPartIds, assetParts, groupNameDraft, commitParts, showNotice]
  );

  const handleUngroupSelected = useCallback(() => {
    if (selectedPartIds.length === 0) return;
    const idSet = new Set(selectedPartIds);
    commitParts((prev) => prev.map((p) => (idSet.has(p.id) ? { ...p, group: undefined } : p)));
    setGroupNameDraft('');
    showNotice('Pièces dégroupées.');
  }, [selectedPartIds, commitParts, showNotice]);

  const handleRenameGroup = (oldName: string, newName: string) => {
    const clean = newName.trim();
    if (!clean || clean === oldName) return;
    commitParts((prev) =>
      prev.map((p) => ((p.group?.trim() || '') === oldName ? { ...p, group: clean } : p))
    );
    showNotice(`Groupe renommé en « ${clean} ».`);
  };

  const handleDuplicateSelection = useCallback(
    (targetParts?: CustomAssetPart[]) => {
      const source = targetParts ?? selectedParts;
      if (source.length === 0) return;
      const stamp = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const singleGroup =
        source.length > 1 && source[0].group && source.every((p) => p.group === source[0].group)
          ? `${source[0].group} (copie)`
          : undefined;
      const copies: CustomAssetPart[] = source.map((p, i) => ({
        ...p,
        id: `part-${stamp}-${i}`,
        label: source.length === 1 ? `${p.label} (copie)` : p.label,
        x: Number((p.x + (source.length === 1 ? 0.5 : 0.9)).toFixed(2)),
        group: singleGroup ?? p.group,
        mirrorId: undefined,
      }));
      commitParts((prev) => [...prev, ...copies]);
      setSelectedPartIds(copies.map((c) => c.id));
      showNotice(
        copies.length > 1 ? `${copies.length} pièces dupliquées.` : 'Pièce dupliquée.'
      );
    },
    [selectedParts, commitParts, showNotice]
  );

  const handleMirrorSelection = useCallback(
    (axis: 'x' | 'z', targetParts?: CustomAssetPart[]) => {
      const source = targetParts ?? selectedParts;
      if (source.length === 0) return;
      const stamp = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const isSameGroup =
        source.length > 1 && source[0].group && source.every((p) => p.group === source[0].group);
      const mirrorGroup = isSameGroup
        ? `${source[0].group} (Miroir ${axis.toUpperCase()})`
        : undefined;
      const mirrored = source.map((p, i) => {
        const m = createMirroredPart(p, axis);
        return {
          ...m,
          id: `part-${stamp}-m-${i}`,
          group: mirrorGroup ?? m.group,
        };
      });
      commitParts((prev) => [...prev, ...mirrored]);
      setSelectedPartIds(mirrored.map((m) => m.id));
      showNotice(
        mirrored.length > 1
          ? `Groupe miroir ${axis.toUpperCase()} créé (${mirrored.length} pièces).`
          : `Copie miroir ${axis.toUpperCase()} créée.`
      );
    },
    [selectedParts, commitParts, showNotice]
  );

  const handleNudgeSelection = (axis: 'x' | 'y' | 'z', delta: number) => {
    if (selectedPartIds.length === 0) return;
    const idSet = new Set(selectedPartIds);
    commitParts((prev) =>
      prev.map((p) => {
        if (!idSet.has(p.id) || p.locked) return p;
        const val = axis === 'y' ? Math.max(0, p.y + delta) : p[axis] + delta;
        return { ...p, [axis]: Number(val.toFixed(2)) };
      })
    );
  };

  const handleGroundIds = (ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const targets = assetParts.filter((p) => idSet.has(p.id) && p.visible !== false);
    if (targets.length === 0) return;
    let minY = Infinity;
    for (const p of targets) {
      const isWheelSideways =
        (p.shape === 'tire' || p.shape === 'rim' || p.shape === 'cylinder' || p.shape === 'axle') &&
        Math.max(Math.abs(Math.sin(p.rotX ?? 0)), Math.abs(Math.sin(p.rotZ ?? 0))) > 0.5;
      const bottom =
        p.shape === 'roof_gable' || p.shape === 'arch' || p.shape === 'fender'
          ? p.y
          : p.y - (isWheelSideways ? Math.max(p.w, p.d) / 2 : p.h / 2);
      if (bottom < minY) minY = bottom;
    }
    if (!Number.isFinite(minY) || Math.abs(minY) < 0.01) return;
    commitParts((prev) =>
      prev.map((p) =>
        idSet.has(p.id) ? { ...p, y: Number(Math.max(0, p.y - minY).toFixed(2)) } : p
      )
    );
    showNotice('Sélection posée au sol.');
  };

  const handleDeleteIds = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      commitParts((prev) => {
        const next = prev.filter((p) => !idSet.has(p.id) || p.locked);
        if (next.length === 0) {
          showNotice('Le modèle doit conserver au moins une pièce.');
          return prev;
        }
        setSelectedPartIds((curr) => {
          const filtered = curr.filter((id) => !idSet.has(id));
          return filtered.length > 0 ? filtered : [next[0].id];
        });
        return next;
      });
    },
    [commitParts, showNotice]
  );

  const handleAddPart = (shape: CustomAssetPartShape = 'box') => {
    const defaults: Record<
      CustomAssetPartShape,
      { label: string; w: number; h: number; d: number; y: number; rotZ?: number; mat: CustomAssetMaterial; color: string; detail?: number }
    > = {
      box: { label: 'Bloc', w: 1.2, h: 1.2, d: 1.2, y: 0.6, mat: 'plastic', color: assetPrimaryColor || '#38bdf8' },
      cylinder: { label: 'Cylindre', w: 1.0, h: 1.2, d: 1.0, y: 0.6, mat: 'metal', color: '#94a3b8' },
      cone: { label: 'Cône', w: 1.2, h: 1.4, d: 1.2, y: 0.7, mat: 'matte', color: '#f59e0b' },
      sphere: { label: 'Sphère', w: 1.0, h: 1.0, d: 1.0, y: 0.8, mat: 'plastic', color: '#38bdf8' },
      wedge: { label: 'Biseau / Rampe', w: 1.6, h: 0.6, d: 1.2, y: 0.3, mat: 'plastic', color: '#ef4444' },
      dome: { label: 'Dôme', w: 1.6, h: 0.9, d: 1.6, y: 0.9, mat: 'metal', color: '#cbd5e1' },
      tire: { label: 'Pneu', w: 1.1, h: 0.44, d: 1.1, y: 0.55, rotZ: Math.PI / 2, mat: 'rubber', color: '#15181c', detail: 14 },
      rim: { label: 'Jante', w: 0.68, h: 0.38, d: 0.68, y: 0.55, rotZ: Math.PI / 2, mat: 'chrome', color: '#e2e8f0', detail: 6 },
      axle: { label: 'Essieu', w: 0.14, h: 2.2, d: 0.14, y: 0.55, rotZ: Math.PI / 2, mat: 'chrome', color: '#94a3b8' },
      fender: { label: 'Garde-boue', w: 1.3, h: 0.55, d: 0.5, y: 0.7, mat: 'plastic', color: '#ef4444' },
      roof_gable: { label: 'Toit pointu', w: 3.0, h: 1.3, d: 2.6, y: 2.0, mat: 'matte', color: '#b45309' },
      arch: { label: 'Arche', w: 2.8, h: 1.5, d: 0.5, y: 1.5, mat: 'stone', color: '#e2d9c5' },
      window_panel: { label: 'Fenêtre', w: 1.1, h: 1.0, d: 0.14, y: 1.4, mat: 'glass', color: '#38bdf8' },
      door_panel: { label: 'Porte', w: 0.95, h: 1.9, d: 0.16, y: 0.95, mat: 'wood', color: '#78350f' },
    };
    const cfg = defaults[shape];
    const newPart: CustomAssetPart = {
      id: `part-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      label: `${cfg.label} ${assetParts.length + 1}`,
      shape,
      x: 0,
      y: cfg.y,
      z: 0,
      w: cfg.w,
      h: cfg.h,
      d: cfg.d,
      rotX: 0,
      rotY: 0,
      rotZ: cfg.rotZ ?? 0,
      color: cfg.color,
      material: cfg.mat,
      visible: true,
      locked: false,
      group: sharedGroupName || undefined,
      detail: cfg.detail,
    };
    commitParts((prev) => [...prev, newPart]);
    setSelectedPartIds([newPart.id]);
  };

  const handleAddWheelPreset = (presetId: 'city' | 'sport' | 'suv' | 'moto') => {
    const preset = WHEEL_PRESETS.find((w) => w.id === presetId);
    if (!preset) return;
    const existingWheels = assetParts.filter((p) => p.shape === 'tire').length;
    const side = existingWheels % 2 === 0 ? -1.1 : 1.1;
    const axleZ = existingWheels >= 2 ? -1.25 : existingWheels === 0 ? 0 : 1.25;
    const groupName = `Roue ${existingWheels + 1}`;
    const wheelParts = buildWheelAssemblyParts(preset, existingWheels === 0 ? 0 : side, axleZ, groupName);
    commitParts((prev) => [...prev, ...wheelParts]);
    setSelectedPartIds(wheelParts.map((p) => p.id));
    showNotice(`${groupName} (${preset.label}) ajoutée et groupée.`);
  };

  // Keyboard shortcuts
  useEffect(() => {
    if (kind === 'character') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && key === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && key === 'g') {
        e.preventDefault();
        if (e.shiftKey) handleUngroupSelected();
        else handleGroupSelected();
      } else if ((e.ctrlKey || e.metaKey) && key === 'a') {
        e.preventDefault();
        setSelectedPartIds(assetParts.map((p) => p.id));
      } else if (key === 'g' && !e.ctrlKey && !e.metaKey) {
        setGizmoMode('translate');
      } else if (key === 'r' && !e.ctrlKey && !e.metaKey) {
        setGizmoMode('rotate');
      } else if (key === 's' && !e.ctrlKey && !e.metaKey) {
        setGizmoMode('scale');
      } else if (e.shiftKey && key === 'd' && selectedPartIds.length > 0) {
        e.preventDefault();
        handleDuplicateSelection();
      } else if ((key === 'delete' || key === 'backspace') && selectedPartIds.length > 0) {
        e.preventDefault();
        handleDeleteIds(selectedPartIds);
      } else if (key === 'escape') {
        setSelectedPartIds([]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    kind,
    assetParts,
    selectedPartIds,
    handleUndo,
    handleRedo,
    handleGroupSelected,
    handleUngroupSelected,
    handleDuplicateSelection,
    handleDeleteIds,
  ]);

  const handleSaveAsset = () => {
    const category: CustomAssetCategory = kind === 'house' ? 'house' : 'object';
    const cleanName =
      assetName.trim() || (category === 'house' ? 'Maison perso' : 'Objet perso');
    const primary = assetParts[0]?.color ?? assetPrimaryColor;
    const thumbnailDataUrl = previewRef.current?.captureThumbnail();
    const record: SavedAssetRecord = {
      id: editingAssetId ?? `lib-asset-${Date.now()}`,
      name: cleanName,
      category,
      subCategory: assetSubCategory,
      primaryColor: primary,
      savedAt: Date.now(),
      parts: cloneParts(assetParts),
      thumbnailDataUrl,
    };
    onSaveAsset(record);
    setEditingAssetId(record.id);
    showNotice(`« ${cleanName} » enregistré avec miniature 3D.`);
  };

  const handleLoadAsset = (rec: SavedAssetRecord) => {
    setKind(rec.category);
    const cloned = cloneParts(rec.parts);
    setAssetName(rec.name);
    setAssetPrimaryColor(rec.primaryColor);
    setAssetSubCategory(rec.subCategory ?? (rec.category === 'house' ? 'building' : 'prop'));
    setAssetParts(cloned);
    setSelectedPartIds(cloned[0] ? [cloned[0].id] : []);
    setEditingAssetId(rec.id);
    setUndoStack([]);
    setRedoStack([]);
  };

  // JSON Export & Import
  const handleExportCurrentJson = () => {
    const category: CustomAssetCategory = kind === 'house' ? 'house' : 'object';
    const payload = {
      format: 'neobloc-asset-v1',
      name: assetName.trim() || 'modele-neobloc',
      category,
      subCategory: assetSubCategory,
      primaryColor: assetParts[0]?.color ?? assetPrimaryColor,
      parts: assetParts,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${payload.name.toLowerCase().replace(/[^a-z0-9-_]+/gi, '-')}.neobloc.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('Modèle exporté en JSON.');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        name?: string;
        category?: CustomAssetCategory;
        subCategory?: CustomAssetSubCategory;
        primaryColor?: string;
        parts?: CustomAssetPart[];
      };
      if (!Array.isArray(parsed.parts) || parsed.parts.length === 0) {
        showNotice('Fichier JSON invalide : aucune pièce 3D trouvée.');
        return;
      }
      const nextKind: CustomAssetCategory = parsed.category === 'house' ? 'house' : 'object';
      const sanitizedParts: CustomAssetPart[] = parsed.parts.map((p, idx) => ({
        id: `part-imp-${Date.now()}-${idx}`,
        label: String(p.label ?? `Pièce ${idx + 1}`),
        shape: (p.shape ?? 'box') as CustomAssetPartShape,
        x: Number(p.x) || 0,
        y: Number(p.y) || 0,
        z: Number(p.z) || 0,
        w: Math.max(0.05, Number(p.w) || 1),
        h: Math.max(0.05, Number(p.h) || 1),
        d: Math.max(0.05, Number(p.d) || 1),
        rotX: Number(p.rotX) || 0,
        rotY: Number(p.rotY) || 0,
        rotZ: Number(p.rotZ) || 0,
        color: typeof p.color === 'string' ? p.color : '#f59e0b',
        material: (p.material ?? 'matte') as CustomAssetMaterial,
        visible: p.visible !== false,
        locked: Boolean(p.locked),
        group: typeof p.group === 'string' && p.group.trim() ? p.group.trim() : undefined,
        detail: typeof p.detail === 'number' ? p.detail : undefined,
      }));
      setKind(nextKind);
      setAssetName(parsed.name || file.name.replace(/\.json$/i, ''));
      setAssetPrimaryColor(parsed.primaryColor || sanitizedParts[0].color);
      setAssetSubCategory(parsed.subCategory ?? (nextKind === 'house' ? 'building' : 'prop'));
      setAssetParts(sanitizedParts);
      setSelectedPartIds([sanitizedParts[0].id]);
      setEditingAssetId(null);
      setUndoStack([]);
      setRedoStack([]);
      showNotice(`« ${parsed.name || file.name} » importé (${sanitizedParts.length} pièces).`);
    } catch {
      showNotice('Impossible de lire ce fichier JSON.');
    }
  };

  // Grouped outliner entries
  const groupedParts = useMemo(() => {
    const map = new Map<string, CustomAssetPart[]>();
    for (const part of assetParts) {
      const g = part.group?.trim() || 'Sans groupe';
      const list = map.get(g) ?? [];
      list.push(part);
      map.set(g, list);
    }
    return Array.from(map.entries());
  }, [assetParts]);

  const filteredBlueprints = ASSET_BLUEPRINTS.filter((b) =>
    kind === 'house' ? b.category === 'house' : b.category === 'object'
  );

  const visibleAssets = savedAssets.filter((a) => {
    if (libraryFilter === 'all') return true;
    if (libraryFilter === 'building') return a.category === 'house' || a.subCategory === 'building';
    if (libraryFilter === 'vehicle_wheel') {
      return (
        a.subCategory === 'vehicle' ||
        a.subCategory === 'wheel' ||
        a.parts.some((p) => p.shape === 'tire' || p.shape === 'rim')
      );
    }
    return (
      a.category === 'object' &&
      a.subCategory !== 'vehicle' &&
      a.subCategory !== 'wheel' &&
      !a.parts.some((p) => p.shape === 'tire')
    );
  });

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleImportJson}
        className="hidden"
      />

      {/* Mode Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-white/15 bg-[#101622] p-0.5">
          {[
            { id: 'object' as const, label: 'Pièces & Roues', icon: Box, count: savedAssets.filter((a) => a.category === 'object').length },
            { id: 'house' as const, label: 'Bâtiments', icon: Home, count: savedAssets.filter((a) => a.category === 'house').length },
            { id: 'character' as const, label: 'Personnage', icon: User, count: savedCharacters.length },
          ].map((tabItem) => {
            const Icon = tabItem.icon;
            const active = kind === tabItem.id;
            return (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => switchKind(tabItem.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-[#111318]'
                    : 'text-white/75 hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="whitespace-nowrap">{tabItem.label}</span>
                <span className={`font-mono text-[10px] ${active ? 'text-[#111318]/75' : 'text-white/45'}`}>
                  {tabItem.count}
                </span>
              </button>
            );
          })}
        </div>

        {feedback && (
          <div className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-200">
            {feedback}
          </div>
        )}
      </div>

      {kind === 'character' ? (
        /* TRUE 3-COLUMN 3D SOFTWARE LAYOUT FOR CHARACTERS TOO */
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[240px_minmax(0,1fr)_265px] xl:grid-cols-[270px_minmax(0,1fr)_295px]">
          {/* LEFT PANEL: Styles & Outfits */}
          <div className="flex max-h-[calc(100vh-190px)] min-h-[460px] flex-col gap-3 overflow-y-auto studio-scroll rounded-xl border border-white/15 bg-[#101622] p-3 text-xs">
            <div>
              <div className="mb-1.5 inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300/85">
                <Sparkles className="h-3 w-3" /> Styles rapides
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {QUICK_LOOKS.map((look) => (
                  <button
                    key={look.id}
                    type="button"
                    onClick={() => updateChar(look.patch)}
                    className="flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] hover:border-amber-400/70 hover:bg-amber-500/10 px-2 py-1.5 text-[10px] font-medium text-white/85 cursor-pointer"
                  >
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/30"
                      style={{ backgroundColor: look.swatch }}
                    />
                    <span className="truncate">{look.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-white/10 pt-2.5">
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/60">
                Tenue &amp; haut ({PATTERN_OPTIONS.length})
              </div>
              <div className="grid max-h-56 grid-cols-2 gap-1 overflow-y-auto studio-scroll pr-0.5">
                {PATTERN_OPTIONS.map((pt) => (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => handleSelectPattern(pt.id)}
                    className={`rounded border px-1.5 py-1.5 text-[10px] leading-tight cursor-pointer ${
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

            <div className="border-t border-white/10 pt-2.5">
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/60">
                Bas / Culotte / Robe
              </div>
              <div className="grid grid-cols-2 gap-1">
                {BOTTOM_STYLE_OPTIONS.map((b) => {
                  const active = (charDraft.bottomStyle ?? 'pants') === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => handleSelectBottom(b.id)}
                      className={`rounded border px-1.5 py-1.5 text-[10px] font-medium cursor-pointer ${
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
          </div>

          {/* CENTER: 3D CHARACTER VIEWPORT */}
          <div className="flex flex-col gap-2">
            <div className="h-[460px] md:h-[calc(100vh-242px)] min-h-[420px]">
              <CreationPreview3D mode="character" characterConfig={charDraft} />
            </div>
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/15 bg-[#101622] p-2.5">
              <input
                type="text"
                value={charDraft.name}
                onChange={(e) => updateChar({ name: e.target.value })}
                placeholder="Nom du personnage"
                className="min-w-[140px] flex-1 rounded-lg border border-white/15 bg-black/40 px-3 py-1.5 text-xs text-white placeholder:text-white/40 focus:border-amber-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleResetChar}
                title="Nouveau personnage"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/15 bg-white/[0.06] px-2.5 text-xs font-medium text-white/80 hover:bg-white/[0.12] hover:text-white cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleSaveChar}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 text-xs font-bold text-[#111318] hover:bg-amber-400 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{editingCharId ? 'Mettre à jour' : 'Enregistrer'}</span>
              </button>
            </div>
          </div>

          {/* RIGHT PANEL: Accessories & Free Colors */}
          <div className="max-h-[calc(100vh-190px)] min-h-[460px] overflow-y-auto studio-scroll rounded-xl border border-white/15 bg-[#101622] p-3 space-y-3 text-xs">
            <div className="border-b border-white/10 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
              Accessoires &amp; Couleurs
            </div>
            <div className="grid grid-cols-1 gap-2">
              <div>
                <label className="mb-1 block text-[10px] text-white/60">Coiffure</label>
                <select
                  value={charDraft.hairStyle}
                  onChange={(e) => updateChar({ hairStyle: e.target.value as CharacterConfig['hairStyle'] })}
                  className="w-full rounded-md border border-white/15 bg-[#161c2c] px-2 py-1 text-xs text-white"
                >
                  {HAIR_OPTIONS.map((h) => (
                    <option key={h.id} value={h.id}>{h.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] text-white/60">Couronne / Chapeau</label>
                <select
                  value={charDraft.hat}
                  onChange={(e) => updateChar({ hat: e.target.value as CharacterConfig['hat'] })}
                  className="w-full rounded-md border border-white/15 bg-[#161c2c] px-2 py-1 text-xs text-white"
                >
                  {HAT_OPTIONS.map((h) => (
                    <option key={h.id} value={h.id}>{h.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] text-white/60">Lunettes</label>
                <select
                  value={charDraft.glasses}
                  onChange={(e) => updateChar({ glasses: e.target.value as CharacterConfig['glasses'] })}
                  className="w-full rounded-md border border-white/15 bg-[#161c2c] px-2 py-1 text-xs text-white"
                >
                  {GLASSES_OPTIONS.map((g) => (
                    <option key={g.id} value={g.id}>{g.label}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="mb-1 block text-[10px] text-white/60">Main</label>
                  <select
                    value={charDraft.prop}
                    onChange={(e) => updateChar({ prop: e.target.value as CharacterConfig['prop'] })}
                    className="w-full rounded-md border border-white/15 bg-[#161c2c] px-1.5 py-1 text-[11px] text-white"
                  >
                    {PROP_OPTIONS.map((p) => (
                      <option key={p.id} value={p.id}>{p.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-white/60">Expression</label>
                  <select
                    value={charDraft.expression}
                    onChange={(e) => updateChar({ expression: e.target.value as CharacterConfig['expression'] })}
                    className="w-full rounded-md border border-white/15 bg-[#161c2c] px-1.5 py-1 text-[11px] text-white"
                  >
                    {EXPRESSION_OPTIONS.map((ex) => (
                      <option key={ex.id} value={ex.id}>{ex.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="block pt-0.5">
                <div className="mb-0.5 flex justify-between text-[10px] text-white/60">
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
                  className="w-full accent-amber-500"
                />
              </label>
            </div>

            <div className="space-y-2.5 border-t border-white/10 pt-2.5">
              <ColorField label="Tenue principale" value={charDraft.shirtColor} palette={SHIRT_PALETTE} onChange={(c) => updateChar({ shirtColor: c })} />
              <ColorField label="Accent" value={charDraft.shirtAccentColor} palette={SHIRT_PALETTE} onChange={(c) => updateChar({ shirtAccentColor: c })} />
              <ColorField label="Bas / Robe" value={charDraft.pantsColor} palette={PANTS_PALETTE} onChange={(c) => updateChar({ pantsColor: c })} />
              <ColorField label="Peau" value={charDraft.skinColor} palette={SKIN_PALETTE} onChange={(c) => updateChar({ skinColor: c })} />
              <ColorField label="Cheveux" value={charDraft.hairColor} palette={HAIR_COLOR_PALETTE} onChange={(c) => updateChar({ hairColor: c })} />
              <ColorField label="Chaussures" value={charDraft.shoeColor} palette={SHOE_PALETTE} onChange={(c) => updateChar({ shoeColor: c })} />
            </div>

            <div className="space-y-2 border-t border-white/10 pt-2.5">
              <div className="flex items-center justify-between">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  Moteur 3D &amp; Sculpture
                </div>
                <span className="text-[10px] text-white/50">
                  {(charDraft.sculptEdits?.length ?? 0)} retouche(s)
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => updateChar({ engineMode: 'moonmotor' })}
                  className={`rounded-md border px-2 py-1 text-[10px] font-semibold cursor-pointer ${
                    (charDraft.engineMode ?? 'moonmotor') === 'moonmotor'
                      ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/12 bg-white/5 text-white/65 hover:bg-white/10'
                  }`}
                >
                  Moonmotor (Pro)
                </button>
                <button
                  type="button"
                  onClick={() => updateChar({ engineMode: 'classic' })}
                  className={`rounded-md border px-2 py-1 text-[10px] font-semibold cursor-pointer ${
                    charDraft.engineMode === 'classic'
                      ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                      : 'border-white/12 bg-white/5 text-white/65 hover:bg-white/10'
                  }`}
                >
                  Classique
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {[
                  { label: 'Affiner nez', part: 'nose', brush: 'pinch', pos: [0, 0.02, 0.92] as [number, number, number], radius: 0.3, strength: 0.3 },
                  { label: 'Mâchoire', part: 'jaw', brush: 'carve', pos: [0.58, -0.52, 0.34] as [number, number, number], radius: 0.42, strength: 0.26 },
                  { label: 'Joues +', part: 'cheeks', brush: 'inflate', pos: [0.62, -0.05, 0.65] as [number, number, number], radius: 0.42, strength: 0.24 },
                  { label: 'Lèvres +', part: 'mouth', brush: 'inflate', pos: [0, -0.34, 0.88] as [number, number, number], radius: 0.26, strength: 0.25 },
                  { label: 'Lisser', part: 'face', brush: 'smooth', pos: [0, 0.05, 0.85] as [number, number, number], radius: 1.0, strength: 0.48 },
                  { label: 'Reset sculpt', part: 'reset', brush: 'smooth', pos: [0, 0, 0] as [number, number, number], radius: 0.5, strength: 0.2 },
                ].map((act) => (
                  <button
                    key={act.label}
                    type="button"
                    onClick={() => {
                      if (act.part === 'reset') {
                        updateChar({ sculptEdits: [] });
                        return;
                      }
                      const nextStroke = {
                        id: `sc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                        part: act.part,
                        brush: act.brush as 'pinch' | 'carve' | 'inflate' | 'smooth',
                        pos: act.pos,
                        radius: act.radius,
                        strength: act.strength,
                        falloff: 'smooth' as const,
                        symmetryX: true,
                        normalized: true,
                        label: act.label,
                      };
                      updateChar({
                        engineMode: 'moonmotor',
                        sculptEdits: [...(charDraft.sculptEdits ?? []), nextStroke],
                      });
                    }}
                    className="rounded-md border border-white/12 bg-white/5 px-1.5 py-1 text-[10px] text-white/80 hover:border-sky-400/50 hover:bg-sky-500/15 hover:text-sky-200 cursor-pointer"
                  >
                    {act.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 border-t border-white/10 pt-2.5">
              <div className="flex items-center justify-between">
                <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  Morphologie &amp; Visage
                </div>
                <button
                  type="button"
                  onClick={() => updateChar({ morph: undefined })}
                  className="text-[10px] text-white/50 hover:text-amber-300 cursor-pointer"
                >
                  Réinitialiser
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="mb-1 block text-[10px] text-white/60">Corps</label>
                  <select
                    value={charDraft.morph?.bodyBuild ?? 'auto'}
                    onChange={(e) => updateMorph({ bodyBuild: e.target.value as CharacterMorphConfig['bodyBuild'] })}
                    className="w-full rounded-md border border-white/15 bg-[#161c2c] px-1.5 py-1 text-[10px] text-white"
                  >
                    {BODY_BUILD_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-white/60">Visage</label>
                  <select
                    value={charDraft.morph?.headShape ?? 'oval'}
                    onChange={(e) => updateMorph({ headShape: e.target.value as CharacterMorphConfig['headShape'] })}
                    className="w-full rounded-md border border-white/15 bg-[#161c2c] px-1.5 py-1 text-[10px] text-white"
                  >
                    {HEAD_SHAPE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-white/60">Nez</label>
                  <select
                    value={charDraft.morph?.noseShape ?? 'button'}
                    onChange={(e) => updateMorph({ noseShape: e.target.value as CharacterMorphConfig['noseShape'] })}
                    className="w-full rounded-md border border-white/15 bg-[#161c2c] px-1.5 py-1 text-[10px] text-white"
                  >
                    {NOSE_SHAPE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-white/60">Barbe</label>
                  <select
                    value={charDraft.morph?.facialHair ?? 'none'}
                    onChange={(e) => updateMorph({ facialHair: e.target.value as CharacterMorphConfig['facialHair'] })}
                    className="w-full rounded-md border border-white/15 bg-[#161c2c] px-1.5 py-1 text-[10px] text-white"
                  >
                    {FACIAL_HAIR_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="mb-1 block text-[10px] text-white/60">Détail peau</label>
                  <select
                    value={charDraft.morph?.skinDetail ?? 'none'}
                    onChange={(e) => updateMorph({ skinDetail: e.target.value as CharacterMorphConfig['skinDetail'] })}
                    className="w-full rounded-md border border-white/15 bg-[#161c2c] px-1.5 py-1 text-[10px] text-white"
                  >
                    {SKIN_DETAIL_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <ColorField
                label="Couleur des yeux"
                value={charDraft.morph?.eyeColor ?? '#3b2112'}
                palette={EYE_COLOR_PALETTE}
                onChange={(c) => updateMorph({ eyeColor: c })}
              />

              <div className="space-y-1.5 pt-0.5">
                {(
                  [
                    { key: 'eyeSize', label: 'Taille yeux', min: 0.75, max: 1.35 },
                    { key: 'browThickness', label: 'Sourcils', min: 0.6, max: 1.5 },
                    { key: 'earSize', label: 'Oreilles', min: 0.7, max: 1.55 },
                    { key: 'noseSize', label: 'Taille nez', min: 0.75, max: 1.4 },
                    { key: 'jawWidth', label: 'Mâchoire', min: 0.75, max: 1.3 },
                    { key: 'lipFullness', label: 'Lèvres', min: 0.75, max: 1.4 },
                    { key: 'shoulderWidth', label: 'Épaules', min: 0.8, max: 1.28 },
                    { key: 'waistRatio', label: 'Taille (buste)', min: 0.75, max: 1.25 },
                    { key: 'hipWidth', label: 'Hanches', min: 0.8, max: 1.28 },
                    { key: 'legLength', label: 'Long. jambes', min: 0.85, max: 1.2 },
                    { key: 'neckLength', label: 'Long. cou', min: 0.8, max: 1.25 },
                  ] as const
                ).map((s) => {
                  const val = charDraft.morph?.[s.key] ?? 1.0;
                  return (
                    <label key={s.key} className="block">
                      <div className="mb-0.5 flex justify-between text-[10px] text-white/60">
                        <span>{s.label}</span>
                        <span className="font-mono text-white/80">{val.toFixed(2)}×</span>
                      </div>
                      <input
                        type="range"
                        min={s.min}
                        max={s.max}
                        step={0.02}
                        value={val}
                        onChange={(e) => updateMorph({ [s.key]: Number(e.target.value) })}
                        className="w-full accent-sky-400"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* TRUE FULL-WIDTH 3-COLUMN BLENDER / 3D SOFTWARE WORKBENCH */
        <div className="space-y-2.5">
          {/* Compact Top Toolbar */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/15 bg-[#101622] px-2.5 py-1.5">
            {/* Gizmo G/R/S */}
            <div className="flex items-center gap-1 border-r border-white/12 pr-2">
              {(
                [
                  { id: 'translate', label: 'Déplacer', key: 'G', icon: Move },
                  { id: 'rotate', label: 'Pivoter', key: 'R', icon: RotateCw },
                  { id: 'scale', label: 'Échelle', key: 'S', icon: Maximize2 },
                ] as const
              ).map((tool) => {
                const Icon = tool.icon;
                const active = gizmoMode === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setGizmoMode(tool.id)}
                    title={`${tool.label} (${tool.key})`}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                      active
                        ? 'bg-amber-500 text-[#111318]'
                        : 'bg-white/[0.05] text-white/75 hover:bg-white/[0.12] hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden lg:inline">{tool.label}</span>
                    <span className={`font-mono text-[9px] ${active ? 'text-[#111318]/70' : 'text-white/40'}`}>
                      {tool.key}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Grouping buttons directly in toolbar */}
            <div className="flex items-center gap-1 border-r border-white/12 pr-2">
              <button
                type="button"
                onClick={() => handleGroupSelected()}
                disabled={selectedPartIds.length < 2}
                title="Grouper les éléments sélectionnés (Ctrl+G)"
                className="inline-flex items-center gap-1 rounded-md border border-sky-400/35 bg-sky-500/15 px-2 py-1 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-35 cursor-pointer"
              >
                <FolderPlus className="h-3.5 w-3.5" /> Grouper
              </button>
              <button
                type="button"
                onClick={handleUngroupSelected}
                disabled={selectedPartIds.length === 0 || !selectedParts.some((p) => p.group)}
                title="Dégrouper la sélection (Ctrl+Shift+G)"
                className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/[0.05] px-2 py-1 text-[10px] font-semibold text-white/80 hover:bg-white/[0.12] disabled:opacity-35 cursor-pointer"
              >
                <Ungroup className="h-3.5 w-3.5" /> Dégrouper
              </button>
            </div>

            {/* Space / Snap / Grid */}
            <div className="flex items-center gap-1 border-r border-white/12 pr-2">
              <button
                type="button"
                onClick={() => setGizmoSpace((s) => (s === 'world' ? 'local' : 'world'))}
                className="rounded-md border border-white/12 bg-black/35 px-2 py-1 text-[10px] font-semibold text-white/80 hover:border-amber-400/50 cursor-pointer"
              >
                {gizmoSpace === 'world' ? 'Monde' : 'Local'}
              </button>
              <select
                value={snapStep}
                onChange={(e) => setSnapStep(Number(e.target.value))}
                title="Aimantation grille"
                className="rounded-md border border-white/12 bg-[#161c2c] px-1.5 py-1 font-mono text-[10px] text-white/85"
              >
                <option value={0}>Libre</option>
                <option value={0.05}>0.05m</option>
                <option value={0.1}>0.1m</option>
                <option value={0.25}>0.25m</option>
              </select>
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                title="Afficher / masquer la grille"
                className={`flex h-6 w-6 items-center justify-center rounded border cursor-pointer ${
                  showGrid
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                    : 'border-white/12 bg-black/35 text-white/55'
                }`}
              >
                <Grid3X3 className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Mirror & Ground */}
            {selectedPartIds.length > 0 && (
              <div className="flex items-center gap-1 border-r border-white/12 pr-2">
                <button
                  type="button"
                  onClick={() => handleMirrorSelection('x')}
                  title="Miroir X de la sélection / du groupe"
                  className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/[0.05] px-2 py-1 text-[10px] font-semibold text-white/80 hover:border-sky-400/60 hover:text-sky-200 cursor-pointer"
                >
                  <FlipHorizontal2 className="h-3 w-3" /> X
                </button>
                <button
                  type="button"
                  onClick={() => handleMirrorSelection('z')}
                  title="Miroir Z de la sélection / du groupe"
                  className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/[0.05] px-2 py-1 text-[10px] font-semibold text-white/80 hover:border-sky-400/60 hover:text-sky-200 cursor-pointer"
                >
                  <FlipHorizontal2 className="h-3 w-3 rotate-90" /> Z
                </button>
                <button
                  type="button"
                  onClick={() => handleGroundIds(assetParts.map((p) => p.id))}
                  title="Poser tout le modèle au sol"
                  className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/[0.05] px-2 py-1 text-[10px] font-semibold text-white/80 hover:border-emerald-400/60 hover:text-emerald-200 cursor-pointer"
                >
                  <ArrowDownToLine className="h-3 w-3" /> Sol
                </button>
              </div>
            )}

            {/* Undo / Redo / JSON */}
            <div className="ml-auto flex items-center gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                title="Annuler (Ctrl+Z)"
                className="flex h-6 w-6 items-center justify-center rounded border border-white/12 bg-white/[0.05] text-white/80 hover:bg-white/[0.12] disabled:opacity-30 cursor-pointer"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                title="Rétablir (Ctrl+Y)"
                className="flex h-6 w-6 items-center justify-center rounded border border-white/12 bg-white/[0.05] text-white/80 hover:bg-white/[0.12] disabled:opacity-30 cursor-pointer"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleExportCurrentJson}
                title="Exporter en JSON"
                className="inline-flex h-6 items-center gap-1 rounded border border-white/12 bg-white/[0.05] px-2 text-[10px] font-semibold text-white/80 hover:bg-white/[0.12] cursor-pointer"
              >
                <Download className="h-3 w-3" /> JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Importer un JSON"
                className="inline-flex h-6 items-center gap-1 rounded border border-white/12 bg-white/[0.05] px-2 text-[10px] font-semibold text-white/80 hover:bg-white/[0.12] cursor-pointer"
              >
                <Upload className="h-3 w-3" /> Importer
              </button>
            </div>
          </div>

          {/* LOCKED 3-COLUMN WORKBENCH: LEFT OUTLINER | CENTER 3D VIEWPORT | RIGHT INSPECTOR */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[245px_minmax(0,1fr)_265px] xl:grid-cols-[275px_minmax(0,1fr)_295px]">
            {/* LEFT DOCKED PANEL: Add / Outliner / Groups / Blueprints */}
            <div className="flex max-h-[calc(100vh-215px)] min-h-[480px] flex-col gap-2.5 overflow-y-auto studio-scroll rounded-xl border border-white/15 bg-[#101622] p-2.5 text-xs">
              {kind === 'object' && (
                <div>
                  <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300/90">
                    <CircleDot className="h-3 w-3" /> Roue complète (groupée)
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {WHEEL_PRESETS.map((wp) => (
                      <button
                        key={wp.id}
                        type="button"
                        onClick={() => handleAddWheelPreset(wp.id)}
                        title={wp.desc}
                        className="flex flex-col items-start rounded border border-white/12 bg-black/30 px-2 py-1 text-left hover:border-amber-400/70 hover:bg-amber-500/10 cursor-pointer"
                      >
                        <span className="text-[10px] font-semibold text-white">{wp.label}</span>
                        <span className="font-mono text-[9px] text-white/45">{wp.spokes} rayons</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className={kind === 'object' ? 'border-t border-white/10 pt-2' : ''}>
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-white/60">
                  Ajouter une pièce
                </div>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { id: 'box', label: 'Bloc' },
                      { id: 'tire', label: 'Pneu' },
                      { id: 'rim', label: 'Jante' },
                      { id: 'axle', label: 'Essieu' },
                      { id: 'fender', label: 'Aile' },
                      { id: 'wedge', label: 'Biseau' },
                      { id: 'cylinder', label: 'Cyl.' },
                      { id: 'dome', label: 'Dôme' },
                      { id: 'roof_gable', label: 'Toit' },
                      { id: 'window_panel', label: 'Fenêtre' },
                      { id: 'door_panel', label: 'Porte' },
                      { id: 'arch', label: 'Arche' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleAddPart(item.id)}
                      className="inline-flex items-center gap-0.5 rounded border border-white/12 bg-white/[0.05] px-1.5 py-0.5 text-[10px] font-medium text-white/80 hover:border-amber-400/60 hover:bg-amber-500/15 hover:text-amber-100 cursor-pointer"
                    >
                      <Plus className="h-2.5 w-2.5" />
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* OUTLINER WITH REAL GROUPS & MULTI-SELECTION */}
              <div className="flex-1 border-t border-white/10 pt-2">
                <div className="mb-1.5 flex items-center justify-between gap-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-white/60">
                    Outliner ({assetParts.length})
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSelectedPartIds(assetParts.map((p) => p.id))}
                      className="rounded px-1 text-[9px] text-white/55 hover:bg-white/10 hover:text-white cursor-pointer"
                    >
                      Tout
                    </button>
                    {selectedPartIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedPartIds([])}
                        className="rounded px-1 text-[9px] text-white/55 hover:bg-white/10 hover:text-white cursor-pointer"
                      >
                        Aucun
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2 max-h-[260px] overflow-y-auto studio-scroll pr-0.5">
                  {groupedParts.map(([groupName, items]) => {
                    const isRealGroup = groupName !== 'Sans groupe';
                    const isCollapsed = Boolean(collapsedGroups[groupName]);
                    const allSelected = items.every((p) => selectedPartIds.includes(p.id));
                    const anyHidden = items.every((p) => p.visible === false);
                    const allLocked = items.every((p) => p.locked);
                    return (
                      <div key={groupName} className="rounded-lg border border-white/10 bg-black/20 p-1">
                        {/* Group Header Row */}
                        <div
                          className={`flex items-center gap-1 rounded px-1 py-1 ${
                            allSelected ? 'bg-amber-500/20' : 'hover:bg-white/[0.05]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedGroups((prev) => ({
                                ...prev,
                                [groupName]: !prev[groupName],
                              }))
                            }
                            className="p-0.5 text-white/50 hover:text-white cursor-pointer"
                            title={isCollapsed ? 'Déplier' : 'Replier'}
                          >
                            {isCollapsed ? (
                              <ChevronRight className="h-3 w-3" />
                            ) : (
                              <ChevronDown className="h-3 w-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) =>
                              handleSelectGroup(groupName, items, e.ctrlKey || e.metaKey || e.shiftKey)
                            }
                            className="flex min-w-0 flex-1 items-center gap-1 text-left cursor-pointer"
                            title="Cliquer pour sélectionner tout le groupe"
                          >
                            <span
                              className={`truncate text-[10px] font-bold ${
                                isRealGroup ? 'text-sky-200' : 'text-white/55'
                              }`}
                            >
                              {groupName}
                            </span>
                            <span className="font-mono text-[9px] text-white/40">
                              ({items.length})
                            </span>
                          </button>
                          {isRealGroup && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleDuplicateSelection(items)}
                                title="Dupliquer tout le groupe"
                                className="p-0.5 text-white/40 hover:text-white cursor-pointer"
                              >
                                <Copy className="h-2.5 w-2.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMirrorSelection('x', items)}
                                title="Miroir X de tout le groupe"
                                className="p-0.5 text-white/40 hover:text-sky-300 cursor-pointer"
                              >
                                <FlipHorizontal2 className="h-2.5 w-2.5" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const ids = new Set(items.map((x) => x.id));
                              commitParts((prev) =>
                                prev.map((p) => (ids.has(p.id) ? { ...p, visible: anyHidden } : p))
                              );
                            }}
                            title={anyHidden ? 'Afficher le groupe' : 'Masquer le groupe'}
                            className="p-0.5 text-white/40 hover:text-white cursor-pointer"
                          >
                            {anyHidden ? <EyeOff className="h-2.5 w-2.5" /> : <Eye className="h-2.5 w-2.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const ids = new Set(items.map((x) => x.id));
                              setAssetParts((prev) =>
                                prev.map((p) => (ids.has(p.id) ? { ...p, locked: !allLocked } : p))
                              );
                            }}
                            title={allLocked ? 'Déverrouiller' : 'Verrouiller'}
                            className={`p-0.5 cursor-pointer ${
                              allLocked ? 'text-amber-400' : 'text-white/40 hover:text-white'
                            }`}
                          >
                            {allLocked ? <Lock className="h-2.5 w-2.5" /> : <Unlock className="h-2.5 w-2.5" />}
                          </button>
                        </div>

                        {/* Parts inside Group */}
                        {!isCollapsed && (
                          <div className="mt-0.5 space-y-0.5 pl-2">
                            {items.map((part) => {
                              const active = selectedPartIds.includes(part.id);
                              const hidden = part.visible === false;
                              return (
                                <div
                                  key={part.id}
                                  className={`flex items-center gap-1 rounded border px-1 py-0.5 ${
                                    active
                                      ? 'border-amber-400/75 bg-amber-500/15'
                                      : 'border-transparent hover:bg-white/[0.05]'
                                  } ${hidden ? 'opacity-45' : ''}`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleSelectPart(part.id, true)}
                                    title="Ajouter / retirer de la sélection"
                                    className="text-white/55 hover:text-amber-300 cursor-pointer"
                                  >
                                    {active ? (
                                      <CheckSquare className="h-3 w-3 text-amber-400" />
                                    ) : (
                                      <Square className="h-3 w-3" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) =>
                                      handleSelectPart(part.id, e.ctrlKey || e.metaKey || e.shiftKey)
                                    }
                                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
                                  >
                                    <span
                                      className="h-2.5 w-2.5 shrink-0 rounded-[2px] border border-white/30"
                                      style={{ backgroundColor: part.color }}
                                    />
                                    <span className="truncate text-[10px] font-medium text-white">
                                      {part.label}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => updatePart(part.id, { visible: hidden }, true)}
                                    className="p-0.5 text-white/40 hover:text-white cursor-pointer"
                                  >
                                    {hidden ? <EyeOff className="h-2.5 w-2.5" /> : <Eye className="h-2.5 w-2.5" />}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Starter Blueprints */}
              <div className="border-t border-white/10 pt-2">
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-white/60">
                  Gabarits de départ
                </div>
                <div className="grid grid-cols-1 gap-1 max-h-[135px] overflow-y-auto studio-scroll pr-0.5">
                  {filteredBlueprints.map((bp) => (
                    <button
                      key={bp.id}
                      type="button"
                      onClick={() => handleApplyBlueprint(bp.id)}
                      className="flex items-center gap-2 rounded border border-white/10 bg-black/25 px-2 py-1 text-left hover:border-amber-400/60 hover:bg-amber-500/10 cursor-pointer"
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-sm border border-white/25"
                        style={{ backgroundColor: bp.primaryColor }}
                      />
                      <span className="min-w-0 flex-1 truncate text-[10px] font-semibold text-white">
                        {bp.label}
                      </span>
                      <span className="font-mono text-[9px] text-white/40">{bp.parts.length}p</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* CENTER PANEL: MASSIVE 3D VIEWPORT */}
            <div className="flex flex-col gap-2">
              <div className="h-[460px] md:h-[calc(100vh-265px)] min-h-[430px]">
                <CreationPreview3D
                  ref={previewRef}
                  mode="asset"
                  assetParts={assetParts}
                  selectedPartIds={selectedPartIds}
                  gizmoMode={gizmoMode}
                  gizmoSpace={gizmoSpace}
                  snapStep={snapStep}
                  showGrid={showGrid}
                  onSelectPart={handleSelectPart}
                  onPartsTransformChange={handleViewportTransform}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/15 bg-[#101622] p-2">
                <input
                  type="text"
                  value={assetName}
                  onChange={(e) => setAssetName(e.target.value)}
                  placeholder={kind === 'house' ? 'Nom du bâtiment' : 'Nom de la pièce / du véhicule'}
                  className="min-w-[140px] flex-1 rounded-lg border border-white/15 bg-black/40 px-3 py-1.5 text-xs text-white placeholder:text-white/40 focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => switchKind(kind)}
                  title="Nouveau modèle"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/15 bg-white/[0.06] px-2.5 text-xs font-medium text-white/80 hover:bg-white/[0.12] hover:text-white cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleSaveAsset}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 text-xs font-bold text-[#111318] hover:bg-amber-400 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{editingAssetId ? 'Mettre à jour' : 'Enregistrer'}</span>
                </button>
              </div>
            </div>

            {/* RIGHT DOCKED PANEL: Inspector (Single Part OR Multi-Selection / Group) */}
            <div className="max-h-[calc(100vh-215px)] min-h-[480px] overflow-y-auto studio-scroll rounded-xl border border-white/15 bg-[#101622] p-2.5 space-y-2.5 text-xs">
              {isMultiSelected ? (
                /* GROUP / MULTI-SELECTION INSPECTOR */
                <>
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                      Sélection ({selectedParts.length} pièces)
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDuplicateSelection()}
                        title="Dupliquer la sélection"
                        className="rounded border border-white/12 p-1 text-white/70 hover:bg-white/10 cursor-pointer"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleGroundIds(selectedPartIds)}
                        title="Poser la sélection au sol"
                        className="rounded border border-white/12 p-1 text-white/70 hover:bg-emerald-500/20 hover:text-emerald-200 cursor-pointer"
                      >
                        <ArrowDownToLine className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteIds(selectedPartIds)}
                        title="Supprimer la sélection"
                        className="rounded border border-white/12 p-1 text-white/70 hover:bg-rose-500/20 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {/* Group / Rename / Ungroup Box */}
                  <div className="rounded-lg border border-sky-400/30 bg-sky-500/10 p-2 space-y-2">
                    <label className="block">
                      <span className="mb-1 block text-[10px] font-semibold text-sky-200">
                        Nom du groupe
                      </span>
                      <input
                        type="text"
                        value={groupNameDraft}
                        onChange={(e) => setGroupNameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            if (sharedGroupName) handleRenameGroup(sharedGroupName, groupNameDraft);
                            else handleGroupSelected(groupNameDraft);
                          }
                        }}
                        placeholder="Ex: Roue AV G, Châssis..."
                        className="w-full rounded border border-white/15 bg-black/40 px-2 py-1 text-xs text-white"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          sharedGroupName && groupNameDraft.trim() && groupNameDraft.trim() !== sharedGroupName
                            ? handleRenameGroup(sharedGroupName, groupNameDraft)
                            : handleGroupSelected(groupNameDraft)
                        }
                        className="inline-flex items-center justify-center gap-1 rounded bg-sky-500 px-2 py-1 text-[10px] font-bold text-[#0b101b] hover:bg-sky-400 cursor-pointer"
                      >
                        <FolderPlus className="h-3 w-3" />
                        {sharedGroupName ? 'Appliquer' : 'Grouper'}
                      </button>
                      <button
                        type="button"
                        onClick={handleUngroupSelected}
                        className="inline-flex items-center justify-center gap-1 rounded border border-white/20 bg-white/[0.06] px-2 py-1 text-[10px] font-semibold text-white/85 hover:bg-white/[0.12] cursor-pointer"
                      >
                        <Ungroup className="h-3 w-3" /> Dégrouper
                      </button>
                    </div>
                  </div>

                  {/* Nudge whole group together */}
                  <div className="border-t border-white/10 pt-2 space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-white/55">
                      Déplacer ensemble
                    </div>
                    {(
                      [
                        { axis: 'x', label: 'X', color: 'text-rose-400' },
                        { axis: 'y', label: 'Y', color: 'text-emerald-400' },
                        { axis: 'z', label: 'Z', color: 'text-sky-400' },
                      ] as const
                    ).map((a) => (
                      <div key={a.axis} className="flex items-center justify-between gap-1">
                        <span className={`w-4 font-mono text-[10px] font-bold ${a.color}`}>{a.label}</span>
                        {[-0.5, -0.1, 0.1, 0.5].map((step) => (
                          <button
                            key={step}
                            type="button"
                            onClick={() => handleNudgeSelection(a.axis, step)}
                            className="flex-1 rounded border border-white/12 bg-white/[0.05] py-1 font-mono text-[9px] text-white/80 hover:border-amber-400/60 hover:bg-amber-500/15 cursor-pointer"
                          >
                            {step > 0 ? `+${step}` : step}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>

                  {/* Mirror whole group */}
                  <div className="grid grid-cols-2 gap-1.5 border-t border-white/10 pt-2">
                    <button
                      type="button"
                      onClick={() => handleMirrorSelection('x')}
                      className="inline-flex items-center justify-center gap-1 rounded border border-white/15 bg-white/[0.05] py-1.5 text-[10px] font-semibold text-white/85 hover:border-sky-400/60 cursor-pointer"
                    >
                      <FlipHorizontal2 className="h-3 w-3" /> Miroir X
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMirrorSelection('z')}
                      className="inline-flex items-center justify-center gap-1 rounded border border-white/15 bg-white/[0.05] py-1.5 text-[10px] font-semibold text-white/85 hover:border-sky-400/60 cursor-pointer"
                    >
                      <FlipHorizontal2 className="h-3 w-3 rotate-90" /> Miroir Z
                    </button>
                  </div>

                  {/* Batch Material & Color */}
                  <div className="border-t border-white/10 pt-2">
                    <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/55">
                      Matière PBR (tout le groupe)
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {CUSTOM_PART_MATERIALS.map((mat) => (
                        <button
                          key={mat.id}
                          type="button"
                          onClick={() => updateSelectedParts({ material: mat.id }, true)}
                          className="flex items-center gap-1.5 rounded border border-white/10 bg-white/[0.04] px-1.5 py-1 text-[10px] text-white/75 hover:border-amber-400/60 hover:text-white cursor-pointer"
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
                            style={{ backgroundColor: mat.swatch }}
                          />
                          <span className="truncate">{mat.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-2">
                    <ColorField
                      label="Couleur (tout le groupe)"
                      value={selectedParts[0].color}
                      palette={CUSTOM_ASSET_COLORS}
                      onChange={(c) => updateSelectedParts({ color: c }, true)}
                    />
                  </div>
                </>
              ) : selectedPart ? (
                /* SINGLE PART INSPECTOR */
                <>
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      Inspecteur
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDuplicateSelection([selectedPart])}
                        title="Dupliquer (Shift+D)"
                        className="rounded border border-white/12 p-1 text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleGroundIds([selectedPart.id])}
                        title="Poser cette pièce au sol"
                        className="rounded border border-white/12 p-1 text-white/70 hover:bg-emerald-500/20 hover:text-emerald-200 cursor-pointer"
                      >
                        <ArrowDownToLine className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteIds([selectedPart.id])}
                        disabled={assetParts.length <= 1 || selectedPart.locked}
                        title="Supprimer (Suppr)"
                        className="rounded border border-white/12 p-1 text-white/70 hover:bg-rose-500/20 hover:text-rose-300 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    <div>
                      <label className="mb-1 block text-[10px] text-white/55">Nom de la pièce</label>
                      <input
                        type="text"
                        value={selectedPart.label}
                        onChange={(e) => updatePart(selectedPart.id, { label: e.target.value })}
                        className="w-full rounded-md border border-white/15 bg-black/35 px-2 py-1 text-xs text-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <label className="mb-1 block text-[10px] text-white/55">Groupe</label>
                        <input
                          type="text"
                          value={selectedPart.group ?? ''}
                          onChange={(e) =>
                            updatePart(selectedPart.id, { group: e.target.value || undefined })
                          }
                          placeholder="Roue AG..."
                          className="w-full rounded-md border border-white/15 bg-black/35 px-2 py-1 text-[11px] text-white placeholder:text-white/30"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] text-white/55">Forme</label>
                        <select
                          value={selectedPart.shape}
                          onChange={(e) =>
                            updatePart(selectedPart.id, { shape: e.target.value as CustomAssetPartShape }, true)
                          }
                          className="w-full rounded-md border border-white/15 bg-[#161c2c] px-1.5 py-1 text-[11px] text-white"
                        >
                          <optgroup label="Base">
                            {CUSTOM_PART_SHAPES.filter((s) => s.group === 'base').map((s) => (
                              <option key={s.id} value={s.id}>{s.label}</option>
                            ))}
                          </optgroup>
                          <optgroup label="Roues & Auto">
                            {CUSTOM_PART_SHAPES.filter((s) => s.group === 'auto').map((s) => (
                              <option key={s.id} value={s.id}>{s.label}</option>
                            ))}
                          </optgroup>
                          <optgroup label="Architecture">
                            {CUSTOM_PART_SHAPES.filter((s) => s.group === 'arch').map((s) => (
                              <option key={s.id} value={s.id}>{s.label}</option>
                            ))}
                          </optgroup>
                        </select>
                      </div>
                    </div>
                  </div>

                  {(selectedPart.shape === 'tire' || selectedPart.shape === 'rim') && (
                    <label className="block rounded-lg border border-amber-500/30 bg-amber-500/10 p-2">
                      <div className="mb-1 flex justify-between text-[10px] text-amber-200">
                        <span>
                          {selectedPart.shape === 'tire' ? 'Crans du pneu' : 'Rayons de jante'}
                        </span>
                        <span className="font-mono font-semibold">
                          {selectedPart.detail ?? (selectedPart.shape === 'tire' ? 14 : 5)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={selectedPart.shape === 'tire' ? 6 : 3}
                        max={selectedPart.shape === 'tire' ? 28 : 14}
                        step={1}
                        value={selectedPart.detail ?? (selectedPart.shape === 'tire' ? 14 : 5)}
                        onChange={(e) => updatePart(selectedPart.id, { detail: Number(e.target.value) })}
                        className="w-full accent-amber-500"
                      />
                    </label>
                  )}

                  {/* Position X / Y / Z */}
                  <div className="border-t border-white/10 pt-2 space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-white/55">
                      Position (m)
                    </div>
                    {(
                      [
                        { key: 'x', label: 'X', color: 'text-rose-400', min: -6, max: 6 },
                        { key: 'y', label: 'Y', color: 'text-emerald-400', min: 0, max: 10 },
                        { key: 'z', label: 'Z', color: 'text-sky-400', min: -6, max: 6 },
                      ] as const
                    ).map((axis) => (
                      <label key={axis.key} className="flex items-center gap-2">
                        <span className={`w-3 font-mono text-[10px] font-bold ${axis.color}`}>
                          {axis.label}
                        </span>
                        <input
                          type="range"
                          min={axis.min}
                          max={axis.max}
                          step={snapStep > 0 ? snapStep : 0.05}
                          value={selectedPart[axis.key]}
                          onChange={(e) =>
                            updatePart(selectedPart.id, { [axis.key]: Number(e.target.value) })
                          }
                          className="flex-1 accent-amber-500"
                        />
                        <span className="w-9 text-right font-mono text-[10px] text-white/85">
                          {selectedPart[axis.key].toFixed(2)}
                        </span>
                      </label>
                    ))}
                  </div>

                  {/* Rotation X / Y / Z */}
                  <div className="border-t border-white/10 pt-2 space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-white/55">
                      Rotation (°)
                    </div>
                    {(
                      [
                        { key: 'rotX', label: 'X', color: 'text-rose-400' },
                        { key: 'rotY', label: 'Y', color: 'text-emerald-400' },
                        { key: 'rotZ', label: 'Z', color: 'text-sky-400' },
                      ] as const
                    ).map((axis) => (
                      <label key={axis.key} className="flex items-center gap-2">
                        <span className={`w-3 font-mono text-[10px] font-bold ${axis.color}`}>
                          {axis.label}
                        </span>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          step={5}
                          value={radToDeg(selectedPart[axis.key])}
                          onChange={(e) =>
                            updatePart(selectedPart.id, {
                              [axis.key]: Number(degToRad(Number(e.target.value)).toFixed(3)),
                            })
                          }
                          className="flex-1 accent-amber-500"
                        />
                        <span className="w-9 text-right font-mono text-[10px] text-white/85">
                          {radToDeg(selectedPart[axis.key])}°
                        </span>
                      </label>
                    ))}
                  </div>

                  {/* Dimensions L / H / P */}
                  <div className="border-t border-white/10 pt-2 space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-white/55">
                      Dimensions (m)
                    </div>
                    {(
                      [
                        { key: 'w', label: 'L', min: 0.08, max: 8 },
                        { key: 'h', label: 'H', min: 0.08, max: 10 },
                        { key: 'd', label: 'P', min: 0.08, max: 8 },
                      ] as const
                    ).map((dim) => (
                      <label key={dim.key} className="flex items-center gap-2">
                        <span className="w-3 font-mono text-[10px] font-bold text-white/65">
                          {dim.label}
                        </span>
                        <input
                          type="range"
                          min={dim.min}
                          max={dim.max}
                          step={0.05}
                          value={selectedPart[dim.key]}
                          onChange={(e) =>
                            updatePart(selectedPart.id, { [dim.key]: Number(e.target.value) })
                          }
                          className="flex-1 accent-amber-500"
                        />
                        <span className="w-9 text-right font-mono text-[10px] text-white/85">
                          {selectedPart[dim.key].toFixed(2)}
                        </span>
                      </label>
                    ))}
                  </div>

                  {/* PBR Materials */}
                  <div className="border-t border-white/10 pt-2">
                    <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/55">
                      Matière PBR
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {CUSTOM_PART_MATERIALS.map((mat) => (
                        <button
                          key={mat.id}
                          type="button"
                          onClick={() =>
                            updatePart(selectedPart.id, { material: mat.id as CustomAssetMaterial }, true)
                          }
                          className={`flex items-center gap-1.5 rounded border px-1.5 py-1 text-[10px] cursor-pointer ${
                            selectedPart.material === mat.id
                              ? 'border-amber-500 bg-amber-500/20 text-amber-200 font-semibold'
                              : 'border-white/10 bg-white/[0.04] text-white/70 hover:text-white'
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
                            style={{ backgroundColor: mat.swatch }}
                          />
                          <span className="truncate">{mat.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-2">
                    <ColorField
                      label="Couleur"
                      value={selectedPart.color}
                      palette={CUSTOM_ASSET_COLORS}
                      onChange={(c) => updatePart(selectedPart.id, { color: c }, true)}
                    />
                  </div>
                </>
              ) : (
                <div className="flex h-44 flex-col items-center justify-center gap-2 text-center text-[11px] text-white/55">
                  <p>Cliquez sur une pièce dans la vue 3D ou l’Outliner.</p>
                  <p className="text-[10px] text-white/40">
                    Astuce : Ctrl+clic sur plusieurs pièces (ou clic sur un groupe) pour les déplacer et grouper ensemble.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Saved Library Row */}
      <section className="space-y-2.5 border-t border-white/15 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-[var(--font-display)] text-sm font-bold text-white">
            {kind === 'character'
              ? `Personnages enregistrés (${savedCharacters.length})`
              : `Bibliothèque 3D (${visibleAssets.length})`}
          </h2>
          {kind !== 'character' && (
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'all', label: 'Tout' },
                  { id: 'vehicle_wheel', label: 'Véhicules & Roues' },
                  { id: 'building', label: 'Bâtiments' },
                  { id: 'other', label: 'Objets' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLibraryFilter(f.id)}
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                    libraryFilter === f.id
                      ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                      : 'border-white/12 bg-white/[0.04] text-white/65 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {kind === 'character' ? (
          savedCharacters.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/20 bg-[#101622] p-5 text-center text-xs text-white/60">
              Personnalisez votre personnage ci-dessus puis cliquez sur « Enregistrer ».
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              {savedCharacters.map((rec) => (
                <div
                  key={rec.id}
                  className="flex flex-col rounded-xl border border-white/15 bg-[#101622] p-2.5"
                >
                  <div className="mb-2 flex h-14 items-center justify-center rounded-lg bg-[#080d17]">
                    <div className="flex flex-col items-center">
                      <div className="h-4 w-4 rounded-[3px]" style={{ backgroundColor: rec.config.skinColor }} />
                      <div className="h-5 w-6 rounded-[3px]" style={{ backgroundColor: rec.config.shirtColor }} />
                    </div>
                  </div>
                  <div className="truncate text-xs font-semibold text-white">{rec.name}</div>
                  <div className="mt-2 flex items-center gap-1">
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
          <div className="rounded-xl border border-dashed border-white/20 bg-[#101622] p-5 text-center text-xs text-white/60">
            Assemblez vos pièces 3D ou roues ci-dessus puis cliquez sur « Enregistrer ».
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {visibleAssets.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-col rounded-xl border border-white/15 bg-[#101622] p-2"
              >
                <div className="mb-1.5 flex h-20 items-center justify-center overflow-hidden rounded-lg bg-[#080d17]">
                  {rec.thumbnailDataUrl ? (
                    <img src={rec.thumbnailDataUrl} alt={rec.name} className="h-full w-full object-cover" />
                  ) : rec.category === 'house' ? (
                    <Home className="h-7 w-7" style={{ color: rec.primaryColor }} />
                  ) : (
                    <Box className="h-7 w-7" style={{ color: rec.primaryColor }} />
                  )}
                </div>
                <div className="truncate text-xs font-semibold text-white">{rec.name}</div>
                <div className="mb-1.5 font-mono text-[10px] text-white/45">{rec.parts.length} pièces</div>
                <div className="mt-auto flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleLoadAsset(rec)}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-white/10 hover:bg-amber-500 hover:text-[#111318] py-1 text-[10px] font-semibold cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" /> Ouvrir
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
