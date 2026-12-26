export type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
export type AnyContext2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** A 2D canvas of the given size: OffscreenCanvas where supported, else a DOM canvas. */
export function createCanvas(width: number, height: number): AnyCanvas {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

/**
 * Free a canvas's pixels now instead of waiting for the garbage collector.
 * Phones (iPhones most of all) cap the memory all canvases may use, and a
 * burst of renders can pass that cap before old canvases are collected:
 * the browser then reloads the tab. Call this once a canvas is turned into
 * a blob or drawn where it was needed.
 */
export function releaseCanvas(canvas: AnyCanvas | null | undefined): void {
  if (!canvas) return;
  try {
    canvas.width = 0;
    canvas.height = 0;
  } catch {
    // Some browsers refuse 0 on an OffscreenCanvas; 1×1 frees nearly as much.
    try {
      canvas.width = 1;
      canvas.height = 1;
    } catch {
      /* nothing more to free */
    }
  }
}

export function context2d(canvas: AnyCanvas): AnyContext2D {
  const ctx = canvas.getContext('2d', { alpha: false }) as AnyContext2D | null;
  if (!ctx) throw new Error('Canvas 2D is not available in this browser.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}

/** A 2D context that keeps transparency (cut-outs, masks, stickers). Use on a fresh canvas. */
export function alphaContext2d(canvas: AnyCanvas): AnyContext2D {
  const ctx = canvas.getContext('2d', { alpha: true }) as AnyContext2D | null;
  if (!ctx) throw new Error('Canvas 2D is not available in this browser.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}

export async function canvasToBlob(canvas: AnyCanvas, type = 'image/jpeg', quality = 0.9) {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type, quality });
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the image.'))),
      type,
      quality,
    );
  });
}

/** Scale (w, h) down to fit inside max x max, never up. */
export function fitWithin(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export type Drawable =
  ImageBitmap | HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | OffscreenCanvas;

/** Draw a source scaled to fit `max` and encode it as a JPEG. */
export async function makeThumbnail(source: Drawable, srcW: number, srcH: number, max = 360) {
  const { width, height } = fitWithin(srcW, srcH, max);
  const canvas = createCanvas(width, height);
  const ctx = context2d(canvas);
  ctx.drawImage(source, 0, 0, width, height);
  return canvasToBlob(canvas, 'image/jpeg', 0.8);
}
