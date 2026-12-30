/** What turns a photo into something printed on a stamp. Pixels are worked in strips, to keep memory low. */
import {
  alphaContext2d,
  createCanvas,
  releaseCanvas,
  type AnyCanvas,
  type AnyContext2D,
} from '../../lib/canvas.ts';
import type { CropRect } from '../../lib/render/crop.ts';

const STRIP = 256;

function eachStrip(
  ctx: AnyContext2D,
  w: number,
  h: number,
  work: (data: Uint8ClampedArray, y0: number, rows: number) => void,
) {
  for (let y = 0; y < h; y += STRIP) {
    const rows = Math.min(STRIP, h - y);
    const img = ctx.getImageData(0, y, w, rows);
    work(img.data, y, rows);
    ctx.putImageData(img, 0, y);
  }
}

function drawCrop(ctx: AnyContext2D, src: CanvasImageSource, c: CropRect, w: number, h: number) {
  ctx.drawImage(src, c.sx, c.sy, c.sw, c.sh, 0, 0, w, h);
}

/** Two dot screens at different angles, like offset printing. */
function dotScreen(ctx: AnyContext2D, w: number, h: number, pitch: number) {
  const screens: Array<[number, number, string]> = [
    [15, 0.32, '#0a2a40'],
    [75, 0.25, '#5a1030'],
  ];
  for (const [angle, alpha, color] of screens) {
    // On small previews real dots would be under a pixel: fade them instead of drawing them too big.
    const cell = Math.max(3, pitch / 13);
    const fade = Math.min(1, pitch / 13 / 3) ** 2;
    const size = Math.ceil(cell * 8);
    const tile = createCanvas(size, size);
    const t = alphaContext2d(tile);
    t.fillStyle = '#808080';
    t.fillRect(0, 0, size, size);
    const q = size / 8;
    for (let i = 0; i < 8; i += 1)
      for (let j = 0; j < 8; j += 1) {
        t.fillStyle = (i + j) % 2 ? '#d8d8d8' : color;
        t.beginPath();
        t.arc((i + 0.5) * q, (j + 0.5) * q, q * 0.38, 0, Math.PI * 2);
        t.fill();
      }
    const pattern = ctx.createPattern(tile, 'repeat');
    if (!pattern) continue;
    if (typeof DOMMatrix !== 'undefined') pattern.setTransform(new DOMMatrix().rotate(angle));
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = alpha * fade;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

/** The photo in colour, with the softer range and dots of a printed picture. */
export function printedPhoto(
  src: CanvasImageSource,
  crop: CropRect,
  width: number,
  height: number,
  pitch: number,
): AnyCanvas {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const canvas = createCanvas(w, h);
  const ctx = alphaContext2d(canvas);
  drawCrop(ctx, src, crop, w, h);
  eachStrip(ctx, w, h, (d) => {
    for (let i = 0; i < d.length; i += 4) {
      // Contrast, a little less colour, a touch of warmth.
      const r = (d[i]! - 128) * 1.1 + 128;
      const g = (d[i + 1]! - 128) * 1.1 + 128;
      const b = (d[i + 2]! - 128) * 1.1 + 128;
      const y = 0.213 * r + 0.715 * g + 0.072 * b;
      const r2 = y + (r - y) * 0.9;
      const g2 = y + (g - y) * 0.9;
      const b2 = y + (b - y) * 0.9;
      const sr = 0.393 * r2 + 0.769 * g2 + 0.189 * b2;
      const sg = 0.349 * r2 + 0.686 * g2 + 0.168 * b2;
      const sb = 0.272 * r2 + 0.534 * g2 + 0.131 * b2;
      // Ink never prints pure black, and paper is never pure white.
      d[i] = Math.max(42, r2 * 0.88 + sr * 0.12) * 0.984;
      d[i + 1] = Math.max(38, g2 * 0.88 + sg * 0.12) * 0.953;
      d[i + 2] = Math.max(34, b2 * 0.88 + sb * 0.12) * 0.886;
    }
  });
  dotScreen(ctx, w, h, pitch);
  return canvas;
}

/**
 * The photo's darkest and lightest tones, and a curve that puts its middle
 * in the middle, so night and foggy photos engrave as well as sunny ones.
 */
function levels(ctx: AnyContext2D, w: number, h: number) {
  const c = createCanvas(64, 64);
  const t = alphaContext2d(c);
  t.drawImage(ctx.canvas, 0, 0, w, h, 0, 0, 64, 64);
  const d = t.getImageData(0, 0, 64, 64).data;
  const v: number[] = [];
  for (let i = 0; i < d.length; i += 4)
    v.push((0.213 * d[i]! + 0.715 * d[i + 1]! + 0.072 * d[i + 2]!) / 255);
  releaseCanvas(c);
  return toneCurve(v);
}

export function toneCurve(values: number[]): { low: number; high: number; gamma: number } {
  const v = [...values].sort((a, b) => a - b);
  const at = (q: number) => v[Math.min(v.length - 1, Math.floor(v.length * q))] ?? 0;
  const low = Math.min(at(0.02), 0.35);
  const high = Math.max(at(0.98), low + 0.25);
  const mid = Math.min(0.9, Math.max(0.05, (at(0.5) - low) / (high - low)));
  return { low, high, gamma: Math.min(1.5, Math.max(0.5, Math.log(0.5) / Math.log(mid))) };
}

/** The photo as line engraving in one ink: lines swell where it is dark, and cross in the shadows. */
export function engravedPhoto(
  src: CanvasImageSource,
  crop: CropRect,
  width: number,
  height: number,
  pitch: number,
  ink: readonly [number, number, number],
): AnyCanvas {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const canvas = createCanvas(w, h);
  const ctx = alphaContext2d(canvas);
  // A small copy scaled up is a quick, even blur, so noise doesn't break the lines.
  const k = Math.max(1, pitch * 0.03);
  const small = createCanvas(w / k, h / k);
  const sctx = alphaContext2d(small);
  drawCrop(sctx, src, crop, small.width, small.height);
  const tone = levels(sctx, small.width, small.height);
  ctx.drawImage(small, 0, 0, w, h);
  releaseCanvas(small);
  const f = (2 * Math.PI * 7.2) / pitch;
  const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
  eachStrip(ctx, w, h, (d, y0, rows) => {
    for (let row = 0; row < rows; row += 1) {
      const y = y0 + row;
      for (let x = 0; x < w; x += 1) {
        const o = (row * w + x) * 4;
        const grey = (0.213 * d[o]! + 0.715 * d[o + 1]! + 0.072 * d[o + 2]!) / 255;
        const even = clamp((grey - tone.low) / (tone.high - tone.low)) ** tone.gamma;
        const l = clamp(((even - 0.5) * 1.25 + 0.5) * 1.08);
        const bend = l * pitch * 0.22;
        const line =
          0.5 + 0.5 * Math.sin((y + bend + Math.sin((x / pitch) * 1.1) * pitch * 0.05) * f);
        let a = clamp(((1 - l) * 1.12 - line) * 5 + 0.5);
        if (l < 0.5) {
          const cross = 0.5 + 0.5 * Math.sin((x * 0.8 + y * 0.6 + bend) * f);
          a = Math.max(a, clamp(((0.5 - l) * 1.9 - cross) * 5 + 0.4));
        }
        d[o] = ink[0];
        d[o + 1] = ink[1];
        d[o + 2] = ink[2];
        d[o + 3] = a * 245;
      }
    }
  });
  return canvas;
}
