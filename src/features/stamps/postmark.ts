import {
  alphaContext2d,
  createCanvas,
  type AnyCanvas,
  type AnyContext2D,
} from '../../lib/canvas.ts';
import { fontCss } from '../../lib/render/fonts.ts';
import type { PhotoLabel } from '../notes/store.ts';
import { rng } from './geometry.ts';
import { canSpace, graphemes } from './text.ts';

const serif = (px: number, weight: number) =>
  fontCss('serif', px).replace(/^\d+/, String(Math.round(weight)));

function drawArc(
  ctx: AnyContext2D,
  text: string,
  c: number,
  radius: number,
  mid: number,
  flip: boolean,
  size: number,
  weight: number,
) {
  // Joined scripts stay whole: word by word round the ring.
  const parts = canSpace(text) ? graphemes(text) : text.split(/(\s+)/);
  const gap = size * 0.14;
  const widths = (px: number) => {
    ctx.font = serif(px, weight);
    return parts.map((p) => ctx.measureText(p).width + gap);
  };
  let px = size;
  let w = widths(px);
  const total = () => w.reduce((a, b) => a + b, 0);
  while (total() > radius * 3.6 && px > size * 0.3) {
    px *= 0.94;
    w = widths(px);
  }
  const dir = flip ? -1 : 1;
  let a = mid - (dir * total()) / radius / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  parts.forEach((p, i) => {
    const step = w[i]! / radius;
    a += (dir * step) / 2;
    ctx.save();
    ctx.translate(c + radius * Math.cos(a), c + radius * Math.sin(a));
    ctx.rotate(a + (dir * Math.PI) / 2);
    ctx.fillText(p, 0, 0);
    ctx.restore();
    a += (dir * step) / 2;
  });
}

/** How far the mark reaches from the middle of its ring, in pitches (before scaling). */
export const MARK = { radius: 3.87, waves: 13.7 };

/**
 * A round cancel with wavy lines: the place round the top, the date in the
 * middle, and ink that took unevenly. The ring's centre is at (size/2, size/2).
 */
export function drawPostmark(
  pitch: number,
  label: PhotoLabel,
  seed: number,
  ink: string,
  strong: boolean,
): { canvas: AnyCanvas; centre: number } {
  const p = pitch;
  const size = p * 8.6;
  const canvas = createCanvas(size * 2.1, size);
  const ctx = alphaContext2d(canvas);
  const r = rng(seed);
  const c = size / 2;
  const R = size * 0.45;
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  const ring = (radius: number, line: number) => {
    ctx.lineWidth = line;
    ctx.beginPath();
    ctx.arc(c, c, radius, 0, Math.PI * 2);
    ctx.stroke();
  };
  ring(R, p * 0.13);
  ring(R * 0.64, p * 0.07);
  const weight = strong ? 700 : 600;
  if (label.place)
    drawArc(ctx, label.place.toUpperCase(), c, R * 0.82, -Math.PI / 2, false, p * 0.95, weight);
  if (label.date) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = serif(p * 1.35, 700);
    ctx.fillText(`${label.date.day} ${label.date.month}`.toUpperCase(), c, c - p * 0.55);
    ctx.font = serif(p * 1.1, 600);
    ctx.fillText(String(label.date.year), c, c + p * 0.75);
  } else {
    star(ctx, c, c, p * 1.1);
  }
  for (const a of [Math.PI / 2 - 0.52, Math.PI / 2, Math.PI / 2 + 0.52])
    star(ctx, c + R * 0.82 * Math.cos(a), c + R * 0.82 * Math.sin(a), p * 0.42);
  ctx.lineWidth = p * 0.15;
  for (let i = 0; i < 5; i += 1) {
    const y = c - R * 0.62 + i * R * 0.31;
    ctx.beginPath();
    for (let k = 0; k <= 80; k += 1) {
      const x = c + R * 1.06 + (k / 80) * size * 1.1;
      const v = y + Math.sin((k / 80) * Math.PI * 5) * p * 0.24;
      if (k) ctx.lineTo(x, v);
      else ctx.moveTo(x, v);
    }
    ctx.stroke();
  }
  // Worn ink: fine flecks, and a few patches where the hammer landed lightly.
  ctx.globalCompositeOperation = 'destination-out';
  const flecks = Math.round(Math.min(16000, 900 + p * 120) * (strong ? 0.7 : 1));
  for (let i = 0; i < flecks; i += 1) {
    ctx.globalAlpha = 0.2 + r() * 0.6;
    ctx.beginPath();
    ctx.ellipse(
      r() * canvas.width,
      r() * canvas.height,
      r() * r() * p * 0.05,
      r() * p * 0.025,
      r() * 7,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 9; i += 1) {
    const x = r() * canvas.width;
    const y = r() * canvas.height;
    const q = p * (1 + r() * 2.6);
    const g = ctx.createRadialGradient(x, y, 0, x, y, q);
    g.addColorStop(0, `rgba(0,0,0,${strong ? 0.28 : 0.5})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - q, y - q, 2 * q, 2 * q);
  }
  return { canvas, centre: c };
}

function star(ctx: AnyContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const q = i % 2 ? r * 0.42 : r;
    ctx.lineTo(x + q * Math.cos(a), y + q * Math.sin(a));
  }
  ctx.closePath();
  ctx.fill();
}

export interface Spot {
  /** Centre of the ring, 0..1 of the stamp. */
  x: number;
  y: number;
  pale: boolean;
}

/**
 * Where the postmark goes: the corner whose background is calmest and gives
 * the ink most contrast, never over a face if another corner is free.
 * `data` is a small RGBA copy of the stamp, `w` × `h`; faces are 0..1 of it.
 */
export function pickSpot(
  data: ArrayLike<number>,
  w: number,
  h: number,
  spots: ReadonlyArray<{ x: number; y: number }>,
  /** Ring radius as a share of the stamp's width. */
  radius: number,
  faces: ReadonlyArray<{ x: number; y: number; w: number; h: number }>,
): Spot {
  let best: Spot & { score: number } = { x: spots[0]!.x, y: spots[0]!.y, pale: false, score: 1e9 };
  spots.forEach((s, order) => {
    const cx = s.x * w;
    const cy = s.y * h;
    const rad = radius * w;
    let n = 0;
    let sum = 0;
    let sq = 0;
    for (let y = Math.max(0, Math.floor(cy - rad)); y < Math.min(h, cy + rad); y += 1)
      for (let x = Math.max(0, Math.floor(cx - rad)); x < Math.min(w, cx + rad); x += 1) {
        if ((x - cx) ** 2 + (y - cy) ** 2 > rad * rad) continue;
        const o = (y * w + x) * 4;
        const l = 0.213 * data[o]! + 0.715 * data[o + 1]! + 0.072 * data[o + 2]!;
        n += 1;
        sum += l;
        sq += l * l;
      }
    if (!n) return;
    const mean = sum / n;
    const spread = Math.sqrt(Math.max(0, sq / n - mean * mean));
    const pale = mean < 118;
    // Distance from the ink's own tone; mid-tones are hardest to read on.
    const room = pale ? 235 - mean : mean - 30;
    const rx = radius;
    const ry = (radius * w) / h;
    const over = faces.some(
      (f) => f.x < s.x + rx && f.x + f.w > s.x - rx && f.y < s.y + ry && f.y + f.h > s.y - ry,
    );
    // The wavy lines run on to the right of the ring.
    const waves = faces.some(
      (f) =>
        f.x < s.x + rx * 4 &&
        f.x + f.w > s.x &&
        f.y < s.y + ry * 0.75 &&
        f.y + f.h > s.y - ry * 0.75,
    );
    const score =
      spread * 1.2 -
      room * 0.9 +
      (over ? 1000 : 0) +
      (waves ? 400 : 0) +
      order * 14 +
      // On the left, the lines cross the photo instead of leaving it.
      (s.x < 0.5 ? 40 : 0);
    if (score < best.score) best = { x: s.x, y: s.y, pale, score };
  });
  return { x: best.x, y: best.y, pale: best.pale };
}
