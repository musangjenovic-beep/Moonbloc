/**
 * Moonbloc 3D Engine — Skeleton Engine
 * Humanoid bone hierarchy (including Jaw, Eyes, 5 fingers x 3 phalanges per hand),
 * procedural capsule-distance normalized skinning (max 4 influences per vertex),
 * Two-Bone analytical IK solver, and joint inspection/control utilities.
 */

import * as THREE from 'three';

export interface HumanoidLandmarks {
  hipsY: number;
  spineY: number;
  spine1Y: number;
  spine2Y: number;
  neckY: number;
  headY: number;
  headTopY: number;
  jawY: number;
  jawZ: number;
  eyeY: number;
  eyeZ: number;
  eyeX: number;
  shoulderX: number;
  shoulderY: number;
  elbowX: number;
  elbowY: number;
  wristX: number;
  wristY: number;
  handLen: number;
  hipX: number;
  kneeY: number;
  ankleY: number;
  footLen: number;
  totalHeight: number;
}

export interface BoneSegment {
  boneIndex: number;
  start: THREE.Vector3;
  end: THREE.Vector3;
  radius: number;
  name: string;
}

export interface RigBuildResult {
  rootBone: THREE.Bone;
  skeleton: THREE.Skeleton;
  bonesByName: Map<string, THREE.Bone>;
  restLocalRotations: Map<string, THREE.Euler>;
  restLocalPositions: Map<string, THREE.Vector3>;
  segments: BoneSegment[];
  fingerBoneCount: number;
}

const FINGER_SPECS: Array<{
  name: string;
  offsetX: number;
  offsetZ: number;
  lengths: [number, number, number];
  angleZ: number;
  angleY: number;
}> = [
  { name: 'Thumb', offsetX: 0.22, offsetZ: 0.22, lengths: [0.22, 0.19, 0.14], angleZ: -0.26, angleY: 0.56 },
  { name: 'Index', offsetX: 0.54, offsetZ: 0.175, lengths: [0.25, 0.175, 0.135], angleZ: -0.04, angleY: 0.08 },
  { name: 'Middle', offsetX: 0.565, offsetZ: 0.045, lengths: [0.28, 0.195, 0.145], angleZ: 0.0, angleY: 0.0 },
  { name: 'Ring', offsetX: 0.54, offsetZ: -0.09, lengths: [0.255, 0.18, 0.135], angleZ: 0.03, angleY: -0.07 },
  { name: 'Pinky', offsetX: 0.495, offsetZ: -0.215, lengths: [0.20, 0.145, 0.115], angleZ: 0.06, angleY: -0.14 },
];

export const HUMANOID_BONE_NAMES = [
  'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'Jaw', 'LeftEye', 'RightEye',
  'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
  'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase',
  'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase',
] as const;

export function createHumanoidSkeleton(lm: HumanoidLandmarks): RigBuildResult {
  const bones: THREE.Bone[] = [];
  const bonesByName = new Map<string, THREE.Bone>();

  const makeBone = (name: string, parent: THREE.Bone | null, x: number, y: number, z: number): THREE.Bone => {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(x, y, z);
    if (parent) parent.add(bone);
    bones.push(bone);
    bonesByName.set(name, bone);
    return bone;
  };

  // Spine chain
  const hips = makeBone('Hips', null, 0, lm.hipsY, 0);
  const spine = makeBone('Spine', hips, 0, lm.spineY - lm.hipsY, 0);
  const spine1 = makeBone('Spine1', spine, 0, lm.spine1Y - lm.spineY, 0);
  const spine2 = makeBone('Spine2', spine1, 0, lm.spine2Y - lm.spine1Y, 0);
  const neck = makeBone('Neck', spine2, 0, lm.neckY - lm.spine2Y, 0);
  const head = makeBone('Head', neck, 0, lm.headY - lm.neckY, 0);

  // Facial bones
  makeBone('Jaw', head, 0, lm.jawY - lm.headY, lm.jawZ);
  makeBone('LeftEye', head, lm.eyeX, lm.eyeY - lm.headY, lm.eyeZ);
  makeBone('RightEye', head, -lm.eyeX, lm.eyeY - lm.headY, lm.eyeZ);

  // Arms & 5-finger hands (T-pose / gentle A-pose ready)
  let fingerBoneCount = 0;
  for (const side of [1, -1] as const) {
    const prefix = side === 1 ? 'Left' : 'Right';
    const clavX = lm.shoulderX * 0.42 * side;
    const shoulder = makeBone(
      `${prefix}Shoulder`,
      spine2,
      clavX,
      lm.shoulderY - lm.spine2Y,
      0
    );
    const arm = makeBone(
      `${prefix}Arm`,
      shoulder,
      lm.shoulderX * 0.58 * side,
      0,
      0
    );
    const foreArm = makeBone(
      `${prefix}ForeArm`,
      arm,
      (lm.elbowX - lm.shoulderX) * side,
      lm.elbowY - lm.shoulderY,
      0
    );
    const hand = makeBone(
      `${prefix}Hand`,
      foreArm,
      (lm.wristX - lm.elbowX) * side,
      lm.wristY - lm.elbowY,
      0
    );

    // Build 5 articulated fingers × 3 phalanges aligned naturally along forearm direction
    const handAxis = new THREE.Vector3(lm.wristX - lm.elbowX, lm.wristY - lm.elbowY, 0.01).normalize();
    handAxis.x *= side;
    const baseHandDir = new THREE.Vector3(side, 0, 0);
    const handAlignQ = new THREE.Quaternion().setFromUnitVectors(baseHandDir, handAxis);
    const alignEuler = new THREE.Euler().setFromQuaternion(handAlignQ, 'XYZ');
    // Pre-bake wrist alignment onto palm/finger root bone positions
    const tmpOff = new THREE.Vector3();

    for (const f of FINGER_SPECS) {
      tmpOff.set(f.offsetX * lm.handLen * side, -0.01 * lm.handLen, f.offsetZ * lm.handLen).applyQuaternion(handAlignQ);
      const f1 = makeBone(
        `${prefix}Hand${f.name}1`,
        hand,
        tmpOff.x,
        tmpOff.y,
        tmpOff.z
      );
      f1.rotation.set(alignEuler.x, alignEuler.y + f.angleY * side, alignEuler.z + f.angleZ * side);
      const f2 = makeBone(
        `${prefix}Hand${f.name}2`,
        f1,
        f.lengths[0] * lm.handLen * side,
        0,
        0
      );
      makeBone(
        `${prefix}Hand${f.name}3`,
        f2,
        f.lengths[1] * lm.handLen * side,
        0,
        0
      );
      fingerBoneCount += 3;
    }
  }

  // Legs & Feet
  for (const side of [1, -1] as const) {
    const prefix = side === 1 ? 'Left' : 'Right';
    const upLeg = makeBone(`${prefix}UpLeg`, hips, lm.hipX * side, -0.02, 0);
    const leg = makeBone(`${prefix}Leg`, upLeg, 0, lm.kneeY - (lm.hipsY - 0.02), 0);
    const foot = makeBone(`${prefix}Foot`, leg, 0, lm.ankleY - lm.kneeY, 0);
    makeBone(`${prefix}ToeBase`, foot, 0, -lm.ankleY * 0.55, lm.footLen * 0.62);
  }

  // Compute world matrices once in rest pose before capturing inverse bind matrices
  hips.updateMatrixWorld(true);

  const restLocalRotations = new Map<string, THREE.Euler>();
  const restLocalPositions = new Map<string, THREE.Vector3>();
  for (const b of bones) {
    restLocalRotations.set(b.name, b.rotation.clone());
    restLocalPositions.set(b.name, b.position.clone());
  }

  const skeleton = new THREE.Skeleton(bones);

  // Build capsule segments for procedural skin weight painting
  const worldPos = (name: string): THREE.Vector3 => {
    const v = new THREE.Vector3();
    bonesByName.get(name)!.getWorldPosition(v);
    return v;
  };
  const idx = (name: string) => bones.indexOf(bonesByName.get(name)!);

  const seg = (a: string, b: string, radius: number): BoneSegment => ({
    boneIndex: idx(a),
    start: worldPos(a),
    end: worldPos(b),
    radius,
    name: a,
  });

  const segments: BoneSegment[] = [
    seg('Hips', 'Spine', lm.hipX * 1.65),
    seg('Spine', 'Spine1', lm.shoulderX * 0.72),
    seg('Spine1', 'Spine2', lm.shoulderX * 0.78),
    seg('Spine2', 'Neck', lm.shoulderX * 0.55),
    seg('Neck', 'Head', lm.shoulderX * 0.34),
    {
      boneIndex: idx('Head'),
      start: worldPos('Head'),
      end: new THREE.Vector3(0, lm.headTopY, 0),
      radius: lm.headTopY - lm.headY,
      name: 'Head',
    },
    seg('LeftShoulder', 'LeftArm', lm.totalHeight * 0.048),
    seg('RightShoulder', 'RightArm', lm.totalHeight * 0.048),
    seg('LeftArm', 'LeftForeArm', lm.totalHeight * 0.045),
    seg('LeftForeArm', 'LeftHand', lm.totalHeight * 0.036),
    seg('RightArm', 'RightForeArm', lm.totalHeight * 0.045),
    seg('RightForeArm', 'RightHand', lm.totalHeight * 0.036),
    seg('LeftUpLeg', 'LeftLeg', lm.hipX * 0.95),
    seg('LeftLeg', 'LeftFoot', lm.hipX * 0.72),
    seg('LeftFoot', 'LeftToeBase', lm.totalHeight * 0.04),
    seg('RightUpLeg', 'RightLeg', lm.hipX * 0.95),
    seg('RightLeg', 'RightFoot', lm.hipX * 0.72),
    seg('RightFoot', 'RightToeBase', lm.totalHeight * 0.04),
  ];

  // Add hand palm and all 5 × 3 finger phalange segments for true finger articulation
  for (const side of [1, -1] as const) {
    const p = side === 1 ? 'Left' : 'Right';
    const handPos = worldPos(`${p}Hand`);
    const foreDir = new THREE.Vector3((lm.wristX - lm.elbowX) * side, lm.wristY - lm.elbowY, 0.01).normalize();
    segments.push({
      boneIndex: idx(`${p}Hand`),
      start: handPos,
      end: handPos.clone().addScaledVector(foreDir, lm.handLen * 0.44),
      radius: lm.handLen * 0.28,
      name: `${p}Hand`,
    });
    for (const f of FINGER_SPECS) {
      const n1 = `${p}Hand${f.name}1`;
      const n2 = `${p}Hand${f.name}2`;
      const n3 = `${p}Hand${f.name}3`;
      const p1 = worldPos(n1);
      const p2 = worldPos(n2);
      const p3 = worldPos(n3);
      const dir = p3.clone().sub(p2).normalize();
      const tip = p3.clone().addScaledVector(dir, f.lengths[2] * lm.handLen * 0.85);
      const r = lm.handLen * (f.name === 'Thumb' ? 0.068 : f.name === 'Pinky' ? 0.046 : 0.056);
      segments.push({ boneIndex: idx(n1), start: p1, end: p2, radius: r, name: n1 });
      segments.push({ boneIndex: idx(n2), start: p2, end: p3, radius: r * 0.92, name: n2 });
      segments.push({ boneIndex: idx(n3), start: p3, end: tip, radius: r * 0.82, name: n3 });
    }
  }

  return {
    rootBone: hips,
    skeleton,
    bonesByName,
    restLocalRotations,
    restLocalPositions,
    segments,
    fingerBoneCount,
  };
}

/** Closest-point squared distance from p to segment [a, b] */
function pointSegmentDistance(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const apx = p.x - a.x;
  const apy = p.y - a.y;
  const apz = p.z - a.z;
  const lenSq = abx * abx + aby * aby + abz * abz;
  let t = 0;
  if (lenSq > 1e-8) {
    t = THREE.MathUtils.clamp((apx * abx + apy * aby + apz * abz) / lenSq, 0, 1);
  }
  const cx = a.x + abx * t - p.x;
  const cy = a.y + aby * t - p.y;
  const cz = a.z + abz * t - p.z;
  return Math.sqrt(cx * cx + cy * cy + cz * cz);
}

/**
 * Procedural weight painting: assigns up to 4 normalized bone influences per vertex
 * based on smooth inverse-power capsule distance to skeleton segments.
 */
export function bindProceduralSkinWeights(
  geometry: THREE.BufferGeometry,
  segments: BoneSegment[],
  worldOffset: THREE.Vector3 = new THREE.Vector3(),
  allowedBones?: string[],
  sharpness = 3.2
): THREE.BufferGeometry {
  const activeSegs =
    allowedBones && allowedBones.length > 0
      ? segments.filter((s) => allowedBones.includes(s.name))
      : segments;

  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const count = pos.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);

  const p = new THREE.Vector3();
  const scores: Array<{ idx: number; w: number }> = [];

  for (let i = 0; i < count; i++) {
    p.fromBufferAttribute(pos, i).add(worldOffset);
    scores.length = 0;

    for (let s = 0; s < activeSegs.length; s++) {
      const seg = activeSegs[s];
      const d = pointSegmentDistance(p, seg.start, seg.end) / Math.max(0.015, seg.radius);
      const w = 1 / Math.pow(d + 0.14, sharpness);
      scores.push({ idx: seg.boneIndex, w });
    }

    scores.sort((a, b) => b.w - a.w);
    const top4 = scores.slice(0, 4);
    let total = 0;
    for (let k = 0; k < top4.length; k++) total += top4[k].w;
    if (total < 1e-8) total = 1;

    for (let k = 0; k < 4; k++) {
      if (k < top4.length) {
        skinIndices[i * 4 + k] = top4[k].idx;
        skinWeights[i * 4 + k] = top4[k].w / total;
      } else {
        skinIndices[i * 4 + k] = activeSegs[0]?.boneIndex ?? 0;
        skinWeights[i * 4 + k] = 0;
      }
    }
  }

  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  return geometry;
}

/**
 * Analytical Two-Bone IK solver for arms (Shoulder/Elbow/Wrist) and legs (Hip/Knee/Ankle).
 * Adjusts upper and lower bone local rotations smoothly toward a world-space target.
 */
export function solveTwoBoneIK(
  upperBone: THREE.Bone,
  lowerBone: THREE.Bone,
  endBone: THREE.Bone,
  targetWorld: THREE.Vector3,
  poleWorld: THREE.Vector3,
  weight = 1.0
): void {
  const w = THREE.MathUtils.clamp(weight, 0, 1);
  if (w <= 0.001) return;

  upperBone.updateWorldMatrix(true, true);
  const aPos = new THREE.Vector3();
  const bPos = new THREE.Vector3();
  const cPos = new THREE.Vector3();
  upperBone.getWorldPosition(aPos);
  lowerBone.getWorldPosition(bPos);
  endBone.getWorldPosition(cPos);

  const lenAB = Math.max(1e-4, aPos.distanceTo(bPos));
  const lenBC = Math.max(1e-4, bPos.distanceTo(cPos));
  const maxReach = (lenAB + lenBC) * 0.995;
  const minReach = Math.abs(lenAB - lenBC) + 0.01;

  const toTarget = new THREE.Vector3().subVectors(targetWorld, aPos);
  const dist = THREE.MathUtils.clamp(toTarget.length(), minReach, maxReach);
  const dir = toTarget.normalize();

  // Law of cosines for elbow/knee bend angles
  const cosAngleA = THREE.MathUtils.clamp(
    (lenAB * lenAB + dist * dist - lenBC * lenBC) / (2 * lenAB * dist),
    -1,
    1
  );
  const angleA = Math.acos(cosAngleA);

  // Bend plane using pole vector
  const toPole = new THREE.Vector3().subVectors(poleWorld, aPos);
  const bendNormal = new THREE.Vector3().crossVectors(dir, toPole);
  if (bendNormal.lengthSq() < 1e-6) {
    bendNormal.set(1, 0, 0);
  }
  bendNormal.normalize();

  const desiredDirAB = dir.clone().applyAxisAngle(bendNormal, angleA);
  const desiredB = aPos.clone().addScaledVector(desiredDirAB, lenAB);
  const desiredDirBC = new THREE.Vector3()
    .subVectors(aPos.clone().addScaledVector(dir, dist), desiredB)
    .normalize();

  // Rotate upper bone
  const currentDirAB = new THREE.Vector3().subVectors(bPos, aPos).normalize();
  const deltaUpper = new THREE.Quaternion().setFromUnitVectors(currentDirAB, desiredDirAB);
  const upperWorldQuat = new THREE.Quaternion();
  upperBone.getWorldQuaternion(upperWorldQuat);
  const newUpperWorld = deltaUpper.multiply(upperWorldQuat);

  const parentWorld = new THREE.Quaternion();
  if (upperBone.parent) upperBone.parent.getWorldQuaternion(parentWorld);
  const newUpperLocal = parentWorld.clone().invert().multiply(newUpperWorld);
  upperBone.quaternion.slerp(newUpperLocal, w);
  upperBone.updateWorldMatrix(true, true);

  // Rotate lower bone
  lowerBone.getWorldPosition(bPos);
  endBone.getWorldPosition(cPos);
  const currentDirBC = new THREE.Vector3().subVectors(cPos, bPos).normalize();
  const deltaLower = new THREE.Quaternion().setFromUnitVectors(currentDirBC, desiredDirBC);
  const lowerWorldQuat = new THREE.Quaternion();
  lowerBone.getWorldQuaternion(lowerWorldQuat);
  const newLowerWorld = deltaLower.multiply(lowerWorldQuat);
  upperBone.getWorldQuaternion(parentWorld);
  const newLowerLocal = parentWorld.clone().invert().multiply(newLowerWorld);
  lowerBone.quaternion.slerp(newLowerLocal, w);
  lowerBone.updateWorldMatrix(true, true);
}

/** Resets every bone back to its bind-pose local transform */
export function resetSkeletonPose(rig: RigBuildResult): void {
  for (const [name, bone] of rig.bonesByName.entries()) {
    const rot = rig.restLocalRotations.get(name);
    const pos = rig.restLocalPositions.get(name);
    if (rot) bone.rotation.copy(rot);
    if (pos) bone.position.copy(pos);
  }
  rig.rootBone.updateMatrixWorld(true);
}
