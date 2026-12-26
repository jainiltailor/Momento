/**
 * The optional reference reel: the user drops in a video of a reel they like,
 * Momento reads its edit on this device and adds a "Like your reference"
 * option next to the smart ones. The video is read in memory only and never
 * goes into the output: only its edit structure is reused.
 */

import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';
import { analyse } from '../music/store.ts';
import { decodeToMono } from '../music/decode.ts';
import { beatLength } from '../story/design/compile.ts';
import { forgetDesign, registerDesign } from '../story/design/library.ts';
import { analyseReference, type RefFrame } from './analyse.ts';
import { refToDesign } from './template.ts';

export const REF_W = 72;
export const REF_H = 128;
const MAX_BYTES = 300 * 1024 * 1024;
const MAX_SECONDS = 180;
const STEP = 0.1;

interface ReferenceState {
  status: 'idle' | 'reading' | 'ready' | 'error';
  name: string | null;
  /** 0..1 while reading. */
  progress: number;
  message: string | null;
  /** The design made from it (registered while the page is open). */
  designId: string | null;
  summary: string[];
  loops: boolean;
  load: (file: File) => Promise<boolean>;
  clear: () => void;
}

let generation = 0;

export const useReference = create<ReferenceState>((set, get) => ({
  status: 'idle',
  name: null,
  progress: 0,
  message: null,
  designId: null,
  summary: [],
  loops: false,

  async load(file) {
    if (!file.type.startsWith('video/') && !/\.(mp4|mov|m4v|webm)$/i.test(file.name)) {
      set({
        status: 'error',
        message:
          'That isn\u2019t a video. Save or screen-record the reel, then drop the file here.',
      });
      return false;
    }
    if (file.size > MAX_BYTES) {
      set({
        status: 'error',
        message: 'That video is over 300 MB. A reel is usually much smaller.',
      });
      return false;
    }
    const gen = ++generation;
    const old = get().designId;
    if (old) forgetDesign(old);
    set({
      status: 'reading',
      name: file.name,
      progress: 0,
      message: null,
      designId: null,
      summary: [],
    });
    try {
      // The video reader loads only when a reference is read, keeping the first page light.
      const { ALL_FORMATS, BlobSource, CanvasSink, Input } = await import('mediabunny');
      const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
      const track = await input.getPrimaryVideoTrack();
      if (!track) throw new Error('no video');
      const duration = Math.min(MAX_SECONDS, await input.computeDuration());
      const sink = new CanvasSink(track, { width: REF_W, height: REF_H, fit: 'cover' });
      const times: number[] = [];
      for (let t = 0; t < duration - 0.02; t += STEP) times.push(+t.toFixed(3));
      const frames: RefFrame[] = [];
      let k = 0;
      for await (const w of sink.canvasesAtTimestamps(times)) {
        if (gen !== generation) return false;
        const t = times[k++]!;
        if (!w) continue;
        const c = w.canvas as OffscreenCanvas | HTMLCanvasElement;
        const ctx = c.getContext('2d') as
          CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
        frames.push({ t, data: ctx.getImageData(0, 0, REF_W, REF_H).data });
        if (k % 10 === 0) set({ progress: (0.8 * k) / times.length });
      }
      input.dispose?.();
      // Its music, for the beat the edit is timed to (a reel with no sound uses a steady pulse).
      let beat = 0.5;
      try {
        const a = await analyse(await decodeToMono(file));
        if (a.hasClearBeat) beat = 60 / a.bpm;
        else beat = beatLength(null);
      } catch {
        beat = 0.5;
      }
      if (gen !== generation) return false;
      set({ progress: 0.95 });
      const edit = analyseReference(frames, REF_W, REF_H, duration);
      const id = `ref-${gen}`;
      const made = refToDesign(edit, beat, id);
      registerDesign(made.design);
      set({ status: 'ready', designId: id, summary: made.summary, loops: made.loops, progress: 1 });
      return true;
    } catch (err) {
      console.error('Reference reel failed', err);
      if (gen === generation)
        set({
          status: 'error',
          message: 'This video couldn\u2019t be read in this browser. An MP4 works everywhere.',
        });
      return false;
    }
  },

  clear() {
    generation += 1;
    const id = get().designId;
    if (id) forgetDesign(id);
    set({
      status: 'idle',
      name: null,
      progress: 0,
      message: null,
      designId: null,
      summary: [],
      loops: false,
    });
  },
}));

onStartOver(() => useReference.getState().clear());
