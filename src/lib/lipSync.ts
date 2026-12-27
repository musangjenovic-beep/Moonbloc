import type { ExpressionType, MouthViseme } from '../types/studio';
import { expressionPrefersLoudMouth, expressionPrefersSmileMouth } from './projectHelpers';

// Procedural French syllable / character-to-viseme mapper blended with live audio energy

function charToViseme(ch: string, next: string, expr: ExpressionType): MouthViseme {
  const c = ch.toLowerCase();
  const n = next.toLowerCase();

  if (c === ' ' || c === ',' || c === ';' || c === ':' || c === '.' || c === '!' || c === '?') {
    return 'rest';
  }
  if (c === 'm' || c === 'b' || c === 'p') return 'closed_m';
  if (c === 'f' || c === 'v' || c === 's' || c === 'z' || (c === 'c' && (n === 'h' || n === 'e' || n === 'i'))) {
    return 'teeth_f';
  }
  if (c === 'o' || c === 'ô' || c === 'u' || c === 'û' || c === 'ù' || c === 'w' || (c === 'a' && n === 'u') || (c === 'e' && n === 'a')) {
    return 'round_o';
  }
  if (c === 'a' || c === 'à' || c === 'â' || c === 'á') {
    return expressionPrefersLoudMouth(expr) ? 'shout' : 'wide_a';
  }
  if (c === 'e' || c === 'é' || c === 'è' || c === 'ê' || c === 'i' || c === 'î' || c === 'y') {
    return expressionPrefersSmileMouth(expr) ? 'smile_talk' : 'mid';
  }
  return 'slight';
}

const ENERGY_CADENCE: MouthViseme[] = [
  'slight',
  'mid',
  'wide_a',
  'closed_m',
  'round_o',
  'mid',
  'teeth_f',
  'slight',
];

export interface LipSyncInput {
  isSpeaking: boolean;
  text?: string;
  subStart?: number;
  subEnd?: number;
  sceneTime: number;
  audioEnergy: number;
  expression: ExpressionType;
  loudAction?: boolean;
  phaseOffset?: number;
}

export function computeMouthViseme({
  isSpeaking,
  text,
  subStart = 0,
  subEnd = 0,
  sceneTime,
  audioEnergy,
  expression,
  loudAction = false,
  phaseOffset = 0,
}: LipSyncInput): MouthViseme {
  if (!isSpeaking) return 'rest';

  const cleanText = text?.trim() ?? '';

  // Case 1: Driven by dialogue text + optional live voice energy
  if (cleanText.length > 0 && subEnd > subStart) {
    const span = Math.max(0.15, subEnd - subStart);
    const localProgress = Math.max(0, Math.min(0.999, (sceneTime - subStart) / span));

    // Natural micro-closing between syllables (~8.5 Hz rhythmic cadence)
    const syllableWave = Math.sin((sceneTime + phaseOffset * 0.13) * Math.PI * 8.5);
    if (audioEnergy < 0.04 && syllableWave < -0.72) {
      return 'rest';
    }

    const charIdx = Math.min(cleanText.length - 1, Math.floor(localProgress * cleanText.length));
    const ch = cleanText[charIdx];
    const next = cleanText[charIdx + 1] ?? ' ';
    let viseme = charToViseme(ch, next, expression);

    // Pause cleanly on punctuation
    if (ch === '.' || ch === ',' || ch === ';' || ch === '?' || ch === '!') {
      return 'rest';
    }

    // Amplify mouth openness on loud audio spikes or shout animations
    if ((loudAction || audioEnergy > 0.55) && (viseme === 'mid' || viseme === 'wide_a' || viseme === 'slight')) {
      viseme = expressionPrefersSmileMouth(expression) ? 'smile_talk' : 'shout';
    }
    return viseme;
  }

  // Case 2: Driven by voiceover clip energy or talkOverlay animation without text
  const clockRate = loudAction ? 9.5 : 7.2;
  const wave = Math.sin((sceneTime + phaseOffset * 0.3) * Math.PI * clockRate);
  if (audioEnergy > 0.03) {
    if (audioEnergy < 0.09) return 'rest';
    if (audioEnergy > 0.58 || loudAction) {
      return expressionPrefersSmileMouth(expression) ? 'smile_talk' : 'shout';
    }
    if (audioEnergy > 0.36) {
      return wave > 0.25 ? 'wide_a' : wave < -0.35 ? 'round_o' : 'mid';
    }
    return wave > 0.1 ? 'mid' : 'slight';
  }

  // Pure procedural talking cadence (for talkOverlay or silent dialogue preview)
  if (wave < -0.58) return 'rest';
  const step = Math.floor((sceneTime + phaseOffset * 0.4) * (loudAction ? 10 : 7.8)) % ENERGY_CADENCE.length;
  const picked = ENERGY_CADENCE[(step + ENERGY_CADENCE.length) % ENERGY_CADENCE.length];
  if (loudAction && (picked === 'wide_a' || picked === 'mid')) return 'shout';
  if (expressionPrefersSmileMouth(expression) && picked === 'mid') return 'smile_talk';
  return picked;
}
