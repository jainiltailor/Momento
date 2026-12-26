/// <reference lib="webworker" />
/**
 * Speech recognition with Whisper, on this device. The model files are served
 * from /models (downloaded by `npm run setup:models`) and the ONNX runtime
 * from /ort; nothing is fetched from anywhere else.
 */
import { env, pipeline } from '@huggingface/transformers';
import { expose } from 'comlink';
import type { SpeechChunk } from './words.ts';

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = '/models/';
env.useBrowserCache = false;
if (env.backends.onnx.wasm) env.backends.onnx.wasm.wasmPaths = '/ort/';

/** Best first: base understands more languages well; tiny is smaller and faster. */
export const SPEECH_MODELS = ['whisper-base', 'whisper-tiny'] as const;

type Transcriber = (
  audio: Float32Array,
  options: Record<string, unknown>,
) => Promise<{ text: string; chunks?: SpeechChunk[] }>;

let loading: Promise<Transcriber> | null = null;
let modelName: string | null = null;

async function findModel(): Promise<string | null> {
  for (const m of SPEECH_MODELS) {
    try {
      const res = await fetch(`/models/${m}/config.json`, { method: 'GET' });
      if (res.ok && (res.headers.get('content-type') ?? '').includes('json')) return m;
    } catch {
      // try the next one
    }
  }
  return null;
}

async function load(): Promise<Transcriber> {
  loading ??= (async () => {
    const name = await findModel();
    if (!name) throw new Error('missing');
    modelName = name;
    const p = await pipeline('automatic-speech-recognition', name, {
      dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
      device: 'wasm',
    });
    return p as unknown as Transcriber;
  })();
  try {
    return await loading;
  } catch (err) {
    loading = null;
    throw err;
  }
}

const api = {
  /** Which model is installed, or null. */
  async model(): Promise<string | null> {
    return modelName ?? (await findModel());
  },
  /** Speech in 16 kHz mono audio, as timed chunks. `language` is a Whisper language name, or undefined to detect it. */
  async transcribe(samples: Float32Array, language?: string): Promise<SpeechChunk[]> {
    const run = await load();
    const out = await run(samples, {
      return_timestamps: true,
      chunk_length_s: 30,
      stride_length_s: 5,
      task: 'transcribe',
      ...(language ? { language } : {}),
    });
    return out.chunks ?? (out.text.trim() ? [{ text: out.text, timestamp: [0, null] }] : []);
  },
};

export type SpeechWorkerApi = typeof api;
expose(api);
