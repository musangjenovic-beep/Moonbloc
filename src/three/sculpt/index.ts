import * as THREE from 'three';
import {
  buildVertexAdjacency,
  marchingCubesToGeometry,
  type VertexAdjacency,
} from './marchingCubes';
import { createSculptMaterial } from './materials';
import { SCULPT_PRESETS } from './presets';
import {
  applyAiPostStrokes,
  applySculptStroke,
  smoothEntireMesh,
  subdivideGeometry,
} from './sculptBrushes';
import { evaluateRecipeToGrid, type SdfGridResult } from './sdfEngine';
import type {
  AiPostStroke,
  BrushFalloff,
  BrushType,
  MaterialPresetId,
  SculptRecipe,
  SdfPrimitive,
} from './sculpt';

export * from './sculpt';
export {
  SCULPT_PRESETS,
  evaluateRecipeToGrid,
  marchingCubesToGeometry,
  buildVertexAdjacency,
  applySculptStroke,
  applyAiPostStrokes,
  smoothEntireMesh,
  subdivideGeometry,
  createSculptMaterial,
};
export type { SdfGridResult, VertexAdjacency };

export type SculptResolutionPreset = 'fast' | 'balanced' | 'high' | 'ultra';

export const SCULPT_RESOLUTION_MAP: Record<SculptResolutionPreset, number> = {
  fast: 48,
  balanced: 68,
  high: 92,
  ultra: 112,
};

export interface SerializableSculptStroke {
  id: string;
  /** Target body/object part, e.g. 'head', 'nose', 'jaw', 'cheeks', 'ears', 'mouth', 'torso', 'full' */
  part?: string;
  brush: BrushType;
  /** Local position relative to target geometry bounding box center (meters or normalized [-1..1] if normalized=true) */
  pos: [number, number, number];
  /** Optional stroke normal (auto-estimated from nearest vertex normal when omitted) */
  normal?: [number, number, number];
  /** Displacement vector for grab/snake brushes */
  delta?: [number, number, number];
  radius: number;
  strength: number;
  falloff?: BrushFalloff;
  symmetryX?: boolean;
  invert?: boolean;
  normalized?: boolean;
  label?: string;
}

/**
 * Taubin (lambda/mu) volume-preserving smoothing.
 * Removes Marching Cubes stair-stepping without shrinking anatomical silhouettes.
 */
export function taubinSmoothGeometry(
  geometry: THREE.BufferGeometry,
  iterations = 4,
  lambda = 0.48,
  mu = -0.5,
  maskProtected?: Float32Array
): THREE.BufferGeometry {
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr || posAttr.count === 0) return geometry;

  const adj = buildVertexAdjacency(geometry);
  const pos = posAttr.array as Float32Array;
  const count = posAttr.count;
  const scratch = new Float32Array(pos.length);

  const runPass = (factor: number) => {
    for (let i = 0; i < count; i++) {
      const start = adj.offsets[i];
      const end = adj.offsets[i + 1];
      const degree = end - start;
      const i3 = i * 3;
      if (degree === 0) {
        scratch[i3] = pos[i3];
        scratch[i3 + 1] = pos[i3 + 1];
        scratch[i3 + 2] = pos[i3 + 2];
        continue;
      }
      let ax = 0;
      let ay = 0;
      let az = 0;
      for (let e = start; e < end; e++) {
        const nb = adj.neighbors[e] * 3;
        ax += pos[nb];
        ay += pos[nb + 1];
        az += pos[nb + 2];
      }
      const inv = 1 / degree;
      const w = maskProtected ? factor * (1 - maskProtected[i]) : factor;
      scratch[i3] = pos[i3] + (ax * inv - pos[i3]) * w;
      scratch[i3 + 1] = pos[i3 + 1] + (ay * inv - pos[i3 + 1]) * w;
      scratch[i3 + 2] = pos[i3 + 2] + (az * inv - pos[i3 + 2]) * w;
    }
    pos.set(scratch);
  };

  const safeIters = Math.max(1, Math.min(20, Math.round(iterations)));
  for (let iter = 0; iter < safeIters; iter++) {
    runPass(lambda);
    runPass(mu);
  }

  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Ensures geometry has an initialized vertex normal and position attribute ready for sculpting.
 */
function ensureSculptAttributes(geometry: THREE.BufferGeometry): {
  posAttr: THREE.BufferAttribute;
  normAttr: THREE.BufferAttribute;
} {
  if (!geometry.getAttribute('normal')) {
    geometry.computeVertexNormals();
  }
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normAttr = geometry.getAttribute('normal') as THREE.BufferAttribute;
  return { posAttr, normAttr };
}

/**
 * Computes the nearest vertex normal to a local point for automatic stroke orientation.
 */
function estimateNormalAtPoint(
  posAttr: THREE.BufferAttribute,
  normAttr: THREE.BufferAttribute,
  point: THREE.Vector3
): THREE.Vector3 {
  const pos = posAttr.array as Float32Array;
  const nrm = normAttr.array as Float32Array;
  let bestIdx = 0;
  let bestDistSq = Infinity;
  for (let i = 0; i < posAttr.count; i++) {
    const i3 = i * 3;
    const dx = pos[i3] - point.x;
    const dy = pos[i3 + 1] - point.y;
    const dz = pos[i3 + 2] - point.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestIdx = i;
    }
  }
  const j = bestIdx * 3;
  const out = new THREE.Vector3(nrm[j], nrm[j + 1], nrm[j + 2]);
  if (out.lengthSq() < 1e-6) out.set(0, 0, 1);
  return out.normalize();
}

/**
 * Applies a list of precision sculpt strokes to a BufferGeometry in-place.
 * Handles both standard mttc brushes and directional grab displacements with optional X mirror symmetry.
 * Note: For indexed BufferGeometries, morphAttributes (facial expressions) are updated in lockstep
 * so sculpted nose/cheek/jaw adjustments never break lip-sync or blinking!
 */
export function applySculptStrokesToGeometry(
  geometry: THREE.BufferGeometry,
  strokes: SerializableSculptStroke[]
): { appliedCount: number; affectedVertices: number } {
  if (!strokes.length) return { appliedCount: 0, affectedVertices: 0 };
  const { posAttr, normAttr } = ensureSculptAttributes(geometry);
  geometry.computeBoundingBox();
  const bbox = geometry.boundingBox ?? new THREE.Box3(new THREE.Vector3(-0.1, -0.1, -0.1), new THREE.Vector3(0.1, 0.1, 0.1));
  const center = bbox.getCenter(new THREE.Vector3());
  const size = bbox.getSize(new THREE.Vector3());
  const maxDim = Math.max(0.01, size.x, size.y, size.z);

  // Snapshot original positions so we can propagate identical delta to morphTargets
  const baseBefore = new Float32Array(posAttr.array as Float32Array);
  const adj = buildVertexAdjacency(geometry);

  let appliedCount = 0;

  for (const s of strokes) {
    const point = s.normalized
      ? new THREE.Vector3(
          center.x + s.pos[0] * (size.x * 0.5),
          center.y + s.pos[1] * (size.y * 0.5),
          center.z + s.pos[2] * (size.z * 0.5)
        )
      : new THREE.Vector3(s.pos[0], s.pos[1], s.pos[2]);

    const radius = s.normalized ? Math.max(0.004, s.radius * maxDim * 0.5) : Math.max(0.004, s.radius);
    const strength = Math.max(0.01, Math.min(2.0, s.strength));
    const falloff: BrushFalloff = s.falloff ?? 'smooth';
    const symmetryX = s.symmetryX !== false;

    if (s.brush === 'grab' || s.brush === 'snake') {
      const delta = s.delta
        ? new THREE.Vector3(s.delta[0], s.delta[1], s.delta[2])
        : new THREE.Vector3(0, 0, strength * radius * 0.45);
      if (s.normalized) delta.multiplyScalar(maxDim * 0.5);
      const posArr = posAttr.array as Float32Array;
      const rSq = radius * radius;
      const sides = symmetryX && Math.abs(point.x) > 0.002 ? [1, -1] : [1];
      let touched = false;
      for (const side of sides) {
        const px = side === 1 ? point.x : -point.x;
        const dxSign = side === 1 ? 1 : -1;
        for (let i = 0; i < posAttr.count; i++) {
          const i3 = i * 3;
          const vx = posArr[i3] - px;
          const vy = posArr[i3 + 1] - point.y;
          const vz = posArr[i3 + 2] - point.z;
          const d2 = vx * vx + vy * vy + vz * vz;
          if (d2 >= rSq) continue;
          const r = Math.sqrt(d2 / rSq);
          const w = falloff === 'sharp' ? (1 - r) ** 3 : falloff === 'flat' ? (r < 0.6 ? 1 : (1 - r) / 0.4) : (1 - r * r) ** 2;
          posArr[i3] += delta.x * dxSign * w;
          posArr[i3 + 1] += delta.y * w;
          posArr[i3 + 2] += delta.z * w;
          touched = true;
        }
      }
      if (touched) {
        posAttr.needsUpdate = true;
        geometry.computeVertexNormals();
        appliedCount++;
      }
      continue;
    }

    const normal = s.normal
      ? new THREE.Vector3(s.normal[0], s.normal[1], s.normal[2]).normalize()
      : estimateNormalAtPoint(posAttr, normAttr, point);

    const changed = applySculptStroke(geometry, adj, point, normal, {
      brush: s.brush,
      radius,
      strength,
      falloff,
      symmetryX,
      invert: Boolean(s.invert),
    });
    if (changed) {
      appliedCount++;
    }
  }

  // Compute net sculpt offset and shift any relative/non-relative morph targets so facial rigs stay intact!
  const posAfter = posAttr.array as Float32Array;
  let affectedVertices = 0;
  for (let i = 0; i < posAttr.count; i++) {
    const i3 = i * 3;
    const dx = posAfter[i3] - baseBefore[i3];
    const dy = posAfter[i3 + 1] - baseBefore[i3 + 1];
    const dz = posAfter[i3 + 2] - baseBefore[i3 + 2];
    if (dx * dx + dy * dy + dz * dz > 1e-10) {
      affectedVertices++;
    }
  }

  if (affectedVertices > 0 && !geometry.morphTargetsRelative && geometry.morphAttributes.position) {
    for (const morphAttr of geometry.morphAttributes.position) {
      const mArr = morphAttr.array as Float32Array;
      for (let i = 0; i < mArr.length; i++) {
        mArr[i] += posAfter[i] - baseBefore[i];
      }
      morphAttr.needsUpdate = true;
    }
  }

  if (appliedCount > 0) {
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  }

  return { appliedCount, affectedVertices };
}

export interface BuildSculptMeshOptions {
  resolution?: SculptResolutionPreset | number;
  materialPreset?: MaterialPresetId;
  color?: string;
  smoothIterations?: number;
  targetHeight?: number;
  groundToZero?: boolean;
  extraStrokes?: SerializableSculptStroke[];
}

/**
 * Compiles an SDF SculptRecipe into a production-ready Three.js Mesh with
 * Marching Cubes extraction, Taubin smoothing, AI post-strokes, and optional grounding.
 */
export function buildSculptedMeshFromRecipe(
  recipe: SculptRecipe,
  options: BuildSculptMeshOptions = {}
): { mesh: THREE.Mesh; vertices: number; triangles: number } {
  const res =
    typeof options.resolution === 'number'
      ? Math.max(32, Math.min(128, Math.round(options.resolution)))
      : SCULPT_RESOLUTION_MAP[options.resolution ?? 'balanced'];

  const grid = evaluateRecipeToGrid(recipe, res);
  const geometry = marchingCubesToGeometry(grid, 0);

  if ((options.smoothIterations ?? 4) > 0) {
    taubinSmoothGeometry(geometry, options.smoothIterations ?? 4);
  }

  if (recipe.postStrokes && recipe.postStrokes.length > 0) {
    const adj = buildVertexAdjacency(geometry);
    applyAiPostStrokes(geometry, adj, recipe.postStrokes as AiPostStroke[]);
  }

  if (options.extraStrokes && options.extraStrokes.length > 0) {
    applySculptStrokesToGeometry(geometry, options.extraStrokes);
  }

  geometry.computeBoundingBox();
  const bbox = geometry.boundingBox;
  if (bbox && options.targetHeight && options.targetHeight > 0) {
    const size = bbox.getSize(new THREE.Vector3());
    const h = Math.max(0.01, size.y);
    const s = options.targetHeight / h;
    geometry.scale(s, s, s);
    geometry.computeBoundingBox();
  }

  if (geometry.boundingBox && options.groundToZero !== false) {
    const minY = geometry.boundingBox.min.y;
    const cx = (geometry.boundingBox.min.x + geometry.boundingBox.max.x) * 0.5;
    const cz = (geometry.boundingBox.min.z + geometry.boundingBox.max.z) * 0.5;
    geometry.translate(-cx, -minY, -cz);
  }

  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const material = createSculptMaterial(options.materialPreset ?? 'greyClay', false);
  if (options.color && material instanceof THREE.MeshStandardMaterial) {
    material.color.set(options.color);
    // Keep vertex color off when an explicit custom color override is requested so it stays vivid
    if (options.materialPreset === 'greyClay' || !options.materialPreset) {
      material.vertexColors = false;
    }
  }

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = `Sculpt_${recipe.title.replace(/\s+/g, '_')}`;

  const posCount = geometry.getAttribute('position')?.count ?? 0;
  const idxCount = geometry.getIndex()?.count ?? posCount;
  return {
    mesh,
    vertices: posCount,
    triangles: Math.floor(idxCount / 3),
  };
}

/**
 * Built-in precision anatomical sculpt recipe helpers for MCP quick-sculpting.
 */
export function buildQuickSculptRecipe(
  kind: 'bust' | 'skull' | 'vase' | 'rock' | 'pillar' | 'crown' | 'custom',
  title?: string,
  primitives?: SdfPrimitive[]
): SculptRecipe {
  if (kind === 'skull') {
    const skull = SCULPT_PRESETS.find((p) => p.id === 'human_skull');
    if (skull) return skull.recipe;
  }
  if (kind === 'custom' && primitives && primitives.length > 0) {
    return {
      title: title || 'Objet sculpté IA',
      description: 'Maillage SDF généré par MCP',
      primitives,
      suggestedSymmetry: true,
    };
  }
  if (kind === 'vase') {
    return {
      title: title || 'Vase sculpté',
      description: 'Vase céramique organique',
      suggestedSymmetry: true,
      primitives: [
        { id: 'base', shape: 'cylinder', op: 'union', blend: 0.04, pos: [0, 0.08, 0], size: [0.16, 0.08, 0.16] },
        { id: 'body', shape: 'ellipsoid', op: 'union', blend: 0.12, pos: [0, 0.36, 0], size: [0.24, 0.28, 0.24] },
        { id: 'neck', shape: 'cylinder', op: 'union', blend: 0.09, pos: [0, 0.68, 0], size: [0.1, 0.16, 0.1] },
        { id: 'rim', shape: 'torus', op: 'union', blend: 0.04, pos: [0, 0.82, 0], size: [0.11, 0.028, 0.11] },
        { id: 'hole', shape: 'cylinder', op: 'subtract', blend: 0.02, pos: [0, 0.78, 0], size: [0.075, 0.2, 0.075] },
      ],
    };
  }
  if (kind === 'rock') {
    return {
      title: title || 'Rocher organique',
      description: 'Rocher sculpté SDF avec reliefs',
      detail: { noiseAmplitude: 0.022, noiseFrequency: 5.5 },
      primitives: [
        { id: 'core', shape: 'ellipsoid', op: 'union', blend: 0.08, pos: [0, 0.22, 0], size: [0.42, 0.28, 0.36] },
        { id: 'side', shape: 'ellipsoid', op: 'union', blend: 0.12, pos: [0.24, 0.15, 0.12], size: [0.22, 0.18, 0.2] },
        { id: 'top', shape: 'roundBox', op: 'union', blend: 0.1, pos: [-0.1, 0.32, -0.06], rot: [12, 24, -8], size: [0.2, 0.14, 0.2], param: 0.05 },
      ],
    };
  }
  if (kind === 'pillar') {
    return {
      title: title || 'Colonne classique',
      description: 'Colonne sculptée avec chapiteau',
      suggestedSymmetry: true,
      primitives: [
        { id: 'plinth', shape: 'roundBox', op: 'union', blend: 0.02, pos: [0, 0.06, 0], size: [0.22, 0.06, 0.22], param: 0.015 },
        { id: 'shaft', shape: 'cylinder', op: 'union', blend: 0.04, pos: [0, 0.56, 0], size: [0.14, 0.46, 0.14] },
        { id: 'ring1', shape: 'torus', op: 'union', blend: 0.02, pos: [0, 0.14, 0], size: [0.15, 0.025, 0.15] },
        { id: 'ring2', shape: 'torus', op: 'union', blend: 0.02, pos: [0, 0.98, 0], size: [0.16, 0.03, 0.16] },
        { id: 'cap', shape: 'roundBox', op: 'union', blend: 0.025, pos: [0, 1.06, 0], size: [0.22, 0.05, 0.22], param: 0.015 },
      ],
    };
  }
  if (kind === 'crown') {
    return {
      title: title || 'Couronne sculptée',
      description: 'Couronne royale ornementée',
      suggestedSymmetry: true,
      primitives: [
        { id: 'band', shape: 'torus', op: 'union', blend: 0.03, pos: [0, 0.08, 0], size: [0.22, 0.045, 0.22] },
        { id: 'rim', shape: 'cylinder', op: 'union', blend: 0.02, pos: [0, 0.14, 0], size: [0.22, 0.06, 0.22] },
        { id: 'cut', shape: 'cylinder', op: 'subtract', blend: 0.01, pos: [0, 0.15, 0], size: [0.18, 0.16, 0.18] },
        { id: 'sp1', shape: 'cone', op: 'union', blend: 0.02, pos: [0, 0.24, 0.21], size: [0.045, 0.11, 0.045] },
        { id: 'sp2', shape: 'cone', op: 'union', blend: 0.02, pos: [0.16, 0.23, 0.12], size: [0.04, 0.095, 0.04], mirrorX: true },
        { id: 'sp3', shape: 'cone', op: 'union', blend: 0.02, pos: [0.18, 0.22, -0.08], size: [0.038, 0.09, 0.038], mirrorX: true },
      ],
    };
  }
  // Default: stylized anatomical bust
  return {
    title: title || 'Buste sculpté',
    description: 'Buste humain harmonieux prêt à être affiné au pinceau',
    suggestedSymmetry: true,
    primitives: [
      { id: 'shoulders', shape: 'ellipsoid', op: 'union', blend: 0.09, pos: [0, 0.14, 0], size: [0.34, 0.18, 0.18] },
      { id: 'neck', shape: 'taperedCapsule', op: 'union', blend: 0.07, pos: [0, 0.31, 0], from: [0, 0.2, -0.01], to: [0, 0.42, 0.01], r1: 0.095, r2: 0.082, size: [0.09, 0.22, 0.09] },
      { id: 'cranium', shape: 'ellipsoid', op: 'union', blend: 0.08, pos: [0, 0.6, -0.01], size: [0.155, 0.185, 0.175] },
      { id: 'jaw', shape: 'ellipsoid', op: 'union', blend: 0.08, pos: [0, 0.49, 0.055], size: [0.115, 0.11, 0.12] },
      { id: 'nose', shape: 'taperedCapsule', op: 'union', blend: 0.035, pos: [0, 0.565, 0.16], from: [0, 0.6, 0.14], to: [0, 0.53, 0.185], r1: 0.022, r2: 0.028, size: [0.025, 0.07, 0.04] },
      { id: 'orbit', shape: 'ellipsoid', op: 'subtract', blend: 0.035, pos: [0.055, 0.605, 0.145], size: [0.036, 0.026, 0.032], mirrorX: true },
    ],
  };
}
