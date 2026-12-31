/**
 * Moonbloc 3D Engine — Gravity-Draped Tailored Clothing Engine (V3.1)
 * - Strictly isolates core torso gravity drape from arms/elbows/armpits
 *   (eliminates bat-wing arm webbing, pinched jacket holes, & square shoulders!)
 * - Clean arm-axis sleeve clipping for short sleeves (zero armpit cutouts!)
 * - Sleeve-matched cuff skinning (cuffs never detach when bending arms/wrists!)
 * - Tailored tapered trousers with subtle natural drape
 * - Seamless cylindrical UV projection across all curved garments
 */

import * as THREE from 'three';
import {
  createLoftGeometry,
  extractSurfaceNetsSDF,
  sdEllipsoid,
  sdRoundBox,
  sdRoundCone,
  smax,
  smin,
  type LoftRing,
} from './GeometryEngine';
import type { MaterialEngine } from './MaterialEngine';
import { computeMorphologyProfile } from './MorphologyEngine';
import {
  DEFAULT_QUALITY_CONFIG,
  computeAdaptiveResolution,
  computeAdaptiveSegments,
  computeAdaptiveSmoothIterations,
  type QualityConfig,
} from './QualityProfile';
import {
  bindProceduralSkinWeights,
  type HumanoidLandmarks,
  type RigBuildResult,
} from './SkeletonEngine';
import type { CharacterSpec } from './types';

export type BodySdfFn = (absX: number, y: number, z: number) => number;

export function buildClothingParts(
  spec: CharacterSpec,
  lm: HumanoidLandmarks,
  rig: RigBuildResult,
  matEngine: MaterialEngine,
  bodySdf: BodySdfFn,
  quality: QualityConfig = DEFAULT_QUALITY_CONFIG
): { group: THREE.Group; skinned: THREE.SkinnedMesh[] } {
  const group = new THREE.Group();
  group.name = 'ClothingGroup';
  const skinned: THREE.SkinnedMesh[] = [];
  const H = lm.totalHeight;
  const c = spec.clothing;
  const morph = computeMorphologyProfile(spec);
  // Subtle cozy ease for infants/children and relaxed drape for elders
  const ageEase = morph.age < 10 ? H * 0.0028 : morph.age > 60 ? H * 0.0018 : 0;

  const skinMesh = (
    name: string,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    allowedBones: string[],
    sharpness = 3.6
  ): THREE.SkinnedMesh => {
    bindProceduralSkinWeights(geo, rig.segments, new THREE.Vector3(), allowedBones, sharpness);
    const mesh = new THREE.SkinnedMesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.bind(rig.skeleton);
    group.add(mesh);
    skinned.push(mesh);
    return mesh;
  };

  /* ---------------- 1. TOP GARMENT ---------------- */
  if (c.top.style !== 'none') {
    const isSweater = c.top.style === 'sweater';
    const isJacket = c.top.style === 'jacket';
    const isTshirt = c.top.style === 'tshirt';
    const fitEase = (c.top.fit ?? 0.5) * H * 0.0045 + ageEase;
    // Clean realistic garment thickness (no scuba balloon inflation)
    const baseThick = H * (isJacket ? 0.0115 : isSweater ? 0.0095 : 0.0068) + fitEase;

    const topMat = matEngine.createMaterial(c.top.material, c.top.color, {
      normalScale: isSweater ? 0.32 : 0.22,
      roughness: isSweater ? 0.96 : 0.92,
      textureSize: quality.textureSize,
    });
    const trimColor = isSweater
      ? c.top.secondaryColor
      : `#${new THREE.Color(c.top.color).multiplyScalar(0.84).getHexString()}`;
    const trimMat = matEngine.createMaterial(isSweater ? 'knit' : c.top.material, trimColor, {
      normalScale: isSweater ? 0.4 : 0.26,
      roughness: 0.96,
      textureSize: quality.textureSize,
    });

    const hemY = lm.hipsY + H * (isJacket ? -0.022 : isSweater ? 0.006 : 0.014);
    const neckCutY = lm.shoulderY + H * (isJacket ? 0.036 : isSweater ? 0.038 : 0.034);
    const slFrac = isSweater || isJacket ? Math.max(0.89, c.top.sleeveLength) : Math.min(0.45, Math.max(0.32, c.top.sleeveLength));

    const shPt = new THREE.Vector3(lm.shoulderX * 0.94, lm.shoulderY - H * 0.012, -H * 0.004);
    const wrPt = new THREE.Vector3(lm.wristX, lm.wristY, H * 0.005);
    const armVec = wrPt.clone().sub(shPt);
    const armLen = armVec.length();
    const armDir = armVec.clone().normalize();
    const armStopDist = armLen * slFrac;
    const cuffPt = shPt.clone().addScaledVector(armDir, armStopDist);

    const topBones = [
      'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck',
      'LeftShoulder', 'RightShoulder',
      'LeftArm', 'RightArm',
      'LeftForeArm', 'RightForeArm',
    ];

    const topSdf = (ax: number, y: number, z: number): number => {
      const raw = bodySdf(ax, y, z);

      // Gentle gravity ease STRICTLY on the front/back lower torso (NEVER touches arms, shoulders, or armpits!)
      let eased = raw;
      const coreHalfW = lm.shoulderX * 0.54;
      if (ax < coreHalfW && y > hemY - H * 0.008 && y < lm.spine1Y) {
        const horizMask = Math.max(0, 1 - Math.pow(ax / coreHalfW, 2));
        const vertMask = Math.max(0, 1 - (y - hemY) / (lm.spine1Y - hemY));
        // Only fill shallow lumbar/side hollows subtly under gravity
        const upperY = Math.min(lm.spine1Y + H * 0.015, y + H * 0.035);
        const upper = bodySdf(ax, upperY, z);
        const fill = Math.min(raw, upper + H * 0.006);
        eased = THREE.MathUtils.lerp(raw, fill, horizMask * vertMask * (isJacket ? 0.35 : 0.25));
      }

      // Soft asymmetric vertical drape folds near hem (zero corduroy rings!)
      const theta = Math.atan2(ax, z);
      const hemProx = Math.max(0, 1 - (y - hemY) / (H * 0.22));
      const foldWave =
        (Math.sin(theta * 4.0 + 0.4 + y * 4.0) * 0.55 +
          Math.sin(theta * 6.0 - 1.2 + y * 2.5) * 0.45) *
        H *
        (isTshirt ? 0.0005 : 0.0014) *
        hemProx *
        hemProx;

      // Soft sweater blousing right above cinched waist hem
      const blouse = isSweater
        ? Math.exp(-Math.pow((y - (hemY + H * 0.045)) / (H * 0.048), 2)) * H * 0.0032
        : 0;
      const hemCinch = isSweater
        ? -Math.exp(-Math.pow((y - hemY) / (H * 0.022), 2)) * H * 0.0018
        : 0;

      // Subtle hem clearance over waistband strictly on core torso (never widens sleeves!)
      const hemClear = isSweater && ax < lm.shoulderX * 0.7 && y < hemY + H * 0.04 ? H * 0.0032 : 0;

      let d = eased - (baseThick + foldWave + blouse + hemCinch + hemClear);

      // Clip bottom hem smoothly
      d = smax(d, hemY - y, H * 0.005);

      // Clip top cleanly around neck opening
      d = smax(d, y - neckCutY, H * 0.005);
      const neckCut = sdRoundCone(
        ax, y, z,
        0, lm.shoulderY + H * 0.012, H * 0.008,
        0, lm.shoulderY + H * 0.14, H * 0.01,
        H * (isJacket ? 0.042 : 0.038),
        H * 0.052
      );
      d = smax(d, -neckCut, H * 0.005);

      // Clean arm-axis sleeve clipping STRICTLY outside the lateral ribcage (fixes chest/armpit cutout holes!)
      const px = ax - shPt.x;
      const py = y - shPt.y;
      const pz = z - shPt.z;
      const along = px * armDir.x + py * armDir.y + pz * armDir.z;
      const radial = Math.hypot(px - armDir.x * along, py - armDir.y * along, pz - armDir.z * along);
      const outerArmMask = ax > lm.shoulderX * 0.95 + Math.max(0, along) * armDir.x * 0.35;
      if (outerArmMask && along > H * 0.04 && radial < H * 0.056 && along > armStopDist - H * 0.025) {
        d = smax(d, along - armStopDist, H * 0.005);
      }

      // Open-front V-placket carve for Jacket
      if (isJacket) {
        const vOpen = sdRoundBox(
          ax, y, z,
          0, (lm.spine2Y + hemY) * 0.5 + H * 0.04, H * 0.11,
          H * 0.032, H * 0.25, H * 0.11,
          H * 0.006
        );
        d = smax(d, -vOpen, H * 0.005);
      }

      return d;
    };

    const maxTopX = Math.max(lm.shoulderX + H * 0.095, lm.wristX + H * 0.048);
    const minTopY = Math.min(hemY - H * 0.02, shPt.y + armDir.y * armStopDist - H * 0.04);
    const topMin: [number, number, number] = [-maxTopX, minTopY, -H * 0.16];
    const topMax: [number, number, number] = [maxTopX, neckCutY + H * 0.025, H * 0.17];
    const topComplexity = isJacket ? 1.12 : isSweater ? 1.05 : 0.92;
    const topGeo = extractSurfaceNetsSDF(topSdf, {
      min: topMin,
      max: topMax,
      resolution: computeAdaptiveResolution({
        boundsSize: [topMax[0] - topMin[0], topMax[1] - topMin[1], topMax[2] - topMin[2]],
        baseResolution: [44, 46, 24],
        complexity: topComplexity,
        region: 'clothing',
        config: quality,
        minAxis: 14,
        maxAxis: 60,
        aspectBlend: 0.16,
      }),
      mirrorX: true,
      smoothIterations: computeAdaptiveSmoothIterations(3, quality),
      uvMode: 'cylindrical',
    });
    // Crisp armpit-safe skinning sharpness prevents bat-wing webbing when arms raise!
    skinMesh('TopGarment', topGeo, topMat, topBones, 4.8);

    // Ribbed fitted crew collar trim band anchored flush to TopGarment neckline (zero floating gap!)
    if (isSweater || isTshirt) {
      const collarCutR = H * (isSweater ? 0.036 : 0.037);
      const collarSdf = (ax: number, y: number, z: number) => {
        const rib = Math.sin(Math.atan2(ax, z) * 24) * H * (isSweater ? 0.0004 : 0.00016);
        let d = bodySdf(ax, y, z) - (baseThick + H * (isSweater ? 0.0022 : 0.0014) + rib);
        const cCut = sdRoundCone(
          ax, y, z,
          0, lm.shoulderY + H * 0.012, H * 0.008,
          0, lm.shoulderY + H * 0.14, H * 0.01,
          collarCutR,
          H * 0.05
        );
        d = smax(d, -cCut, H * 0.004);
        d = smax(d, (neckCutY - H * 0.022) - y, H * 0.003);
        d = smax(d, y - (neckCutY + H * 0.002), H * 0.003);
        return d;
      };
      const collarMin: [number, number, number] = [-H * 0.088, neckCutY - H * 0.028, -H * 0.088];
      const collarMax: [number, number, number] = [H * 0.088, neckCutY + H * 0.012, H * 0.088];
      const collarGeo = extractSurfaceNetsSDF(collarSdf, {
        min: collarMin,
        max: collarMax,
        resolution: computeAdaptiveResolution({
          boundsSize: [collarMax[0] - collarMin[0], collarMax[1] - collarMin[1], collarMax[2] - collarMin[2]],
          baseResolution: [26, 12, 24],
          complexity: isSweater ? 1.0 : 0.85,
          region: 'secondary',
          config: quality,
          minAxis: 8,
          maxAxis: 34,
          aspectBlend: 0.15,
        }),
        mirrorX: true,
        smoothIterations: computeAdaptiveSmoothIterations(2, quality),
        uvMode: 'cylindrical',
      });
      skinMesh('TopCollar', collarGeo, trimMat, ['Spine2', 'Neck'], 4.2);
    }

    // Gently cinched ribbed waist hem + sleeve-matched wrist cuffs on sweater
    if (isSweater) {
      const hemBandSdf = (ax: number, y: number, z: number) => {
        const rib = Math.sin(Math.atan2(ax, z) * 28) * H * 0.0006;
        let d = bodySdf(ax, y, z) - (baseThick + H * 0.0042 + rib);
        d = smax(d, (hemY - H * 0.004) - y, H * 0.003);
        d = smax(d, y - (hemY + H * 0.026), H * 0.003);
        d = smax(d, ax - lm.shoulderX * 0.72, H * 0.006);
        return d;
      };
      const hemMin: [number, number, number] = [-lm.shoulderX * 0.8, hemY - H * 0.014, -H * 0.14];
      const hemMax: [number, number, number] = [lm.shoulderX * 0.8, hemY + H * 0.036, H * 0.14];
      const hemGeo = extractSurfaceNetsSDF(hemBandSdf, {
        min: hemMin,
        max: hemMax,
        resolution: computeAdaptiveResolution({
          boundsSize: [hemMax[0] - hemMin[0], hemMax[1] - hemMin[1], hemMax[2] - hemMin[2]],
          baseResolution: [30, 10, 22],
          complexity: 0.9,
          region: 'secondary',
          config: quality,
          minAxis: 8,
          maxAxis: 36,
          aspectBlend: 0.15,
        }),
        mirrorX: true,
        smoothIterations: computeAdaptiveSmoothIterations(2, quality),
        uvMode: 'cylindrical',
      });
      skinMesh('TopHemBand', hemGeo, trimMat, ['Hips', 'Spine'], 4.4);

      // Weight cuffs strictly to forearm so they stay LOCKED to the sleeve during elbow & wrist bends!
      for (const side of [1, -1] as const) {
        const prefix = side === 1 ? 'Left' : 'Right';
        const cuffSdf = (x: number, y: number, z: number) => {
          const ax = Math.abs(x);
          const px = ax - shPt.x;
          const py = y - shPt.y;
          const pz = z - shPt.z;
          const along = px * armDir.x + py * armDir.y + pz * armDir.z;
          const radial = Math.hypot(px - armDir.x * along, py - armDir.y * along, pz - armDir.z * along);
          const rib = Math.sin(Math.atan2(py - armDir.y * along, pz - armDir.z * along) * 14) * H * 0.0005;
          let d = bodySdf(ax, y, z) - (baseThick + H * 0.0014 + rib);
          d = smax(d, (armStopDist - H * 0.03) - along, H * 0.0025);
          d = smax(d, along - (armStopDist + H * 0.002), H * 0.0025);
          d = smax(d, radial - H * 0.044, H * 0.003);
          return d;
        };
        const pad = H * 0.055;
        const cx = cuffPt.x * side;
        const cuffMin: [number, number, number] = [cx - pad, cuffPt.y - pad * 0.9, cuffPt.z - pad * 0.9];
        const cuffMax: [number, number, number] = [cx + pad, cuffPt.y + pad, cuffPt.z + pad * 0.9];
        const cuffGeo = extractSurfaceNetsSDF(cuffSdf, {
          min: cuffMin,
          max: cuffMax,
          resolution: computeAdaptiveResolution({
            boundsSize: [cuffMax[0] - cuffMin[0], cuffMax[1] - cuffMin[1], cuffMax[2] - cuffMin[2]],
            baseResolution: [16, 16, 16],
            complexity: 0.95,
            region: 'secondary',
            config: quality,
            minAxis: 10,
            maxAxis: 24,
            aspectBlend: 0.2,
          }),
          smoothIterations: computeAdaptiveSmoothIterations(2, quality),
          uvMode: 'cylindrical',
        });
        skinMesh(`${prefix}TopCuff`, cuffGeo, trimMat, [`${prefix}ForeArm`], 4.8);
      }

      // Subtle double-stitched raglan shoulder seam ribs anchoring knit structure
      for (const side of [1, -1] as const) {
        const prefix = side === 1 ? 'Left' : 'Right';
        const seamGeo = new THREE.BoxGeometry(H * 0.0045, H * 0.004, H * 0.072);
        seamGeo.rotateZ(side * -0.18);
        seamGeo.translate(side * lm.shoulderX * 0.72, lm.shoulderY + H * 0.016, 0);
        skinMesh(`${prefix}ShoulderSeam`, seamGeo, trimMat, [`${prefix}Shoulder`, `${prefix}Arm`, 'Spine2'], 4.5);
      }
    }

    // Subtle sleeve cuff trim bands on short-sleeve T-shirt
    if (isTshirt) {
      for (const side of [1, -1] as const) {
        const prefix = side === 1 ? 'Left' : 'Right';
        const cuffSdf = (x: number, y: number, z: number) => {
          const ax = Math.abs(x);
          const px = ax - shPt.x;
          const py = y - shPt.y;
          const pz = z - shPt.z;
          const along = px * armDir.x + py * armDir.y + pz * armDir.z;
          const radial = Math.hypot(px - armDir.x * along, py - armDir.y * along, pz - armDir.z * along);
          let d = bodySdf(ax, y, z) - (baseThick + H * 0.0018);
          d = smax(d, (armStopDist - H * 0.018) - along, H * 0.0022);
          d = smax(d, along - (armStopDist + H * 0.001), H * 0.0022);
          d = smax(d, radial - H * 0.052, H * 0.003);
          return d;
        };
        const pad = H * 0.06;
        const cx = cuffPt.x * side;
        const tCuffMin: [number, number, number] = [cx - pad, cuffPt.y - pad * 0.9, cuffPt.z - pad * 0.9];
        const tCuffMax: [number, number, number] = [cx + pad, cuffPt.y + pad, cuffPt.z + pad * 0.9];
        const tCuffGeo = extractSurfaceNetsSDF(cuffSdf, {
          min: tCuffMin,
          max: tCuffMax,
          resolution: computeAdaptiveResolution({
            boundsSize: [tCuffMax[0] - tCuffMin[0], tCuffMax[1] - tCuffMin[1], tCuffMax[2] - tCuffMin[2]],
            baseResolution: [14, 14, 14],
            complexity: 0.85,
            region: 'secondary',
            config: quality,
            minAxis: 8,
            maxAxis: 20,
            aspectBlend: 0.2,
          }),
          smoothIterations: computeAdaptiveSmoothIterations(1, quality),
          uvMode: 'cylindrical',
        });
        skinMesh(`${prefix}TshirtCuff`, tCuffGeo, trimMat, [`${prefix}Arm`, `${prefix}ForeArm`], 4.8);
      }
    }

    // Inner fitted tee & tailored lapels/zipper for Jacket
    if (isJacket) {
      const innerMat = matEngine.createMaterial('fabric', c.top.secondaryColor, {
        textureSize: quality.textureSize,
      });
      const innerThick = H * 0.0062;
      const innerSdf = (ax: number, y: number, z: number) => {
        let d = bodySdf(ax, y, z) - innerThick;
        d = smax(d, (hemY + H * 0.012) - y, H * 0.005);
        d = smax(d, y - (lm.shoulderY + H * 0.042), H * 0.005);
        d = smax(d, Math.abs(ax) - H * 0.072, H * 0.005);
        d = smax(d, -z, H * 0.008);
        return d;
      };
      const innerMin: [number, number, number] = [-H * 0.088, hemY, 0];
      const innerMax: [number, number, number] = [H * 0.088, lm.shoulderY + H * 0.052, H * 0.16];
      const innerGeo = extractSurfaceNetsSDF(innerSdf, {
        min: innerMin,
        max: innerMax,
        resolution: computeAdaptiveResolution({
          boundsSize: [innerMax[0] - innerMin[0], innerMax[1] - innerMin[1], innerMax[2] - innerMin[2]],
          baseResolution: [18, 28, 16],
          complexity: 0.85,
          region: 'secondary',
          config: quality,
          minAxis: 10,
          maxAxis: 34,
          aspectBlend: 0.18,
        }),
        mirrorX: true,
        smoothIterations: computeAdaptiveSmoothIterations(2, quality),
        uvMode: 'cylindrical',
      });
      skinMesh('JacketInnerTee', innerGeo, innerMat, ['Spine', 'Spine1', 'Spine2', 'Neck'], 4.2);

      const lapelSdf = (ax: number, y: number, z: number) => {
        let d = bodySdf(ax, y, z) - (baseThick + H * 0.004);
        d = smax(d, (lm.spine1Y + H * 0.02) - y, H * 0.004);
        d = smax(d, y - (neckCutY + H * 0.015), H * 0.004);
        d = smax(d, -z + H * 0.03, H * 0.005);
        const distFromEdge = Math.abs(ax - H * 0.046) - H * 0.016;
        d = smax(d, distFromEdge, H * 0.004);
        return d;
      };
      const lapelMin: [number, number, number] = [-H * 0.082, lm.spine1Y + H * 0.01, H * 0.02];
      const lapelMax: [number, number, number] = [H * 0.082, neckCutY + H * 0.025, H * 0.16];
      const lapelGeo = extractSurfaceNetsSDF(lapelSdf, {
        min: lapelMin,
        max: lapelMax,
        resolution: computeAdaptiveResolution({
          boundsSize: [lapelMax[0] - lapelMin[0], lapelMax[1] - lapelMin[1], lapelMax[2] - lapelMin[2]],
          baseResolution: [20, 22, 14],
          complexity: 1.0,
          region: 'clothing',
          config: quality,
          minAxis: 10,
          maxAxis: 32,
          aspectBlend: 0.18,
        }),
        mirrorX: true,
        smoothIterations: computeAdaptiveSmoothIterations(2, quality),
        uvMode: 'cylindrical',
      });
      skinMesh('JacketLapels', lapelGeo, trimMat, ['Spine1', 'Spine2', 'Neck'], 4.2);

      const zipMat = matEngine.createMaterial('metal', '#cbd5e1', {
        roughness: 0.22,
        metalness: 0.94,
        textureSize: quality.textureSize,
      });
      // Ray-march actual torso+jacket surface Z so trims stay 100% flush across all builds/ages
      const findFrontSurfaceZ = (x: number, y: number, extraThick: number): number => {
        const ax = Math.abs(x);
        for (let z = H * 0.2; z >= -H * 0.02; z -= H * 0.002) {
          if (bodySdf(ax, y, z) <= extraThick) return z;
        }
        return H * 0.055;
      };
      const zipX = H * 0.056;
      const zipBottomY = hemY + H * 0.04;
      const zipTopY = lm.spine2Y + H * 0.015;
      const zipSegs = 6;
      const zipPts: THREE.Vector3[] = [];
      for (let i = 0; i <= zipSegs; i++) {
        const y = THREE.MathUtils.lerp(zipBottomY, zipTopY, i / zipSegs);
        zipPts.push(new THREE.Vector3(zipX, y, findFrontSurfaceZ(zipX, y, H * 0.012)));
      }
      const zipCurve = new THREE.CatmullRomCurve3(zipPts);
      const zipGeo = new THREE.TubeGeometry(zipCurve, 10, H * 0.0022, 6, false);
      skinMesh('JacketZip', zipGeo, zipMat, ['Spine', 'Spine1', 'Spine2'], 4.2);

      // Metallic zipper pull tab mounted cleanly on the flush placket edge
      const pullPt = zipCurve.getPointAt(0.72);
      const pullGeo = new THREE.BoxGeometry(H * 0.006, H * 0.012, H * 0.0028);
      pullGeo.translate(pullPt.x, pullPt.y, pullPt.z + H * 0.0018);
      skinMesh('JacketZipPull', pullGeo, zipMat, ['Spine1', 'Spine2'], 4.5);

      // Subtle front welt pocket flaps seated flush & centered on the solid front jacket panels
      for (const side of [1, -1] as const) {
        const prefix = side === 1 ? 'Left' : 'Right';
        const px = side * lm.shoulderX * 0.72;
        const py = lm.spineY + H * 0.022;
        const pz = findFrontSurfaceZ(px, py, H * 0.014);
        const pzIn = findFrontSurfaceZ(px - side * H * 0.012, py, H * 0.014);
        const pzOut = findFrontSurfaceZ(px + side * H * 0.012, py, H * 0.014);
        const tangentYaw = Math.atan2(pzOut - pzIn, side * H * 0.024);
        const flap = new THREE.BoxGeometry(H * 0.032, H * 0.0085, H * 0.004);
        flap.rotateY(-tangentYaw);
        flap.translate(px, py, pz + H * 0.0008);
        skinMesh(`${prefix}JacketPocket`, flap, trimMat, ['Hips', 'Spine'], 4.5);
      }
    }
  }

  /* ---------------- 2. BOTTOM GARMENT (TAILORED TAPERED FIT) ---------------- */
  if (c.bottom.style !== 'none') {
    const isShorts = c.bottom.style === 'shorts';
    const fitEase = (c.bottom.fit ?? 0.5) * H * 0.0034 + ageEase * 0.7;
    const botThick = H * (isShorts ? 0.0058 : 0.0074) + fitEase;

    const botMat = matEngine.createMaterial(c.bottom.material, c.bottom.color, {
      normalScale: c.bottom.material === 'denim' ? 0.32 : 0.22,
      roughness: 0.92,
      textureSize: quality.textureSize,
    });
    const stitchMat = matEngine.createMaterial(
      c.bottom.material,
      `#${new THREE.Color(c.bottom.color).multiplyScalar(0.82).getHexString()}`,
      { normalScale: 0.26, roughness: 0.94, textureSize: quality.textureSize }
    );

    const waistY = lm.hipsY + H * 0.036;
    const legBottomY = isShorts
      ? THREE.MathUtils.lerp(lm.hipsY - H * 0.052, lm.kneeY + H * 0.015, c.bottom.length)
      : lm.ankleY + H * 0.022;

    const maxBotX = lm.hipX * 1.98 + H * 0.045;
    const armExclude = (ax: number, y: number, z: number) =>
      sdRoundCone(ax, y, z, lm.elbowX, lm.elbowY, -H * 0.005, lm.wristX, lm.wristY, H * 0.005, H * 0.056, H * 0.046);

    const botSdf = (ax: number, y: number, z: number): number => {
      const raw = bodySdf(ax, y, z);
      const legEase = !isShorts && y < lm.kneeY
        ? Math.max(0, 1 - (y - legBottomY) / (lm.kneeY - legBottomY)) * H * 0.0028
        : 0;
      const theta = Math.atan2(ax - lm.hipX, z);
      const legFold = Math.sin(theta * 3.0 + y * 5.0) * H * 0.0005;

      let d = raw - (botThick + legEase + legFold);
      const crotchBridge = sdEllipsoid(ax, y, z, 0, lm.hipsY - H * 0.046, -H * 0.006, lm.hipX * 0.92, H * 0.038, H * 0.07);
      d = smin(d, crotchBridge, H * 0.016);
      d = smax(d, -armExclude(ax, y, z), H * 0.004);
      d = smax(d, ax - maxBotX * 0.94, H * 0.008);
      d = smax(d, y - waistY, H * 0.009);
      d = smax(d, legBottomY - y, H * 0.006);
      return d;
    };

    const botMin: [number, number, number] = [-maxBotX, legBottomY - H * 0.02, -H * 0.16];
    const botMax: [number, number, number] = [maxBotX, waistY + H * 0.02, H * 0.15];
    const botGeo = extractSurfaceNetsSDF(botSdf, {
      min: botMin,
      max: botMax,
      resolution: computeAdaptiveResolution({
        boundsSize: [botMax[0] - botMin[0], botMax[1] - botMin[1], botMax[2] - botMin[2]],
        baseResolution: [32, isShorts ? 26 : 42, 22],
        complexity: isShorts ? 0.88 : 1.0,
        region: 'clothing',
        config: quality,
        minAxis: 12,
        maxAxis: 56,
        aspectBlend: 0.15,
      }),
      mirrorX: true,
      smoothIterations: computeAdaptiveSmoothIterations(3, quality),
      uvMode: 'cylindrical',
    });
    skinMesh(
      'BottomGarment',
      botGeo,
      botMat,
      isShorts
        ? ['Hips', 'Spine', 'LeftUpLeg', 'RightUpLeg']
        : ['Hips', 'Spine', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg'],
      4.5
    );

    const wbSdf = (ax: number, y: number, z: number) => {
      let d = bodySdf(ax, y, z) - (botThick + H * 0.002);
      d = smax(d, -armExclude(ax, y, z), H * 0.004);
      d = smax(d, ax - maxBotX * 0.92, H * 0.006);
      d = smax(d, (waistY - H * 0.022) - y, H * 0.003);
      d = smax(d, y - (waistY + H * 0.005), H * 0.003);
      return d;
    };
    const wbMin: [number, number, number] = [-maxBotX, waistY - H * 0.03, -H * 0.14];
    const wbMax: [number, number, number] = [maxBotX, waistY + H * 0.012, H * 0.14];
    const wbGeo = extractSurfaceNetsSDF(wbSdf, {
      min: wbMin,
      max: wbMax,
      resolution: computeAdaptiveResolution({
        boundsSize: [wbMax[0] - wbMin[0], wbMax[1] - wbMin[1], wbMax[2] - wbMin[2]],
        baseResolution: [28, 10, 22],
        complexity: 0.85,
        region: 'secondary',
        config: quality,
        minAxis: 8,
        maxAxis: 34,
        aspectBlend: 0.15,
      }),
      mirrorX: true,
      smoothIterations: computeAdaptiveSmoothIterations(2, quality),
      uvMode: 'cylindrical',
    });
    skinMesh('BottomWaistband', wbGeo, stitchMat, ['Hips', 'Spine'], 4.2);

    if (c.top.style === 'jacket' || c.top.style === 'none') {
      const buttonMat = matEngine.createMaterial('metal', '#cbd5e1', {
        roughness: 0.25,
        metalness: 0.9,
        textureSize: quality.textureSize,
      });
      const btn = new THREE.CylinderGeometry(H * 0.005, H * 0.005, H * 0.005, computeAdaptiveSegments(12, 'secondary', quality, 8));
      btn.rotateX(Math.PI / 2);
      btn.translate(0, waistY - H * 0.012, H * 0.085);
      skinMesh('BottomButton', btn, buttonMat, ['Hips', 'Spine']);
    }

    // Subtle waistband belt loops ray-marched flush onto the actual waistband SDF surface
    const loopAngles = [-0.62, -1.75, Math.PI, 1.75, 0.62];
    const loopY = waistY - H * 0.011;
    loopAngles.forEach((ang, idx) => {
      const dx = Math.sin(ang);
      const dz = Math.cos(ang);
      let rHit = lm.hipX * 1.1;
      for (let r = H * 0.14; r >= H * 0.02; r -= H * 0.002) {
        const d = bodySdf(Math.abs(dx * r), loopY, dz * r);
        if (d <= botThick + H * 0.0015 && d >= -H * 0.02) {
          rHit = r;
          break;
        }
      }
      rHit = THREE.MathUtils.clamp(rHit, H * 0.04, H * 0.115);
      const loopGeo = new THREE.BoxGeometry(H * 0.0068, H * 0.019, H * 0.0038);
      loopGeo.rotateY(ang);
      loopGeo.translate(dx * rHit, loopY, dz * rHit);
      skinMesh(`BeltLoop${idx}`, loopGeo, stitchMat, ['Hips', 'Spine'], 4.4);
    });
  }

  /* ---------------- 3. CLOSED SCULPTED FOOTWEAR ---------------- */
  if (c.shoes.style !== 'none') {
    const isLeather = c.shoes.style === 'boots' || c.shoes.style === 'loafers';
    const upperMat = matEngine.createMaterial(isLeather ? 'leather' : 'fabric', c.shoes.color, {
      textureSize: quality.textureSize,
    });
    const soleMat = matEngine.createMaterial('plastic', c.shoes.soleColor, {
      roughness: 0.72,
      textureSize: quality.textureSize,
    });
    const treadMat = matEngine.createMaterial('plastic', '#1e2228', {
      roughness: 0.9,
      textureSize: quality.textureSize,
    });
    const laceMat = matEngine.createMaterial('fabric', '#f1f5f9', {
      roughness: 0.92,
      textureSize: quality.textureSize,
    });

    const footLen = lm.footLen;
    const footW = footLen * 0.44;
    const shoeH = c.shoes.style === 'boots' ? lm.ankleY * 1.72 : lm.ankleY * 1.05;
    const soleRadialSegs = computeAdaptiveSegments(22, 'secondary', quality, 12);

    for (const side of [1, -1] as const) {
      const prefix = side === 1 ? 'Left' : 'Right';
      const hx = lm.hipX * side;

      const treadRings: LoftRing[] = [
        { center: new THREE.Vector3(hx, 0, footLen * 0.22), rx: footW * 0.56, rz: footLen * 0.56, squareness: 2.5 },
        { center: new THREE.Vector3(hx, lm.ankleY * 0.12, footLen * 0.22), rx: footW * 0.57, rz: footLen * 0.56, squareness: 2.5 },
      ];
      skinMesh(`${prefix}ShoeTread`, createLoftGeometry(treadRings, { radialSegments: soleRadialSegs }), treadMat, [`${prefix}Foot`, `${prefix}ToeBase`]);

      const soleRings: LoftRing[] = [
        { center: new THREE.Vector3(hx, lm.ankleY * 0.1, footLen * 0.22), rx: footW * 0.58, rz: footLen * 0.57, squareness: 2.5 },
        { center: new THREE.Vector3(hx, lm.ankleY * 0.3, footLen * 0.21), rx: footW * 0.56, rz: footLen * 0.55, squareness: 2.45 },
      ];
      skinMesh(`${prefix}ShoeMidsole`, createLoftGeometry(soleRings, { radialSegments: soleRadialSegs }), soleMat, [`${prefix}Foot`, `${prefix}ToeBase`]);

      const shoeSdf = (x: number, y: number, z: number) => {
        const heel = sdEllipsoid(x, y, z, 0, lm.ankleY * 0.58, -footLen * 0.12, footW * 0.48, shoeH * 0.55, footLen * 0.24);
        const vamp = sdRoundCone(
          x, y, z,
          0, lm.ankleY * 0.85, -footLen * 0.04,
          0, lm.ankleY * 0.34, footLen * 0.46,
          footW * 0.44, footW * 0.48
        );
        const toeBox = sdEllipsoid(x, y, z, 0, lm.ankleY * 0.32, footLen * 0.5, footW * 0.5, lm.ankleY * 0.28, footLen * 0.24);
        let d = smin(heel, vamp, footW * 0.18);
        d = smin(d, toeBox, footW * 0.16);
        d = smax(d, lm.ankleY * 0.24 - y, footW * 0.04);
        d = smax(d, y - shoeH, footW * 0.05);
        return d;
      };
      const upperMin: [number, number, number] = [-footW * 0.65, lm.ankleY * 0.2, -footLen * 0.42];
      const upperMax: [number, number, number] = [footW * 0.65, shoeH + 0.015, footLen * 0.8];
      const upperGeo = extractSurfaceNetsSDF(shoeSdf, {
        min: upperMin,
        max: upperMax,
        resolution: computeAdaptiveResolution({
          boundsSize: [upperMax[0] - upperMin[0], upperMax[1] - upperMin[1], upperMax[2] - upperMin[2]],
          baseResolution: [18, 16, 26],
          complexity: c.shoes.style === 'boots' ? 1.05 : 0.92,
          region: 'secondary',
          config: quality,
          minAxis: 10,
          maxAxis: 32,
          aspectBlend: 0.2,
        }),
        smoothIterations: computeAdaptiveSmoothIterations(2, quality),
        uvMode: 'cylindrical',
      });
      upperGeo.translate(hx, 0, 0);
      skinMesh(`${prefix}ShoeUpper`, upperGeo, upperMat, [`${prefix}Leg`, `${prefix}Foot`]);

      if (c.shoes.style !== 'loafers') {
        for (let l = 0; l < 3; l++) {
          const t = l / 2;
          const ly = lm.ankleY * (0.64 + t * 0.26);
          const lz = footLen * (0.31 - t * 0.14);
          const lace = new THREE.BoxGeometry(footW * 0.52, lm.ankleY * 0.06, footLen * 0.042);
          lace.rotateX(0.32);
          lace.translate(hx, ly, lz);
          skinMesh(`${prefix}Lace${l}`, lace, laceMat, [`${prefix}Foot`]);
        }
      }
    }
  }

  return { group, skinned };
}
