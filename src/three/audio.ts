import { getMediaBlob } from '../db/indexedDb';
import type { AudioClip, SfxId } from '../types/studio';

// Multi-clip Web Audio timeline engine + procedural groove fallback + AnalyserNode for lip-sync

interface ActiveVoiceNode {
  clipId: string;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

export class StudioAudio {
  private ownerId: string;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserData: Uint8Array<ArrayBuffer> | null = null;
  private destNode: MediaStreamAudioDestinationNode | null = null;
  private grooveTimer: number | null = null;
  private beatStep = 0;
  private volume = 0.55;
  private enabled = true;
  private isPlaying = false;

  // Multi-clip media cache decoded from IndexedDB blobs
  private bufferCache = new Map<string, AudioBuffer>();
  private loadingMedia = new Set<string>();
  private activeNodes = new Map<string, ActiveVoiceNode>();
  private triggeredSfxIds = new Set<string>();
  private lastSyncTime = -1;
  private synthEnergy = 0;

  constructor(ownerId: string) {
    this.ownerId = ownerId;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? this.volume : 0;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.65;
      this.analyserData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

      this.destNode = this.ctx.createMediaStreamDestination();
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.masterGain.connect(this.destNode);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public getStreamTrack(): MediaStreamTrack | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.destNode) return null;
    return this.destNode.stream.getAudioTracks()[0] ?? null;
  }

  public async decodeAndCacheBlob(mediaId: string, blob: Blob): Promise<number> {
    const ctx = this.ensureContext();
    if (!ctx) return 0;
    const arr = await blob.arrayBuffer();
    const buf = await ctx.decodeAudioData(arr.slice(0));
    this.bufferCache.set(mediaId, buf);
    return buf.duration;
  }

  private async ensureMediaLoaded(mediaId: string) {
    if (this.bufferCache.has(mediaId) || this.loadingMedia.has(mediaId)) return;
    this.loadingMedia.add(mediaId);
    try {
      const rec = await getMediaBlob(mediaId, this.ownerId);
      if (!rec) {
        throw new Error(`Média audio « ${mediaId} » introuvable pour cet utilisateur.`);
      }
      await this.decodeAndCacheBlob(mediaId, rec.blob);
    } catch (error) {
      console.error(`Chargement du média audio « ${mediaId} » impossible :`, error);
    } finally {
      this.loadingMedia.delete(mediaId);
    }
  }

  public setSettings(enabled: boolean, volume: number) {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? this.volume : 0, this.ctx.currentTime, 0.04);
    }
  }

  public setPlaying(playing: boolean) {
    if (this.isPlaying === playing && !playing) return;
    this.isPlaying = playing;
    if (playing && this.enabled) {
      this.ensureContext();
      this.startGroove();
    } else {
      this.stopGroove();
      this.stopAllClips();
      this.synthEnergy = 0;
    }
  }

  public resetSfxTriggers() {
    this.triggeredSfxIds.clear();
    this.lastSyncTime = -1;
  }

  /** Synchronize scene-local and global timeline AudioClips with fades and optional music ducking */
  public syncClips(
    clips: AudioClip[],
    currentTime: number,
    playing: boolean,
    options?: {
      globalClips?: AudioClip[];
      globalTime?: number;
      dialogueActive?: boolean;
      duckingEnabled?: boolean;
    }
  ) {
    if (!playing || !this.enabled) {
      if (this.activeNodes.size > 0) this.stopAllClips();
      this.triggeredSfxIds.clear();
      this.lastSyncTime = currentTime;
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const globalTime = options?.globalTime ?? currentTime;
    const globalClips = options?.globalClips ?? [];

    // Reset SFX triggers when looping or seeking backwards
    if (globalTime < this.lastSyncTime - 0.15) {
      this.triggeredSfxIds.clear();
    }
    this.lastSyncTime = globalTime;

    const scheduled: { clip: AudioClip; time: number }[] = [
      ...clips.map((clip) => ({ clip, time: currentTime })),
      ...globalClips.map((clip) => ({ clip, time: globalTime })),
    ];

    const voiceClipActive = scheduled.some(
      ({ clip, time }) => clip.kind === 'voiceover' && time >= clip.start && time < clip.end
    );
    const shouldDuckMusic =
      Boolean(options?.duckingEnabled) && (Boolean(options?.dialogueActive) || voiceClipActive);

    const activeClipIds = new Set<string>();
    let hasCustomMusicOrVoice = false;

    for (const { clip, time } of scheduled) {
      if (time >= clip.start && time < clip.end) {
        if (clip.kind === 'sfx' && clip.sfxId) {
          if (!this.triggeredSfxIds.has(clip.id)) {
            this.triggeredSfxIds.add(clip.id);
            this.playSfx(clip.sfxId, clip.volume);
          }
          continue;
        }
        if (!clip.mediaId) {
          continue;
        }
        hasCustomMusicOrVoice = true;
        activeClipIds.add(clip.id);

        // Compute smooth fade-in / fade-out envelope + music ducking
        const elapsedInClip = Math.max(0, time - clip.start);
        const remainInClip = Math.max(0, clip.end - time);
        const fadeIn = Math.max(0, clip.fadeIn ?? (clip.kind === 'music' ? 0.35 : 0.04));
        const fadeOut = Math.max(0, clip.fadeOut ?? (clip.kind === 'music' ? 0.45 : 0.05));
        const fadeInFactor = fadeIn > 0.01 ? Math.min(1, elapsedInClip / fadeIn) : 1;
        const fadeOutFactor = fadeOut > 0.01 ? Math.min(1, remainInClip / fadeOut) : 1;
        const duckFactor = clip.kind === 'music' && shouldDuckMusic ? 0.42 : 1;
        const targetGain = Math.max(0, Math.min(1, clip.volume * fadeInFactor * fadeOutFactor * duckFactor));

        const existing = this.activeNodes.get(clip.id);
        if (existing) {
          existing.gain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.06);
          continue;
        }
        const buf = this.bufferCache.get(clip.mediaId);
        if (!buf) {
          void this.ensureMediaLoaded(clip.mediaId);
          continue;
        }
        const offsetInClip = Math.max(0, time - clip.start + clip.offset);
        const safeOffset = offsetInClip % Math.max(0.05, buf.duration);
        const remaining = Math.max(0.05, clip.end - time);

        const source = ctx.createBufferSource();
        source.buffer = buf;
        source.loop = clip.kind === 'music';
        const g = ctx.createGain();
        g.gain.value = targetGain;
        source.connect(g);
        g.connect(this.masterGain);
        try {
          source.start(0, safeOffset, remaining + 0.08);
          this.activeNodes.set(clip.id, { clipId: clip.id, source, gain: g });
        } catch {
          // ignore scheduling failure
        }
      }
    }

    // Stop any clip no longer under playhead
    for (const [id, node] of this.activeNodes.entries()) {
      if (!activeClipIds.has(id)) {
        try {
          node.source.stop();
          node.source.disconnect();
        } catch {
          // already ended
        }
        this.activeNodes.delete(id);
      }
    }

    // Mute built-in groove only if there's an active custom music clip
    const builtInActive = scheduled.some(
      ({ clip, time }) => !clip.mediaId && clip.kind === 'music' && time >= clip.start && time < clip.end
    );
    if (builtInActive && !hasCustomMusicOrVoice) {
      if (!this.grooveTimer) this.startGroove();
    } else if (!builtInActive) {
      this.stopGroove();
    }
  }

  public stopAllClips() {
    for (const node of this.activeNodes.values()) {
      try {
        node.source.stop();
        node.source.disconnect();
      } catch {
        // already stopped
      }
    }
    this.activeNodes.clear();
  }

  public getEnergy(): number {
    if (!this.isPlaying || !this.enabled) {
      this.synthEnergy *= 0.85;
      return 0;
    }
    if (this.analyser && this.analyserData) {
      this.analyser.getByteFrequencyData(this.analyserData);
      let sum = 0;
      const bins = Math.min(24, this.analyserData.length);
      for (let i = 0; i < bins; i++) sum += this.analyserData[i];
      const real = Math.min(1, (sum / (bins * 255)) * 2.4);
      if (real > 0.02) return real;
    }
    this.synthEnergy *= 0.9;
    return this.synthEnergy;
  }

  private startGroove() {
    this.stopGroove();
    const stepMs = 150;
    const marimbaNotes = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 440.0, 349.23];
    const bassNotes = [130.81, 130.81, 146.83, 196.0, 174.61, 174.61, 196.0, 164.81];

    this.grooveTimer = window.setInterval(() => {
      if (!this.isPlaying || !this.enabled || !this.ctx || !this.masterGain) return;
      if (this.activeNodes.size > 0) return;
      const now = this.ctx.currentTime;
      const step = this.beatStep % 16;

      if (step === 0 || step === 4 || step === 8 || step === 11 || step === 12) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(145, now);
        osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
        g.gain.setValueAtTime(0.24, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.14);
        this.synthEnergy = 0.8;
      }
      if (step === 2 || step === 6 || step === 10 || step === 14) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(920, now);
        osc.frequency.exponentialRampToValueAtTime(340, now + 0.035);
        g.gain.setValueAtTime(0.07, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.05);
      }
      if (step % 2 === 0) {
        const freq = bassNotes[Math.floor(step / 2) % bassNotes.length];
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.09, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.26);
      }
      if (step === 0 || step === 3 || step === 6 || step === 8 || step === 11 || step === 14) {
        const freq = marimbaNotes[(this.beatStep >> 1) % marimbaNotes.length];
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.065, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.2);
      }
      this.beatStep++;
    }, stepMs);
  }

  private stopGroove() {
    if (this.grooveTimer !== null) {
      window.clearInterval(this.grooveTimer);
      this.grooveTimer = null;
    }
  }

  public playHorn() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    for (const offset of [0, 0.22]) {
      const start = now + offset;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g = ctx.createGain();
      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';
      osc1.frequency.setValueAtTime(415, start);
      osc2.frequency.setValueAtTime(523, start);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1400;
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.14, start + 0.02);
      g.gain.setValueAtTime(0.12, start + 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc1.start(start);
      osc2.start(start);
      osc1.stop(start + 0.2);
      osc2.stop(start + 0.2);
    }
  }

  public playPop() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.08);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playSplash() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(580, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.24);
    g.gain.setValueAtTime(0.13, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  public playCountdownBeep(isGo = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = isGo ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 520, now);
    if (isGo) osc.frequency.exponentialRampToValueAtTime(1180, now + 0.16);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.26 : 0.16));
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (isGo ? 0.28 : 0.18));
  }

  private playNoiseBurst(duration: number, filterFreq: number, filterType: BiquadFilterType, vol: number, startOffset = 0) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime + startOffset;
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + Math.min(0.04, duration * 0.2));
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public playSfx(sfxId: SfxId, volume = 0.85) {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const v = Math.max(0.05, Math.min(1, volume));

    switch (sfxId) {
      case 'klaxon':
        this.playHorn();
        break;
      case 'pop':
        this.playPop();
        break;
      case 'choc': {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.36);
        g.gain.setValueAtTime(0.32 * v, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.44);
        this.playNoiseBurst(0.22, 650, 'lowpass', 0.22 * v);
        break;
      }
      case 'rire': {
        const pitches = [480, 560, 520, 620, 540, 480];
        pitches.forEach((f, i) => {
          const st = now + i * 0.14;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(f, st);
          osc.frequency.exponentialRampToValueAtTime(f * 0.72, st + 0.11);
          g.gain.setValueAtTime(0.001, st);
          g.gain.linearRampToValueAtTime(0.14 * v, st + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, st + 0.12);
          osc.connect(g);
          g.connect(this.masterGain!);
          osc.start(st);
          osc.stop(st + 0.13);
        });
        break;
      }
      case 'applaudissements': {
        for (let i = 0; i < 14; i++) {
          this.playNoiseBurst(0.065, 1600 + Math.random() * 1400, 'bandpass', (0.1 + Math.random() * 0.08) * v, i * 0.095 + Math.random() * 0.03);
        }
        break;
      }
      case 'whoosh':
        this.playNoiseBurst(0.42, 950, 'bandpass', 0.22 * v);
        break;
      case 'tonnerre':
        this.playNoiseBurst(1.6, 210, 'lowpass', 0.34 * v);
        this.playNoiseBurst(0.9, 110, 'lowpass', 0.26 * v, 0.18);
        break;
      case 'victoire': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((f, i) => {
          const st = now + i * 0.12;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(f, st);
          g.gain.setValueAtTime(0.001, st);
          g.gain.linearRampToValueAtTime(0.18 * v, st + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, st + 0.42);
          osc.connect(g);
          g.connect(this.masterGain!);
          osc.start(st);
          osc.stop(st + 0.44);
        });
        break;
      }
      case 'sifflet': {
        const osc = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(2650, now);
        lfo.frequency.setValueAtTime(28, now);
        lfoGain.gain.setValueAtTime(95, now);
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.13 * v, now + 0.03);
        g.gain.setValueAtTime(0.12 * v, now + 0.45);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        lfo.start(now);
        osc.stop(now + 0.64);
        lfo.stop(now + 0.64);
        break;
      }
      case 'notif': {
        [987.77, 1318.51].forEach((f, i) => {
          const st = now + i * 0.09;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, st);
          g.gain.setValueAtTime(0.16 * v, st);
          g.gain.exponentialRampToValueAtTime(0.001, st + 0.32);
          osc.connect(g);
          g.connect(this.masterGain!);
          osc.start(st);
          osc.stop(st + 0.34);
        });
        break;
      }
    }
  }

  public dispose() {
    this.stopGroove();
    this.stopAllClips();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
