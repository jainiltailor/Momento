import {
  alphaContext2d,
  canvasToBlob,
  context2d,
  createCanvas,
  makeThumbnail,
  releaseCanvas,
  type AnyContext2D,
} from '../../lib/canvas.ts';
import { inTurn } from '../analysis/decode.ts';
import { useMedia } from '../media/store.ts';
import { isWhole, turnedSize, type PhotoEdit, type Turn } from './geometry.ts';

/** iPhones can't draw a canvas larger than this. */
const MOST_PIXELS = 16_700_000;

/** Draw a picture turned, filling a box of the turned size. */
export function drawTurned(
  ctx: AnyContext2D,
  image: CanvasImageSource,
  W: number,
  H: number,
  turn: Turn,
) {
  const flat = turnedSize(W, H, turn);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate((turn * Math.PI) / 180);
  ctx.drawImage(image, -flat.w / 2, -flat.h / 2, flat.w, flat.h);
  ctx.restore();
}

/** The size of the cropped photo, in pixels. */
export function croppedSize(w: number, h: number, e: PhotoEdit) {
  const t = turnedSize(w, h, e.turn);
  const cw = Math.max(1, Math.round(t.w * e.rect.w));
  const ch = Math.max(1, Math.round(t.h * e.rect.h));
  const k = Math.min(1, Math.sqrt(MOST_PIXELS / (cw * ch)));
  return { w: Math.max(1, Math.floor(cw * k)), h: Math.max(1, Math.floor(ch * k)), k };
}

const cut = (blob: Blob, e: PhotoEdit) => inTurn(() => cutNow(blob, e));

async function cutNow(blob: Blob, e: PhotoEdit) {
  const bitmap = await createImageBitmap(blob);
  const size = croppedSize(bitmap.width, bitmap.height, e);
  const canvas = createCanvas(size.w, size.h);
  // See-through pictures stay see-through.
  const png = blob.type === 'image/png' || blob.type === 'image/webp';
  try {
    const ctx = png ? alphaContext2d(canvas) : context2d(canvas);
    const W = size.w / e.rect.w;
    const H = size.h / e.rect.h;
    ctx.translate(-e.rect.x * W, -e.rect.y * H);
    drawTurned(ctx, bitmap, W, H, e.turn);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const out = await canvasToBlob(canvas, png ? 'image/png' : 'image/jpeg', 0.95);
    const thumb = await makeThumbnail(canvas, size.w, size.h);
    return { blob: out, thumb, width: size.w, height: size.h };
  } finally {
    bitmap.close();
    releaseCanvas(canvas);
  }
}

/**
 * Save a crop. It always starts from the photo as it was added, so cropping
 * again never loses quality, and the whole photo brings the original back.
 */
export async function saveEdit(id: string, edit: PhotoEdit): Promise<void> {
  const item = useMedia.getState().items.find((i) => i.id === id);
  if (!item || item.kind !== 'image' || item.status !== 'ready') return;
  const from = item.uncropped ?? { blob: item.blob, width: item.width, height: item.height };
  if (isWhole(edit)) {
    if (!item.uncropped) return;
    const bitmap = await createImageBitmap(from.blob);
    try {
      const thumb = await makeThumbnail(bitmap, bitmap.width, bitmap.height);
      useMedia.getState().setPicture(id, { ...from, thumb });
    } finally {
      bitmap.close();
    }
    return;
  }
  const made = await cut(from.blob, edit);
  useMedia.getState().setPicture(id, { ...made, edit });
}
