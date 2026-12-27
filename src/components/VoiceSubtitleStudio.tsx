import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Music,
  Square,
  Subtitles,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import type { CharacterConfig, VoiceRecordingState } from '../types/studio';

interface VoiceSubtitleStudioProps {
  characters: CharacterConfig[];
  selectedSpeakerId: string;
  currentTime: number;
  duration: number;
  voiceRecording: VoiceRecordingState;
  onVoiceStateChange: (next: VoiceRecordingState) => void;
  onPrepareVoiceover: () => void;
  onCountdownBeep: (isGo?: boolean) => void;
  onImportAudioClip: (file: File, kind: 'music' | 'voiceover', scope?: 'scene' | 'global', speakerId?: string) => void;
  onSaveRecordedVoiceover: (blob: Blob, duration: number, startAt: number, speakerId?: string) => void;
  onGenerateAutoSubtitles: (script: string, speakerId: string, startAt: number) => void;
  onPreviewTts: (text: string, speakerId?: string) => void;
}

export function VoiceSubtitleStudio({
  characters,
  selectedSpeakerId,
  currentTime,
  duration,
  voiceRecording,
  onVoiceStateChange,
  onPrepareVoiceover,
  onCountdownBeep,
  onImportAudioClip,
  onSaveRecordedVoiceover,
  onGenerateAutoSubtitles,
  onPreviewTts,
}: VoiceSubtitleStudioProps) {
  const [script, setScript] = useState(
    'Dans cette ville incroyable.\nQuand Shontel passe, tout le monde regarde !\nTout le monde s’arrête pour saluer.'
  );
  const [speakerId, setSpeakerId] = useState(selectedSpeakerId || characters[0]?.id || '');
  const [musicScope, setMusicScope] = useState<'global' | 'scene'>('global');
  const [dictating, setDictating] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);

  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recStartWallRef = useRef<number>(0);
  const recStartTimelineRef = useRef<number>(0);
  const recChunksRef = useRef<Blob[]>([]);
  const countdownTimerRef = useRef<number | null>(null);
  const progressTimerRef = useRef<number | null>(null);
  const musicInputRef = useRef<HTMLInputElement | null>(null);
  const voiceInputRef = useRef<HTMLInputElement | null>(null);

  const cleanupTimers = () => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (progressTimerRef.current !== null) {
      window.clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      cleanupTimers();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const cancelCountdown = () => {
    cleanupTimers();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    onVoiceStateChange({ phase: 'idle', countdown: 0, startTime: currentTime, elapsed: 0 });
  };

  const stopRecording = () => {
    cleanupTimers();
    if (mediaRecRef.current && mediaRecRef.current.state !== 'inactive') {
      mediaRecRef.current.stop();
    } else {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      onVoiceStateChange({ phase: 'idle', countdown: 0, startTime: currentTime, elapsed: 0 });
    }
  };

  const startRecordingNow = (stream: MediaStream, insertTime: number) => {
    const mr = new MediaRecorder(stream);
    recChunksRef.current = [];
    recStartWallRef.current = Date.now();
    recStartTimelineRef.current = insertTime;

    mr.ondataavailable = (ev) => {
      if (ev.data.size > 0) recChunksRef.current.push(ev.data);
    };
    mr.onstop = () => {
      cleanupTimers();
      stream.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      const blob = new Blob(recChunksRef.current, { type: mr.mimeType || 'audio/webm' });
      const dur = Math.max(0.5, (Date.now() - recStartWallRef.current) / 1000);
      onVoiceStateChange({ phase: 'idle', countdown: 0, startTime: insertTime, elapsed: 0 });
      onSaveRecordedVoiceover(blob, dur, insertTime, speakerId || undefined);
    };

    mediaRecRef.current = mr;
    mr.start(150);
    onCountdownBeep(true);
    onVoiceStateChange({ phase: 'recording', countdown: 0, startTime: insertTime, elapsed: 0 });

    progressTimerRef.current = window.setInterval(() => {
      const elapsed = Number(((Date.now() - recStartWallRef.current) / 1000).toFixed(2));
      onVoiceStateChange({ phase: 'recording', countdown: 0, startTime: insertTime, elapsed });
    }, 90);
  };

  const handleRecordButton = async () => {
    setRecError(null);
    if (voiceRecording.phase === 'countdown') {
      cancelCountdown();
      return;
    }
    if (voiceRecording.phase === 'recording') {
      stopRecording();
      return;
    }

    // 1. Stop EVERYTHING (playback + audio) immediately!
    onPrepareVoiceover();
    const insertTime = currentTime;

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
    } catch {
      setRecError('Micro inaccessible : autorisez le microphone ou importez un fichier audio.');
      return;
    }

    // 2. Crisp 3 -> 2 -> 1 countdown before recording starts
    let count = 3;
    onCountdownBeep(false);
    onVoiceStateChange({ phase: 'countdown', countdown: count, startTime: insertTime, elapsed: 0 });

    countdownTimerRef.current = window.setInterval(() => {
      count -= 1;
      if (count > 0) {
        onCountdownBeep(false);
        onVoiceStateChange({ phase: 'countdown', countdown: count, startTime: insertTime, elapsed: 0 });
      } else {
        cleanupTimers();
        startRecordingNow(stream, insertTime);
      }
    }, 1000);
  };

  const toggleDictation = () => {
    setRecError(null);
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      setRecError('Dictée vocale indisponible sur ce navigateur. Tapez votre texte ci-dessous.');
      return;
    }
    const recog = new SR();
    recog.lang = 'fr-FR';
    recog.interimResults = false;
    setDictating(true);
    recog.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1]?.[0]?.transcript;
      if (last) setScript((prev) => `${prev.trim()}\n${last}`.trim());
    };
    recog.onerror = () => setDictating(false);
    recog.onend = () => setDictating(false);
    recog.start();
  };

  const isCounting = voiceRecording.phase === 'countdown';
  const isRecording = voiceRecording.phase === 'recording';
  const reachedTime = Math.min(duration, voiceRecording.startTime + voiceRecording.elapsed);

  return (
    <div className="flex flex-col gap-3.5 p-3 text-xs h-full overflow-y-auto studio-scroll">
      <div>
        <div className="font-semibold text-white">Studio Voix off & Sous-titres auto</div>
        <div className="text-[11px] text-white/50">
          Cliquez sur Parler : tout s’arrête, décompte 3-2-1, puis votre voix avance en direct sur la timeline.
        </div>
      </div>

      {/* Voiceover recording & Audio import */}
      <div className="space-y-2 rounded-lg border border-white/10 bg-white/[0.025] p-2.5">
        <div className="flex items-center justify-between text-[11px] font-medium text-white/75">
          <span>Pistes audio & Voix off</span>
          <span className="font-mono text-[10px] text-white/45">
            Curseur : {currentTime.toFixed(1)}s
          </span>
        </div>

        <button
          type="button"
          onClick={handleRecordButton}
          className={`flex w-full min-h-[40px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
            isRecording
              ? 'bg-rose-500 hover:bg-rose-400 text-white'
              : isCounting
              ? 'bg-zinc-700 hover:bg-zinc-600 text-white'
              : 'bg-amber-500 hover:bg-amber-400 text-[#111318]'
          }`}
        >
          {isRecording ? (
            <>
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>Arrêter & placer ({voiceRecording.elapsed.toFixed(1)}s)</span>
            </>
          ) : isCounting ? (
            <>
              <X className="h-3.5 w-3.5" />
              <span>Annuler décompte ({voiceRecording.countdown}…)</span>
            </>
          ) : (
            <>
              <Mic className="h-3.5 w-3.5" />
              <span>Parler / Enregistrer (décompte 3s)</span>
            </>
          )}
        </button>

        {isRecording && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2 space-y-1.5">
            <div className="flex items-center justify-between text-[10.5px] font-semibold text-rose-200">
              <span>● Enregistrement en direct</span>
              <span className="font-mono tabular-nums">
                {voiceRecording.startTime.toFixed(1)}s → {reachedTime.toFixed(1)}s
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-black/40">
              <div
                className="h-full bg-rose-500 transition-[width] duration-75"
                style={{ width: `${Math.min(100, (reachedTime / Math.max(1, duration)) * 100)}%` }}
              />
            </div>
            <div className="text-[10px] text-rose-100/70">
              Visible en rouge sur la piste Audio / Voix de la timeline.
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1 text-[10px]">
          <span className="text-white/55">Portée musique :</span>
          <div className="inline-flex rounded border border-white/10 bg-black/30 p-0.5">
            <button
              type="button"
              onClick={() => setMusicScope('global')}
              className={`rounded px-2 py-0.5 cursor-pointer ${
                musicScope === 'global' ? 'bg-sky-500 text-[#08121c] font-bold' : 'text-white/65 hover:text-white'
              }`}
            >
              Globale
            </button>
            <button
              type="button"
              onClick={() => setMusicScope('scene')}
              className={`rounded px-2 py-0.5 cursor-pointer ${
                musicScope === 'scene' ? 'bg-amber-500 text-[#111318] font-bold' : 'text-white/65 hover:text-white'
              }`}
            >
              Scène
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => musicInputRef.current?.click()}
            className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.05] hover:bg-white/[0.1] px-2 py-1.5 text-[11px] text-white/90 cursor-pointer"
          >
            <Music className="h-3.5 w-3.5 text-sky-400" />
            <span>{musicScope === 'global' ? 'Musique (tout)' : 'Musique (scène)'}</span>
          </button>
          <button
            type="button"
            onClick={() => voiceInputRef.current?.click()}
            className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.05] hover:bg-white/[0.1] px-2 py-1.5 text-[11px] text-white/90 cursor-pointer"
          >
            <Mic className="h-3.5 w-3.5 text-emerald-400" />
            <span>Fichier voix</span>
          </button>
          <input ref={musicInputRef} type="file" accept="audio/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onImportAudioClip(f, 'music', musicScope); e.target.value = ''; }} />
          <input ref={voiceInputRef} type="file" accept="audio/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onImportAudioClip(f, 'voiceover', 'scene', speakerId || undefined); e.target.value = ''; }} />
        </div>
      </div>

      {recError && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200">
          {recError}
        </div>
      )}

      {/* Script -> Auto Subtitles + Voiceover TTS */}
      <div className="space-y-2 rounded-lg border border-white/10 bg-white/[0.025] p-2.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-white/75">
            <Subtitles className="h-3.5 w-3.5 text-amber-400" />
            Script → Sous-titres auto
          </span>
          <button
            type="button"
            onClick={toggleDictation}
            className="inline-flex items-center gap-1 text-[10px] text-sky-300 hover:text-sky-200 cursor-pointer"
          >
            <Mic className="h-3 w-3" />
            <span>{dictating ? 'Écoute…' : 'Dicter'}</span>
          </button>
        </div>

        <textarea
          value={script}
          onChange={(e) => setScript(e.target.value)}
          rows={4}
          placeholder="Écrivez votre dialogue (une ligne = un sous-titre karaoké)…"
          className="w-full resize-none rounded-lg border border-white/12 bg-black/35 p-2 text-xs text-white focus:border-amber-500 focus:outline-none leading-relaxed"
        />

        <div className="flex items-center gap-2">
          <span className="text-[10px] text-white/50">Orateur :</span>
          <select
            value={speakerId}
            onChange={(e) => setSpeakerId(e.target.value)}
            className="flex-1 rounded border border-white/12 bg-[#1A1E28] px-2 py-1 text-[11px] text-white"
          >
            <option value="">Narrateur</option>
            {characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onGenerateAutoSubtitles(script, speakerId, currentTime)}
            className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-2.5 py-2 text-[11px] font-bold text-[#111318] cursor-pointer"
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>Sous-titres</span>
          </button>
          <button
            type="button"
            onClick={() => onPreviewTts(script, speakerId || undefined)}
            className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.06] hover:bg-white/[0.12] px-2.5 py-2 text-[11px] font-medium text-white cursor-pointer"
          >
            <Volume2 className="h-3.5 w-3.5 text-amber-400" />
            <span>Écouter TTS</span>
          </button>
        </div>
      </div>
    </div>
  );
}
