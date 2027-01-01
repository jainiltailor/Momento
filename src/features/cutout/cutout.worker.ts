/// <reference lib="webworker" />
/**
 * Finds the subject of a photo (people best) with MODNet (Apache 2.0) on
 * this device, and returns its outline as an alpha mask.
 */
import { pipeline, RawImage } from '@huggingface/transformers';
import { expose, transfer } from 'comlink';
import { hasModelFile } from '../../lib/ml/tfenv.ts';

export const CUTOUT_MODEL = 'modnet';

type Remover = (image: RawImage) => Promise<RawImage>;
let loading: Promise<Remover> | null = null;

async function load(): Promise<Remover> {
  loading ??= (async () => {
    if (!(await hasModelFile(CUTOUT_MODEL))) throw new Error('missing');
    const p = await pipeline('background-removal', CUTOUT_MODEL, {
      dtype: 'q8',
      device: 'wasm',
    });
    return p as unknown as Remover;
  })();
  try {
    return await loading;
  } catch (err) {
    loading = null;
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
  /** The mask of the people in a JPEG or PNG. */
  async mask(image: Blob): Promise<Mask> {
    const run = await load();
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
