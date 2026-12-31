/**
 * Moonbloc 3D Engine — Adaptive Resolution, Region LOD & Device Quality Profiles
 * Pure TypeScript (zero React dependency, Node/SSR-safe).
 *
 * Balances visual fidelity and runtime performance across Android, desktop,
 * and maximum-quality GLB exports:
 * - Adaptive SDF voxel resolution driven by bounding-box aspect & feature complexity
 * - Region-weighted detail priority (face & hands keep highest relative density)
 * - Optimized geometry budgets for less-visible / interior parts
 * - Device-aware runtime profiles ('auto' | 'mobile' | 'balanced' | 'high' | 'max')
 */

export type QualityProfileName = 'auto' | 'mobile' | 'balanced' | 'high' | 'max';

export type ResolvedQualityProfile = Exclude<QualityProfileName, 'auto'>;

export type QualityRegion =
  | 'face'
  | 'hands'
  | 'hair'
  | 'body'
  | 'clothing'
  | 'secondary'
  | 'object';

export interface QualityConfig {
  /** Selected or detected concrete profile */
  profile: ResolvedQualityProfile;
  /** Human-readable label */
  label: string;
  /** Per-region resolution/segment multipliers prioritizing face & hands */
  regionScale: Record<QualityRegion, number>;
  /** Maximum total SDF grid voxels allowed for a single mesh extraction */
  maxVoxels: number;
  /** Multiplier applied to hair tufts, locks, braids & dreadlocks counts */
  hairTuftScale: number;
  /** Multiplier applied to SurfaceNets Laplacian smoothing passes */
  smoothScale: number;
  /** Procedural PBR CanvasTexture resolution (square px) */
  textureSize: number;
  /** Recommended max renderer devicePixelRatio for host viewport */
  recommendedDpr: number;
  /** Recommended shadow map resolution for host renderer */
  shadowMapSize: number;
  /** Whether dynamic shadows are recommended on this device tier */
  shadowsEnabled: boolean;
}

export const QUALITY_PRESETS: Record<ResolvedQualityProfile, QualityConfig> = {
  mobile: {
    profile: 'mobile',
    label: 'Mobile / Android',
    regionScale: {
      face: 0.9,
      hands: 0.88,
      hair: 0.66,
      body: 0.68,
      clothing: 0.66,
      secondary: 0.5,
      object: 0.68,
    },
    maxVoxels: 36_000,
    hairTuftScale: 0.58,
    smoothScale: 0.72,
    textureSize: 256,
    recommendedDpr: 1.5,
    shadowMapSize: 1024,
    shadowsEnabled: true,
  },
  balanced: {
    profile: 'balanced',
    label: 'Équilibré (Ordinateur)',
    regionScale: {
      face: 1.0,
      hands: 1.0,
      hair: 0.92,
      body: 0.88,
      clothing: 0.88,
      secondary: 0.68,
      object: 0.95,
    },
    maxVoxels: 72_000,
    hairTuftScale: 0.88,
    smoothScale: 0.95,
    textureSize: 256,
    recommendedDpr: 2.0,
    shadowMapSize: 2048,
    shadowsEnabled: true,
  },
  high: {
    profile: 'high',
    label: 'Haute qualité',
    regionScale: {
      face: 1.18,
      hands: 1.16,
      hair: 1.08,
      body: 1.02,
      clothing: 1.04,
      secondary: 0.78,
      object: 1.18,
    },
    maxVoxels: 115_000,
    hairTuftScale: 1.12,
    smoothScale: 1.05,
    textureSize: 512,
    recommendedDpr: 2.0,
    shadowMapSize: 2048,
    shadowsEnabled: true,
  },
  max: {
    profile: 'max',
    label: 'Qualité maximale (Export GLB)',
    regionScale: {
      face: 1.38,
      hands: 1.34,
      hair: 1.24,
      body: 1.18,
      clothing: 1.2,
      secondary: 0.92,
      object: 1.38,
    },
    maxVoxels: 190_000,
    hairTuftScale: 1.35,
    smoothScale: 1.2,
    textureSize: 1024,
    recommendedDpr: 2.0,
    shadowMapSize: 4096,
    shadowsEnabled: true,
  },
};

/** Default live profile used when callers omit the optional QualityConfig argument */
export const DEFAULT_QUALITY_CONFIG: QualityConfig = QUALITY_PRESETS.balanced;

interface NavigatorLike {
  userAgent?: string;
  hardwareConcurrency?: number;
  deviceMemory?: number;
  maxTouchPoints?: number;
}

/**
 * Automatically selects a safe runtime quality profile based on device signals
 * (Android/mobile UA, CPU cores, deviceMemory, and software WebGL fallback).
 * Completely safe in Node/SSR environments where navigator/window are absent.
 */
export function detectDeviceQualityProfile(isSoftwareGl = false): ResolvedQualityProfile {
  if (isSoftwareGl) return 'mobile';

  const nav: NavigatorLike | undefined =
    typeof navigator !== 'undefined' ? (navigator as NavigatorLike) : undefined;
  if (!nav) return 'balanced';

  const ua = (nav.userAgent ?? '').toLowerCase();
  const isAndroid = ua.includes('android');
  const isMobileUa =
    isAndroid ||
    ua.includes('iphone') ||
    ua.includes('ipad') ||
    ua.includes('ipod') ||
    ua.includes('mobile');

  const cores = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 4;
  const memory = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined;

  if (isAndroid || isMobileUa) {
    // Only step up to balanced on very capable modern tablets/flagships
    if (memory !== undefined && memory >= 8 && cores >= 8) {
      return 'balanced';
    }
    return 'mobile';
  }

  // Desktop classification
  if ((memory !== undefined && memory <= 4) || cores <= 4) {
    return 'balanced';
  }
  if (cores >= 8 && (memory === undefined || memory >= 8)) {
    return 'high';
  }
  return 'balanced';
}

/** Resolves a QualityProfileName (including 'auto') into a concrete QualityConfig */
export function resolveQualityConfig(
  profile: QualityProfileName = 'auto',
  isSoftwareGl = false
): QualityConfig {
  const concrete =
    profile === 'auto' ? detectDeviceQualityProfile(isSoftwareGl) : profile;
  const base = QUALITY_PRESETS[concrete] ?? QUALITY_PRESETS.balanced;
  return {
    ...base,
    textureSize: isSoftwareGl ? Math.min(512, base.textureSize) : base.textureSize,
    regionScale: { ...base.regionScale },
  };
}

export interface AdaptiveResolutionParams {
  /** Physical bounding box dimensions [sizeX, sizeY, sizeZ] of the SDF domain */
  boundsSize: [number, number, number];
  /** Reference voxel resolution for the 'balanced' baseline */
  baseResolution: [number, number, number];
  /** Geometric/visual complexity factor (e.g., 0.7 simple .. 1.45 highly sculpted) */
  complexity?: number;
  /** Target body/object region for LOD weighting (face & hands get highest priority) */
  region: QualityRegion;
  /** Active quality config (defaults to balanced if omitted) */
  config?: QualityConfig;
  /** Hard per-axis lower bound to preserve watertight SurfaceNets topology */
  minAxis?: number;
  /** Hard per-axis upper bound to prevent runaway allocations */
  maxAxis?: number;
  /** Optional blend strength [0..1] toward bounding-box aspect ratio (default 0.25) */
  aspectBlend?: number;
}

/**
 * Computes an adaptive [nx, ny, nz] SDF grid resolution scaled by:
 * 1. Region importance (face/hands > hair/body/clothing > secondary interior parts)
 * 2. Object/feature complexity (curls, density, volume, detailLevel)
 * 3. Physical bounding-box aspect ratio (avoids wasting stretched voxels)
 * 4. Total voxel budget cap per device profile (keeps Android memory stable)
 */
export function computeAdaptiveResolution(
  params: AdaptiveResolutionParams
): [number, number, number] {
  const config = params.config ?? DEFAULT_QUALITY_CONFIG;
  const complexity = Math.min(1.6, Math.max(0.6, params.complexity ?? 1.0));
  const regionMul = config.regionScale[params.region] ?? 1.0;
  const minAxis = params.minAxis ?? 8;
  const maxAxis = params.maxAxis ?? 72;
  const aspectBlend = Math.min(0.6, Math.max(0, params.aspectBlend ?? 0.25));

  const [sx, sy, sz] = params.boundsSize;
  const [bx, by, bz] = params.baseResolution;
  const maxSize = Math.max(1e-5, sx, sy, sz);
  const maxBase = Math.max(1, bx, by, bz);

  // Subtle aspect-aware redistribution so narrow/flat regions don't waste voxels
  const aspectRes = [
    bx * (1 - aspectBlend) + maxBase * (sx / maxSize) * aspectBlend,
    by * (1 - aspectBlend) + maxBase * (sy / maxSize) * aspectBlend,
    bz * (1 - aspectBlend) + maxBase * (sz / maxSize) * aspectBlend,
  ];

  // Combine region priority & complexity with mild sublinear scaling on extreme combos
  const scale = regionMul * (0.35 + complexity * 0.65);

  let nx = aspectRes[0] * scale;
  let ny = aspectRes[1] * scale;
  let nz = aspectRes[2] * scale;

  // Enforce per-profile total voxel budget cap while preserving proportions
  const rawVoxels = Math.max(1, nx * ny * nz);
  if (rawVoxels > config.maxVoxels) {
    const budgetScale = Math.cbrt(config.maxVoxels / rawVoxels);
    nx *= budgetScale;
    ny *= budgetScale;
    nz *= budgetScale;
  }

  const clampAxis = (v: number, baseMin: number) =>
    Math.min(maxAxis, Math.max(Math.min(minAxis, baseMin), Math.round(v)));

  return [clampAxis(nx, bx), clampAxis(ny, by), clampAxis(nz, bz)];
}

/** Scales procedural mesh segment counts (spheres, tubes, lathes, ribbons) by region & quality */
export function computeAdaptiveSegments(
  baseSegs: number,
  region: QualityRegion,
  config: QualityConfig = DEFAULT_QUALITY_CONFIG,
  minSegs = 4,
  complexity = 1.0
): number {
  const regionMul = config.regionScale[region] ?? 1.0;
  const c = Math.min(1.5, Math.max(0.65, complexity));
  return Math.max(minSegs, Math.round(baseSegs * regionMul * (0.4 + c * 0.6)));
}

/** Scales SurfaceNets smoothing iterations safely according to the active quality profile */
export function computeAdaptiveSmoothIterations(
  baseIterations: number,
  config: QualityConfig = DEFAULT_QUALITY_CONFIG
): number {
  if (baseIterations <= 0) return 0;
  return Math.max(1, Math.round(baseIterations * config.smoothScale));
}

/** Estimates normalized hair geometric complexity from style & user sliders */
export function computeHairComplexity(
  style: string,
  volume: number,
  density: number,
  length: number,
  curlSize: number
): number {
  const styleBase =
    style === 'afro'
      ? 1.24
      : style === 'curly'
        ? 1.12
        : style === 'wavy'
          ? 1.08
          : style === 'braids'
            ? 1.08
            : style === 'messy'
              ? 1.04
              : style === 'bangs'
                ? 1.02
                : style === 'dreadlocks'
                  ? 1.04
                  : style === 'long_straight'
                    ? 0.98
                    : style === 'short_straight'
                      ? 0.9
                      : 0.7;
  // Tighter curls (smaller curlSize) and higher volume/density need finer grid detail
  const curlFactor = style === 'afro' || style === 'curly' || style === 'wavy'
    ? 1.16 - Math.min(1.4, curlSize) * 0.14
    : 1.0;
  const volFactor = 0.86 + Math.min(1.6, volume) * 0.14;
  const densFactor = 0.9 + Math.min(1.4, density) * 0.1;
  const lenFactor = 0.92 + Math.min(1.6, length) * 0.08;
  return Math.min(1.55, Math.max(0.75, styleBase * curlFactor * volFactor * densFactor * lenFactor));
}

/** Estimates normalized object geometric complexity from category & detailLevel slider */
export function computeObjectComplexity(category: string, detailLevel: number): number {
  const catBase =
    category === 'vehicles' || category === 'animals'
      ? 1.15
      : category === 'furniture' || category === 'electronics'
        ? 1.05
        : category === 'nature' || category === 'everyday'
          ? 1.0
          : category === 'tools' || category === 'creatures'
            ? 0.95
            : 0.85; // buildings are mostly crisp architectural planes
  return Math.min(1.55, Math.max(0.6, catBase * detailLevel));
}
