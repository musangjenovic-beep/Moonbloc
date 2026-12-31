import * as THREE from 'three';
import type { MaterialPresetId } from './sculpt';

export interface MaterialPresetMeta {
  id: MaterialPresetId;
  label: string;
  swatchColor: string;
}

export const MATERIAL_PRESETS: MaterialPresetMeta[] = [
  { id: 'chavant', label: 'Argile Chavant', swatchColor: '#9c563b' },
  { id: 'greyClay', label: 'Argile Grise', swatchColor: '#7b828e' },
  { id: 'skin', label: 'Peau / Chair', swatchColor: '#d99e89' },
  { id: 'plaster', label: 'Plâtre', swatchColor: '#dedad2' },
  { id: 'bronze', label: 'Bronze', swatchColor: '#9a7144' },
  { id: 'marble', label: 'Marbre', swatchColor: '#ece9e2' },
  { id: 'obsidian', label: 'Obsidienne', swatchColor: '#1f242d' },
  { id: 'normals', label: 'Normales', swatchColor: '#6d78e6' },
];

function createClayMatcapTexture(
  baseHex: string,
  highlightHex: string,
  rimHex: string,
  shadowHex: string
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2;

  ctx.fillStyle = shadowHex;
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(
    cx - r * 0.28,
    cy - r * 0.32,
    r * 0.04,
    cx,
    cy,
    r * 0.98
  );
  grad.addColorStop(0, highlightHex);
  grad.addColorStop(0.45, baseHex);
  grad.addColorStop(0.85, shadowHex);
  grad.addColorStop(1, shadowHex);

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  const rimGrad = createRim(ctx, cx, cy, r, rimHex);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = rimGrad;
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createRim(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  rimHex: string
) {
  const rimGrad = ctx.createRadialGradient(cx, cy, r * 0.62, cx, cy, r);
  rimGrad.addColorStop(0, 'rgba(255,255,255,0)');
  rimGrad.addColorStop(0.82, 'rgba(255,255,255,0)');
  rimGrad.addColorStop(0.95, rimHex);
  rimGrad.addColorStop(1, 'rgba(0,0,0,0)');
  return rimGrad;
}

export function createSculptMaterial(
  preset: MaterialPresetId,
  wireframe: boolean
): THREE.Material {
  switch (preset) {
    case 'chavant': {
      const matcap = createClayMatcapTexture(
        '#8c4a32',
        '#c7795b',
        'rgba(180, 200, 230, 0.22)',
        '#381a11'
      );
      return new THREE.MeshMatcapMaterial({
        matcap,
        vertexColors: true,
        wireframe,
      });
    }
    case 'greyClay': {
      const matcap = createClayMatcapTexture(
        '#787e88',
        '#c3c9d4',
        'rgba(190, 215, 245, 0.25)',
        '#282c34'
      );
      return new THREE.MeshMatcapMaterial({
        matcap,
        vertexColors: true,
        wireframe,
      });
    }
    case 'skin': {
      return new THREE.MeshPhysicalMaterial({
        color: '#dba28c',
        roughness: 0.48,
        metalness: 0.0,
        sheen: 0.5,
        sheenColor: new THREE.Color('#f7b59e'),
        sheenRoughness: 0.65,
        clearcoat: 0.08,
        clearcoatRoughness: 0.45,
        vertexColors: true,
        wireframe,
      });
    }
    case 'plaster': {
      return new THREE.MeshStandardMaterial({
        color: '#dfd9ce',
        roughness: 0.78,
        metalness: 0.02,
        vertexColors: true,
        wireframe,
      });
    }
    case 'bronze': {
      return new THREE.MeshStandardMaterial({
        color: '#b0824f',
        roughness: 0.28,
        metalness: 0.88,
        envMapIntensity: 1.25,
        vertexColors: true,
        wireframe,
      });
    }
    case 'marble': {
      return new THREE.MeshPhysicalMaterial({
        color: '#eae6de',
        roughness: 0.34,
        metalness: 0.0,
        clearcoat: 0.55,
        clearcoatRoughness: 0.25,
        vertexColors: true,
        wireframe,
      });
    }
    case 'obsidian': {
      return new THREE.MeshPhysicalMaterial({
        color: '#1b1f27',
        roughness: 0.16,
        metalness: 0.12,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.35,
        vertexColors: true,
        wireframe,
      });
    }
    case 'normals': {
      return new THREE.MeshNormalMaterial({
        wireframe,
      });
    }
  }
}
