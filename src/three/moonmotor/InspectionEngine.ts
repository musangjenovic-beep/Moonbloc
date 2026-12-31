/**
 * Moonbloc 3D Engine — Deep Quality, Topology & Functional Validation Engine
 *
 * Performs genuine geometric and functional verification rather than checking property names:
 * 1. Per-mesh topology audit (exact triangle indices, 3D positions, probable origin, inverted/non-unit normals)
 * 2. Live 10-viseme actuation test (activates each viseme in isolation, measures HeadMesh vertex displacement,
 *    jaw angle, lip aperture delta, and teeth/lip clearance, then cleanly restores the original pose)
 * 3. Exhaustive ALL-mesh skinning audit (inspects every deformable mesh even if missing Skinning attributes)
 * 4. Real 3D geodesic scalp surface coverage audit for HairEngine V5 (reads actual strand triangles & instanced coils)
 * 5. Separated Technical Health Score (`technicalScore`) vs Visual Quality Score (`visualScore`)
 */

import * as THREE from 'three';
import { applyFacialInfluences, type BuiltCharacter } from './CharacterEngine';
import { analyzeGeometryTopology } from './GeometryEngine';
import { isOnScalp, scalpPoint, type HairGroupMetadata } from './HairEngine';
import {
  ALL_VISEMES,
  createNeutralFacialState,
  type HairDiagnosticReport,
  type InspectionIssue,
  type InspectionReport,
  type MeshSkinningDiagnostic,
  type MeshTopologySummary,
  type MouthDiagnosticMetrics,
  type NormalsAuditReport,
  type SkinningAuditReport,
  type VisemeFunctionalResult,
  type VisemeKey,
  type VisualQualityBreakdown,
} from './types';

export type { HairDiagnosticReport };

const SCALP_CENTER_Y_FRAC = 0.578;
const SCALP_CENTER_Z_FRAC = -0.048;

interface VisemeCaptureSnapshot {
  morphInfluences: number[];
  jawRot?: THREE.Euler;
  jawPos?: THREE.Vector3;
  jawBoneRot?: THREE.Euler;
  upperLipPos?: THREE.Vector3;
  upperLipScale?: THREE.Vector3;
  upperLipRot?: THREE.Euler;
  lowerLipPos?: THREE.Vector3;
  lowerLipScale?: THREE.Vector3;
  lowerLipRot?: THREE.Euler;
  cLeftPos?: THREE.Vector3;
  cLeftScale?: THREE.Vector3;
  cRightPos?: THREE.Vector3;
  cRightScale?: THREE.Vector3;
  tonguePos?: THREE.Vector3;
  tongueRot?: THREE.Euler;
  lidTopLeftX: number;
  lidTopRightX: number;
  lidBotLeftX: number;
  lidBotRightX: number;
  browLeftY: number;
  browLeftZ: number;
  browRightY: number;
  browRightZ: number;
  eyeLeftRot: THREE.Euler;
  eyeRightRot: THREE.Euler;
  mouthDiagnostics?: MouthDiagnosticMetrics;
}

function captureFacialSnapshot(built: BuiltCharacter): VisemeCaptureSnapshot {
  const headBone = built.rig.bonesByName.get('Head')!;
  const jawBone = built.rig.bonesByName.get('Jaw');
  const upperLip = headBone.userData.upperLip as THREE.Mesh | undefined;
  const lowerLip = headBone.userData.lowerLip as THREE.Mesh | undefined;
  const cLeft = headBone.userData.lipCornerLeft as THREE.Mesh | undefined;
  const cRight = headBone.userData.lipCornerRight as THREE.Mesh | undefined;
  const tonguePivot = headBone.userData.tonguePivot as THREE.Group | undefined;

  return {
    morphInfluences: built.headMesh.morphTargetInfluences ? [...built.headMesh.morphTargetInfluences] : [],
    jawRot: built.jawPivot?.rotation.clone(),
    jawPos: built.jawPivot?.position.clone(),
    jawBoneRot: jawBone ? jawBone.rotation.clone() : undefined,
    upperLipPos: upperLip?.position.clone(),
    upperLipScale: upperLip?.scale.clone(),
    upperLipRot: upperLip?.rotation.clone(),
    lowerLipPos: lowerLip?.position.clone(),
    lowerLipScale: lowerLip?.scale.clone(),
    lowerLipRot: lowerLip?.rotation.clone(),
    cLeftPos: cLeft?.position.clone(),
    cLeftScale: cLeft?.scale.clone(),
    cRightPos: cRight?.position.clone(),
    cRightScale: cRight?.scale.clone(),
    tonguePos: tonguePivot?.position.clone(),
    tongueRot: tonguePivot?.rotation.clone(),
    lidTopLeftX: built.eyelidTopLeft.rotation.x,
    lidTopRightX: built.eyelidTopRight.rotation.x,
    lidBotLeftX: built.eyelidBotLeft.rotation.x,
    lidBotRightX: built.eyelidBotRight.rotation.x,
    browLeftY: built.browLeft.position.y,
    browLeftZ: built.browLeft.rotation.z,
    browRightY: built.browRight.position.y,
    browRightZ: built.browRight.rotation.z,
    eyeLeftRot: built.eyeLeftGroup.rotation.clone(),
    eyeRightRot: built.eyeRightGroup.rotation.clone(),
    mouthDiagnostics: headBone.userData.mouthDiagnostics
      ? { ...(headBone.userData.mouthDiagnostics as MouthDiagnosticMetrics) }
      : undefined,
  };
}

function restoreFacialSnapshot(built: BuiltCharacter, snap: VisemeCaptureSnapshot): void {
  const headBone = built.rig.bonesByName.get('Head')!;
  const jawBone = built.rig.bonesByName.get('Jaw');
  const upperLip = headBone.userData.upperLip as THREE.Mesh | undefined;
  const lowerLip = headBone.userData.lowerLip as THREE.Mesh | undefined;
  const cLeft = headBone.userData.lipCornerLeft as THREE.Mesh | undefined;
  const cRight = headBone.userData.lipCornerRight as THREE.Mesh | undefined;
  const tonguePivot = headBone.userData.tonguePivot as THREE.Group | undefined;

  if (built.headMesh.morphTargetInfluences && snap.morphInfluences.length > 0) {
    for (let i = 0; i < snap.morphInfluences.length && i < built.headMesh.morphTargetInfluences.length; i++) {
      built.headMesh.morphTargetInfluences[i] = snap.morphInfluences[i];
    }
  }
  if (built.jawPivot && snap.jawRot) built.jawPivot.rotation.copy(snap.jawRot);
  if (built.jawPivot && snap.jawPos) built.jawPivot.position.copy(snap.jawPos);
  if (jawBone && snap.jawBoneRot) jawBone.rotation.copy(snap.jawBoneRot);
  if (upperLip && snap.upperLipPos && snap.upperLipScale && snap.upperLipRot) {
    upperLip.position.copy(snap.upperLipPos);
    upperLip.scale.copy(snap.upperLipScale);
    upperLip.rotation.copy(snap.upperLipRot);
  }
  if (lowerLip && snap.lowerLipPos && snap.lowerLipScale && snap.lowerLipRot) {
    lowerLip.position.copy(snap.lowerLipPos);
    lowerLip.scale.copy(snap.lowerLipScale);
    lowerLip.rotation.copy(snap.lowerLipRot);
  }
  if (cLeft && snap.cLeftPos && snap.cLeftScale) {
    cLeft.position.copy(snap.cLeftPos);
    cLeft.scale.copy(snap.cLeftScale);
  }
  if (cRight && snap.cRightPos && snap.cRightScale) {
    cRight.position.copy(snap.cRightPos);
    cRight.scale.copy(snap.cRightScale);
  }
  if (tonguePivot && snap.tonguePos && snap.tongueRot) {
    tonguePivot.position.copy(snap.tonguePos);
    tonguePivot.rotation.copy(snap.tongueRot);
  }
  built.eyelidTopLeft.rotation.x = snap.lidTopLeftX;
  built.eyelidTopRight.rotation.x = snap.lidTopRightX;
  built.eyelidBotLeft.rotation.x = snap.lidBotLeftX;
  built.eyelidBotRight.rotation.x = snap.lidBotRightX;
  built.browLeft.position.y = snap.browLeftY;
  built.browLeft.rotation.z = snap.browLeftZ;
  built.browRight.position.y = snap.browRightY;
  built.browRight.rotation.z = snap.browRightZ;
  built.eyeLeftGroup.rotation.copy(snap.eyeLeftRot);
  built.eyeRightGroup.rotation.copy(snap.eyeRightRot);
  if (snap.mouthDiagnostics) {
    headBone.userData.mouthDiagnostics = snap.mouthDiagnostics;
  }
}

/**
 * Individually activates all 10 visemes (A..B) in isolation, measures actual morph vertex
 * displacement and live lip/jaw geometric shape change, verifies lip/teeth/tongue clearance,
 * and restores the original facial state without side effects.
 */
function runVisemeFunctionalTests(built: BuiltCharacter): VisemeFunctionalResult[] {
  const headMesh = built.headMesh;
  const dict = headMesh.morphTargetDictionary ?? {};
  const morphPosList = (headMesh.geometry.morphAttributes.position as THREE.BufferAttribute[] | undefined) ?? [];
  const headBone = built.rig.bonesByName.get('Head')!;
  const upperLip = headBone.userData.upperLip as THREE.Mesh | undefined;
  const lowerLip = headBone.userData.lowerLip as THREE.Mesh | undefined;
  const cLeft = headBone.userData.lipCornerLeft as THREE.Mesh | undefined;

  const snap = captureFacialSnapshot(built);
  const results: VisemeFunctionalResult[] = [];

  try {
    // Baseline neutral mouth positions
    const neutral = createNeutralFacialState();
    applyFacialInfluences(built, neutral.influences, 0, 0);
    const neutralUpper = upperLip ? upperLip.position.clone() : new THREE.Vector3();
    const neutralLower = lowerLip ? lowerLip.position.clone() : new THREE.Vector3();
    const neutralCorner = cLeft ? cLeft.position.clone() : new THREE.Vector3();
    const neutralOpeningMm = ((headBone.userData.mouthDiagnostics as MouthDiagnosticMetrics | undefined)?.lipOpeningMm) ?? 0;

    for (const viseme of ALL_VISEMES) {
      const targetName = `viseme_${viseme}` as const;
      const morphIndex = dict[targetName] ?? -1;
      const present = morphIndex >= 0;

      const testState = createNeutralFacialState();
      testState.influences[targetName] = 1.0;
      applyFacialInfluences(built, testState.influences, 0, 0);

      let movedVertices = 0;
      let maxDisplacementMm = 0;
      let sumDispMm = 0;
      const basePos = headMesh.geometry.attributes.position as THREE.BufferAttribute | undefined;
      const isRelative = Boolean(headMesh.geometry.morphTargetsRelative);
      const deltaAttr = morphIndex >= 0 ? morphPosList[morphIndex] : undefined;
      if (deltaAttr && basePos) {
        const appliedInfluence = headMesh.morphTargetInfluences?.[morphIndex] ?? 0;
        const vertCount = Math.min(deltaAttr.count, basePos.count);
        for (let i = 0; i < vertCount; i++) {
          const rawDx = isRelative ? deltaAttr.getX(i) : deltaAttr.getX(i) - basePos.getX(i);
          const rawDy = isRelative ? deltaAttr.getY(i) : deltaAttr.getY(i) - basePos.getY(i);
          const rawDz = isRelative ? deltaAttr.getZ(i) : deltaAttr.getZ(i) - basePos.getZ(i);
          const dx = rawDx * appliedInfluence;
          const dy = rawDy * appliedInfluence;
          const dz = rawDz * appliedInfluence;
          const distMm = Math.hypot(dx, dy, dz) * 1000;
          if (distMm > 0.25) {
            movedVertices++;
            sumDispMm += distMm;
            if (distMm > maxDisplacementMm) maxDisplacementMm = distMm;
          }
        }
      }
      const meanDisplacementMm = movedVertices > 0 ? sumDispMm / movedVertices : 0;

      const diag = (headBone.userData.mouthDiagnostics as MouthDiagnosticMetrics | undefined) ?? {
        jawAngleDeg: 0,
        lipOpeningMm: 0,
        teethLipClearanceOk: true,
        tongueTeethClearanceOk: true,
      };

      const upperShiftMm = upperLip ? upperLip.position.distanceTo(neutralUpper) * 1000 : 0;
      const lowerShiftMm = lowerLip ? lowerLip.position.distanceTo(neutralLower) * 1000 : 0;
      const cornerShiftMm = cLeft ? cLeft.position.distanceTo(neutralCorner) * 1000 : 0;
      const apertureDeltaMm = Math.abs(diag.lipOpeningMm - neutralOpeningMm);
      const mouthShapeDeltaMm = Number(
        Math.max(apertureDeltaMm, upperShiftMm + lowerShiftMm + cornerShiftMm).toFixed(2)
      );

      const teethLipClearanceOk = Boolean(diag.teethLipClearanceOk);
      const tongueTeethClearanceOk = Boolean(diag.tongueTeethClearanceOk);
      const passed =
        present &&
        movedVertices >= 20 &&
        maxDisplacementMm >= 1.5 &&
        mouthShapeDeltaMm >= 0.8 &&
        teethLipClearanceOk &&
        tongueTeethClearanceOk;

      results.push({
        viseme,
        morphIndex,
        present,
        movedVertices,
        maxDisplacementMm: Number(maxDisplacementMm.toFixed(2)),
        meanDisplacementMm: Number(meanDisplacementMm.toFixed(2)),
        jawAngleDeg: Number(diag.jawAngleDeg.toFixed(1)),
        lipOpeningMm: Number(diag.lipOpeningMm.toFixed(1)),
        mouthShapeDeltaMm,
        teethLipClearanceOk,
        tongueTeethClearanceOk,
        passed,
      });
    }
  } finally {
    restoreFacialSnapshot(built, snap);
  }

  return results;
}

function findAncestorBoneName(obj: THREE.Object3D, root: THREE.Object3D): string | undefined {
  let curr: THREE.Object3D | null = obj.parent;
  while (curr && curr !== root) {
    if ((curr as THREE.Bone).isBone) return curr.name || 'UnnamedBone';
    curr = curr.parent;
  }
  return undefined;
}

/**
 * Exhaustive skinning audit across EVERY mesh in the character hierarchy.
 * Explicitly identifies unbound deformable meshes, missing attributes, invalid bone indices,
 * unweighted vertices, and non-normalized skin weights.
 */
function auditAllMeshSkinning(built: BuiltCharacter): SkinningAuditReport {
  const boneCount = built.rig.skeleton.bones.length;
  const meshes: MeshSkinningDiagnostic[] = [];
  const unboundDeformableMeshes: string[] = [];

  let totalDeformableMeshes = 0;
  let boundDeformableMeshes = 0;
  let totalDeformableVertices = 0;
  let unweightedVertices = 0;
  let unnormalizedVertices = 0;
  let invalidBoneIndexCount = 0;
  let validDeformableVertices = 0;

  built.root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    const isInst = Boolean((obj as THREE.InstancedMesh).isInstancedMesh);
    if (!mesh.isMesh && !isInst) return;
    const name = mesh.name || 'UnnamedMesh';
    const pos = mesh.geometry?.attributes.position as THREE.BufferAttribute | undefined;
    const vertexCount = pos ? pos.count : 0;

    const parentBoneName = findAncestorBoneName(obj, built.root);
    const isHair =
      name.startsWith('Hair') ||
      obj.parent?.name === 'HairGroup';

    if (isHair) {
      meshes.push({
        meshName: name,
        bindingType: 'hair',
        isSkinnedMesh: Boolean((obj as THREE.SkinnedMesh).isSkinnedMesh),
        hasSkinAttributes: Boolean(mesh.geometry?.attributes.skinWeight),
        vertexCount,
        unweightedVertices: 0,
        unnormalizedVertices: 0,
        invalidBoneIndexCount: 0,
        validPct: parentBoneName ? 100 : 0,
        parentBoneName,
        passed: Boolean(parentBoneName),
      });
      return;
    }

    if (parentBoneName) {
      // Rigid anatomical sub-assemblies parented directly to Head / Jaw / Spine2 bones
      meshes.push({
        meshName: name,
        bindingType: 'bone_parented',
        isSkinnedMesh: false,
        hasSkinAttributes: false,
        vertexCount,
        unweightedVertices: 0,
        unnormalizedVertices: 0,
        invalidBoneIndexCount: 0,
        validPct: 100,
        parentBoneName,
        passed: true,
      });
      return;
    }

    // Deformable mesh: MUST be a SkinnedMesh with valid normalized weights
    totalDeformableMeshes++;
    totalDeformableVertices += vertexCount;

    const isSkinned = Boolean((obj as THREE.SkinnedMesh).isSkinnedMesh);
    const sw = mesh.geometry?.attributes.skinWeight as THREE.BufferAttribute | undefined;
    const si = mesh.geometry?.attributes.skinIndex as THREE.BufferAttribute | undefined;
    const hasSkinAttributes = Boolean(sw && si);

    let meshUnweighted = 0;
    let meshUnnorm = 0;
    let meshBadBone = 0;
    let meshValidVerts = 0;

    if (!isSkinned || !hasSkinAttributes) {
      meshUnweighted = vertexCount;
      unweightedVertices += vertexCount;
      unboundDeformableMeshes.push(name);
    } else {
      for (let i = 0; i < vertexCount; i++) {
        const w0 = sw!.getX(i);
        const w1 = sw!.getY(i);
        const w2 = sw!.getZ(i);
        const w3 = sw!.getW(i);
        const b0 = si!.getX(i);
        const b1 = si!.getY(i);
        const b2 = si!.getZ(i);
        const b3 = si!.getW(i);

        const ws = [w0, w1, w2, w3];
        const bs = [b0, b1, b2, b3];
        let badBone = false;
        let badWeight = false;
        for (let k = 0; k < 4; k++) {
          if (!Number.isFinite(ws[k]) || ws[k] < -1e-4) badWeight = true;
          if (!Number.isFinite(bs[k]) || bs[k] < 0 || bs[k] >= boneCount) badBone = true;
        }
        if (badBone) meshBadBone++;

        const sum = w0 + w1 + w2 + w3;
        if (!Number.isFinite(sum) || sum < 0.05) {
          meshUnweighted++;
        } else if (Math.abs(sum - 1.0) > 0.02 || badWeight) {
          meshUnnorm++;
        } else if (!badBone) {
          meshValidVerts++;
        }
      }
      unweightedVertices += meshUnweighted;
      unnormalizedVertices += meshUnnorm;
      invalidBoneIndexCount += meshBadBone;
      validDeformableVertices += meshValidVerts;
      if (meshUnweighted === 0 && meshUnnorm === 0 && meshBadBone === 0) {
        boundDeformableMeshes++;
      }
    }

    const validPct = vertexCount > 0 ? Math.round((meshValidVerts / vertexCount) * 100) : 100;
    const passed =
      isSkinned &&
      hasSkinAttributes &&
      meshUnweighted === 0 &&
      meshUnnorm === 0 &&
      meshBadBone === 0;

    meshes.push({
      meshName: name,
      bindingType: 'deformable',
      isSkinnedMesh: isSkinned,
      hasSkinAttributes,
      vertexCount,
      unweightedVertices: meshUnweighted,
      unnormalizedVertices: meshUnnorm,
      invalidBoneIndexCount: meshBadBone,
      validPct,
      passed,
    });
  });

  const coveragePct =
    totalDeformableVertices > 0
      ? Number(((validDeformableVertices / totalDeformableVertices) * 100).toFixed(1))
      : 100;

  return {
    totalDeformableMeshes,
    boundDeformableMeshes,
    unboundDeformableMeshes,
    totalDeformableVertices,
    unweightedVertices,
    unnormalizedVertices,
    invalidBoneIndexCount,
    coveragePct,
    passed:
      unboundDeformableMeshes.length === 0 &&
      unweightedVertices === 0 &&
      unnormalizedVertices === 0 &&
      invalidBoneIndexCount === 0 &&
      totalDeformableMeshes > 0,
    meshes,
  };
}

/**
 * Quantitative hair geometry, 3D geodesic surface coverage, and implantation audit
 * executed on actual generated strand triangles and instanced coil geometry.
 */
export function inspectHair(built: BuiltCharacter): HairDiagnosticReport {
  const headBone = built.rig.bonesByName.get('Head');
  const hairGroup = headBone?.getObjectByName('HairGroup') ?? built.root.getObjectByName('HairGroup');
  const emptyReport = (style: string): HairDiagnosticReport => ({
    style,
    meshCount: 0,
    redundantEmptyMeshes: 0,
    follicleCount: 0,
    strandCount: 0,
    instancedCoilCount: 0,
    totalTriangles: 0,
    totalVertices: 0,
    degenerateTriangles: 0,
    zeroLengthNormals: 0,
    invertedNormals: 0,
    missingVertexColors: 0,
    meanRootErrorMm: 0,
    maxRootErrorMm: 0,
    surfaceCoveragePct: 0,
    exposedGapCount: 0,
    clumpingIndex: 0,
    coverageByView: { front: 0, profileLeft: 0, profileRight: 0, back: 0, top: 0, nape: 0 },
    overallCoveragePct: 0,
    hairVisualScore: style === 'none' ? 85 : 0,
    parentedToHeadBone: Boolean(headBone?.getObjectByName('HairGroup')),
    skeletonBonesIntact: built.rig.skeleton.bones.length,
    morphTargetsIntact: built.headMesh.morphTargetDictionary ? Object.keys(built.headMesh.morphTargetDictionary).length : 0,
    passed: style === 'none',
    notes: [],
  });

  if (!hairGroup) return emptyReport('none');
  const meta = hairGroup.userData.hairMeta as HairGroupMetadata | undefined;
  const style = meta?.style ?? 'unknown';
  if (style === 'none') return emptyReport('none');

  let meshCount = 0;
  let redundantEmptyMeshes = 0;
  let totalTriangles = 0;
  let totalVertices = 0;
  let degenerateTriangles = 0;
  let zeroLengthNormals = 0;
  let invertedNormals = 0;
  let missingVertexColors = 0;

  // Collect real 3D fiber sample points in HairGroup local space (excluding under-caps & crown bases!)
  const fiberPoints: Array<[number, number, number]> = [];
  const tmpMat = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();

  hairGroup.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    const isInst = Boolean((obj as THREE.InstancedMesh).isInstancedMesh);
    if (!mesh.isMesh && !isInst) return;
    meshCount++;
    const mult = isInst ? (obj as THREE.InstancedMesh).count : 1;
    if (
      mult === 0 ||
      !mesh.geometry ||
      !mesh.geometry.attributes.position ||
      mesh.geometry.attributes.position.count === 0
    ) {
      redundantEmptyMeshes++;
      return;
    }

    const diag = analyzeGeometryTopology(mesh.geometry, mesh.name || 'HairMesh');
    totalTriangles += diag.triangles * mult;
    totalVertices += diag.vertices * mult;
    degenerateTriangles += diag.degenerateTriangles;
    zeroLengthNormals += diag.zeroLengthNormals;
    invertedNormals += diag.invertedNormals;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (mat?.vertexColors && !mesh.geometry.attributes.color) missingVertexColors++;

    // Sample ACTUAL strand/coil geometry (exclude ScalpCap & smooth CrownBase/CrownVolume so bald gaps can't hide!)
    const mName = mesh.name || '';
    const isSupportCap =
      mName.includes('ScalpCap') ||
      mName.includes('CrownBase') ||
      mName.includes('CrownVolume') ||
      mName.includes('Cuffs');
    if (isSupportCap) return;

    const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute;
    if (isInst) {
      const inst = obj as THREE.InstancedMesh;
      mesh.geometry.computeBoundingBox();
      const bb = mesh.geometry.boundingBox;
      const midY = bb ? (bb.min.y + bb.max.y) * 0.5 : 0;
      const topY = bb ? bb.max.y * 0.85 : 0.01;
      const sideR = bb ? Math.max(Math.abs(bb.max.x), Math.abs(bb.min.x)) * 0.55 : 0.01;
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, tmpMat);
        // Sample base, mid, top & cluster perimeter of each coil cluster instance
        tmpPos.set(0, 0, 0).applyMatrix4(tmpMat);
        fiberPoints.push([tmpPos.x, tmpPos.y, tmpPos.z]);
        tmpPos.set(0, midY, 0).applyMatrix4(tmpMat);
        fiberPoints.push([tmpPos.x, tmpPos.y, tmpPos.z]);
        tmpPos.set(0, topY, 0).applyMatrix4(tmpMat);
        fiberPoints.push([tmpPos.x, tmpPos.y, tmpPos.z]);
        tmpPos.set(sideR, midY, 0).applyMatrix4(tmpMat);
        fiberPoints.push([tmpPos.x, tmpPos.y, tmpPos.z]);
        tmpPos.set(-sideR, midY, 0).applyMatrix4(tmpMat);
        fiberPoints.push([tmpPos.x, tmpPos.y, tmpPos.z]);
      }
    } else {
      const idx = mesh.geometry.index;
      const triTotal = idx ? Math.floor(idx.count / 3) : Math.floor(posAttr.count / 3);
      const stride = Math.max(1, Math.floor(triTotal / 2200));
      for (let t = 0; t < triTotal; t += stride) {
        const i0 = idx ? idx.getX(t * 3) : t * 3;
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        fiberPoints.push([
          (posAttr.getX(i0) + posAttr.getX(i1) + posAttr.getX(i2)) / 3,
          (posAttr.getY(i0) + posAttr.getY(i1) + posAttr.getY(i2)) / 3,
          (posAttr.getZ(i0) + posAttr.getZ(i1) + posAttr.getZ(i2)) / 3,
        ]);
      }
    }
  });

  const errors = meta?.rootErrorsM ?? [];
  const meanRootErrorMm =
    errors.length > 0 ? Number(((errors.reduce((a, b) => a + b, 0) / errors.length) * 1000).toFixed(2)) : 0;
  const maxRootErrorMm =
    errors.length > 0 ? Number((Math.max(...errors) * 1000).toFixed(2)) : 0;

  // Geodesic surface coverage test on isotropic points across the scalp ellipsoid
  const headW = built.headWidth;
  const headH = built.headHeight;
  const headD = built.headDepth;
  const rx = headW * (meta?.scalpRadiiFrac?.[0] ?? 0.494);
  const ry = headH * (meta?.scalpRadiiFrac?.[1] ?? 0.428);
  const rz = headD * (meta?.scalpRadiiFrac?.[2] ?? 0.498);
  const cy = headH * (meta?.scalpCenterYFrac ?? SCALP_CENTER_Y_FRAC);
  const cz = headD * (meta?.scalpCenterZFrac ?? SCALP_CENTER_Z_FRAC);

  // Pre-project fiber samples onto the scalp ellipsoid shell so voluminous styles (afro) aren't penalized for height
  const fiberDirs: Array<{ dx: number; dy: number; dz: number; sx: number; sy: number; sz: number }> = [];
  for (let i = 0; i < fiberPoints.length; i++) {
    const [fx, fy, fz] = fiberPoints[i];
    const ex = fx / rx;
    const ey = (fy - cy) / ry;
    const ez = (fz - cz) / rz;
    const len = Math.hypot(ex, ey, ez) || 1;
    // Focus on fibers anchored in the scalp shell / hair volume envelope around the skull
    if (len >= 0.72 && len <= 2.35) {
      const dx = ex / len;
      const dy = ey / len;
      const dz = ez / len;
      fiberDirs.push({
        dx,
        dy,
        dz,
        sx: dx * rx,
        sy: cy + dy * ry,
        sz: cz + dz * rz,
      });
    }
  }

  const probeCosThreshold = Math.cos(0.32); // ~18 deg angular cone on scalp (~2.0cm radius)
  const metricDistThresholdM = headW * 0.145;
  const neighborHitsList: number[] = [];

  const viewBuckets: Record<keyof HairDiagnosticReport['coverageByView'], { total: number; covered: number }> = {
    front: { total: 0, covered: 0 },
    profileLeft: { total: 0, covered: 0 },
    profileRight: { total: 0, covered: 0 },
    back: { total: 0, covered: 0 },
    top: { total: 0, covered: 0 },
    nape: { total: 0, covered: 0 },
  };

  let totalProbes = 0;
  let coveredProbes = 0;

  // Fibonacci spiral probes filtered to valid anatomical scalp domain
  const totalCandidates = 110;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let k = 0; k < totalCandidates; k++) {
    const y = 1 - ((k + 0.5) / totalCandidates) * 1.5; // 1.0 down to -0.5
    const rad = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = k * goldenAngle;
    const nx = Math.cos(theta) * rad;
    const nz = Math.sin(theta) * rad;
    if (!isOnScalp(nx, y, nz, 0.05)) continue;

    const sp = scalpPoint(nx, y, nz, headW, headH, headD, 1.0);
    let hits = 0;
    for (let f = 0; f < fiberDirs.length; f++) {
      const fd = fiberDirs[f];
      const dot = nx * fd.dx + y * fd.dy + nz * fd.dz;
      if (dot >= probeCosThreshold) {
        const dSurf = Math.hypot(sp.x - fd.sx, sp.y - fd.sy, sp.z - fd.sz);
        if (dSurf <= metricDistThresholdM) hits++;
      }
    }

    totalProbes++;
    const isCovered = hits >= 2;
    if (isCovered) coveredProbes++;
    neighborHitsList.push(hits);

    const bucketKey: keyof HairDiagnosticReport['coverageByView'] =
      y > 0.62
        ? 'top'
        : nz > 0.34
          ? 'front'
          : nx > 0.45
            ? 'profileLeft'
            : nx < -0.45
              ? 'profileRight'
              : y < -0.14
                ? 'nape'
                : 'back';
    viewBuckets[bucketKey].total++;
    if (isCovered) viewBuckets[bucketKey].covered++;
  }

  const surfaceCoveragePct =
    totalProbes > 0 ? Math.round((coveredProbes / totalProbes) * 100) : 0;
  const exposedGapCount = Math.max(0, totalProbes - coveredProbes);

  // Measure strand distribution uniformity (coefficient of variation of local fiber hits)
  let clumpingIndex = 0;
  if (neighborHitsList.length > 0) {
    const meanHits = neighborHitsList.reduce((a, b) => a + b, 0) / neighborHitsList.length;
    if (meanHits > 0.5) {
      const variance =
        neighborHitsList.reduce((acc, v) => acc + (v - meanHits) * (v - meanHits), 0) /
        neighborHitsList.length;
      clumpingIndex = Number(Math.min(2.0, Math.sqrt(variance) / meanHits).toFixed(2));
    }
  }

  const pctBucket = (b: { total: number; covered: number }) =>
    b.total > 0 ? Math.round((b.covered / b.total) * 100) : 100;

  const coverageByView = {
    front: pctBucket(viewBuckets.front),
    profileLeft: pctBucket(viewBuckets.profileLeft),
    profileRight: pctBucket(viewBuckets.profileRight),
    back: pctBucket(viewBuckets.back),
    top: pctBucket(viewBuckets.top),
    nape: pctBucket(viewBuckets.nape),
  };

  const overallCoveragePct = Math.round(
    (coverageByView.front +
      coverageByView.profileLeft +
      coverageByView.profileRight +
      coverageByView.back +
      coverageByView.top +
      coverageByView.nape) /
      6
  );

  // Hair visual quality score grounded in 3D coverage, low bald gaps, clean normals & anchored roots
  let hairVisualScore = 100;
  hairVisualScore -= Math.max(0, 92 - surfaceCoveragePct) * 0.7;
  hairVisualScore -= Math.min(20, exposedGapCount * 2.2);
  if (maxRootErrorMm > 4.0) hairVisualScore -= Math.min(12, (maxRootErrorMm - 4.0) * 1.5);
  if (invertedNormals > 10) hairVisualScore -= Math.min(14, invertedNormals * 0.15);
  if (clumpingIndex > 0.9) hairVisualScore -= Math.min(10, (clumpingIndex - 0.9) * 10);
  hairVisualScore = Math.max(0, Math.min(100, Math.round(hairVisualScore)));

  const notes: string[] = [];
  if (maxRootErrorMm > 4.0) notes.push(`Écart racine max élevé (${maxRootErrorMm} mm).`);
  if (surfaceCoveragePct < 85) notes.push(`Couverture 3D du crâne insuffisante (${surfaceCoveragePct}%, ${exposedGapCount} zones découvertes).`);
  if (degenerateTriangles > 0) notes.push(`${degenerateTriangles} triangle(s) dégénéré(s) détecté(s).`);
  if (zeroLengthNormals > 0) notes.push(`${zeroLengthNormals} normale(s) nulle(s) détectée(s).`);
  if (invertedNormals > 0) notes.push(`${invertedNormals} normale(s) inversée(s) détectée(s).`);
  if (missingVertexColors > 0) notes.push(`${missingVertexColors} mesh(s) sans COLOR_0.`);
  if (redundantEmptyMeshes > 0) notes.push(`${redundantEmptyMeshes} mesh(s) capillaire(s) vide(s).`);

  const parentedToHeadBone = Boolean(headBone?.getObjectByName('HairGroup'));
  const skeletonBonesIntact = built.rig.skeleton.bones.length;
  const morphTargetsIntact = built.headMesh.morphTargetDictionary
    ? Object.keys(built.headMesh.morphTargetDictionary).length
    : 0;

  return {
    style,
    meshCount,
    redundantEmptyMeshes,
    follicleCount: meta?.follicleCount ?? 0,
    strandCount: meta?.strandCount ?? 0,
    instancedCoilCount: meta?.instancedCoilCount ?? 0,
    totalTriangles,
    totalVertices,
    degenerateTriangles,
    zeroLengthNormals,
    invertedNormals,
    missingVertexColors,
    meanRootErrorMm,
    maxRootErrorMm,
    surfaceCoveragePct,
    exposedGapCount,
    clumpingIndex,
    coverageByView,
    overallCoveragePct,
    hairVisualScore,
    parentedToHeadBone,
    skeletonBonesIntact,
    morphTargetsIntact,
    passed:
      degenerateTriangles === 0 &&
      zeroLengthNormals === 0 &&
      missingVertexColors === 0 &&
      redundantEmptyMeshes === 0 &&
      maxRootErrorMm <= 4.0 &&
      surfaceCoveragePct >= 80 &&
      parentedToHeadBone &&
      skeletonBonesIntact === 55 &&
      morphTargetsIntact >= 21,
    notes,
  };
}

/**
 * Full character inspection combining topology, normals, skinning across ALL meshes,
 * live functional viseme actuation, hair 3D coverage, and separated technical vs visual scores.
 */
export function inspectCharacter(built: BuiltCharacter, targetName: string): InspectionReport {
  built.root.updateMatrixWorld(true);

  let meshCount = 0;
  let vertexCount = 0;
  let triangleCount = 0;
  let degenerateTriangles = 0;
  let zeroLengthNormals = 0;
  let nonUnitNormals = 0;
  let invertedNormals = 0;

  const missingNormalMeshes: string[] = [];
  const meshDiagnostics: MeshTopologySummary[] = [];
  const materialSet = new Set<THREE.Material>();
  const textureSet = new Set<THREE.Texture>();
  const morphNamesSet = new Set<string>();
  const vertexColoredSkinMeshes: string[] = [];
  let clothingMeshCount = 0;

  const worldTmp = new THREE.Vector3();

  built.root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    const isInst = Boolean((obj as THREE.InstancedMesh).isInstancedMesh);
    if (!mesh.isMesh && !isInst) return;
    meshCount++;
    const name = mesh.name || `Mesh_${meshCount}`;
    const geo = mesh.geometry;
    const diag = analyzeGeometryTopology(geo, name);
    const mult = isInst ? (obj as THREE.InstancedMesh).count : 1;

    if (!geo.attributes.normal) {
      missingNormalMeshes.push(name);
    }

    vertexCount += diag.vertices * mult;
    triangleCount += diag.triangles * mult;
    degenerateTriangles += diag.degenerateTriangles;
    zeroLengthNormals += diag.zeroLengthNormals;
    nonUnitNormals += diag.nonUnitNormals;
    invertedNormals += diag.invertedNormals;

    // Convert defect sample coordinates to character-world space so 3D pin markers align visually
    const toWorldTuple = (pt: [number, number, number]): [number, number, number] => {
      worldTmp.set(pt[0], pt[1], pt[2]).applyMatrix4(mesh.matrixWorld);
      return [
        Number(worldTmp.x.toFixed(4)),
        Number(worldTmp.y.toFixed(4)),
        Number(worldTmp.z.toFixed(4)),
      ];
    };

    meshDiagnostics.push({
      meshName: diag.meshName,
      vertices: diag.vertices * mult,
      triangles: diag.triangles * mult,
      degenerateTriangles: diag.degenerateTriangles,
      zeroLengthNormals: diag.zeroLengthNormals,
      nonUnitNormals: diag.nonUnitNormals,
      invertedNormals: diag.invertedNormals,
      microTriangles: diag.microTriangles,
      degenerateIndices: diag.degenerateIndices,
      degeneratePositions: diag.degeneratePositions.map(toWorldTuple),
      badNormalIndices: diag.badNormalIndices,
      badNormalPositions: diag.badNormalPositions.map(toWorldTuple),
      probableOrigin: diag.probableOrigin,
    });

    if (geo.attributes.color && (name === 'HeadMesh' || name === 'BodyMesh')) {
      vertexColoredSkinMeshes.push(name);
    }
    if (obj.parent?.name === 'ClothingGroup') {
      clothingMeshCount++;
    }

    if (mesh.morphTargetDictionary) {
      for (const mName of Object.keys(mesh.morphTargetDictionary)) {
        morphNamesSet.add(mName);
      }
    }

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!m) continue;
      materialSet.add(m);
      const std = m as THREE.MeshStandardMaterial;
      if (std.map) textureSet.add(std.map);
      if (std.normalMap) textureSet.add(std.normalMap);
      if (std.roughnessMap) textureSet.add(std.roughnessMap);
      if (std.metalnessMap) textureSet.add(std.metalnessMap);
    }
  });

  const morphTargetNames = Array.from(morphNamesSet);
  const visemeTests = runVisemeFunctionalTests(built);
  const visemesPresent: VisemeKey[] = visemeTests
    .filter((v) => v.present)
    .map((v) => v.viseme);
  const functionalVisemesPassed = visemeTests.filter((v) => v.passed).length;

  const skinningReport = auditAllMeshSkinning(built);
  const skinningCoveragePct = Math.round(skinningReport.coveragePct);

  const normalsReport: NormalsAuditReport = {
    missingNormalMeshes,
    zeroLengthNormals,
    nonUnitNormals,
    invertedNormals,
    passed:
      missingNormalMeshes.length === 0 &&
      zeroLengthNormals === 0 &&
      nonUnitNormals === 0 &&
      invertedNormals === 0,
  };

  const hairReport = inspectHair(built);

  const totalHeightM = built.landmarks.totalHeight;
  const headToBodyRatio = Number((built.headHeight / Math.max(0.1, totalHeightM)).toFixed(3));
  const shoulderToHeightRatio = Number(
    ((built.landmarks.shoulderX * 2) / Math.max(0.1, totalHeightM)).toFixed(3)
  );
  const armSpanM = (built.landmarks.wristX + built.landmarks.handLen) * 2;
  const armSpanToHeightRatio = Number((armSpanM / Math.max(0.1, totalHeightM)).toFixed(3));

  const issues: InspectionIssue[] = [];
  let technicalScore = 100;

  // 1. Topology check
  if (degenerateTriangles > 0) {
    const offending = meshDiagnostics.filter((d) => d.degenerateTriangles > 0).map((d) => `${d.meshName} (${d.degenerateTriangles})`);
    issues.push({
      severity: 'error',
      area: 'geometry',
      message: `${degenerateTriangles} triangle(s) dégénéré(s) détecté(s) sur : ${offending.join(', ')}.`,
      metric: `${degenerateTriangles}`,
    });
    technicalScore -= Math.min(25, degenerateTriangles * 2);
  } else {
    issues.push({
      severity: 'ok',
      area: 'geometry',
      message: 'Topologie propre : zéro triangle dégénéré.',
      metric: `${triangleCount.toLocaleString('fr-FR')} tris`,
    });
  }

  // 2. Normals check
  if (zeroLengthNormals > 0 || missingNormalMeshes.length > 0 || nonUnitNormals > 0) {
    issues.push({
      severity: 'error',
      area: 'normals',
      message: `Normales invalides : nulles=${zeroLengthNormals}, non-unitaires=${nonUnitNormals}, manquantes=${missingNormalMeshes.length}.`,
      metric: `${zeroLengthNormals + nonUnitNormals}`,
    });
    technicalScore -= 18;
  } else if (invertedNormals > 0) {
    issues.push({
      severity: 'warning',
      area: 'normals',
      message: `${invertedNormals} face(s) à normale divergente (plis serrés / courbure extrême).`,
      metric: `${invertedNormals} faces`,
    });
    technicalScore -= Math.min(10, Math.ceil(invertedNormals * 0.15));
  } else {
    issues.push({
      severity: 'ok',
      area: 'normals',
      message: 'Normales 100 % unitaires, finies et orientées vers l’extérieur.',
    });
  }

  // 3. Exhaustive Skinning check
  if (skinningReport.passed) {
    issues.push({
      severity: 'ok',
      area: 'skinning',
      message: `Tous les ${skinningReport.totalDeformableMeshes} maillages déformables sont liés et normalisés.`,
      metric: `${skinningReport.coveragePct}%`,
    });
  } else {
    const details = [
      skinningReport.unboundDeformableMeshes.length > 0
        ? `non liés: ${skinningReport.unboundDeformableMeshes.join(', ')}`
        : '',
      skinningReport.unweightedVertices > 0 ? `${skinningReport.unweightedVertices} sans poids` : '',
      skinningReport.unnormalizedVertices > 0 ? `${skinningReport.unnormalizedVertices} non normalisés` : '',
      skinningReport.invalidBoneIndexCount > 0 ? `${skinningReport.invalidBoneIndexCount} index d’os invalide` : '',
    ].filter(Boolean);
    issues.push({
      severity: 'error',
      area: 'skinning',
      message: `Défauts de skinning détectés (${details.join(' · ')}).`,
      metric: `${skinningReport.coveragePct}%`,
    });
    technicalScore -= 25;
  }

  // 4. Functional Viseme Actuation check
  if (functionalVisemesPassed === 10) {
    const avgDisp = (
      visemeTests.reduce((acc, v) => acc + v.maxDisplacementMm, 0) / 10
    ).toFixed(1);
    issues.push({
      severity: 'ok',
      area: 'facial',
      message: '10/10 visèmes validés en déformation réelle (sommets + mâchoire + lèvres sans collision).',
      metric: `${avgDisp} mm moy.`,
    });
  } else {
    const failedList = visemeTests.filter((v) => !v.passed).map((v) => v.viseme);
    issues.push({
      severity: 'error',
      area: 'facial',
      message: `Visèmes non fonctionnels (${functionalVisemesPassed}/10 valides ; échec : ${failedList.join(', ')}).`,
      metric: `${functionalVisemesPassed}/10`,
    });
    technicalScore -= (10 - functionalVisemesPassed) * 3;
  }

  // 5. Skeleton check
  const boneCount = built.rig.skeleton.bones.length;
  if (built.rig.fingerBoneCount === 30) {
    issues.push({
      severity: 'ok',
      area: 'skeleton',
      message: 'Squelette complet avec 5 doigts articulés par main.',
      metric: `${boneCount} os`,
    });
  } else {
    issues.push({
      severity: 'warning',
      area: 'skeleton',
      message: 'Nombre d’os de doigts incomplet.',
      metric: `${built.rig.fingerBoneCount}/30`,
    });
    technicalScore -= 12;
  }

  // 6. Proportions check
  const propOk = headToBodyRatio >= 0.11 && headToBodyRatio <= 0.29;
  issues.push({
    severity: propOk ? 'ok' : 'warning',
    area: 'proportions',
    message: propOk
      ? 'Proportions crâne / épaules / envergure conformes à la morphologie.'
      : 'Ratio tête/corps atypique hors plage morphologique.',
    metric: `1:${(1 / headToBodyRatio).toFixed(1)}`,
  });
  if (!propOk) technicalScore -= 5;

  // 7. Hair 3D check
  if (hairReport.style !== 'none') {
    if (hairReport.passed) {
      issues.push({
        severity: 'ok',
        area: 'hair',
        message: `Cheveux (${hairReport.style}) : couverture 3D ${hairReport.surfaceCoveragePct}%, racines ${hairReport.meanRootErrorMm} mm.`,
        metric: `${hairReport.strandCount} brins · ${hairReport.overallCoveragePct}%`,
      });
    } else {
      issues.push({
        severity: 'warning',
        area: 'hair',
        message: `Cheveux (${hairReport.style}) : ${hairReport.notes[0] ?? 'couverture ou topologie à vérifier'}`,
        metric: `${hairReport.surfaceCoveragePct}% surface`,
      });
      technicalScore -= 6;
    }
  }

  // 8. Materials & Performance budget
  issues.push({
    severity: textureSet.size >= 3 ? 'ok' : 'warning',
    area: 'materials',
    message:
      textureSet.size >= 3
        ? 'Textures PBR procédurales (Albedo, Normal, Roughness) actives.'
        : 'Jeu de textures PBR partiel.',
    metric: `${materialSet.size} mats · ${textureSet.size} tex`,
  });
  issues.push({
    severity: meshCount <= 65 && triangleCount < 450000 ? 'ok' : 'warning',
    area: 'performance',
    message:
      meshCount <= 65 && triangleCount < 450000
        ? 'Budget de rendu adapté au temps réel et à l’export GLB.'
        : 'Nombre de draw calls ou polygones élevé sur GPU mobile.',
    metric: `${meshCount} draw calls`,
  });

  // --- INDEPENDENT VISUAL QUALITY SCORE (NO free points for bone/morph counts!) ---
  const idealRatioOk = headToBodyRatio >= 0.12 && headToBodyRatio <= 0.27;
  const spanOk = armSpanToHeightRatio >= 0.85 && armSpanToHeightRatio <= 1.12;
  const shoulderOk = shoulderToHeightRatio >= 0.18 && shoulderToHeightRatio <= 0.34;
  const anatomyProportions =
    (idealRatioOk ? 8 : 3) + (spanOk ? 6 : 2) + (shoulderOk ? 6 : 2);

  const avgVisemeDisp =
    visemeTests.reduce((s, v) => s + v.maxDisplacementMm, 0) / Math.max(1, visemeTests.length);
  const headBone = built.rig.bonesByName.get('Head');
  const hasDental = Boolean(headBone?.getObjectByName('UpperTeeth') && headBone?.getObjectByName('Tongue'));
  const facialStructure = Math.round(
    (functionalVisemesPassed / 10) * 10 +
      Math.min(7, (avgVisemeDisp / 12) * 7) +
      (hasDental ? 5 : 1) +
      (headBone?.getObjectByName('LeftEar') && headBone?.getObjectByName('BrowLeft') ? 3 : 0)
  );

  const hairRealism = Math.round((hairReport.hairVisualScore / 100) * 25);

  const clothingAndMaterials = Math.min(
    15,
    (clothingMeshCount >= 2 ? 6 : clothingMeshCount * 3) +
      Math.min(5, Math.round((materialSet.size / 6) * 5)) +
      (textureSet.size >= 3 ? 4 : textureSet.size)
  );

  const skinShading =
    (vertexColoredSkinMeshes.length >= 2 ? 10 : vertexColoredSkinMeshes.length * 5) +
    (textureSet.size >= 2 ? 5 : 2);

  const visualBreakdown: VisualQualityBreakdown = {
    anatomyProportions,
    facialStructure,
    hairRealism,
    clothingAndMaterials,
    skinShading,
  };
  const visualScore = Math.max(
    0,
    Math.min(
      100,
      anatomyProportions + facialStructure + hairRealism + clothingAndMaterials + skinShading
    )
  );

  technicalScore = Math.max(0, Math.min(100, Math.round(technicalScore)));

  return {
    timestamp: new Date().toISOString(),
    targetName,
    meshCount,
    vertexCount,
    triangleCount,
    drawCallsEstimate: meshCount,
    materialCount: materialSet.size,
    textureCount: textureSet.size,
    boneCount,
    fingerBoneCount: built.rig.fingerBoneCount,
    morphTargetNames,
    visemesPresent,
    proportions: {
      totalHeightM: Number(totalHeightM.toFixed(2)),
      headToBodyRatio,
      shoulderToHeightRatio,
      armSpanToHeightRatio,
    },
    skinningCoveragePct,
    degenerateTriangles,
    zeroLengthNormals,
    nonUnitNormals,
    invertedNormals,
    score: technicalScore,
    technicalScore,
    visualScore,
    visualBreakdown,
    meshDiagnostics,
    visemeTests,
    skinningReport,
    normalsReport,
    hairReport,
    issues,
  };
}
