/**
 * Moonbloc 3D Engine — Facial Engine (V2 Articulated Jaw, French Phonetics & Coarticulation)
 * - Generates 21 named Morph Targets (11 expressions + 10 speech visemes) using true
 *   anatomical mandible rotation around the TMJ/condyle hinge pivot + clean upper/lower
 *   lip separation around the carved oral vestibule.
 * - Full French grapheme-to-phoneme parser supporting digraphs/trigraphs, nasals (AN/ON/IN),
 *   rounded vowels (O/OU/U/EU), sibilants/postalveolars (S/Z/CH/J), labiodentals (F/V),
 *   bilabials (M/P/B), and tongue consonants (L/T/D/N/R/K/G).
 * - Coarticulated asymmetric Hermite blending so lips & jaw anticipate upcoming phonemes.
 * - Upgraded spectral/formant audio-to-viseme mapper with temporal smoothing & speech cue hook.
 */

import * as THREE from 'three';
import {
  ALL_FACIAL_TARGETS,
  ALL_VISEMES,
  type ExpressionPresetId,
  type FacialTargetName,
  type LipSyncArticulation,
  type LipSyncKeyframe,
  type LipSyncSequence,
  type VisemeKey,
} from './types';

export interface HeadMorphBounds {
  headWidth: number;
  headHeight: number;
  headDepth: number;
  mouthY: number;
  mouthZ: number;
  eyeY: number;
  eyeX: number;
  browY: number;
  cheekY: number;
  /** World-space Y of the TMJ/condyle hinge pivot for anatomical jaw rotation */
  jawPivotY?: number;
  /** World-space Z of the TMJ/condyle hinge pivot */
  jawPivotZ?: number;
}

export interface ExpressionPresetSpec {
  id: ExpressionPresetId;
  label: string;
  influences: Partial<Record<FacialTargetName, number>>;
  articulation?: Partial<Omit<LipSyncArticulation, 'visemes'>>;
}

export const FRENCH_EXPRESSION_PRESETS: ExpressionPresetSpec[] = [
  {
    id: 'closed',
    label: 'Fermée',
    influences: { jawOpen: 0, mouthOpen: 0, mouthSmile: 0, mouthFrown: 0, mouthPucker: 0, mouthWide: 0, browUp: 0, browFurrow: 0, cheekPuff: 0 },
    articulation: { phoneme: '—', jawOpen: 0, lipSpread: 0, upperLipLift: 0, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0.15 },
  },
  {
    id: 'open_light',
    label: 'Légère',
    influences: { jawOpen: 0.24, mouthOpen: 0.22, viseme_E: 0.25 },
    articulation: { phoneme: 'È', jawOpen: 0.26, lipSpread: 0.2, upperLipLift: 0.28, lowerLipTuck: 0, tongueLift: 0.12, tongueProtrude: 0, lipPress: 0 },
  },
  {
    id: 'open_medium',
    label: 'Moyenne',
    influences: { jawOpen: 0.56, mouthOpen: 0.42, viseme_A: 0.48 },
    articulation: { phoneme: 'A', jawOpen: 0.58, lipSpread: 0.1, upperLipLift: 0.52, lowerLipTuck: 0, tongueLift: 0.05, tongueProtrude: 0, lipPress: 0 },
  },
  {
    id: 'open_wide',
    label: 'Large',
    influences: { jawOpen: 0.96, mouthOpen: 0.65, viseme_A: 0.72, browUp: 0.28 },
    articulation: { phoneme: 'AH!', jawOpen: 0.96, lipSpread: 0.18, upperLipLift: 0.78, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0 },
  },
  {
    id: 'smile_teeth',
    label: 'Sourire dents',
    influences: { mouthSmile: 0.96, mouthWide: 0.42, mouthOpen: 0.34, jawOpen: 0.22, viseme_I: 0.28, browUp: 0.12 },
    articulation: { phoneme: '😊', jawOpen: 0.24, lipSpread: 0.78, upperLipLift: 0.88, lowerLipTuck: 0, tongueLift: 0.1, tongueProtrude: 0, lipPress: 0 },
  },
  {
    id: 'laugh',
    label: 'Rire',
    influences: { mouthSmile: 1.0, mouthWide: 0.58, jawOpen: 0.72, mouthOpen: 0.62, viseme_A: 0.46, browUp: 0.35, cheekPuff: 0.18 },
    articulation: { phoneme: 'HA!', jawOpen: 0.76, lipSpread: 0.84, upperLipLift: 0.95, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0 },
  },
  {
    id: 'sad',
    label: 'Tristesse',
    influences: { mouthFrown: 0.9, browUp: 0.45, browFurrow: 0.32, jawOpen: 0.08 },
    articulation: { phoneme: '…', jawOpen: 0.08, lipSpread: -0.22, upperLipLift: 0, lowerLipTuck: 0.05, tongueLift: 0, tongueProtrude: 0, lipPress: 0.18 },
  },
  {
    id: 'angry',
    label: 'Colère',
    influences: { browFurrow: 1.0, mouthFrown: 0.68, jawOpen: 0.36, mouthWide: 0.36, viseme_E: 0.28 },
    articulation: { phoneme: 'GRR', jawOpen: 0.34, lipSpread: 0.45, upperLipLift: 0.66, lowerLipTuck: 0, tongueLift: 0.15, tongueProtrude: 0, lipPress: 0 },
  },
  {
    id: 'surprise',
    label: 'Surprise',
    influences: { browUp: 1.0, jawOpen: 0.82, mouthOpen: 0.54, viseme_O: 0.66 },
    articulation: { phoneme: 'OH!', jawOpen: 0.84, lipSpread: -0.58, upperLipLift: 0.54, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0 },
  },
  {
    id: 'disgust',
    label: 'Dégoût',
    influences: { browFurrow: 0.72, mouthFrown: 0.78, mouthWide: 0.24, jawOpen: 0.18, viseme_F: 0.35 },
    articulation: { phoneme: 'BEURK', jawOpen: 0.22, lipSpread: 0.22, upperLipLift: 0.72, lowerLipTuck: 0.14, tongueLift: 0.2, tongueProtrude: 0, lipPress: 0 },
  },
  {
    id: 'fear',
    label: 'Peur',
    influences: { browUp: 0.92, browFurrow: 0.5, jawOpen: 0.58, mouthWide: 0.62, mouthFrown: 0.36, viseme_E: 0.42 },
    articulation: { phoneme: 'EE!', jawOpen: 0.58, lipSpread: 0.62, upperLipLift: 0.72, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0 },
  },
];

/** Smooth radial falloff in [0..1] */
function falloff(dist: number, radius: number): number {
  const t = Math.max(0, 1 - dist / Math.max(1e-5, radius));
  return t * t * (3 - 2 * t);
}

/**
 * Populates geometry.morphAttributes.position and mesh.morphTargetDictionary
 * with all 11 expression blend shapes + 10 speech visemes.
 */
export function generateFaceMorphTargets(
  geometry: THREE.BufferGeometry,
  bounds: HeadMorphBounds
): { names: FacialTargetName[]; dictionary: Record<string, number> } {
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const count = pos.count;
  const morphAttrs: THREE.Float32BufferAttribute[] = [];
  const dictionary: Record<string, number> = {};

  const w = bounds.headWidth;
  const h = bounds.headHeight;
  const hd = bounds.headDepth;
  const mY = bounds.mouthY;
  const mZ = bounds.mouthZ;
  const eY = bounds.eyeY;
  const eX = bounds.eyeX;
  const bY = bounds.browY;

  // Anatomical TMJ/condyle hinge pivot slightly above & far behind the lips
  const pivotY = bounds.jawPivotY ?? (mY + h * 0.085);
  const pivotZ = bounds.jawPivotZ ?? (hd * 0.015);

  for (let tIdx = 0; tIdx < ALL_FACIAL_TARGETS.length; tIdx++) {
    const name = ALL_FACIAL_TARGETS[tIdx];
    const target = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const bx = pos.getX(i);
      const by = pos.getY(i);
      const bz = pos.getZ(i);

      let dx = 0;
      let dy = 0;
      let dz = 0;

      // Deform front face + mandible side walls cleanly
      const frontMask = bz > -hd * 0.14 ? 1 : 0;

      if (frontMask > 0) {
        const dMouth = Math.hypot(bx / (w * 0.56), (by - mY) / (h * 0.19));
        const mouthInfluence = falloff(dMouth, 1.0);
        const absX = Math.abs(bx);
        const signX = Math.sign(bx);

        // Clean horizontal mouth-seam separation (no stretched bridge skin across teeth!)
        const seamBand = falloff(absX / (w * 0.28), 1.0);
        const upperZone = by >= mY - h * 0.004;
        const upperLipMask = upperZone ? falloff((by - mY) / (h * 0.092), 1.0) : 0;
        const lowerLipMask = !upperZone ? falloff((mY - by) / (h * 0.088), 1.0) : 0;
        const cornerMask = THREE.MathUtils.clamp((absX - w * 0.095) / (w * 0.22), 0, 1);

        // Smooth anatomical jaw mask covering chin, lower lip, and mandibular body down to neck transition
        const aboveJawCut = Math.max(0, by - (mY - h * 0.002));
        const jawYTop = falloff(aboveJawCut / (h * 0.072), 1.0);
        const jawYBottom = falloff(Math.max(0, (mY - h * 0.26) - by) / (h * 0.15), 1.0);
        const jawSide = falloff(absX / (w * 0.46), 1.0);
        const jawFront = falloff(Math.max(0, hd * 0.01 - bz) / (hd * 0.28), 1.0);
        const jawMask = jawYTop * jawYBottom * jawSide * jawFront;

        // Brow & eye masks
        const dBrow = Math.hypot(bx / (w * 0.65), (by - bY) / (h * 0.125));
        const browInfluence = falloff(dBrow, 1.0) * (bz > hd * 0.12 ? 1 : 0);

        const dLeftEye = Math.hypot((bx - eX) / (w * 0.22), (by - eY) / (h * 0.095));
        const dRightEye = Math.hypot((bx + eX) / (w * 0.22), (by - eY) / (h * 0.095));

        const dLeftCheek = Math.hypot((bx - w * 0.27) / (w * 0.26), (by - bounds.cheekY) / (h * 0.16));
        const dRightCheek = Math.hypot((bx + w * 0.27) / (w * 0.26), (by - bounds.cheekY) / (h * 0.16));
        const cheekInfl = Math.max(falloff(dLeftCheek, 1.0), falloff(dRightCheek, 1.0));

        // Rotate lower jaw smoothly around TMJ hinge + lift upper lip & part inner oral vestibule
        const rotateJaw = (amount: number, upperLiftExtra = 0.0) => {
          const angle = amount * 0.36; // ~21° max morph rotation (paired with JawPivot rotation)
          const relY = by - pivotY;
          const relZ = bz - pivotZ;
          const ca = Math.cos(angle);
          const sa = Math.sin(angle);
          // Positive rotation around +X drops the front (+Z) downward (-Y) and slightly back (-Z)
          const rY = relY * ca - relZ * sa;
          const rZ = relY * sa + relZ * ca;
          dy += (rY - relY) * jawMask;
          dz += (rZ - relZ) * jawMask;

          // Subtle upper lip elevation exposes the upper incisors clearly on speech & opening
          const uLift = (0.044 * amount + upperLiftExtra) * h;
          dy += uLift * mouthInfluence * upperLipMask * (0.45 + 0.55 * seamBand);

          // Inner oral aperture opening: part vertices right along the mouth seam cleanly
          const slitX = falloff(absX / (w * 0.205), 1.0);
          const slitY = falloff(Math.abs(by - mY) / (h * 0.046), 1.0);
          const slitFront = bz > mZ * 0.52 ? 1 : 0;
          const slitMask = slitX * slitY * slitFront;
          if (slitMask > 0.005) {
            if (by >= mY) {
              dy += h * 0.036 * amount * slitMask;
              dz -= hd * 0.036 * amount * slitMask;
            } else {
              dy -= h * 0.048 * amount * slitMask;
              dz -= hd * 0.048 * amount * slitMask;
            }
          }

          // Retract any residual vestibule center skin deeper back so teeth shine unobstructed
          const innerX = falloff(absX / (w * 0.165), 1.0);
          const innerY = falloff(Math.abs(by - mY) / (h * 0.024), 1.0);
          const innerMask = innerX * innerY * slitFront;
          if (innerMask > 0.01) {
            dz -= hd * 0.11 * amount * innerMask;
          }
        };

        switch (name) {
          case 'jawOpen':
            rotateJaw(1.0, 0.016);
            break;
          case 'mouthOpen':
            rotateJaw(0.68, 0.032);
            dy -= h * 0.022 * mouthInfluence * lowerLipMask * seamBand;
            break;
          case 'mouthSmile':
            dy += h * 0.062 * mouthInfluence * cornerMask;
            dx += signX * w * 0.064 * mouthInfluence * cornerMask;
            dz -= hd * 0.024 * mouthInfluence * cornerMask;
            // Upper lip lifts smoothly to reveal upper teeth in a real smile
            dy += h * 0.038 * mouthInfluence * upperLipMask * (0.4 + 0.6 * seamBand);
            // Zygomatic cheek lift + subtle lower eye-lid warmth
            dy += h * 0.026 * cheekInfl;
            dz += hd * 0.028 * cheekInfl;
            if (by < eY) dy += h * 0.01 * Math.max(falloff(dLeftEye, 1.0), falloff(dRightEye, 1.0));
            break;
          case 'mouthFrown':
            dy -= h * 0.056 * mouthInfluence * cornerMask;
            dx -= signX * w * 0.02 * mouthInfluence * cornerMask;
            dz += hd * 0.018 * mouthInfluence * (1 - cornerMask);
            break;
          case 'mouthPucker':
            dx -= bx * 0.38 * mouthInfluence;
            dz += hd * 0.095 * mouthInfluence * (bz > mZ * 0.35 ? 1 : 0.35);
            dy += (mY - by) * 0.12 * mouthInfluence;
            break;
          case 'mouthWide':
            dx += signX * w * 0.078 * mouthInfluence * cornerMask;
            dy += h * 0.022 * mouthInfluence * upperLipMask * seamBand;
            dy -= h * 0.016 * mouthInfluence * lowerLipMask * seamBand;
            break;
          case 'browUp':
            dy += h * 0.052 * browInfluence;
            break;
          case 'browFurrow':
            dy -= h * 0.04 * browInfluence;
            dx -= signX * w * 0.036 * browInfluence * falloff(absX / (w * 0.4), 1.0);
            break;
          case 'eyeBlinkLeft':
            if (by > eY) dy -= h * 0.038 * falloff(dLeftEye, 1.0);
            else dy += h * 0.016 * falloff(dLeftEye, 1.0);
            break;
          case 'eyeBlinkRight':
            if (by > eY) dy -= h * 0.038 * falloff(dRightEye, 1.0);
            else dy += h * 0.016 * falloff(dRightEye, 1.0);
            break;
          case 'cheekPuff':
            dx += signX * w * 0.072 * cheekInfl;
            dz += hd * 0.08 * cheekInfl;
            break;

          // --- 10 Speech Visemes (A, E, I, O, U, F, V, M, P, B) ---
          case 'viseme_A': // wide open "ah"
            rotateJaw(0.92, 0.028);
            dx += signX * w * 0.024 * mouthInfluence * cornerMask;
            break;
          case 'viseme_E': // open mid spread "é/è"
            rotateJaw(0.46, 0.026);
            dx += signX * w * 0.058 * mouthInfluence * cornerMask;
            break;
          case 'viseme_I': // bright narrow spread "ee"
            rotateJaw(0.24, 0.03);
            dx += signX * w * 0.078 * mouthInfluence * cornerMask;
            dy += h * 0.024 * mouthInfluence * cornerMask;
            break;
          case 'viseme_O': // rounded open "oh"
            rotateJaw(0.76, 0.016);
            dx -= bx * 0.34 * mouthInfluence;
            dz += hd * 0.082 * mouthInfluence * (bz > mZ * 0.4 ? 1 : 0.4);
            break;
          case 'viseme_U': // tight rounded protrusion "ou/u"
            rotateJaw(0.28, 0.008);
            dx -= bx * 0.46 * mouthInfluence;
            dz += hd * 0.105 * mouthInfluence * (bz > mZ * 0.4 ? 1 : 0.4);
            break;
          case 'viseme_F': // lower lip tucked beneath upper incisors
            dy += h * 0.034 * mouthInfluence * lowerLipMask * seamBand;
            dz -= hd * 0.044 * mouthInfluence * lowerLipMask * seamBand;
            dy += h * 0.028 * mouthInfluence * upperLipMask * seamBand;
            break;
          case 'viseme_V': // voiced labiodental
            rotateJaw(0.12, 0.02);
            dy += h * 0.03 * mouthInfluence * lowerLipMask * seamBand;
            dz -= hd * 0.038 * mouthInfluence * lowerLipMask * seamBand;
            dy += h * 0.026 * mouthInfluence * upperLipMask * seamBand;
            break;
          case 'viseme_M': // bilabial sealed closed
            dy += (mY - by) * 0.56 * mouthInfluence * seamBand;
            dz -= hd * 0.024 * mouthInfluence * seamBand;
            break;
          case 'viseme_P': // bilabial crisp plosive
            dy += (mY - by) * 0.62 * mouthInfluence * seamBand;
            dz += hd * 0.018 * mouthInfluence * seamBand;
            break;
          case 'viseme_B': // bilabial voiced plosive
            dy += (mY - by) * 0.52 * mouthInfluence * seamBand;
            dz += hd * 0.026 * mouthInfluence * seamBand;
            dy += h * 0.01 * cheekInfl;
            break;
        }
      }

      target[i * 3] = bx + dx;
      target[i * 3 + 1] = by + dy;
      target[i * 3 + 2] = bz + dz;
    }

    const attr = new THREE.Float32BufferAttribute(target, 3);
    attr.name = name;
    morphAttrs.push(attr);
    dictionary[name] = tIdx;
  }

  geometry.morphAttributes.position = morphAttrs;
  geometry.morphTargetsRelative = false;
  return { names: [...ALL_FACIAL_TARGETS], dictionary };
}

interface FrenchRule {
  pattern: string;
  phoneme: string;
  viseme: VisemeKey;
  weight: number;
  jawOpen: number;
  lipSpread: number;
  upperLipLift: number;
  lowerLipTuck: number;
  tongueLift: number;
  tongueProtrude: number;
  lipPress: number;
  durMul: number;
}

// Ordered longest-first for greedy French grapheme-to-phoneme parsing
const FRENCH_RULES: FrenchRule[] = [
  // Trigraphs
  { pattern: 'eau', phoneme: 'O', viseme: 'O', weight: 0.94, jawOpen: 0.58, lipSpread: -0.62, upperLipLift: 0.34, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0, durMul: 1.4 },
  { pattern: 'oeu', phoneme: 'EU', viseme: 'O', weight: 0.88, jawOpen: 0.42, lipSpread: -0.58, upperLipLift: 0.28, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0, durMul: 1.35 },
  { pattern: 'ein', phoneme: 'IN', viseme: 'E', weight: 0.92, jawOpen: 0.54, lipSpread: 0.46, upperLipLift: 0.5, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0, durMul: 1.35 },
  { pattern: 'ain', phoneme: 'IN', viseme: 'E', weight: 0.92, jawOpen: 0.54, lipSpread: 0.46, upperLipLift: 0.5, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0, durMul: 1.35 },
  { pattern: 'aim', phoneme: 'IN', viseme: 'E', weight: 0.9, jawOpen: 0.52, lipSpread: 0.44, upperLipLift: 0.48, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0.15, durMul: 1.35 },
  { pattern: 'oin', phoneme: 'OIN', viseme: 'O', weight: 0.94, jawOpen: 0.5, lipSpread: -0.35, upperLipLift: 0.38, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0, durMul: 1.45 },
  { pattern: 'ill', phoneme: 'Y', viseme: 'I', weight: 0.84, jawOpen: 0.22, lipSpread: 0.65, upperLipLift: 0.46, lowerLipTuck: 0, tongueLift: 0.45, tongueProtrude: 0, lipPress: 0, durMul: 1.0 },
  // Digraphs
  { pattern: 'ou', phoneme: 'OU', viseme: 'U', weight: 0.95, jawOpen: 0.28, lipSpread: -0.82, upperLipLift: 0.18, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0, durMul: 1.3 },
  { pattern: 'au', phoneme: 'O', viseme: 'O', weight: 0.92, jawOpen: 0.56, lipSpread: -0.62, upperLipLift: 0.34, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0, durMul: 1.3 },
  { pattern: 'eu', phoneme: 'EU', viseme: 'O', weight: 0.86, jawOpen: 0.38, lipSpread: -0.56, upperLipLift: 0.26, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0, durMul: 1.25 },
  { pattern: 'oi', phoneme: 'OI', viseme: 'A', weight: 0.95, jawOpen: 0.68, lipSpread: -0.18, upperLipLift: 0.5, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0, durMul: 1.4 },
  { pattern: 'ai', phoneme: 'È', viseme: 'E', weight: 0.92, jawOpen: 0.48, lipSpread: 0.48, upperLipLift: 0.48, lowerLipTuck: 0, tongueLift: 0.08, tongueProtrude: 0, lipPress: 0, durMul: 1.3 },
  { pattern: 'ei', phoneme: 'È', viseme: 'E', weight: 0.9, jawOpen: 0.46, lipSpread: 0.48, upperLipLift: 0.46, lowerLipTuck: 0, tongueLift: 0.08, tongueProtrude: 0, lipPress: 0, durMul: 1.25 },
  { pattern: 'an', phoneme: 'AN', viseme: 'A', weight: 0.94, jawOpen: 0.72, lipSpread: -0.08, upperLipLift: 0.54, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0, durMul: 1.35 },
  { pattern: 'am', phoneme: 'AN', viseme: 'A', weight: 0.94, jawOpen: 0.7, lipSpread: -0.08, upperLipLift: 0.52, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0.12, durMul: 1.35 },
  { pattern: 'en', phoneme: 'AN', viseme: 'A', weight: 0.92, jawOpen: 0.68, lipSpread: -0.06, upperLipLift: 0.52, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0, durMul: 1.3 },
  { pattern: 'em', phoneme: 'AN', viseme: 'A', weight: 0.92, jawOpen: 0.66, lipSpread: -0.06, upperLipLift: 0.5, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0.12, durMul: 1.3 },
  { pattern: 'on', phoneme: 'ON', viseme: 'O', weight: 0.96, jawOpen: 0.62, lipSpread: -0.68, upperLipLift: 0.36, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0, durMul: 1.35 },
  { pattern: 'om', phoneme: 'ON', viseme: 'O', weight: 0.96, jawOpen: 0.6, lipSpread: -0.66, upperLipLift: 0.36, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0.1, durMul: 1.35 },
  { pattern: 'in', phoneme: 'IN', viseme: 'E', weight: 0.92, jawOpen: 0.54, lipSpread: 0.44, upperLipLift: 0.5, lowerLipTuck: 0, tongueLift: 0.05, tongueProtrude: 0, lipPress: 0, durMul: 1.3 },
  { pattern: 'im', phoneme: 'IN', viseme: 'E', weight: 0.9, jawOpen: 0.52, lipSpread: 0.42, upperLipLift: 0.48, lowerLipTuck: 0, tongueLift: 0.05, tongueProtrude: 0, lipPress: 0.12, durMul: 1.3 },
  { pattern: 'un', phoneme: 'UN', viseme: 'E', weight: 0.88, jawOpen: 0.46, lipSpread: -0.25, upperLipLift: 0.36, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0, durMul: 1.25 },
  { pattern: 'ch', phoneme: 'CH', viseme: 'U', weight: 0.9, jawOpen: 0.24, lipSpread: -0.7, upperLipLift: 0.44, lowerLipTuck: 0, tongueLift: 0.56, tongueProtrude: 0.22, lipPress: 0, durMul: 1.05 },
  { pattern: 'ph', phoneme: 'F', viseme: 'F', weight: 0.94, jawOpen: 0.14, lipSpread: 0.15, upperLipLift: 0.46, lowerLipTuck: 0.92, tongueLift: 0, tongueProtrude: 0, lipPress: 0, durMul: 0.95 },
  { pattern: 'qu', phoneme: 'K', viseme: 'A', weight: 0.72, jawOpen: 0.36, lipSpread: 0.0, upperLipLift: 0.24, lowerLipTuck: 0, tongueLift: 0.12, tongueProtrude: 0, lipPress: 0, durMul: 0.8 },
  { pattern: 'gn', phoneme: 'GN', viseme: 'I', weight: 0.8, jawOpen: 0.24, lipSpread: 0.35, upperLipLift: 0.36, lowerLipTuck: 0, tongueLift: 0.82, tongueProtrude: 0.08, lipPress: 0, durMul: 0.95 },
  { pattern: 'ss', phoneme: 'S', viseme: 'E', weight: 0.78, jawOpen: 0.16, lipSpread: 0.54, upperLipLift: 0.48, lowerLipTuck: 0, tongueLift: 0.78, tongueProtrude: 0.16, lipPress: 0, durMul: 0.9 },
  // Single accented/unaccented vowels
  { pattern: 'a', phoneme: 'A', viseme: 'A', weight: 0.96, jawOpen: 0.84, lipSpread: 0.08, upperLipLift: 0.62, lowerLipTuck: 0, tongueLift: 0.04, tongueProtrude: 0, lipPress: 0, durMul: 1.25 },
  { pattern: 'é', phoneme: 'É', viseme: 'E', weight: 0.94, jawOpen: 0.42, lipSpread: 0.52, upperLipLift: 0.5, lowerLipTuck: 0, tongueLift: 0.18, tongueProtrude: 0, lipPress: 0, durMul: 1.2 },
  { pattern: 'è', phoneme: 'È', viseme: 'E', weight: 0.94, jawOpen: 0.56, lipSpread: 0.44, upperLipLift: 0.54, lowerLipTuck: 0, tongueLift: 0.1, tongueProtrude: 0, lipPress: 0, durMul: 1.22 },
  { pattern: 'ê', phoneme: 'È', viseme: 'E', weight: 0.94, jawOpen: 0.56, lipSpread: 0.44, upperLipLift: 0.54, lowerLipTuck: 0, tongueLift: 0.1, tongueProtrude: 0, lipPress: 0, durMul: 1.25 },
  { pattern: 'e', phoneme: 'E', viseme: 'E', weight: 0.84, jawOpen: 0.36, lipSpread: 0.28, upperLipLift: 0.38, lowerLipTuck: 0, tongueLift: 0.1, tongueProtrude: 0, lipPress: 0, durMul: 1.0 },
  { pattern: 'i', phoneme: 'I', viseme: 'I', weight: 0.95, jawOpen: 0.24, lipSpread: 0.78, upperLipLift: 0.6, lowerLipTuck: 0, tongueLift: 0.32, tongueProtrude: 0, lipPress: 0, durMul: 1.15 },
  { pattern: 'y', phoneme: 'I', viseme: 'I', weight: 0.92, jawOpen: 0.24, lipSpread: 0.74, upperLipLift: 0.56, lowerLipTuck: 0, tongueLift: 0.32, tongueProtrude: 0, lipPress: 0, durMul: 1.1 },
  { pattern: 'o', phoneme: 'O', viseme: 'O', weight: 0.95, jawOpen: 0.64, lipSpread: -0.66, upperLipLift: 0.4, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0, durMul: 1.22 },
  { pattern: 'u', phoneme: 'U', viseme: 'U', weight: 0.94, jawOpen: 0.28, lipSpread: -0.84, upperLipLift: 0.22, lowerLipTuck: 0, tongueLift: 0.12, tongueProtrude: 0, lipPress: 0, durMul: 1.15 },
  { pattern: 'w', phoneme: 'OU', viseme: 'U', weight: 0.88, jawOpen: 0.26, lipSpread: -0.78, upperLipLift: 0.18, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0, durMul: 0.9 },
  // Labiodentals
  { pattern: 'f', phoneme: 'F', viseme: 'F', weight: 0.96, jawOpen: 0.14, lipSpread: 0.18, upperLipLift: 0.52, lowerLipTuck: 0.94, tongueLift: 0, tongueProtrude: 0, lipPress: 0, durMul: 0.95 },
  { pattern: 'v', phoneme: 'V', viseme: 'V', weight: 0.94, jawOpen: 0.18, lipSpread: 0.18, upperLipLift: 0.5, lowerLipTuck: 0.86, tongueLift: 0, tongueProtrude: 0, lipPress: 0, durMul: 0.92 },
  // Bilabials
  { pattern: 'm', phoneme: 'M', viseme: 'M', weight: 0.98, jawOpen: 0.0, lipSpread: -0.05, upperLipLift: 0, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 1.0, durMul: 0.92 },
  { pattern: 'p', phoneme: 'P', viseme: 'P', weight: 0.98, jawOpen: 0.0, lipSpread: -0.08, upperLipLift: 0, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 1.0, durMul: 0.82 },
  { pattern: 'b', phoneme: 'B', viseme: 'B', weight: 0.96, jawOpen: 0.04, lipSpread: -0.04, upperLipLift: 0, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0.94, durMul: 0.85 },
  // Postalveolar & sibilant/tongue consonants
  { pattern: 'j', phoneme: 'J', viseme: 'U', weight: 0.88, jawOpen: 0.24, lipSpread: -0.62, upperLipLift: 0.42, lowerLipTuck: 0, tongueLift: 0.54, tongueProtrude: 0.2, lipPress: 0, durMul: 0.95 },
  { pattern: 's', phoneme: 'S', viseme: 'E', weight: 0.78, jawOpen: 0.16, lipSpread: 0.54, upperLipLift: 0.48, lowerLipTuck: 0, tongueLift: 0.78, tongueProtrude: 0.16, lipPress: 0, durMul: 0.82 },
  { pattern: 'z', phoneme: 'Z', viseme: 'E', weight: 0.78, jawOpen: 0.18, lipSpread: 0.52, upperLipLift: 0.48, lowerLipTuck: 0, tongueLift: 0.76, tongueProtrude: 0.14, lipPress: 0, durMul: 0.82 },
  { pattern: 'c', phoneme: 'S', viseme: 'E', weight: 0.74, jawOpen: 0.22, lipSpread: 0.34, upperLipLift: 0.36, lowerLipTuck: 0, tongueLift: 0.42, tongueProtrude: 0.05, lipPress: 0, durMul: 0.76 },
  { pattern: 'l', phoneme: 'L', viseme: 'E', weight: 0.72, jawOpen: 0.34, lipSpread: 0.18, upperLipLift: 0.42, lowerLipTuck: 0, tongueLift: 0.96, tongueProtrude: 0.16, lipPress: 0, durMul: 0.82 },
  { pattern: 't', phoneme: 'T', viseme: 'E', weight: 0.7, jawOpen: 0.22, lipSpread: 0.26, upperLipLift: 0.38, lowerLipTuck: 0, tongueLift: 0.92, tongueProtrude: 0.1, lipPress: 0, durMul: 0.72 },
  { pattern: 'd', phoneme: 'D', viseme: 'E', weight: 0.72, jawOpen: 0.24, lipSpread: 0.24, upperLipLift: 0.38, lowerLipTuck: 0, tongueLift: 0.88, tongueProtrude: 0.08, lipPress: 0, durMul: 0.74 },
  { pattern: 'n', phoneme: 'N', viseme: 'E', weight: 0.7, jawOpen: 0.24, lipSpread: 0.18, upperLipLift: 0.34, lowerLipTuck: 0, tongueLift: 0.86, tongueProtrude: 0.06, lipPress: 0, durMul: 0.8 },
  { pattern: 'r', phoneme: 'R', viseme: 'O', weight: 0.68, jawOpen: 0.32, lipSpread: -0.18, upperLipLift: 0.26, lowerLipTuck: 0, tongueLift: 0.46, tongueProtrude: 0, lipPress: 0, durMul: 0.78 },
  { pattern: 'k', phoneme: 'K', viseme: 'A', weight: 0.68, jawOpen: 0.38, lipSpread: 0.08, upperLipLift: 0.28, lowerLipTuck: 0, tongueLift: 0.26, tongueProtrude: 0, lipPress: 0, durMul: 0.74 },
  { pattern: 'g', phoneme: 'G', viseme: 'A', weight: 0.68, jawOpen: 0.36, lipSpread: 0.08, upperLipLift: 0.28, lowerLipTuck: 0, tongueLift: 0.24, tongueProtrude: 0, lipPress: 0, durMul: 0.76 },
  { pattern: 'q', phoneme: 'K', viseme: 'A', weight: 0.66, jawOpen: 0.34, lipSpread: 0.04, upperLipLift: 0.24, lowerLipTuck: 0, tongueLift: 0.22, tongueProtrude: 0, lipPress: 0, durMul: 0.72 },
  { pattern: 'x', phoneme: 'S', viseme: 'E', weight: 0.72, jawOpen: 0.24, lipSpread: 0.42, upperLipLift: 0.38, lowerLipTuck: 0, tongueLift: 0.56, tongueProtrude: 0.1, lipPress: 0, durMul: 0.82 },
];

const SILENT_FINAL_RE = /[estdpxz]$/;

/** Converts a French/English sentence into a timed sequence of phonetically rich keyframes */
export function textToLipSync(text: string, charsPerSecond = 11.5): LipSyncSequence {
  // Preserve French é/è/ê/à/ù cues while normalizing other diacritics
  const lower = text
    .toLowerCase()
    .replace(/[àâä]/g, 'a')
    .replace(/[îï]/g, 'i')
    .replace(/[ôö]/g, 'o')
    .replace(/[ùûü]/g, 'u')
    .replace(/[ç]/g, 's')
    .replace(/[œ]/g, 'oe')
    .replace(/[ë]/g, 'è');

  const keyframes: LipSyncKeyframe[] = [];
  let time = 0.06;
  const step = 1 / Math.max(4, charsPerSecond);

  const tokens = lower.match(/[a-zéèê]+|[.,;:!?]+|\s+/g) ?? [];

  for (const tok of tokens) {
    if (/^\s+$/.test(tok)) {
      time += step * 0.6;
      continue;
    }
    if (/^[.,;:!?]+$/.test(tok)) {
      time += step * (tok.includes('!') || tok.includes('?') ? 1.8 : 1.45);
      continue;
    }

    // Handle silent final French consonants/schwa on words >= 3 chars (unless "est")
    let word = tok;
    if (word.length >= 3 && word !== 'est' && SILENT_FINAL_RE.test(word) && !/[aeiouéèê]e$/.test(word)) {
      // Keep final 't' if preceded by 'r'/'c' sometimes; skip common silent endings
      if (!/(ct|st)$/.test(word)) {
        word = word.slice(0, -1);
      }
    }

    let i = 0;
    while (i < word.length) {
      let matched: FrenchRule | null = null;
      for (const rule of FRENCH_RULES) {
        if (word.startsWith(rule.pattern, i)) {
          // Soft 'g' before e/i/y -> J sound
          if (rule.pattern === 'g' && /[eiéèêy]/.test(word[i + 1] ?? '')) {
            matched = FRENCH_RULES.find((r) => r.pattern === 'j') ?? rule;
          } else if (rule.pattern === 'c' && !/[eiéèêy]/.test(word[i + 1] ?? '')) {
            // Hard 'c' before a/o/u -> K sound
            matched = FRENCH_RULES.find((r) => r.pattern === 'k') ?? rule;
          } else if (
            (rule.pattern === 'an' || rule.pattern === 'am' || rule.pattern === 'en' || rule.pattern === 'em' ||
             rule.pattern === 'on' || rule.pattern === 'om' || rule.pattern === 'in' || rule.pattern === 'im') &&
            /[aeiouyéèê]/.test(word[i + 2] ?? '')
          ) {
            // Vowel follows nasal digraph (e.g. "animal", "bonheur") -> pronounce as oral vowel + consonant!
            continue;
          } else {
            matched = rule;
          }
          break;
        }
      }

      if (matched) {
        const dur = step * matched.durMul;
        keyframes.push({
          time: time + dur * 0.45,
          duration: dur,
          viseme: matched.viseme,
          phoneme: matched.phoneme,
          weight: matched.weight,
          jawOpen: matched.jawOpen,
          lipSpread: matched.lipSpread,
          upperLipLift: matched.upperLipLift,
          lowerLipTuck: matched.lowerLipTuck,
          tongueLift: matched.tongueLift,
          tongueProtrude: matched.tongueProtrude,
          lipPress: matched.lipPress,
        });
        time += dur;
        i += matched.pattern.length;
      } else {
        time += step * 0.35;
        i += 1;
      }
    }
  }

  return {
    text,
    duration: Math.max(0.6, time + 0.28),
    keyframes,
  };
}

/**
 * Evaluates full coarticulated speech state at time `t` inside a LipSyncSequence.
 * Asymmetric attack/release windows allow rounded vowels (O/OU/U) and jaw opens to
 * anticipate slightly before peak while bilabials (M/P/B) cleanly seal the lips.
 */
export function sampleArticulationAt(
  sequence: LipSyncSequence,
  t: number
): LipSyncArticulation {
  const visemes = {} as Record<VisemeKey, number>;
  for (const v of ALL_VISEMES) visemes[v] = 0;

  let jawOpen = 0;
  let lipSpread = 0;
  let upperLipLift = 0;
  let lowerLipTuck = 0;
  let tongueLift = 0;
  let tongueProtrude = 0;
  let lipPress = 0;
  let totalW = 0;
  let bestW = 0;
  let phoneme = '—';

  if (sequence.keyframes.length === 0) {
    return { visemes, phoneme, jawOpen, lipSpread, upperLipLift, lowerLipTuck, tongueLift, tongueProtrude, lipPress };
  }

  for (const kf of sequence.keyframes) {
    const dur = kf.duration ?? 0.1;
    // Coarticulation: lips anticipate slightly earlier than peak & blend smoothly out
    const leadIn = dur * 1.15;
    const tailOut = dur * 1.05;
    const dt = t - kf.time;
    if (dt < -leadIn || dt > tailOut) continue;

    const u = dt < 0 ? 1 + dt / leadIn : 1 - dt / tailOut;
    const smooth = u * u * (3 - 2 * u);
    const w = smooth * kf.weight;
    if (w <= 0.005) continue;

    if (w > visemes[kf.viseme]) visemes[kf.viseme] = w;
    if (w > bestW) {
      bestW = w;
      phoneme = kf.phoneme ?? kf.viseme;
    }

    jawOpen += (kf.jawOpen ?? (kf.viseme === 'A' ? 0.85 : kf.viseme === 'O' ? 0.65 : kf.viseme === 'E' ? 0.42 : 0.16)) * w;
    lipSpread += (kf.lipSpread ?? 0) * w;
    upperLipLift += (kf.upperLipLift ?? 0.25) * w;
    lowerLipTuck += (kf.lowerLipTuck ?? (kf.viseme === 'F' || kf.viseme === 'V' ? 0.9 : 0)) * w;
    tongueLift += (kf.tongueLift ?? 0) * w;
    tongueProtrude += (kf.tongueProtrude ?? 0) * w;
    lipPress += (kf.lipPress ?? (kf.viseme === 'M' || kf.viseme === 'P' || kf.viseme === 'B' ? 0.95 : 0)) * w;
    totalW += w;
  }

  if (totalW > 1e-4) {
    const norm = Math.max(1.0, totalW);
    jawOpen /= norm;
    lipSpread /= norm;
    upperLipLift /= norm;
    lowerLipTuck /= norm;
    tongueLift /= norm;
    tongueProtrude /= norm;
    lipPress /= norm;
  }

  // Bilabial override: when M/P/B peaks strongly, cleanly seal lips & close jaw briefly
  if (lipPress > 0.55) {
    const seal = THREE.MathUtils.clamp((lipPress - 0.55) / 0.35, 0, 1);
    jawOpen *= 1 - seal * 0.92;
  }

  return {
    visemes,
    phoneme,
    jawOpen: THREE.MathUtils.clamp(jawOpen, 0, 1),
    lipSpread: THREE.MathUtils.clamp(lipSpread, -1, 1),
    upperLipLift: THREE.MathUtils.clamp(upperLipLift, 0, 1),
    lowerLipTuck: THREE.MathUtils.clamp(lowerLipTuck, 0, 1),
    tongueLift: THREE.MathUtils.clamp(tongueLift, 0, 1),
    tongueProtrude: THREE.MathUtils.clamp(tongueProtrude, 0, 1),
    lipPress: THREE.MathUtils.clamp(lipPress, 0, 1),
  };
}

/** Backwards-compatible viseme-only sampler */
export function sampleLipSyncAt(
  sequence: LipSyncSequence,
  t: number
): Record<VisemeKey, number> {
  return sampleArticulationAt(sequence, t).visemes;
}

export interface MicAnalysisResult {
  influences: Partial<Record<FacialTargetName, number>>;
  articulation: Partial<Omit<LipSyncArticulation, 'visemes'>>;
  energy: number;
}

/**
 * Upgraded live audio analyzer using multi-band formant energy ratios (F1/F2/fricative)
 * plus optional Web Speech API transcript cue smoothing and silence hysteresis.
 */
export function analyzeAudioEnergyDetailed(
  frequencyData: Uint8Array,
  prev?: MicAnalysisResult | null,
  speechCuePhoneme?: string | null
): MicAnalysisResult {
  const n = frequencyData.length;
  let f0 = 0; // low fundamental / voicing
  let f1 = 0; // open vowel band (A/O)
  let f2 = 0; // front/spread vowel band (E/I)
  let fric = 0; // high fricative/sibilant energy (S/CH/F/V)

  const b1 = Math.floor(n * 0.12);
  const b2 = Math.floor(n * 0.34);
  const b3 = Math.floor(n * 0.62);
  for (let i = 0; i < n; i++) {
    const v = frequencyData[i] / 255;
    if (i < b1) f0 += v;
    else if (i < b2) f1 += v;
    else if (i < b3) f2 += v;
    else fric += v;
  }
  f0 /= Math.max(1, b1);
  f1 /= Math.max(1, b2 - b1);
  f2 /= Math.max(1, b3 - b2);
  fric /= Math.max(1, n - b3);

  const rawEnergy = f0 * 0.25 + f1 * 0.42 + f2 * 0.25 + fric * 0.08;
  const gateOpen = (prev?.energy ?? 0) > 0.045 ? 0.028 : 0.042;
  const energy = THREE.MathUtils.lerp(prev?.energy ?? 0, rawEnergy, rawEnergy > (prev?.energy ?? 0) ? 0.48 : 0.24);

  if (energy < gateOpen) {
    return {
      energy,
      influences: { jawOpen: 0, mouthOpen: 0, viseme_A: 0, viseme_E: 0, viseme_I: 0, viseme_O: 0, viseme_U: 0, viseme_F: 0, viseme_M: 0.14 },
      articulation: { phoneme: '—', jawOpen: 0, lipSpread: 0, upperLipLift: 0, lowerLipTuck: 0, tongueLift: 0, tongueProtrude: 0, lipPress: 0.14 },
    };
  }

  const norm = Math.max(0.08, f1 + f2 + fric);
  let targetJaw = THREE.MathUtils.clamp(energy * 1.45, 0.1, 0.92);
  let targetSpread = THREE.MathUtils.clamp((f2 - f0 * 0.9) * 2.2, -0.75, 0.75);
  let targetA = THREE.MathUtils.clamp((f1 / norm) * energy * 2.2, 0, 0.92);
  let targetO = THREE.MathUtils.clamp((f0 / Math.max(0.08, f0 + f2)) * energy * 1.65, 0, 0.85);
  let targetE = THREE.MathUtils.clamp((f2 / norm) * energy * 1.9, 0, 0.82);
  let targetF = THREE.MathUtils.clamp((fric / norm) * energy * 2.8, 0, 0.82);
  let tongueLift = THREE.MathUtils.clamp((fric / norm) * 1.15, 0, 0.8);
  let phoneme = targetF > 0.35 ? 'S/F' : targetO > targetA && targetO > targetE ? 'O' : targetE > targetA ? 'É/I' : 'A';

  // If browser Web Speech API provides a live recent French cue, bias mouth posture smoothly toward it
  if (speechCuePhoneme) {
    const cue = FRENCH_RULES.find((r) => r.phoneme === speechCuePhoneme);
    if (cue) {
      targetJaw = THREE.MathUtils.lerp(targetJaw, cue.jawOpen * Math.min(1.0, energy * 2.2), 0.48);
      targetSpread = THREE.MathUtils.lerp(targetSpread, cue.lipSpread, 0.45);
      tongueLift = THREE.MathUtils.lerp(tongueLift, cue.tongueLift, 0.55);
      phoneme = cue.phoneme;
    }
  }

  const prevArt = prev?.articulation;
  const sm = (a: number | undefined, b: number, k = 0.42) => THREE.MathUtils.lerp(a ?? 0, b, k);

  return {
    energy,
    influences: {
      jawOpen: sm(prev?.influences.jawOpen, targetJaw, 0.45),
      mouthOpen: sm(prev?.influences.mouthOpen, targetJaw * 0.55, 0.45),
      viseme_A: sm(prev?.influences.viseme_A, targetA, 0.42),
      viseme_O: sm(prev?.influences.viseme_O, targetO, 0.42),
      viseme_E: sm(prev?.influences.viseme_E, targetE, 0.42),
      viseme_F: sm(prev?.influences.viseme_F, targetF, 0.45),
      viseme_M: 0,
    },
    articulation: {
      phoneme,
      jawOpen: sm(prevArt?.jawOpen, targetJaw, 0.46),
      lipSpread: sm(prevArt?.lipSpread, targetSpread, 0.38),
      upperLipLift: sm(prevArt?.upperLipLift, THREE.MathUtils.clamp(targetJaw * 0.8 + 0.16, 0, 0.9), 0.42),
      lowerLipTuck: sm(prevArt?.lowerLipTuck, targetF * 0.72, 0.42),
      tongueLift: sm(prevArt?.tongueLift, tongueLift, 0.42),
      tongueProtrude: sm(prevArt?.tongueProtrude, targetF * 0.18, 0.35),
      lipPress: 0,
    },
  };
}

/** Extracts the last salient French phoneme cue from a partial SpeechRecognition transcript */
export function extractLastPhonemeCue(transcript: string): string | null {
  const seq = textToLipSync(transcript.slice(-14));
  if (seq.keyframes.length === 0) return null;
  return seq.keyframes[seq.keyframes.length - 1].phoneme ?? null;
}

/** Backwards-compatible helper mapping microphone / audio spectral energy to approximate visemes */
export function analyzeAudioEnergyToVisemes(
  frequencyData: Uint8Array
): Partial<Record<FacialTargetName, number>> {
  return analyzeAudioEnergyDetailed(frequencyData).influences;
}
