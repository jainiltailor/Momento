import { canvasFilterSupported } from '../../lib/canvasFilter.ts';
import { applyLook } from '../../lib/render/looks.ts';
import type { LookMood } from '../../lib/render/recipe.ts';

/**
 * Where the browser can't filter while drawing (Safari), bake the look into
 * each photo once instead. Videos stay ungraded there.
 */
export async function gradeForStory(bitmap: ImageBitmap, mood: LookMood): Promise<ImageBitmap> {
  if (canvasFilterSupported() || mood === 'clean') return bitmap;
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return bitmap;
  ctx.drawImage(bitmap, 0, 0);
  const data = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
  applyLook(data.data, bitmap.width, bitmap.height, {
    mood,
    strength: 0.8,
    brightness: 0,
    warmth: 0,
  });
  ctx.putImageData(data, 0, 0);
  bitmap.close();
  return createImageBitmap(canvas);
}
