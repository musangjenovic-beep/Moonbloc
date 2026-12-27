import type {
  AspectFormat,
  CameraMoveType,
  CameraShot,
  CameraShotType,
  CameraSnapshot,
} from '../types/studio';

export interface ShotPresetMeta {
  id: CameraShotType;
  label: string;
  short: string;
  color: string;
  defaultMove: CameraMoveType;
  defaultFov: number;
}

export const CAMERA_SHOT_TYPES: ShotPresetMeta[] = [
  { id: 'wide', label: 'Plan large', short: 'Large', color: '#6366f1', defaultMove: 'static', defaultFov: 48 },
  { id: 'medium', label: 'Plan moyen', short: 'Moyen', color: '#8b5cf6', defaultMove: 'push_in', defaultFov: 40 },
  { id: 'american', label: 'Plan américain', short: 'Amér.', color: '#7c3aed', defaultMove: 'static', defaultFov: 38 },
  { id: 'closeup', label: 'Gros plan', short: 'Gros', color: '#ec4899', defaultMove: 'push_in', defaultFov: 30 },
  { id: 'extreme_closeup', label: 'Très gros plan', short: 'TGP', color: '#f43f5e', defaultMove: 'zoom_in', defaultFov: 33 },
  { id: 'over_shoulder', label: 'Par-dessus épaule', short: 'Épaule', color: '#0ea5e9', defaultMove: 'static', defaultFov: 36 },
  { id: 'two_shot', label: 'Dialogue 2P', short: '2P', color: '#14b8a6', defaultMove: 'pan_right', defaultFov: 42 },
  { id: 'high_angle', label: 'Plongée', short: 'Plongée', color: '#f59e0b', defaultMove: 'pull_out', defaultFov: 46 },
  { id: 'low_angle', label: 'Contre-plongée', short: 'C-Plon.', color: '#10b981', defaultMove: 'push_in', defaultFov: 42 },
  { id: 'custom', label: 'Libre', short: 'Libre', color: '#64748b', defaultMove: 'static', defaultFov: 42 },
];

export const CAMERA_MOVE_OPTIONS: { id: CameraMoveType; label: string }[] = [
  { id: 'static', label: 'Fixe' },
  { id: 'push_in', label: 'Travelling avant' },
  { id: 'pull_out', label: 'Travelling arrière' },
  { id: 'pan_left', label: 'Panoramique gauche' },
  { id: 'pan_right', label: 'Panoramique droite' },
  { id: 'orbit', label: 'Orbite 3/4' },
  { id: 'zoom_in', label: 'Zoom progressif' },
  { id: 'handheld', label: 'Caméra épaule' },
];

export interface ShotActorPosition {
  id: string;
  x: number;
  z: number;
  rotationY: number;
  scale: number;
  visible: boolean;
}

function applyEasing(raw: number, easing: CameraShot['easing']): number {
  const t = Math.max(0, Math.min(1, raw));
  if (easing === 'linear') return t;
  if (easing === 'snappy') return 1 - Math.pow(1 - t, 3);
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates a camera shot at a scene-local time, taking into account
 * target tracking (fixed / character / duo), movement curve, and aspect ratio safety.
 */
export function evaluateCameraShot(
  shot: CameraShot,
  sceneTime: number,
  actors: ShotActorPosition[],
  format: AspectFormat
): CameraSnapshot {
  const span = Math.max(0.1, shot.end - shot.start);
  const rawP = Math.max(0, Math.min(1, (sceneTime - shot.start) / span));
  const p = applyEasing(rawP, shot.easing ?? 'ease_in_out');
  const intensity = Math.max(0.15, Math.min(1.6, shot.moveIntensity ?? 0.65));

  // Aspect compensation: vertical 9:16 and square 1:1 need slightly wider pull-back for duos/wide shots
  const aspectDistMult = format === '9:16' ? 1.18 : format === '1:1' ? 1.07 : 1.0;

  let pos: [number, number, number] = [...shot.position];
  let tgt: [number, number, number] = [...shot.target];
  let fov = shot.fov || 42;

  // Dynamic character / duo / over-the-shoulder framing
  const visibleActors = actors.filter((a) => a.visible);
  const primary =
    (shot.targetCharId ? visibleActors.find((a) => a.id === shot.targetCharId) : undefined) ??
    (shot.type === 'over_shoulder' && shot.targetMode !== 'fixed' ? visibleActors[0] : undefined);
  const secondary =
    (shot.secondaryCharId
      ? visibleActors.find((a) => a.id === shot.secondaryCharId && a.id !== primary?.id)
      : undefined) ?? visibleActors.find((a) => a.id !== primary?.id);

  if (shot.type === 'over_shoulder' && shot.targetMode !== 'fixed' && primary) {
    const sideSign = shot.shoulderSide === 'left' ? -1 : 1;
    if (secondary) {
      tgt = [secondary.x, 1.82 * secondary.scale, secondary.z];
      const dx = secondary.x - primary.x;
      const dz = secondary.z - primary.z;
      const len = Math.max(0.5, Math.hypot(dx, dz));
      const nx = dx / len;
      const nz = dz / len;
      // Right vector relative to line from primary -> secondary
      const rightX = -nz;
      const rightZ = nx;
      const behind = 1.65 * aspectDistMult;
      const offset = 0.78 * sideSign;
      pos = [
        primary.x - nx * behind + rightX * offset,
        Math.max(1.88, 2.05 * primary.scale),
        primary.z - nz * behind + rightZ * offset,
      ];
      fov = format === '9:16' ? 40 : 36;
    } else {
      // Single visible actor fallback: stand behind their chosen shoulder looking forward
      const facingX = Math.sin(primary.rotationY);
      const facingZ = Math.cos(primary.rotationY);
      const rightX = -facingZ;
      const rightZ = facingX;
      const behind = 1.75 * aspectDistMult;
      const offset = 0.75 * sideSign;
      pos = [
        primary.x - facingX * behind + rightX * offset,
        Math.max(1.88, 2.05 * primary.scale),
        primary.z - facingZ * behind + rightZ * offset,
      ];
      tgt = [
        primary.x + facingX * 4.2,
        1.75 * primary.scale,
        primary.z + facingZ * 4.2,
      ];
      fov = format === '9:16' ? 44 : 40;
    }
  } else if (shot.targetMode === 'character' && primary) {
    const headY = 1.95 * primary.scale;
    const facingX = Math.sin(primary.rotationY);
    const facingZ = Math.cos(primary.rotationY);
    const sideX = Math.cos(primary.rotationY);
    const sideZ = -Math.sin(primary.rotationY);

    if (shot.type === 'extreme_closeup') {
      tgt = [primary.x, headY + 0.08 * primary.scale, primary.z];
      const d = 2.85 * aspectDistMult;
      pos = [primary.x + facingX * d, headY + 0.16, primary.z + facingZ * d];
      fov = 33;
    } else if (shot.type === 'closeup') {
      tgt = [primary.x, headY, primary.z];
      const d = 3.1 * aspectDistMult;
      pos = [primary.x + facingX * d + sideX * 0.4, headY + 0.22, primary.z + facingZ * d + sideZ * 0.4];
      fov = 31;
    } else if (shot.type === 'medium') {
      tgt = [primary.x, 1.55 * primary.scale, primary.z];
      const d = 4.9 * aspectDistMult;
      pos = [primary.x + facingX * d + sideX * 0.65, 2.05, primary.z + facingZ * d + sideZ * 0.65];
      fov = 39;
    } else if (shot.type === 'american') {
      tgt = [primary.x, 1.35 * primary.scale, primary.z];
      const d = 6.2 * aspectDistMult;
      pos = [primary.x + facingX * d + sideX * 0.9, 2.15, primary.z + facingZ * d + sideZ * 0.9];
      fov = 40;
    } else if (shot.type === 'low_angle') {
      tgt = [primary.x, 1.7 * primary.scale, primary.z];
      const d = 4.2 * aspectDistMult;
      pos = [primary.x + facingX * d + sideX * 0.5, 0.72, primary.z + facingZ * d + sideZ * 0.5];
      fov = 42;
    } else if (shot.type === 'high_angle') {
      tgt = [primary.x, 1.2 * primary.scale, primary.z];
      const d = 5.4 * aspectDistMult;
      pos = [primary.x + facingX * d * 0.8 + sideX * 1.1, 4.9, primary.z + facingZ * d * 0.8 + sideZ * 1.1];
      fov = 45;
    }
  } else if (shot.targetMode === 'duo' && primary && secondary) {
    const mx = (primary.x + secondary.x) / 2;
    const mz = (primary.z + secondary.z) / 2;
    const distBetween = Math.hypot(secondary.x - primary.x, secondary.z - primary.z);
    const camDist = Math.max(5.5, distBetween * 1.45 + 3.4) * aspectDistMult;
    const dx = secondary.x - primary.x;
    const dz = secondary.z - primary.z;
    const len = Math.max(0.4, Math.hypot(dx, dz));
    // Perpendicular to the pair line
    const perpX = -dz / len;
    const perpZ = dx / len;
    const sign = perpZ >= 0 ? 1 : -1;
    tgt = [mx, 1.55, mz];
    pos = [mx + perpX * sign * camDist, 2.25, mz + perpZ * sign * camDist];
    fov = format === '9:16' ? 46 : 42;
  }

  // Apply cinematic camera movement vector relative to target
  const dx = pos[0] - tgt[0];
  const dy = pos[1] - tgt[1];
  const dz = pos[2] - tgt[2];
  const baseRadius = Math.max(0.5, Math.hypot(dx, dz));
  const baseAngle = Math.atan2(dx, dz);

  switch (shot.move) {
    case 'push_in': {
      const scale = 1 - p * 0.24 * intensity;
      pos = [tgt[0] + dx * scale, tgt[1] + dy * (1 - p * 0.08 * intensity), tgt[2] + dz * scale];
      break;
    }
    case 'pull_out': {
      const scale = 0.88 + p * 0.34 * intensity;
      pos = [tgt[0] + dx * scale, tgt[1] + dy * (1 + p * 0.1 * intensity), tgt[2] + dz * scale];
      break;
    }
    case 'pan_left': {
      const shift = (p - 0.5) * 1.8 * intensity;
      const rightX = Math.cos(baseAngle);
      const rightZ = -Math.sin(baseAngle);
      pos = [pos[0] + rightX * shift, pos[1], pos[2] + rightZ * shift];
      tgt = [tgt[0] - rightX * shift * 0.45, tgt[1], tgt[2] - rightZ * shift * 0.45];
      break;
    }
    case 'pan_right': {
      const shift = (0.5 - p) * 1.8 * intensity;
      const rightX = Math.cos(baseAngle);
      const rightZ = -Math.sin(baseAngle);
      pos = [pos[0] + rightX * shift, pos[1], pos[2] + rightZ * shift];
      tgt = [tgt[0] - rightX * shift * 0.45, tgt[1], tgt[2] - rightZ * shift * 0.45];
      break;
    }
    case 'orbit': {
      const ang = baseAngle + (p - 0.5) * 0.72 * intensity;
      pos = [tgt[0] + Math.sin(ang) * baseRadius, pos[1], tgt[2] + Math.cos(ang) * baseRadius];
      break;
    }
    case 'zoom_in': {
      fov = Math.max(18, fov - p * 11 * intensity);
      break;
    }
    case 'handheld': {
      const swayX = Math.sin(sceneTime * 2.1) * 0.08 * intensity;
      const swayY = Math.cos(sceneTime * 3.1) * 0.055 * intensity;
      pos = [pos[0] + swayX, pos[1] + swayY, pos[2]];
      tgt = [tgt[0] + swayX * 0.35, tgt[1] + swayY * 0.35, tgt[2]];
      break;
    }
    default:
      break;
  }

  return { position: pos, target: tgt, fov };
}
