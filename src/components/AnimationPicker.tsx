import { useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { ANIMATION_CATEGORIES, ANIMATION_OPTIONS } from '../data/presets';
import type { AnimationCategory, AnimationType } from '../types/studio';

interface AnimationPickerProps {
  value: AnimationType;
  accent?: 'amber' | 'emerald';
  onChange: (animation: AnimationType) => void;
}

export function AnimationPicker({ value, accent = 'amber', onChange }: AnimationPickerProps) {
  const [category, setCategory] = useState<AnimationCategory>('all');
  const [query, setQuery] = useState('');
  const current = ANIMATION_OPTIONS.find((animation) => animation.id === value);
  const filteredAnimations = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return ANIMATION_OPTIONS.filter((animation) => {
      const matchesCategory = category === 'all' || animation.category === category;
      const matchesQuery = !normalizedQuery || animation.label.toLocaleLowerCase().includes(normalizedQuery);
      return matchesCategory && matchesQuery;
    });
  }, [category, query]);
  const activeClasses = accent === 'emerald'
    ? 'border-emerald-400 bg-emerald-500/15 text-emerald-100'
    : 'border-amber-400 bg-amber-500/15 text-amber-100';

  return (
    <div className="space-y-2 rounded-lg border border-white/8 bg-white/[0.025] p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-white/45">
          Animation choisie
        </span>
        <span className="truncate rounded-full border border-white/10 bg-black/25 px-2 py-0.5 text-[10px] font-semibold text-white/85">
          {current?.label ?? value}
        </span>
      </div>

      <div className="grid grid-cols-[1fr_1.2fr] gap-1.5">
        <select
          value={category}
          onChange={(event) =>
            setCategory(ANIMATION_CATEGORIES.find((item) => item.id === event.target.value)?.id ?? 'all')
          }
          aria-label="Filtrer les animations par catégorie"
          className="min-w-0 rounded-md border border-white/10 bg-[#171b24] px-2 py-1.5 text-[10px] text-white/80 outline-none focus:border-white/25"
        >
          {ANIMATION_CATEGORIES.map((item) => (
            <option key={item.id} value={item.id}>{item.label}</option>
          ))}
        </select>
        <label className="flex min-w-0 items-center gap-1.5 rounded-md border border-white/10 bg-black/25 px-2 focus-within:border-white/25">
          <Search className="h-3 w-3 shrink-0 text-white/40" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Rechercher…"
            aria-label="Rechercher une animation"
            className="min-w-0 w-full bg-transparent py-1 text-[10px] text-white outline-none placeholder:text-white/35"
          />
        </label>
      </div>

      <div className="grid max-h-40 grid-cols-2 gap-1 overflow-y-auto studio-scroll pr-0.5">
        {filteredAnimations.map((animation) => (
          <button
            key={animation.id}
            type="button"
            onClick={() => onChange(animation.id)}
            title={animation.label}
            aria-pressed={value === animation.id}
            className={`flex min-w-0 items-center justify-between gap-1 rounded-md border px-2 py-1.5 text-left text-[10px] transition-colors ${
              value === animation.id
                ? activeClasses
                : 'border-white/8 bg-black/20 text-white/65 hover:border-white/20 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <span className="truncate">{animation.label}</span>
            {value === animation.id && <Check className="h-3 w-3 shrink-0" />}
          </button>
        ))}
        {filteredAnimations.length === 0 && (
          <p className="col-span-2 py-3 text-center text-[10px] text-white/40">
            Aucune animation trouvée.
          </p>
        )}
      </div>
      <div className="flex justify-between text-[9px] text-white/35">
        <span>{category === 'all' ? 'Toutes les catégories' : ANIMATION_CATEGORIES.find((item) => item.id === category)?.label}</span>
        <span className="font-mono tabular-nums">{filteredAnimations.length} / {ANIMATION_OPTIONS.length}</span>
      </div>
    </div>
  );
}
