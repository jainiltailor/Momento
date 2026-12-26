/// <reference lib="webworker" />
/**
 * Finds the subject of a photo (people best) with MODNet (Apache 2.0) on
 * this device, and returns its outline as an alpha mask.
 */
import { pipeline, RawImage } from '@huggingface/transformers';
import { expose, transfer } from 'comlink';
import { hasModelFile } from '../../lib/ml/tfenv.ts';

export const CUTOUT_MODEL = 'modnet';
/** BiRefNet lite (MIT): any subject, not only people (buildings, food, pets, things). Optional. */
export const OBJECT_MODEL = 'birefnet';

type Remover = (image: RawImage) => Promise<RawImage>;
const loading: Record<string, Promise<Remover> | null> = {};

async function load(model: string): Promise<Remover> {
  loading[model] ??= (async () => {
    if (!(await hasModelFile(model))) throw new Error('missing');
    const p = await pipeline('background-removal', model, {
      dtype: model === OBJECT_MODEL ? 'fp16' : 'q8',
      device: 'wasm',
    });
    return p as unknown as Remover;
  })();
  try {
    return await loading[model]!;
  } catch (err) {
    loading[model] = null;
    throw err;
  }
}

export interface Mask {
  width: number;
  height: number;
  /** 0..255 per pixel: how much of it is the subject. */
  alpha: Uint8Array;
}

const api = {
  async available(): Promise<boolean> {
    return hasModelFile(CUTOUT_MODEL);
  },
  async objectAvailable(): Promise<boolean> {
    return hasModelFile(OBJECT_MODEL);
  },
  /** The subject's mask for a JPEG or PNG: people (MODNet) or any subject (BiRefNet). */
  async mask(image: Blob, kind: 'person' | 'object' = 'person'): Promise<Mask> {
    const run = await load(kind === 'object' ? OBJECT_MODEL : CUTOUT_MODEL);
    const raw = await RawImage.fromBlob(image);
    const out = await run(raw);
    const n = out.width * out.height;
    const alpha = new Uint8Array(n);
    const c = out.channels;
    for (let i = 0; i < n; i++) alpha[i] = out.data[i * c + (c - 1)]!;
    return transfer({ width: out.width, height: out.height, alpha }, [alpha.buffer]);
  },
};

export type CutoutWorkerApi = typeof api;
expose(api);
