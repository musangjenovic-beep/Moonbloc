import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import CLOUDS2, { type VantaEffectInstance } from 'vanta/dist/vanta.clouds2.min';

/**
 * Génère une texture de bruit lisse et raccordable (256x256) en data URL
 * afin que Vanta CLOUDS2 fonctionne hors ligne sans fichier externe.
 */
function createSeamlessNoise(size = 128): { canvas: HTMLCanvasElement; dataUrl: string } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { canvas, dataUrl: '' };

  // Grille périodique pour un bruit raccordable (value noise multi-octaves)
  const buildGrid = (cells: number): Float32Array => {
    const grid = new Float32Array(cells * cells);
    let seed = 1337 + cells * 97;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < grid.length; i++) grid[i] = rand();
    return grid;
  };

  const sampleGrid = (grid: Float32Array, cells: number, u: number, v: number): number => {
    const gx = u * cells;
    const gy = v * cells;
    const x0 = Math.floor(gx) % cells;
    const y0 = Math.floor(gy) % cells;
    const x1 = (x0 + 1) % cells;
    const y1 = (y0 + 1) % cells;
    const fx = gx - Math.floor(gx);
    const fy = gy - Math.floor(gy);
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const n00 = grid[y0 * cells + x0];
    const n10 = grid[y0 * cells + x1];
    const n01 = grid[y1 * cells + x0];
    const n11 = grid[y1 * cells + x1];
    const nx0 = n00 + (n10 - n00) * sx;
    const nx1 = n01 + (n11 - n01) * sx;
    return nx0 + (nx1 - nx0) * sy;
  };

  const g1 = buildGrid(4);
  const g2 = buildGrid(8);
  const g3 = buildGrid(16);
  const g4 = buildGrid(32);

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n =
        sampleGrid(g1, 4, u, v) * 0.5 +
        sampleGrid(g2, 8, u, v) * 0.25 +
        sampleGrid(g3, 16, u, v) * 0.15 +
        sampleGrid(g4, 32, u, v) * 0.1;
      const val = Math.max(0, Math.min(255, Math.round(n * 255)));
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { canvas, dataUrl: canvas.toDataURL('image/png') };
}

export function VantaSkyBackground() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let effect: VantaEffectInstance | null = null;
    let customNoiseTex: THREE.CanvasTexture | null = null;
    let disposed = false;

    const { canvas: noiseCanvas, dataUrl: noiseDataUrl } = createSeamlessNoise(128);
    if (!noiseDataUrl) return;

    const createClouds2 =
      typeof CLOUDS2 === 'function'
        ? CLOUDS2
        : (CLOUDS2 as unknown as { default?: typeof CLOUDS2 }).default;
    if (typeof createClouds2 !== 'function') return;

    try {
      effect = createClouds2({
        el,
        THREE,
        mouseControls: true,
        touchControls: true,
        gyroControls: false,
        minHeight: 200,
        minWidth: 200,
        scale: 1,
        scaleMobile: 2,
        backgroundColor: 0x0b172a,
        skyColor: 0x4ca1d8,
        cloudColor: 0x263f6b,
        lightColor: 0xf8fbff,
        speed: 0.75,
        texturePath: noiseDataUrl,
      });

      // Remplace iTex par une CanvasTexture synchrone pour un rendu immédiat dès la 1ère frame
      if (effect.uniforms?.iTex) {
        const oldTex = effect.uniforms.iTex.value as THREE.Texture | undefined;
        customNoiseTex = new THREE.CanvasTexture(noiseCanvas);
        customNoiseTex.wrapS = THREE.RepeatWrapping;
        customNoiseTex.wrapT = THREE.RepeatWrapping;
        customNoiseTex.minFilter = THREE.LinearFilter;
        customNoiseTex.magFilter = THREE.LinearFilter;
        customNoiseTex.needsUpdate = true;
        effect.uniforms.iTex.value = customNoiseTex;
        oldTex?.dispose();
      }

      // Corrige iResolution sur les écrans HiDPI et plafonne le pixelRatio pour garder 60 fps
      const syncHiDpiResolution = () => {
        if (disposed || !effect?.renderer || !effect?.uniforms?.iResolution) return;
        const cappedPr = Math.min(window.devicePixelRatio || 1, 1.25);
        const w = Math.max(1, el.offsetWidth);
        const h = Math.max(1, el.offsetHeight);
        effect.renderer.setPixelRatio(cappedPr);
        effect.renderer.setSize(w, h, false);
        effect.renderer.domElement.style.width = '100%';
        effect.renderer.domElement.style.height = '100%';
        const res = effect.uniforms.iResolution.value as THREE.Vector2;
        if (res && typeof res.set === 'function') {
          const buf = new THREE.Vector2();
          effect.renderer.getDrawingBufferSize(buf);
          res.set(buf.x, buf.y);
        }
      };

      const origResize = effect.resize.bind(effect);
      effect.resize = () => {
        origResize();
        syncHiDpiResolution();
      };
      syncHiDpiResolution();
    } catch {
      customNoiseTex?.dispose();
      customNoiseTex = null;
      effect = null;
    }

    return () => {
      disposed = true;
      if (effect) {
        const renderer = effect.renderer;
        const tex = effect.uniforms?.iTex?.value as THREE.Texture | undefined;
        try {
          effect.destroy();
        } catch {
          // ignore cleanup errors if DOM element is already detached
        }
        try {
          tex?.dispose();
          customNoiseTex?.dispose();
          renderer?.dispose();
          renderer?.forceContextLoss();
        } catch {
          // ignore WebGL context loss errors
        }
        effect = null;
        customNoiseTex = null;
      } else {
        customNoiseTex?.dispose();
        customNoiseTex = null;
      }
      // Nettoie tout canvas Vanta résiduel
      while (el.firstChild) {
        el.removeChild(el.firstChild);
      }
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#1a3a60]"
    >
      <div ref={containerRef} className="h-full w-full" />
      <div className="absolute inset-0 bg-gradient-to-b from-[#07111f]/25 via-[#07111f]/35 to-[#07111f]/65" />
    </div>
  );
}
