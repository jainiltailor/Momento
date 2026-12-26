import { transfer, wrap } from 'comlink';
import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';
import { analyseMusic, CLIP_LENGTH, snapToBeat, type MusicAnalysis } from './beats.ts';
import { decodeToMono, isAudioFile, MusicError } from './decode.ts';
import type { MusicWorkerApi } from './music.worker.ts';
import { tappedAnalysis, type TappedBeat } from './tap.ts';

type Status = 'idle' | 'reading' | 'ready' | 'error';

interface MusicState {
  file: File | null;
  /** Object URL for playback. */
  url: string | null;
  status: Status;
  error: string | null;
  analysis: MusicAnalysis | null;
  /** Clip start in seconds, on a beat. */
  start: number;
  /** The user chose to make the video without music. */
  skipped: boolean;
  /** Story length in seconds (15, 30, 60 or 90). */
  length: number;
  /** No song file: a tapped or typed beat; the song is added in Instagram. */
  tapped: TappedBeat | null;
  setTapped: (beat: TappedBeat) => void;
  setLength: (seconds: number) => void;
  load: (file: File) => Promise<void>;
  setStart: (seconds: number) => void;
  skip: () => void;
  clear: () => void;
}

let generation = 0;

/** Beat analysis off the main thread when possible (also used for reference reels). */
export async function analyse(samples: Float32Array): Promise<MusicAnalysis> {
  if (typeof Worker !== 'undefined') {
    const worker = new Worker(new URL('./music.worker.ts', import.meta.url), { type: 'module' });
    try {
      const api = wrap<MusicWorkerApi>(worker);
      return await api.analyse(transfer(samples, [samples.buffer]));
    } catch {
      // fall through to the main thread
    } finally {
      worker.terminate();
    }
  }
  return analyseMusic(samples);
}

export const useMusic = create<MusicState>((set, get) => ({
  file: null,
  url: null,
  status: 'idle',
  error: null,
  analysis: null,
  start: 0,
  skipped: false,
  length: CLIP_LENGTH,
  tapped: null,

  setTapped(beat) {
    const length = get().length;
    get().clear();
    set({
      tapped: beat,
      analysis: tappedAnalysis(beat, length),
      start: 0,
      status: 'ready',
      length,
    });
  },

  setLength(seconds) {
    const tapped = get().tapped;
    if (tapped) {
      set({ length: seconds, analysis: tappedAnalysis(tapped, seconds), start: 0 });
      return;
    }
    const a = get().analysis;
    set({ length: seconds, start: a ? (a.clips[seconds]?.bestStart ?? a.bestStart) : 0 });
  },

  async load(file) {
    get().clear();
    const gen = generation;
    if (!isAudioFile(file)) {
      set({
        status: 'error',
        error: 'That is not an audio file. Choose an MP3, M4A, WAV or similar.',
      });
      return;
    }
    set({ file, url: URL.createObjectURL(file), status: 'reading', error: null, skipped: false });
    try {
      const samples = await decodeToMono(file);
      const analysis = await analyse(samples);
      if (gen !== generation) return;
      const choice = analysis.clips[get().length];
      set({ analysis, start: choice?.bestStart ?? analysis.bestStart, status: 'ready' });
    } catch (err) {
      if (gen !== generation) return;
      const url = get().url;
      if (url) URL.revokeObjectURL(url);
      set({
        file: null,
        url: null,
        status: 'error',
        error: err instanceof MusicError ? err.message : 'Something went wrong reading that song.',
      });
    }
  },

  setStart(seconds) {
    const a = get().analysis;
    if (!a || get().tapped) return;
    const max = Math.max(0, a.duration - get().length);
    const beats = a.downbeats.length ? a.downbeats : a.beats;
    const t = Math.min(max, Math.max(0, seconds));
    set({ start: beats.length ? snapToBeat(t, beats, max) : Math.round(t * 10) / 10 });
  },

  skip() {
    const length = get().length;
    get().clear();
    set({ skipped: true, length });
  },

  clear() {
    generation += 1;
    const url = get().url;
    if (url) URL.revokeObjectURL(url);
    set({
      file: null,
      url: null,
      status: 'idle',
      error: null,
      analysis: null,
      start: 0,
      skipped: false,
      tapped: null,
    });
  },
}));

onStartOver(() => useMusic.getState().clear());

/** Beats inside the chosen clip, relative to its start. */
export function clipBeats(a: MusicAnalysis, start: number, length = CLIP_LENGTH): number[] {
  return a.beats
    .filter((b) => b >= start && b < start + length)
    .map((b) => Math.round((b - start) * 1000) / 1000);
}
