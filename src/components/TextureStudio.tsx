import { useEffect, useRef, useState } from 'react';
import {
  Eraser,
  PaintBucket,
  Paintbrush,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Type,
} from 'lucide-react';
import type { CharacterConfig, SavedTextureRecord } from '../types/studio';

interface TextureStudioProps {
  character: CharacterConfig | undefined;
  savedTextures: SavedTextureRecord[];
  onApplyTexture: (dataUrl: string, primaryColor: string) => void;
  onSaveTextureToDb: (name: string, dataUrl: string, primaryColor: string) => void;
  onDeleteSavedTexture: (id: string) => void;
}

const SWATCHES = [
  '#f8fafc', '#18181b', '#f04e23', '#ef4444', '#f97316', '#facc15', '#22c55e',
  '#0ea5e9', '#2563eb', '#a855f7', '#ec4899', '#78350f',
];

type Tool = 'brush' | 'eraser' | 'fill' | 'text';
type PatternKind = 'stripes' | 'plaid' | 'wax' | 'jersey' | 'checks' | 'dots' | 'diagonal' | 'gradient';

const PATTERNS: { id: PatternKind; label: string; preview: string }[] = [
  { id: 'stripes', label: 'Rayures', preview: 'repeating-linear-gradient(0deg, var(--accent) 0 5px, var(--base) 5px 12px)' },
  { id: 'plaid', label: 'Tartan', preview: 'repeating-linear-gradient(0deg, color-mix(in srgb, var(--accent) 65%, transparent) 0 5px, transparent 5px 12px), repeating-linear-gradient(90deg, color-mix(in srgb, var(--accent) 65%, transparent) 0 5px, var(--base) 5px 12px)' },
  { id: 'wax', label: 'Wax', preview: 'repeating-conic-gradient(from 45deg, var(--accent) 0 25%, var(--base) 0 50%)' },
  { id: 'jersey', label: 'Maillot', preview: 'linear-gradient(90deg, var(--base) 28%, var(--accent) 28% 38%, var(--base) 38% 62%, var(--accent) 62% 72%, var(--base) 72%)' },
  { id: 'checks', label: 'Vichy', preview: 'conic-gradient(var(--accent) 25%, var(--base) 0 50%, var(--accent) 0 75%, var(--base) 0)' },
  { id: 'dots', label: 'Pois', preview: 'radial-gradient(var(--accent) 3px, transparent 3.5px)' },
  { id: 'diagonal', label: 'Chevron', preview: 'repeating-linear-gradient(135deg, var(--accent) 0 5px, var(--base) 5px 12px)' },
  { id: 'gradient', label: 'Dégradé', preview: 'linear-gradient(135deg, var(--accent), var(--base) 68%)' },
];

function contrastColor(hex: string): string {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!match) return '#f8fafc';
  const value = match[1];
  const red = parseInt(value.slice(0, 2), 16);
  const green = parseInt(value.slice(2, 4), 16);
  const blue = parseInt(value.slice(4, 6), 16);
  return (red * 0.299 + green * 0.587 + blue * 0.114) > 160 ? '#18181b' : '#f8fafc';
}

export function TextureStudio({
  character,
  savedTextures,
  onApplyTexture,
  onSaveTextureToDb,
  onDeleteSavedTexture,
}: TextureStudioProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const [tool, setTool] = useState<Tool>('brush');
  const [color, setColor] = useState(() => contrastColor(character?.shirtColor || '#f04e23'));
  const [brushSize, setBrushSize] = useState(14);
  const [textStamp, setTextStamp] = useState('NEO');
  const [texName, setTexName] = useState('Ma tenue');
  const baseColor = character?.shirtColor || '#f04e23';

  useEffect(() => {
    setColor(contrastColor(baseColor));
  }, [character?.id, baseColor]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const paintBase = () => {
      ctx.globalAlpha = 1;
      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, 256, 256);
    };

    const customTexture = character?.customShirtDataUrl;
    if (!customTexture) {
      paintBase();
      return;
    }

    const image = new Image();
    image.onload = () => {
      ctx.clearRect(0, 0, 256, 256);
      ctx.drawImage(image, 0, 0, 256, 256);
    };
    image.onerror = paintBase;
    image.src = customTexture;
    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [character?.id, character?.customShirtDataUrl, baseColor]);

  const getCoords = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 256,
      y: ((event.clientY - rect.top) / rect.height) * 256,
    };
  };

  const emitApply = () => {
    const canvas = canvasRef.current;
    if (canvas) onApplyTexture(canvas.toDataURL('image/png'), color);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const point = getCoords(event);

    if (tool === 'fill') {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 256, 256);
      emitApply();
      return;
    }
    if (tool === 'text') {
      ctx.fillStyle = color;
      ctx.font = '800 48px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(textStamp.trim() || '10', point.x, point.y, 230);
      emitApply();
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    lastPointRef.current = point;
    ctx.beginPath();
    ctx.arc(point.x, point.y, brushSize / 2, 0, Math.PI * 2);
    ctx.fillStyle = tool === 'eraser' ? baseColor : color;
    ctx.fill();
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext('2d');
    const previousPoint = lastPointRef.current;
    if (!drawingRef.current || !ctx || !previousPoint) return;
    const point = getCoords(event);
    ctx.beginPath();
    ctx.moveTo(previousPoint.x, previousPoint.y);
    ctx.lineTo(point.x, point.y);
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = tool === 'eraser' ? baseColor : color;
    ctx.stroke();
    lastPointRef.current = point;
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    emitApply();
  };

  const paintPattern = (kind: PatternKind) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.globalAlpha = 1;
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 256, 256);

    if (kind === 'stripes') {
      ctx.fillStyle = color;
      for (let y = 0; y < 256; y += 32) ctx.fillRect(0, y, 256, 13);
    } else if (kind === 'plaid') {
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.72;
      for (let i = 0; i < 256; i += 36) {
        ctx.fillRect(i, 0, 12, 256);
        ctx.fillRect(0, i, 256, 12);
      }
      ctx.globalAlpha = 1;
    } else if (kind === 'wax') {
      for (let y = 0; y < 256; y += 64) {
        for (let x = 0; x < 256; x += 64) {
          ctx.save();
          ctx.translate(x + 32, y + 32);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = color;
          ctx.fillRect(-18, -18, 36, 36);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(-7, -7, 14, 14);
          ctx.restore();
        }
      }
    } else if (kind === 'jersey') {
      ctx.fillStyle = color;
      ctx.fillRect(20, 0, 22, 256);
      ctx.fillRect(214, 0, 22, 256);
      ctx.fillRect(0, 102, 256, 52);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 72px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(textStamp.trim() || '10', 128, 128, 110);
    } else if (kind === 'checks') {
      ctx.fillStyle = color;
      for (let y = 0; y < 256; y += 48) {
        for (let x = (y / 48) % 2 === 0 ? 0 : 24; x < 256; x += 48) {
          ctx.fillRect(x, y, 24, 24);
        }
      }
    } else if (kind === 'dots') {
      ctx.fillStyle = color;
      for (let y = 16; y < 256; y += 32) {
        for (let x = 16; x < 256; x += 32) {
          ctx.beginPath();
          ctx.arc(x, y, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (kind === 'diagonal') {
      ctx.save();
      ctx.translate(128, 128);
      ctx.rotate(-Math.PI / 4);
      ctx.fillStyle = color;
      for (let offset = -320; offset < 320; offset += 32) {
        ctx.fillRect(-320, offset, 640, 13);
      }
      ctx.restore();
    } else {
      const gradient = ctx.createLinearGradient(0, 0, 256, 256);
      gradient.addColorStop(0, color);
      gradient.addColorStop(0.48, baseColor);
      gradient.addColorStop(1, color);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 256, 256);
    }

    emitApply();
  };

  const handleReset = () => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.globalAlpha = 1;
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 256, 256);
    emitApply();
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (canvas) onSaveTextureToDb(texName.trim() || 'Texture perso', canvas.toDataURL('image/png'), color);
  };

  const tools: { id: Tool; label: string; icon: typeof Paintbrush }[] = [
    { id: 'brush', label: 'Pinceau', icon: Paintbrush },
    { id: 'eraser', label: 'Gomme', icon: Eraser },
    { id: 'fill', label: 'Remplir', icon: PaintBucket },
    { id: 'text', label: 'Texte', icon: Type },
  ];

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto studio-scroll p-3 text-xs">
      <header className="border-b border-white/8 pb-3">
        <div className="mb-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-fuchsia-300/75">
          Atelier matière · 2D
        </div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-[var(--font-display)] text-base font-bold text-white">Atelier de textures</h2>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-[9px] text-white/50">
            256 × 256
          </span>
        </div>
        <p className="mt-1 text-[10px] text-white/45">
          {character ? `Application en direct · ${character.name}` : 'Créez une matière et sélectionnez un acteur pour l’appliquer.'}
        </p>
      </header>

      <section className="rounded-xl border border-white/8 bg-[#0b0e14] p-2">
        <div className="mb-2 flex items-center justify-between px-0.5">
          <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-white/45">Aperçu UV</span>
          <button
            type="button"
            onClick={handleReset}
            title="Réinitialiser à la couleur du vêtement"
            className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[9px] text-white/45 hover:bg-white/[0.06] hover:text-white/80"
          >
            <RotateCcw className="h-3 w-3" /> Réinitialiser
          </button>
        </div>
        <div className="flex justify-center rounded-lg border border-white/5 bg-[linear-gradient(45deg,#171a22_25%,transparent_25%),linear-gradient(-45deg,#171a22_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#171a22_75%),linear-gradient(-45deg,transparent_75%,#171a22_75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0] p-2">
          <canvas
            ref={canvasRef}
            width={256}
            height={256}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={handlePointerUp}
            aria-label="Canvas de peinture de texture"
            className="aspect-square w-full max-w-[218px] touch-none cursor-crosshair rounded-md border border-white/15 shadow-xl"
          />
        </div>
      </section>

      <section className="space-y-2">
        <div className="text-[9px] font-semibold uppercase tracking-[0.12em] text-white/45">Outils de peinture</div>
        <div className="grid grid-cols-4 gap-1">
          {tools.map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTool(item.id)}
                aria-pressed={active}
                className={`flex flex-col items-center gap-1 rounded-lg border py-2 text-[9px] font-medium transition-colors ${
                  active
                    ? 'border-fuchsia-400/60 bg-fuchsia-500/15 text-fuchsia-100'
                    : 'border-white/8 bg-white/[0.025] text-white/60 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-2 rounded-lg border border-white/8 bg-white/[0.02] p-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-medium text-white/75">Couleur du motif</span>
          <span className="font-mono text-[9px] text-white/40">{color.toUpperCase()}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {SWATCHES.map((swatch) => (
            <button
              key={swatch}
              type="button"
              onClick={() => setColor(swatch)}
              aria-label={`Choisir la couleur ${swatch}`}
              aria-pressed={color === swatch}
              className={`h-5 w-5 rounded-full border transition-transform ${
                color === swatch ? 'scale-110 border-white ring-2 ring-white/20' : 'border-white/20 hover:scale-110'
              }`}
              style={{ backgroundColor: swatch }}
            />
          ))}
          <input
            type="color"
            value={color}
            onChange={(event) => setColor(event.target.value)}
            aria-label="Choisir une couleur personnalisée"
            className="h-6 w-8 cursor-pointer rounded border border-white/15 bg-transparent"
          />
        </div>
      </section>

      <section className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-white/8 bg-white/[0.02] p-2">
          <div className="mb-1 flex justify-between text-[9px] text-white/55">
            <span>Taille du pinceau</span>
            <span className="font-mono tabular-nums">{brushSize}px</span>
          </div>
          <input
            type="range"
            min={4}
            max={42}
            value={brushSize}
            onChange={(event) => setBrushSize(Number(event.target.value))}
            aria-label="Taille du pinceau"
            className="studio-slider w-full"
          />
        </div>
        <label className="rounded-lg border border-white/8 bg-white/[0.02] p-2">
          <span className="mb-1 block text-[9px] text-white/55">Texte / numéro</span>
          <input
            type="text"
            maxLength={8}
            value={textStamp}
            onChange={(event) => setTextStamp(event.target.value)}
            className="w-full rounded-md border border-white/10 bg-black/30 px-2 py-1 text-[10px] text-white outline-none focus:border-fuchsia-400/50"
          />
        </label>
      </section>

      <section className="space-y-2 border-t border-white/8 pt-3">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-fuchsia-300" />
          <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/60">Matières & motifs</h3>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {PATTERNS.map((pattern) => (
            <button
              key={pattern.id}
              type="button"
              onClick={() => paintPattern(pattern.id)}
              className="group flex items-center gap-2 rounded-lg border border-white/8 bg-white/[0.02] p-1.5 text-left transition-colors hover:border-fuchsia-400/40 hover:bg-fuchsia-500/[0.06]"
            >
              <span
                className="h-8 w-9 shrink-0 rounded border border-white/10"
                style={{
                  backgroundImage: pattern.preview.replaceAll('var(--accent)', color).replaceAll('var(--base)', baseColor),
                  backgroundColor: baseColor,
                  backgroundSize: ['wax', 'checks', 'dots'].includes(pattern.id) ? '18px 18px' : undefined,
                }}
              />
              <span className="text-[10px] font-medium text-white/70 group-hover:text-white">{pattern.label}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-2 border-t border-white/8 pt-3">
        <div className="flex gap-1.5">
          <input
            type="text"
            value={texName}
            onChange={(event) => setTexName(event.target.value)}
            placeholder="Nom de la matière"
            aria-label="Nom de la matière"
            className="min-w-0 flex-1 rounded-md border border-white/10 bg-black/30 px-2 py-1.5 text-[10px] text-white outline-none focus:border-white/25"
          />
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex shrink-0 items-center gap-1 rounded-md bg-fuchsia-400 px-2.5 py-1.5 text-[10px] font-bold text-[#151018] transition-colors hover:bg-fuchsia-300"
          >
            <Save className="h-3 w-3" /> Enregistrer
          </button>
        </div>

        {savedTextures.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[9px] text-white/45">
              <span>Bibliothèque personnelle</span>
              <span className="font-mono">{savedTextures.length}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {savedTextures.map((record) => (
                <div key={record.id} className="group relative overflow-hidden rounded-md border border-white/10 bg-black/30">
                  <button
                    type="button"
                    onClick={() => {
                      setColor(record.primaryColor);
                      onApplyTexture(record.dataUrl, record.primaryColor);
                    }}
                    title={`Appliquer ${record.name}`}
                    className="block w-full text-left"
                  >
                    <img src={record.dataUrl} alt="" className="aspect-square w-full object-cover" />
                    <div className="truncate px-1 py-1 text-[9px] text-white/75">{record.name}</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSavedTexture(record.id)}
                    aria-label={`Supprimer la texture ${record.name}`}
                    className="absolute right-1 top-1 rounded bg-black/75 p-1 text-white/65 hover:text-rose-300"
                  >
                    <Trash2 className="h-2.5 w-2.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
