export type BrushType =
  | 'draw'
  | 'clay'
  | 'carve'
  | 'crease'
  | 'inflate'
  | 'smooth'
  | 'pinch'
  | 'flatten'
  | 'scrape'
  | 'fill'
  | 'grab'
  | 'snake'
  | 'twist'
  | 'mask';

export type BrushFalloff = 'smooth' | 'sharp' | 'flat';

export type MaterialPresetId =
  | 'chavant'
  | 'greyClay'
  | 'skin'
  | 'plaster'
  | 'bronze'
  | 'marble'
  | 'obsidian'
  | 'normals';

export type CameraViewPreset = 'threeQuarter' | 'front' | 'side' | 'top';

export type SdfResolution = 76 | 96 | 116;

export type SdfShape =
  | 'sphere'
  | 'ellipsoid'
  | 'box'
  | 'roundBox'
  | 'capsule'
  | 'taperedCapsule'
  | 'cylinder'
  | 'cone'
  | 'torus';

export type SdfOperation = 'union' | 'subtract' | 'intersect';

export interface SdfPrimitive {
  id: string;
  label?: string;
  shape: SdfShape;
  op: SdfOperation;
  /** Smooth blending radius in world units (0 = sharp boolean, 0.005..0.02 for fingers/teeth, 0.06..0.20 for organic blend) */
  blend: number;
  /** Center position [x, y, z] (used for non-segment shapes) */
  pos: [number, number, number];
  /** Euler rotation in degrees [rx, ry, rz] */
  rot?: [number, number, number];
  /** Dimensions depending on shape */
  size: [number, number, number];
  /** Start point [x, y, z] for taperedCapsule */
  from?: [number, number, number];
  /** End point [x, y, z] for taperedCapsule */
  to?: [number, number, number];
  /** Start radius for taperedCapsule */
  r1?: number;
  /** End radius for taperedCapsule */
  r2?: number;
  /** Extra shape parameter (e.g. corner radius for roundBox) */
  param?: number;
  /** Mirror across X=0 plane */
  mirrorX?: boolean;
}

export interface SdfSurfaceDetail {
  noiseAmplitude?: number;
  noiseFrequency?: number;
  twistY?: number;
  taperY?: number;
}

export interface AiPostStroke {
  brush: 'carve' | 'crease' | 'clay' | 'inflate' | 'pinch' | 'flatten';
  pos: [number, number, number];
  normal: [number, number, number];
  radius: number;
  strength: number;
  mirrorX?: boolean;
}

export interface SculptRecipe {
  title: string;
  description: string;
  primitives: SdfPrimitive[];
  detail?: SdfSurfaceDetail;
  postStrokes?: AiPostStroke[];
  suggestedSymmetry?: boolean;
}

export interface MeshStats {
  vertices: number;
  triangles: number;
}

export interface PresetItem {
  id: string;
  name: string;
  category: string;
  recipe: SculptRecipe;
}
