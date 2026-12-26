/**
 * Drawing with a subject mask: keep the person (or pet) and change what's
 * behind them, or lift them out as a sticker.
 */
import {
  alphaContext2d,
  context2d,
  createCanvas,
  releaseCanvas,
  type AnyCanvas,
} from '../canvas.ts';
import type { Mask } from '../../features/cutout/cutout.worker.ts';
import { maskBounds } from '../../features/cutout/mask.ts';

const masks = new WeakMap<Mask, AnyCanvas>();

/** The mask as a canvas whose alpha is the subject (cached per mask). */
export function maskCanvas(mask: Mask): AnyCanvas {
  let c = masks.get(mask);
  if (c) return c;
  c = createCanvas(mask.width, mask.height);
  const ctx = alphaContext2d(c);
  const img = ctx.createImageData(mask.width, mask.height);
  for (let i = 0; i < mask.alpha.length; i++) {
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = mask.alpha[i]!;
  }
  ctx.putImageData(img, 0, 0);
  masks.set(mask, c);
  return c;
}

export interface Crop {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * The subject alone (transparent elsewhere), for a crop of a srcW x srcH
 * picture, at dw x dh. `photo` is the crop already drawn at dw x dh, or with
 * `whole` the uncropped picture.
 */
export function subjectLayer(
  photo: CanvasImageSource,
  mask: Mask,
  srcW: number,
  srcH: number,
  crop: Crop,
  dw: number,
  dh: number,
  whole = false,
): AnyCanvas {
  const out = createCanvas(dw, dh);
  const ctx = alphaContext2d(out);
  if (whole) ctx.drawImage(photo, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, dw, dh);
  else ctx.drawImage(photo, 0, 0, dw, dh);
  ctx.globalCompositeOperation = 'destination-in';
  const kx = mask.width / srcW;
  const ky = mask.height / srcH;
  ctx.drawImage(
    maskCanvas(mask) as CanvasImageSource,
    crop.sx * kx,
    crop.sy * ky,
    crop.sw * kx,
    crop.sh * ky,
    0,
    0,
    dw,
    dh,
  );
  ctx.globalCompositeOperation = 'source-over';
  return out;
}

/** Replace what's behind the subject: blurred, a colour, or nothing (transparent). */
export function swapBackground(
  photo: AnyCanvas,
  subject: AnyCanvas,
  mode: 'blur' | 'color' | 'none',
  color = '#ffffff',
): void {
  const ctx = context2d(photo);
  const w = photo.width;
  const h = photo.height;
  if (mode === 'blur') {
    const small = createCanvas(Math.max(1, Math.round(w / 12)), Math.max(1, Math.round(h / 12)));
    context2d(small).drawImage(photo as CanvasImageSource, 0, 0, small.width, small.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small as CanvasImageSource, 0, 0, w, h);
    releaseCanvas(small);
  } else if (mode === 'color') {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
  } else ctx.clearRect(0, 0, w, h);
  ctx.drawImage(subject as CanvasImageSource, 0, 0);
}

/** A sticker of the subject: cropped to it, with a white outline and soft shadow. */
export function stickerOf(
  photo: CanvasImageSource,
  mask: Mask,
  srcW: number,
  srcH: number,
): AnyCanvas | null {
  const b = maskBounds(mask.alpha, mask.width, mask.height);
  if (!b) return null;
  const kx = srcW / mask.width;
  const ky = srcH / mask.height;
  const crop = { sx: b.x * kx, sy: b.y * ky, sw: b.w * kx, sh: b.h * ky };
  const side = Math.max(crop.sw, crop.sh);
  const scale = Math.min(1, 900 / side);
  const dw = Math.max(1, Math.round(crop.sw * scale));
  const dh = Math.max(1, Math.round(crop.sh * scale));
  const layer = subjectLayer(photo, mask, srcW, srcH, crop, dw, dh, true);
  const pad = Math.round(Math.max(dw, dh) * 0.05);
  const out = createCanvas(dw + pad * 2, dh + pad * 2);
  const ctx = alphaContext2d(out);
  // Outline: the subject's shape in white, spread by drawing it shifted all around.
  const white = createCanvas(dw, dh);
  const wc = alphaContext2d(white);
  wc.drawImage(layer as CanvasImageSource, 0, 0);
  wc.globalCompositeOperation = 'source-in';
  wc.fillStyle = '#ffffff';
  wc.fillRect(0, 0, dw, dh);
  ctx.shadowColor = 'rgba(0,0,0,0.3)';
  ctx.shadowBlur = pad * 0.8;
  ctx.shadowOffsetY = pad * 0.2;
  const r = pad * 0.6;
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 8)
    ctx.drawImage(white as CanvasImageSource, pad + Math.cos(a) * r, pad + Math.sin(a) * r);
  ctx.shadowColor = 'transparent';
  ctx.drawImage(layer as CanvasImageSource, pad, pad);
  releaseCanvas(white);
  releaseCanvas(layer);
  return out;
}
