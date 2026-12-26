import { wrap, transfer, type Remote } from 'comlink';
import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';
import { useMedia } from '../media/store.ts';
import type { SpeechWorkerApi } from './speech.worker.ts';
import { chunksToWords, retimeText, type Word } from './words.ts';
import { onShed } from '../../lib/memory.ts';

export const SPEECH_RATE = 16000;
/** Whisper language names; '' detects the language. */
export const LANGUAGES: Array<[string, string]> = [
  ['', 'Detect the language'],
  ['english', 'English'],
  ['hindi', 'Hindi'],
  ['gujarati', 'Gujarati'],
  ['marathi', 'Marathi'],
  ['tamil', 'Tamil'],
  ['telugu', 'Telugu'],
  ['bengali', 'Bengali'],
  ['urdu', 'Urdu'],
  ['punjabi', 'Punjabi'],
  ['spanish', 'Spanish'],
  ['french', 'French'],
  ['german', 'German'],
];

type ItemStatus = 'working' | 'done' | 'none' | 'error';

interface SpeechState {
  /** 'missing' when the speech model isn't installed. */
  model: 'unknown' | 'checking' | 'missing' | 'ready';
  modelName: string | null;
  language: string;
  status: Record<string, ItemStatus>;
  words: Record<string, Word[]>;
  /** Videos done of the current run. */
  progress: { done: number; total: number } | null;
  setLanguage: (language: string) => void;
  check: () => Promise<void>;
  /** Find speech in these videos (skips ones already done in the same language). */
  run: (ids: readonly string[]) => Promise<void>;
  /** Replace the words of one video between two times with typed text. */
  editLine: (id: string, from: number, to: number, text: string) => void;
  reset: () => void;
}

let worker: Worker | null = null;
let api: Remote<SpeechWorkerApi> | null = null;
let doneIn: Record<string, string> = {};
let generation = 0;

function getApi(): Remote<SpeechWorkerApi> {
  if (!api) {
    worker = new Worker(new URL('./speech.worker.ts', import.meta.url), { type: 'module' });
    api = wrap<SpeechWorkerApi>(worker);
  }
  return api;
}

// In the background, when nothing is being transcribed: stop the worker and its model.
onShed(() => {
  if (!useSpeech.getState().progress) stopWorker();
});

function stopWorker() {
  worker?.terminate();
  worker = null;
  api = null;
}

/** A video's sound as 16 kHz mono, or null when it has no sound track. */
async function speechAudio(blob: Blob): Promise<Float32Array | null> {
  try {
    const probe = new OfflineAudioContext(1, 1, SPEECH_RATE);
    const decoded = await probe.decodeAudioData(await blob.arrayBuffer());
    const seconds = Math.min(decoded.duration, 600);
    const ctx = new OfflineAudioContext(1, Math.ceil(seconds * SPEECH_RATE), SPEECH_RATE);
    const src = ctx.createBufferSource();
    src.buffer = decoded;
    src.connect(ctx.destination);
    src.start(0, 0, seconds);
    const out = await ctx.startRendering();
    return out.getChannelData(0).slice();
  } catch {
    return null;
  }
}

/** Is there anything louder than room noise? Skips silent clips before running the model. */
function hasSound(samples: Float32Array): boolean {
  let peak = 0;
  for (let i = 0; i < samples.length; i += 64) peak = Math.max(peak, Math.abs(samples[i]!));
  return peak > 0.02;
}

export const useSpeech = create<SpeechState>((set, get) => ({
  model: 'unknown',
  modelName: null,
  language: '',
  status: {},
  words: {},
  progress: null,
  setLanguage: (language) => set({ language }),

  async check() {
    if (get().model === 'ready' || get().model === 'checking') return;
    set({ model: 'checking' });
    try {
      const name = await getApi().model();
      set({ model: name ? 'ready' : 'missing', modelName: name });
    } catch {
      set({ model: 'missing' });
    }
  },

  async run(ids) {
    await get().check();
    if (get().model !== 'ready') return;
    const gen = generation;
    const lang = get().language;
    const todo = ids.filter((id) => doneIn[id] !== lang || get().status[id] === 'error');
    set({ progress: { done: 0, total: todo.length } });
    for (const [k, id] of todo.entries()) {
      const item = useMedia.getState().items.find((i) => i.id === id);
      if (!item || item.kind !== 'video') continue;
      set((s) => ({ status: { ...s.status, [id]: 'working' } }));
      let status: ItemStatus = 'none';
      let words: Word[] = [];
      try {
        const samples = await speechAudio(item.blob);
        if (samples && hasSound(samples)) {
          const chunks = await getApi().transcribe(
            transfer(samples, [samples.buffer]),
            lang || undefined,
          );
          words = chunksToWords(chunks, item.duration);
          status = words.length ? 'done' : 'none';
        }
      } catch (err) {
        console.error('Speech recognition failed', err);
        status = 'error';
      }
      if (gen !== generation) return;
      doneIn[id] = lang;
      set((s) => ({
        status: { ...s.status, [id]: status },
        words: { ...s.words, [id]: words },
        progress: { done: k + 1, total: todo.length },
      }));
    }
    set({ progress: null });
  },

  editLine(id, from, to, text) {
    const list = get().words[id] ?? [];
    const before = list.filter((w) => w.end <= from + 0.001);
    const after = list.filter((w) => w.start >= to - 0.001);
    const next = [...before, ...(text.trim() ? retimeText(text, from, to) : []), ...after];
    set((s) => ({ words: { ...s.words, [id]: next } }));
  },

  reset() {
    generation += 1;
    doneIn = {};
    stopWorker();
    set({ model: 'unknown', modelName: null, status: {}, words: {}, progress: null });
  },
}));

onStartOver(() => useSpeech.getState().reset());
