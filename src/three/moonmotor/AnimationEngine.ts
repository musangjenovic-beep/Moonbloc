/**
 * Moonbloc 3D Engine — Animation Engine
 * Synthesizes native Three.js AnimationClips (Quaternion + Vector tracks)
 * for idle, walk, run, wave, talk, head_turn, interact, and sit poses,
 * managed through AnimationMixer with smooth crossfade transitions.
 */

import * as THREE from 'three';
import type { RigBuildResult } from './SkeletonEngine';
import type { AnimationName } from './types';

export const ANIMATION_LABELS: Record<AnimationName, string> = {
  idle: 'Respiration (Idle)',
  walk: 'Marche',
  run: 'Course',
  wave: 'Salut',
  talk: 'Parole & gestes',
  head_turn: 'Regard / tête',
  interact: 'Interaction',
  sit: 'Posture assise',
};

function eulerQuat(base: THREE.Euler, dx: number, dy: number, dz: number): number[] {
  const e = new THREE.Euler(base.x + dx, base.y + dy, base.z + dz, base.order);
  const q = new THREE.Quaternion().setFromEuler(e);
  return [q.x, q.y, q.z, q.w];
}

function buildBoneRotTrack(
  rig: RigBuildResult,
  boneName: string,
  times: number[],
  deltas: Array<[number, number, number]>
): THREE.QuaternionKeyframeTrack | null {
  const base = rig.restLocalRotations.get(boneName);
  if (!base) return null;
  const values: number[] = [];
  for (const [dx, dy, dz] of deltas) {
    values.push(...eulerQuat(base, dx, dy, dz));
  }
  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
}

export interface AnimationBuildOptions {
  motionEnergy?: number;
  spineStoopRad?: number;
}

export function buildCharacterAnimationClips(
  rig: RigBuildResult,
  options: AnimationBuildOptions = {}
): Record<AnimationName, THREE.AnimationClip> {
  const energy = THREE.MathUtils.clamp(options.motionEnergy ?? 1.0, 0.5, 1.35);
  const stoop = THREE.MathUtils.clamp(options.spineStoopRad ?? 0.0, 0.0, 0.2);

  const make = (name: AnimationName, duration: number, tracks: Array<THREE.KeyframeTrack | null>) =>
    new THREE.AnimationClip(name, duration, tracks.filter((t): t is THREE.KeyframeTrack => t !== null));

  const hipsBase = rig.restLocalPositions.get('Hips') ?? new THREE.Vector3(0, 0.9, 0);
  const posTrack = (times: number[], dy: number[]) => {
    const vals: number[] = [];
    for (const y of dy) vals.push(hipsBase.x, hipsBase.y + y * energy, hipsBase.z);
    return new THREE.VectorKeyframeTrack('Hips.position', times, vals);
  };

  // Helper applying energy scaling + optional age-driven forward stoop / counter-tilt bias
  const rotTrack = (
    boneName: string,
    times: number[],
    deltas: Array<[number, number, number]>,
    biasX = 0,
    scaleEnergy = true
  ) =>
    buildBoneRotTrack(
      rig,
      boneName,
      times,
      deltas.map(([dx, dy, dz]) => {
        const s = scaleEnergy ? energy : 1;
        return [dx * s + biasX, dy * s, dz * s] as [number, number, number];
      })
    );

  // Distribute natural elder kyphosis across thoracic spine & gentle gaze counter-tilt on neck/head
  const spBias = stoop * 0.38;
  const sp1Bias = stoop * 0.42;
  const sp2Bias = stoop * 0.28;
  const neckBias = -stoop * 0.42;
  const headBias = -stoop * 0.38;

  // --- IDLE (gentle breathing & micro weight shift) ---
  const idle = make('idle', 3.2, [
    posTrack([0, 1.6, 3.2], [0, -0.008, 0]),
    rotTrack('Spine', [0, 1.6, 3.2], [[0, 0, 0], [0, 0, 0], [0, 0, 0]], spBias),
    rotTrack('Spine1', [0, 1.6, 3.2], [[0.01, 0, 0], [0.032, 0, 0], [0.01, 0, 0]], sp1Bias),
    rotTrack('Spine2', [0, 1.6, 3.2], [[0, 0, 0], [0.012, 0, 0], [0, 0, 0]], sp2Bias),
    rotTrack('Neck', [0, 1.6, 3.2], [[0, 0, 0], [0, 0, 0], [0, 0, 0]], neckBias),
    rotTrack('Head', [0, 1.6, 3.2], [[0, -0.03, 0], [-0.015, 0.03, 0.01], [0, -0.03, 0]], headBias),
    rotTrack('LeftArm', [0, 1.6, 3.2], [[0, 0, -0.02], [0, 0, -0.05], [0, 0, -0.02]]),
    rotTrack('RightArm', [0, 1.6, 3.2], [[0, 0, 0.02], [0, 0, 0.05], [0, 0, 0.02]]),
  ]);

  // --- WALK (stride & arm swing scaled by age energy; slower cadence on elders) ---
  const walkDur = THREE.MathUtils.clamp(1.0 / THREE.MathUtils.lerp(0.76, 1.15, (energy - 0.5) / 0.85), 0.82, 1.32);
  const wt = [0, walkDur * 0.25, walkDur * 0.5, walkDur * 0.75, walkDur];
  const walk = make('walk', walkDur, [
    posTrack(wt, [-0.02, 0.018, -0.02, 0.018, -0.02]),
    rotTrack('Hips', wt, [[0, 0.08, -0.03], [0, 0, 0], [0, -0.08, 0.03], [0, 0, 0], [0, 0.08, -0.03]]),
    rotTrack('Spine', wt, [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], spBias),
    rotTrack('Spine1', wt, [[0.03, -0.08, 0], [0.02, 0, 0], [0.03, 0.08, 0], [0.02, 0, 0], [0.03, -0.08, 0]], sp1Bias),
    rotTrack('Neck', wt, [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], neckBias),
    rotTrack('Head', wt, [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], headBias),
    rotTrack('LeftUpLeg', wt, [[-0.44, 0, 0], [-0.05, 0, 0], [0.38, 0, 0], [0.06, 0, 0], [-0.44, 0, 0]]),
    rotTrack('LeftLeg', wt, [[0.08, 0, 0], [0.22, 0, 0], [0.06, 0, 0], [0.58, 0, 0], [0.08, 0, 0]]),
    rotTrack('RightUpLeg', wt, [[0.38, 0, 0], [0.06, 0, 0], [-0.44, 0, 0], [-0.05, 0, 0], [0.38, 0, 0]]),
    rotTrack('RightLeg', wt, [[0.06, 0, 0], [0.58, 0, 0], [0.08, 0, 0], [0.22, 0, 0], [0.06, 0, 0]]),
    rotTrack('LeftArm', wt, [[0.38, 0, 0], [0, 0, 0], [-0.36, 0, 0], [0, 0, 0], [0.38, 0, 0]]),
    rotTrack('LeftForeArm', wt, [[-0.18, 0, 0], [-0.14, 0, 0], [-0.35, 0, 0], [-0.2, 0, 0], [-0.18, 0, 0]]),
    rotTrack('RightArm', wt, [[-0.36, 0, 0], [0, 0, 0], [0.38, 0, 0], [0, 0, 0], [-0.36, 0, 0]]),
    rotTrack('RightForeArm', wt, [[-0.35, 0, 0], [-0.2, 0, 0], [-0.18, 0, 0], [-0.14, 0, 0], [-0.35, 0, 0]]),
  ]);

  // --- RUN ---
  const rt = [0, 0.16, 0.32, 0.48, 0.64];
  const run = make('run', 0.64, [
    posTrack(rt, [-0.04, 0.05, -0.04, 0.05, -0.04]),
    rotTrack('Spine', rt, [[0.18, 0.1, 0], [0.16, 0, 0], [0.18, -0.1, 0], [0.16, 0, 0], [0.18, 0.1, 0]], spBias),
    rotTrack('Head', rt, [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], headBias),
    rotTrack('LeftUpLeg', rt, [[-0.78, 0, 0], [-0.08, 0, 0], [0.65, 0, 0], [0.1, 0, 0], [-0.78, 0, 0]]),
    rotTrack('LeftLeg', rt, [[0.2, 0, 0], [0.42, 0, 0], [0.18, 0, 0], [1.15, 0, 0], [0.2, 0, 0]]),
    rotTrack('RightUpLeg', rt, [[0.65, 0, 0], [0.1, 0, 0], [-0.78, 0, 0], [-0.08, 0, 0], [0.65, 0, 0]]),
    rotTrack('RightLeg', rt, [[0.18, 0, 0], [1.15, 0, 0], [0.2, 0, 0], [0.42, 0, 0], [0.18, 0, 0]]),
    rotTrack('LeftArm', rt, [[0.72, 0, 0], [0, 0, 0], [-0.7, 0, 0], [0, 0, 0], [0.72, 0, 0]]),
    rotTrack('LeftForeArm', rt, [[-0.95, 0, 0], [-0.9, 0, 0], [-1.05, 0, 0], [-0.9, 0, 0], [-0.95, 0, 0]]),
    rotTrack('RightArm', rt, [[-0.7, 0, 0], [0, 0, 0], [0.72, 0, 0], [0, 0, 0], [-0.7, 0, 0]]),
    rotTrack('RightForeArm', rt, [[-1.05, 0, 0], [-0.9, 0, 0], [-0.95, 0, 0], [-0.9, 0, 0], [-1.05, 0, 0]]),
  ]);

  // --- WAVE ---
  const wv = [0, 0.35, 0.65, 0.95, 1.35];
  const wave = make('wave', 1.35, [
    rotTrack('Spine1', wv, [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], sp1Bias),
    buildBoneRotTrack(rig, 'RightArm', wv, [[0, 0, -2.0], [0, 0, -2.15], [0, 0, -2.15], [0, 0, -2.15], [0, 0, -2.0]]),
    buildBoneRotTrack(rig, 'RightForeArm', wv, [[0, 0, -0.4], [0, 0, -0.82], [0, 0, -0.18], [0, 0, -0.82], [0, 0, -0.4]]),
    rotTrack('RightHand', wv, [[0, 0, 0], [0, 0, -0.25], [0, 0, 0.22], [0, 0, -0.25], [0, 0, 0]]),
    rotTrack('Head', wv, [[0, -0.12, 0.04], [0, -0.14, 0.06], [0, -0.1, 0.03], [0, -0.14, 0.06], [0, -0.12, 0.04]], headBias),
  ]);

  // --- TALK ---
  const tk = [0, 0.5, 1.0, 1.5, 2.0];
  const talk = make('talk', 2.0, [
    rotTrack('Spine1', tk, [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], sp1Bias),
    rotTrack('Head', tk, [[0, 0, 0], [-0.04, 0.14, 0.02], [0.04, -0.12, -0.02], [-0.03, 0.08, 0.02], [0, 0, 0]], headBias),
    rotTrack('LeftArm', tk, [[-0.3, 0, 0], [-0.55, 0.1, 0.1], [-0.42, 0, 0.05], [-0.6, 0.12, 0.12], [-0.3, 0, 0]], 0, false),
    rotTrack('LeftForeArm', tk, [[-0.65, 0, 0], [-1.1, 0.2, 0], [-0.85, 0, 0], [-1.05, 0.15, 0], [-0.65, 0, 0]], 0, false),
    rotTrack('RightArm', tk, [[-0.35, 0, 0], [-0.48, -0.08, -0.05], [-0.62, -0.14, -0.1], [-0.4, -0.05, -0.04], [-0.35, 0, 0]], 0, false),
    rotTrack('RightForeArm', tk, [[-0.75, 0, 0], [-0.85, -0.1, 0], [-1.15, -0.22, 0], [-0.8, 0, 0], [-0.75, 0, 0]], 0, false),
  ]);

  // --- HEAD TURN ---
  const ht = [0, 0.7, 1.4, 2.1, 2.8];
  const head_turn = make('head_turn', 2.8, [
    rotTrack('Spine1', ht, [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], sp1Bias),
    rotTrack('Neck', ht, [[0, 0, 0], [0, 0.22, 0], [0, -0.22, 0], [0.08, 0, 0], [0, 0, 0]], neckBias),
    rotTrack('Head', ht, [[0, 0, 0], [-0.04, 0.42, 0.03], [-0.03, -0.42, -0.03], [0.16, 0, 0], [0, 0, 0]], headBias),
  ]);

  // --- INTERACT ---
  const ia = [0, 0.6, 1.2, 1.8];
  const interact = make('interact', 1.8, [
    rotTrack('Spine1', ia, [[0, 0, 0], [0.16, 0.08, 0], [0.14, -0.06, 0], [0, 0, 0]], sp1Bias),
    rotTrack('Head', ia, [[0, 0, 0], [0.05, 0, 0], [0.05, 0, 0], [0, 0, 0]], headBias),
    buildBoneRotTrack(rig, 'RightArm', ia, [[0, 0, 0], [-0.95, 0.12, 0], [-0.85, -0.1, 0], [0, 0, 0]]),
    buildBoneRotTrack(rig, 'RightForeArm', ia, [[0, 0, 0], [-0.55, 0, 0], [-0.38, 0, 0], [0, 0, 0]]),
    buildBoneRotTrack(rig, 'RightHandIndex1', ia, [[0, 0, 0], [0, 0, 0.45], [0, 0, 0.2], [0, 0, 0]]),
  ]);

  // --- SIT ---
  const sit = make('sit', 2.0, [
    posTrack([0, 1.0, 2.0], [-0.26, -0.266, -0.26]),
    rotTrack('Spine1', [0, 2.0], [[0, 0, 0], [0, 0, 0]], sp1Bias),
    rotTrack('Head', [0, 2.0], [[0, 0, 0], [0, 0, 0]], headBias),
    buildBoneRotTrack(rig, 'LeftUpLeg', [0, 2.0], [[-1.48, 0, 0], [-1.48, 0, 0]]),
    buildBoneRotTrack(rig, 'RightUpLeg', [0, 2.0], [[-1.48, 0, 0], [-1.48, 0, 0]]),
    buildBoneRotTrack(rig, 'LeftLeg', [0, 2.0], [[1.48, 0, 0], [1.48, 0, 0]]),
    buildBoneRotTrack(rig, 'RightLeg', [0, 2.0], [[1.48, 0, 0], [1.48, 0, 0]]),
    buildBoneRotTrack(rig, 'LeftArm', [0, 2.0], [[-0.38, 0, 0], [-0.38, 0, 0]]),
    buildBoneRotTrack(rig, 'RightArm', [0, 2.0], [[-0.38, 0, 0], [-0.38, 0, 0]]),
    buildBoneRotTrack(rig, 'LeftForeArm', [0, 2.0], [[-0.78, 0, 0], [-0.78, 0, 0]]),
    buildBoneRotTrack(rig, 'RightForeArm', [0, 2.0], [[-0.78, 0, 0], [-0.78, 0, 0]]),
  ]);

  return { idle, walk, run, wave, talk, head_turn, interact, sit };
}
