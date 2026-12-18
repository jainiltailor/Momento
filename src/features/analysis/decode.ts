import { createCanvas, context2d, fitWithin } from '../../lib/canvas.ts';

/** Decode a photo scaled so its long side is at most `max` px. */
export async function decodeScaled(blob: Blob, srcW: number, srcH: number, max: number) {
  const { width, height } = fitWithin(srcW || max, srcH || max, max);
  try {
    return await createImageBitmap(blob, {
      resizeWidth: width,
      resizeHeight: height,
      resizeQuality: 'medium',
    });
  } catch {
    // Older browsers without resize options: decode full size, then scale.
    const full = await createImageBitmap(blob);
    const canvas = createCanvas(width, height);
    context2d(canvas).drawImage(full, 0, 0, width, height);
    full.close();
    return createImageBitmap(canvas);
  }
}
