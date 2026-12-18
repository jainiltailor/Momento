import { expose } from 'comlink';
import { measure, type ImageMetrics } from './metrics.ts';

const api = {
  /** Measure a (small) decoded image. The bitmap is transferred and closed here. */
  measureBitmap(bitmap: ImageBitmap): ImageMetrics {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('No 2D context in worker');
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return measure({ data, width, height });
  },
};

export type AnalysisWorkerApi = typeof api;
expose(api);
