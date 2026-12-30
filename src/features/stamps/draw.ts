/** Draws one realistic stamp at any size. The same settings always give the same stamp. */
import {
  alphaContext2d,
  createCanvas,
  releaseCanvas,
  type AnyCanvas,
  type AnyContext2D,
} from '../../lib/canvas.ts';
import { fontCss } from '../../lib/render/fonts.ts';
import { noiseTile, tileOver } from '../../lib/render/paper.ts';
import type { FaceBox } from '../analysis/faces.ts';
import { dateText, type PhotoLabel } from '../notes/store.ts';
import { textInk, type BorderColors } from './colors.ts';
import { edgePoints, photoCrop, rng } from './geometry.ts';
import { drawPostmark, pickSpot } from './postmark.ts';
import { engravedPhoto, printedPhoto } from './print.ts';
import { drawSpaced, fitFont } from './text.ts';
import { designInfo, stampSize, type StampStyle } from './types.ts';

export interface StampInput {
  source: ImageBitmap | HTMLCanvasElement | OffscreenCanvas;
  faces: readonly FaceBox[] | null;
  label: PhotoLabel;
  style: StampStyle;
  /** Airmail colours, already decided. */
  border: BorderColors;
  landscape: boolean;
  /** Long side in pixels; rounded so the holes come out even. */
  long: number;
  seed: number;
}

const INK = '#2b2622';
const PAPER = '#f5efe0';
const PLATES: ReadonlyArray<[number, number, number]> = [
  [22, 52, 92],
  [96, 30, 34],
  [28, 74, 58],
];
const HERITAGE = ['#7a2f2a', '#2f5d50', '#6a4a1f'];

const serif = (px: number, weight: number, italic = false) => {
  const css = fontCss('serif', px, italic);
  return css.replace(/\b\d+(?= \d+px)/, String(weight));
};
const display = (px: number) => fontCss('display', px);

interface Window {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Interlaced waves round the edge, as on banknotes and old stamps. */
function guilloche(ctx: AnyContext2D, box: Window, band: number, color: string, p: number) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = p * 0.032;
  const run = (len: number, at: (t: number, d: number) => [number, number]) => {
    const turns = Math.round(len / (band * 1.15));
    for (let k = 0; k < 7; k += 1) {
      ctx.beginPath();
      for (let i = 0; i <= 400; i += 1) {
        const t = i / 400;
        const wave = Math.sin(t * turns * Math.PI * 2 + (k * Math.PI * 2) / 7);
        const [x, y] = at(t * len, band / 2 + wave * band * 0.42);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  };
  const { x, y, w, h } = box;
  run(w, (t, d) => [x + t, y + d]);
  run(w, (t, d) => [x + t, y + h - d]);
  run(h, (t, d) => [x + d, y + t]);
  run(h, (t, d) => [x + w - d, y + t]);
  ctx.lineWidth = p * 0.06;
  ctx.strokeRect(x, y, w, h);
  ctx.strokeRect(x + band, y + band, w - 2 * band, h - 2 * band);
  ctx.restore();
}

function stripes(
  ctx: AnyContext2D,
  W: number,
  H: number,
  q: number,
  band: number,
  s: number,
  c: BorderColors,
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(q, q, W - 2 * q, H - 2 * q);
  ctx.rect(q + band, q + band, W - 2 * (q + band), H - 2 * (q + band));
  ctx.clip('evenodd');
  const lean = H * 0.55;
  for (let i = -2; i < (W + lean) / s + 2; i += 1) {
    const k = ((i % 4) + 4) % 4;
    if (k % 2) continue;
    ctx.fillStyle = k === 0 ? c.main : c.second;
    ctx.beginPath();
    ctx.moveTo(i * s, 0);
    ctx.lineTo(i * s + s, 0);
    ctx.lineTo(i * s + s - lean, H);
    ctx.lineTo(i * s - lean, H);
    ctx.fill();
  }
  ctx.restore();
}

/** The window's place on the stamp and the source pixels behind it, without drawing. */
export function stampWindow(style: StampStyle, label: PhotoLabel, W: number, H: number): Window {
  const p = Math.max(W, H) / 30;
  const info = designInfo(style.design);
  const place = info.markOnly ? '' : label.place;
  const date = info.markOnly ? '' : dateText(label.date);
  const cap = (both: number, one: number) => (place && date ? both : place || date ? one : 0) * p;
  switch (style.design) {
    case 'classic':
    case 'classic-postmark': {
      const pad = p * 1.25;
      return { x: pad, y: pad, w: W - 2 * pad, h: H - 2 * pad - cap(4.1, 3) };
    }
    case 'engraved': {
      const pad = p * 1.6;
      return { x: pad, y: pad, w: W - 2 * pad, h: H - 2 * pad - cap(3.9, 2.9) };
    }
    case 'modern': {
      const pad = p * 0.95;
      return { x: pad, y: pad, w: W - 2 * pad, h: H - 2 * pad };
    }
    case 'heritage':
    case 'heritage-postmark': {
      const pad = p * 2.9;
      return { x: pad, y: pad, w: W - 2 * pad, h: H - 2 * pad - cap(3.7, 2.7) };
    }
    case 'airmail': {
      const pad = p * 2.4;
      return { x: pad, y: pad, w: W - 2 * pad, h: H - 2 * pad - cap(3.5, 2.5) };
    }
  }
}

export function drawStamp(input: StampInput): AnyCanvas {
  const { source, faces, style, label, landscape, seed } = input;
  const { width: W, height: H } = stampSize(input.long, landscape);
  const long = Math.max(W, H);
  const p = long / 30;
  const info = designInfo(style.design);
  const canvas = createCanvas(W, H);
  const ctx = alphaContext2d(canvas);
  const r = rng(seed);
  const place = info.markOnly ? '' : label.place;
  const date = info.markOnly ? '' : dateText(label.date);
  const upper = date.toUpperCase();

  const path = new Path2D();
  edgePoints(W, H, p, seed).forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
  ctx.save();
  ctx.clip(path);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  const win = stampWindow(style, label, W, H);
  const crop = photoCrop(
    source.width,
    source.height,
    win.w / win.h,
    faces,
    style.position,
    style.zoom,
  );
  const picture = (img: AnyCanvas) => {
    ctx.drawImage(img, win.x, win.y, win.w, win.h);
    releaseCanvas(img);
  };
  const photo = () => picture(printedPhoto(source, crop, win.w, win.h, p));
  const base = win.y + win.h;
  ctx.textBaseline = 'middle';

  switch (style.design) {
    case 'classic':
    case 'classic-postmark': {
      photo();
      ctx.strokeStyle = 'rgba(40,32,24,.55)';
      ctx.lineWidth = p * 0.05;
      ctx.strokeRect(win.x, win.y, win.w, win.h);
      ctx.fillStyle = INK;
      if (place) {
        fitFont(ctx, place, (z) => serif(z, 600), p * 2.05, win.w * 0.96);
        drawSpaced(ctx, place, W / 2, base + p * 1.8, 0);
      }
      if (date) {
        ctx.font = serif(place ? p * 0.98 : p * 1.35, 500);
        drawSpaced(ctx, upper, W / 2, base + p * (place ? 3.5 : 1.8), p * 0.22);
      }
      break;
    }
    case 'engraved': {
      const plate = PLATES[seed % PLATES.length]!;
      const color = `rgb(${plate.join(',')})`;
      ctx.fillStyle = '#f3ecd9';
      ctx.fillRect(0, 0, W, H);
      picture(engravedPhoto(source, crop, win.w, win.h, p, plate));
      const pad = p * 1.25;
      ctx.strokeStyle = color;
      ctx.lineWidth = p * 0.14;
      ctx.strokeRect(pad, pad, W - 2 * pad, H - 2 * pad);
      ctx.lineWidth = p * 0.05;
      ctx.strokeRect(win.x, win.y, win.w, H - 2 * win.y);
      const cap = H - win.y - base;
      if (cap > 1) {
        ctx.fillStyle = color;
        ctx.fillRect(win.x, base, win.w, cap);
        ctx.fillStyle = '#f6f0e0';
        if (place) {
          const t = place.toUpperCase();
          fitFont(ctx, t, (z) => serif(z, 700), p * 1.75, win.w * 0.88, p * 0.16);
          drawSpaced(ctx, t, W / 2, base + (date ? p * 1.5 : cap / 2), p * 0.16);
        }
        if (date) {
          ctx.font = serif(place ? p : p * 1.4, 500);
          drawSpaced(ctx, upper, W / 2, base + (place ? p * 3 : cap / 2), p * 0.24);
        }
      }
      break;
    }
    case 'modern': {
      photo();
      if (place || date) {
        const top = base - win.h * 0.36;
        const g = ctx.createLinearGradient(0, top, 0, base);
        g.addColorStop(0, 'rgba(12,10,14,0)');
        g.addColorStop(1, 'rgba(12,10,14,.78)');
        ctx.fillStyle = g;
        ctx.fillRect(win.x, top, win.w, base - top);
        ctx.fillStyle = '#f7f1e3';
        ctx.textBaseline = 'alphabetic';
        const x = win.x + p * 0.9;
        if (place) {
          const t = place.toUpperCase();
          fitFont(ctx, t, display, p * 3.1, win.w * 0.88, p * 0.05);
          drawSpaced(ctx, t, x, base - p * (date ? 2.35 : 0.95), p * 0.05, 'left');
        }
        if (date) {
          ctx.font = display(place ? p * 1.35 : p * 2.2);
          drawSpaced(ctx, upper, x, base - p * 0.85, p * 0.12, 'left');
        }
      }
      break;
    }
    case 'heritage':
    case 'heritage-postmark': {
      const color = HERITAGE[seed % HERITAGE.length]!;
      ctx.fillStyle = '#f1e7cd';
      ctx.fillRect(0, 0, W, H);
      const q = p * 1.1;
      guilloche(ctx, { x: q, y: q, w: W - 2 * q, h: H - 2 * q }, p * 1.5, color, p);
      photo();
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = 'rgba(238,214,170,.55)';
      ctx.fillRect(win.x, win.y, win.w, win.h);
      ctx.restore();
      ctx.strokeStyle = color;
      ctx.lineWidth = p * 0.07;
      ctx.strokeRect(win.x, win.y, win.w, win.h);
      ctx.fillStyle = color;
      const cap = H - win.y - base;
      if (place) {
        fitFont(ctx, place, (z) => serif(z, 600, true), p * 1.9, win.w * 0.98);
        drawSpaced(ctx, place, W / 2, base + (date ? p * 1.55 : cap / 2 + p * 0.1), 0);
      }
      if (date) {
        ctx.font = serif(place ? p * 0.88 : p * 1.2, 600);
        drawSpaced(ctx, upper, W / 2, base + (place ? p * 3.05 : cap / 2 + p * 0.1), p * 0.2);
      }
      break;
    }
    case 'airmail': {
      ctx.fillStyle = '#f6f1e4';
      ctx.fillRect(0, 0, W, H);
      stripes(ctx, W, H, p * 0.9, p * 1.05, p * 1.5, input.border);
      photo();
      const cap = H - win.y - base;
      if (place) {
        const t = place.toUpperCase();
        ctx.fillStyle = textInk(input.border.main);
        fitFont(ctx, t, display, p * 2.2, win.w * 0.98, p * 0.1);
        drawSpaced(ctx, t, W / 2, base + (date ? p * 1.55 : cap / 2 + p * 0.15), p * 0.1);
      }
      if (date) {
        ctx.fillStyle = textInk(place ? input.border.second : input.border.main);
        ctx.font = display(place ? p * 1.15 : p * 1.6);
        drawSpaced(ctx, upper, W / 2, base + (place ? p * 3.05 : cap / 2 + p * 0.15), p * 0.16);
      }
      break;
    }
  }

  paperFinish(ctx, W, H, p, long, seed, r);
  if ((style.postmark ?? info.postmark) && (label.place || label.date))
    stampPostmark(ctx, canvas, input, W, H, p, win, crop, r);

  // The paper's thickness at the cut edge.
  ctx.lineJoin = 'round';
  const rim = (shift: number, color: string, line: number) => {
    ctx.save();
    ctx.translate(shift, shift);
    ctx.strokeStyle = color;
    ctx.lineWidth = line;
    ctx.stroke(path);
    ctx.restore();
  };
  rim(p * 0.035, 'rgba(255,255,255,.85)', p * 0.07);
  rim(-p * 0.04, 'rgba(80,60,35,.34)', p * 0.085);
  ctx.restore();
  return canvas;
}

/** Fibres, grain and a little ageing over everything printed. */
function paperFinish(
  ctx: AnyContext2D,
  W: number,
  H: number,
  p: number,
  long: number,
  seed: number,
  r: () => number,
) {
  ctx.save();
  ctx.lineWidth = Math.max(0.5, p * 0.012);
  const fibres = long < 1000 ? 350 : 1500;
  for (let i = 0; i < fibres; i += 1) {
    const x = r() * W;
    const y = r() * H;
    const a = r() * 7;
    const l = p * (0.12 + r() * 0.35);
    ctx.strokeStyle = r() < 0.5 ? 'rgba(255,250,235,.16)' : 'rgba(70,52,30,.10)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x + Math.cos(a) * l,
      y + Math.sin(a) * l,
      x + Math.cos(a + 0.7) * l * 1.7,
      y + Math.sin(a + 0.7) * l * 1.7,
    );
    ctx.stroke();
  }
  ctx.restore();
  const k = long / 3840;
  const s = seed % 4;
  tileOver(ctx, noiseTile(256, 120, 100 + s, 2 * k), W, H, 0.42);
  tileOver(ctx, noiseTile(64, 150, 200 + s, Math.max(2, 26 * k)), W, H, 0.16);
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, 'rgba(255,252,240,.20)');
  g.addColorStop(0.45, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(70,45,15,.13)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function stampPostmark(
  ctx: AnyContext2D,
  canvas: AnyCanvas,
  input: StampInput,
  W: number,
  H: number,
  p: number,
  win: Window,
  crop: { sx: number; sy: number; sw: number; sh: number },
  r: () => number,
) {
  const strong = !!designInfo(input.style.design).markOnly;
  const scale = strong ? 1.22 : 1;
  const inX = (p * (strong ? 7.9 : 6.8)) / W;
  const inY = (p * (strong ? 5.5 : 4.5)) / H;
  // Low corners only where no text is printed.
  const low = strong ? [{ x: 1 - inX, y: 1 - inY }] : [];
  const left = (p * (strong ? 5.6 : 4.6)) / W;
  const spots = [
    { x: 1 - inX, y: inY },
    { x: left, y: inY },
    ...low,
    ...(strong ? [{ x: left, y: 1 - inY }] : []),
  ];
  const sw = 90;
  const sh = Math.max(1, Math.round((sw * H) / W));
  const tiny = createCanvas(sw, sh);
  const t = alphaContext2d(tiny);
  t.drawImage(canvas, 0, 0, sw, sh);
  const { width, height } = input.source;
  const faces = (input.faces ?? []).map((f) => ({
    x: (win.x + ((f.x * width - crop.sx) / crop.sw) * win.w) / W,
    y: (win.y + ((f.y * height - crop.sy) / crop.sh) * win.h) / H,
    w: (((f.w * width) / crop.sw) * win.w) / W,
    h: (((f.h * height) / crop.sh) * win.h) / H,
  }));
  const spot = pickSpot(
    t.getImageData(0, 0, sw, sh).data,
    sw,
    sh,
    spots,
    (p * 3.9 * scale) / W,
    faces,
  );
  releaseCanvas(tiny);
  const mark = drawPostmark(
    p * scale,
    input.label,
    input.seed + 9,
    spot.pale ? '#f4ecda' : '#1d1b22',
    strong,
  );
  ctx.save();
  ctx.globalCompositeOperation = spot.pale ? 'source-over' : 'multiply';
  ctx.globalAlpha = spot.pale ? 0.94 : 0.9;
  ctx.translate(spot.x * W, spot.y * H);
  ctx.rotate(-0.2 + r() * 0.16);
  ctx.drawImage(mark.canvas, -mark.centre, -mark.centre);
  ctx.restore();
  releaseCanvas(mark.canvas);
}
