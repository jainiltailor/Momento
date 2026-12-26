/**
 * Reads the edit of a reference reel from small frames sampled about ten
 * times a second: where it cuts, how each cut looks (flash, dip, blur, whip,
 * fade), how the camera moves in each shot, the colour look, where text sits
 * and how it comes in, held cut-outs, split screens and the ending. Only the
 * structure is read: no words, faces or footage are kept. Pure.
 */
import type { Camera } from '../story/design/types.ts';
import type { LookMood } from '../../lib/render/recipe.ts';
import type { ShotLayout, Transition } from '../story/plan.ts';

export interface RefFrame {
  /** Seconds. */
  t: number;
  /** RGBA, w x h. */
  data: Uint8ClampedArray;
}

export interface RefText {
  /** Centre and height of the text box, 0..1 of the frame. */
  y: number;
  x: number;
  size: number;
  /** It grew letter by letter or word by word. */
  builds: boolean;
}

export interface RefShot {
  start: number;
  end: number;
  /** How this shot comes in. */
  transition: Transition;
  /** We could tell what the transition was (else it is our nearest guess). */
  sure: boolean;
  camera: Camera;
  layout: ShotLayout;
  shake: boolean;
  text?: RefText;
  /** The subject stays put while the rest changes, then the whole photo lands. */
  reveal?: boolean;
}

export interface RefEdit {
  duration: number;
  shots: RefShot[];
  mood: LookMood;
  /** Starts in black and white. */
  bwOpening: boolean;
  /** Ends on a bright flash or a light bar. */
  flashEnding: boolean;
  /** The last frame matches the first: it loops. */
  loops: boolean;
}

const BINS = 4;

function lum(d: Uint8ClampedArray, i: number) {
  return (0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!) / 255;
}

interface Stats {
  hist: Float32Array;
  mean: number;
  sat: number;
  warm: number;
  sharp: number;
  /** Gradient energy across rows and down columns (streak direction). */
  gx: number;
  gy: number;
}

export function frameStats(f: RefFrame, w: number, h: number): Stats {
  const d = f.data;
  const hist = new Float32Array(BINS ** 3);
  let mean = 0;
  let sat = 0;
  let warm = 0;
  let gx = 0;
  let gy = 0;
  let lap = 0;
  const n = w * h;
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const r = d[i]!;
      const g = d[i + 1]!;
      const b = d[i + 2]!;
      hist[((r * BINS) >> 8) * BINS * BINS + ((g * BINS) >> 8) * BINS + ((b * BINS) >> 8)]! +=
        1 / n;
      const l = lum(d, i);
      mean += l / n;
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      sat += (mx ? (mx - mn) / mx : 0) / n;
      warm += (r - b) / 255 / n;
      if (x > 0 && y > 0 && x < w - 1 && y < h - 1) {
        const lx = lum(d, i + 4) - lum(d, i - 4);
        const ly = lum(d, i + w * 4) - lum(d, i - w * 4);
        gx += Math.abs(lx);
        gy += Math.abs(ly);
        lap += Math.abs(
          4 * l - lum(d, i + 4) - lum(d, i - 4) - lum(d, i + w * 4) - lum(d, i - w * 4),
        );
      }
    }
  return { hist, mean, sat, warm, sharp: lap / n, gx: gx / n, gy: gy / n };
}

function histDist(a: Float32Array, b: Float32Array) {
  let s = 0;
  for (let i = 0; i < a.length; i += 1) s += Math.abs(a[i]! - b[i]!);
  return s / 2;
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)]! : 0;
};

/** Frame indexes where a new shot starts. */
export function findCuts(stats: Stats[]): number[] {
  const d = stats.map((s, i) => (i ? histDist(s.hist, stats[i - 1]!.hist) : 0));
  const base = median(d.slice(1));
  const cuts: number[] = [];
  for (let i = 1; i < d.length; i += 1) {
    const big = d[i]! > Math.max(0.22, base * 4);
    // Brightness jumps (flashes, dips) count as one event.
    if (big && (cuts.length === 0 || i - cuts.at(-1)! >= 2)) cuts.push(i);
  }
  return cuts;
}

/** Global shift between two small grey frames, by trying offsets (pixels). */
function shiftBetween(a: Float32Array, b: Float32Array, w: number, h: number) {
  let best = { dx: 0, dy: 0, e: Infinity };
  for (let dy = -3; dy <= 3; dy += 1)
    for (let dx = -3; dx <= 3; dx += 1) {
      let e = 0;
      let c = 0;
      for (let y = 4; y < h - 4; y += 2)
        for (let x = 4; x < w - 4; x += 2) {
          const v = a[y * w + x]! - b[(y + dy) * w + (x + dx)]!;
          e += v * v;
          c += 1;
        }
      e /= c;
      if (e < best.e) best = { dx, dy, e };
    }
  return best;
}

/** Zoom between two grey frames: the scale (0.94..1.06) that best maps a onto b. */
function zoomBetween(a: Float32Array, b: Float32Array, w: number, h: number) {
  let best = { s: 1, e: Infinity };
  for (let s = 0.9; s <= 1.101; s += 0.01) {
    let e = 0;
    let c = 0;
    for (let y = 6; y < h - 6; y += 2)
      for (let x = 6; x < w - 6; x += 2) {
        const sx = Math.round((x - w / 2) / s + w / 2);
        const sy = Math.round((y - h / 2) / s + h / 2);
        if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
        const v = a[sy * w + sx]! - b[y * w + x]!;
        e += v * v;
        c += 1;
      }
    e /= Math.max(1, c);
    if (e < best.e) best = { s, e };
  }
  return best.s;
}

function grey(f: RefFrame, w: number, h: number) {
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i += 1) g[i] = lum(f.data, i * 4);
  return g;
}

function cameraOf(frames: RefFrame[], w: number, h: number): { camera: Camera; shake: boolean } {
  if (frames.length < 3) return { camera: 'still', shake: false };
  const g = frames.map((f) => grey(f, w, h));
  let zoom = 1;
  let sx = 0;
  let sy = 0;
  let jitter = 0;
  let lastDx = 0;
  // Compare frames a few apart: slow moves are too small between neighbours.
  const gap = Math.max(1, Math.min(4, Math.floor((g.length - 1) / 2)));
  for (let i = gap; i < g.length; i += gap) {
    zoom *= zoomBetween(g[i - gap]!, g[i]!, w, h);
    const s = shiftBetween(g[i - gap]!, g[i]!, w, h);
    sx += s.dx;
    sy += s.dy;
    if (i > 1 && Math.sign(s.dx) !== Math.sign(lastDx) && Math.abs(s.dx) >= 2) jitter += 1;
    lastDx = s.dx;
  }
  const shake = jitter >= Math.max(2, (g.length - 1) * 0.4);
  if (zoom > 1.05) return { camera: zoom > 1.18 && g.length <= 6 ? 'punch' : 'push', shake };
  if (zoom < 0.95) return { camera: 'pull', shake };
  if (Math.abs(sx) >= Math.max(3, Math.abs(sy) * 1.5))
    return { camera: sx < 0 ? 'panLeft' : 'panRight', shake };
  if (Math.abs(sy) >= 3) return { camera: sy < 0 ? 'panUp' : 'panDown', shake };
  return { camera: zoom > 1.01 ? 'drift' : 'still', shake };
}

/** How the shot starting at frame `i` came in. */
function transitionAt(stats: Stats[], i: number): { transition: Transition; sure: boolean } {
  const win = stats.slice(Math.max(0, i - 3), Math.min(stats.length, i + 3));
  const before = stats[Math.max(0, i - 4)]!;
  const after = stats[Math.min(stats.length - 1, i + 3)]!;
  const base = (before.mean + after.mean) / 2;
  const maxL = Math.max(...win.map((s) => s.mean));
  const minL = Math.min(...win.map((s) => s.mean));
  const minSharp = Math.min(...win.map((s) => s.sharp));
  const sharpBase = Math.min(before.sharp, after.sharp);
  if (maxL > Math.max(0.75, base + 0.28)) return { transition: 'flash', sure: true };
  if (minL < 0.07 && base > 0.18) return { transition: 'dip', sure: true };
  if (minSharp < sharpBase * 0.45) {
    const s = win.find((x) => x.sharp === minSharp)!;
    if (s.gy < s.gx * 0.6) return { transition: 'whipUp', sure: true };
    if (s.gx < s.gy * 0.6) return { transition: 'whip', sure: true };
    return { transition: 'zoomblur', sure: true };
  }
  // A gradual change over several frames: a fade.
  const d = stats
    .slice(Math.max(1, i - 3), i + 1)
    .map((s, k, a) => (k ? histDist(s.hist, a[k - 1]!.hist) : 0));
  if (d.filter((x) => x > 0.06).length >= 3) return { transition: 'fade', sure: true };
  return { transition: 'cut', sure: true };
}

/** Text overlays: bright, crisp pixels that stay put while the shot moves under them. */
function textOf(frames: RefFrame[], w: number, h: number): RefText | undefined {
  if (frames.length < 3) return undefined;
  const boxes: Array<{ x0: number; x1: number; y0: number; y1: number; n: number }> = [];
  for (let k = 1; k < frames.length; k += 1) {
    const a = frames[k - 1]!.data;
    const b = frames[k]!.data;
    let x0 = w;
    let x1 = -1;
    let y0 = h;
    let y1 = -1;
    let n = 0;
    for (let y = 2; y < h - 2; y += 1)
      for (let x = 2; x < w - 2; x += 1) {
        const i = (y * w + x) * 4;
        const l = lum(b, i);
        if (l < 0.85) continue;
        const still = Math.abs(l - lum(a, i)) < 0.03;
        const edge = Math.abs(l - lum(b, i + 8)) > 0.3 || Math.abs(l - lum(b, i + w * 8)) > 0.3;
        if (!still || !edge) continue;
        n += 1;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    boxes.push({ x0, x1, y0, y1, n });
  }
  const found = boxes.filter((b) => b.n >= 6 && b.y1 - b.y0 < h * 0.25);
  if (found.length < Math.max(2, boxes.length * 0.4)) return undefined;
  const last = found.at(-1)!;
  const first = found[0]!;
  const widthGrew = last.x1 - last.x0 > (first.x1 - first.x0) * 1.6 && last.n > first.n * 1.6;
  return {
    x: (last.x0 + last.x1) / 2 / w,
    y: (last.y0 + last.y1) / 2 / h,
    size: Math.max(0.03, (last.y1 - last.y0 + 1) / w),
    builds: widthGrew,
  };
}

/** A straight seam across the frame: two or three photos side by side. */
function layoutOf(f: RefFrame, w: number, h: number): ShotLayout {
  const g = grey(f, w, h);
  const rowJump = (y: number) => {
    let s = 0;
    for (let x = 0; x < w; x += 1) s += Math.abs(g[y * w + x]! - g[(y - 1) * w + x]!);
    return s / w;
  };
  const colJump = (x: number) => {
    let s = 0;
    for (let y = 0; y < h; y += 1) s += Math.abs(g[y * w + x]! - g[y * w + x - 1]!);
    return s / h;
  };
  const avgRow = median(Array.from({ length: h - 2 }, (_, k) => rowJump(k + 1)));
  const avgCol = median(Array.from({ length: w - 2 }, (_, k) => colJump(k + 1)));
  const seamRow = [0.49, 0.5, 0.51].some(
    (p) => rowJump(Math.round(h * p)) > Math.max(0.12, avgRow * 5),
  );
  const seam3 = [1 / 3, 2 / 3].every(
    (p) => colJump(Math.round(w * p)) > Math.max(0.12, avgCol * 5),
  );
  const seamCol = colJump(Math.round(w / 2)) > Math.max(0.12, avgCol * 5);
  if (seamRow && seamCol) return 'grid4';
  if (seam3) return 'split3';
  if (seamRow) return 'split2';
  return 'single';
}

/** A middle region that stays the same over quick cuts, while the rest changes. */
function heldMiddle(a: RefFrame, b: RefFrame, w: number, h: number): boolean {
  let inSame = 0;
  let inN = 0;
  let outDiff = 0;
  let outN = 0;
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const d = Math.abs(lum(a.data, i) - lum(b.data, i));
      const mid = x > w * 0.3 && x < w * 0.7 && y > h * 0.25 && y < h * 0.8;
      if (mid) {
        inN += 1;
        if (d < 0.05) inSame += 1;
      } else {
        outN += 1;
        outDiff += d;
      }
    }
  return inSame / inN > 0.18 && outDiff / outN > 0.12;
}

export function analyseReference(
  frames: RefFrame[],
  w: number,
  h: number,
  duration: number,
): RefEdit {
  if (frames.length < 4)
    return {
      duration,
      shots: [
        {
          start: 0,
          end: duration,
          transition: 'fade',
          sure: false,
          camera: 'push',
          layout: 'single',
          shake: false,
        },
      ],
      mood: 'clean',
      bwOpening: false,
      flashEnding: false,
      loops: false,
    };
  const stats = frames.map((f) => frameStats(f, w, h));
  // A flash or a dip is one cut, not two: drop a cut that follows a bright or dark moment.
  // (Also the fade up from black at the very start.)
  const cuts = findCuts(stats).filter((c, k, all) => {
    const prev = all[k - 1] ?? 0;
    if (c - prev > 6) return true;
    const between = stats.slice(prev, c);
    return !between.every((x) => x.mean > 0.7 || x.mean < 0.09);
  });
  const starts = [0, ...cuts];
  const shots: RefShot[] = starts.map((s, k) => {
    const e = k + 1 < starts.length ? starts[k + 1]! : frames.length;
    const part = frames.slice(s, e);
    const tr = k === 0 ? { transition: 'fade' as Transition, sure: true } : transitionAt(stats, s);
    const cam = cameraOf(part, w, h);
    const mid = part[Math.floor(part.length / 2)] ?? part[0]!;
    return {
      start: +frames[s]!.t.toFixed(3),
      end: +(k + 1 < starts.length ? frames[starts[k + 1]!]!.t : duration).toFixed(3),
      ...tr,
      camera: cam.camera,
      shake: cam.shake,
      layout: layoutOf(mid, w, h),
      ...(textOf(part, w, h) ? { text: textOf(part, w, h)! } : {}),
    };
  });
  // Held cut-outs: two or more quick cuts that keep the middle, followed by a shot.
  for (let k = 1; k + 1 < shots.length; k += 1) {
    const a = frames[starts[k]!]!;
    const b = frames[Math.min(frames.length - 1, starts[k + 1]!)]!;
    if (shots[k]!.end - shots[k]!.start < 0.5 && heldMiddle(a, b, w, h))
      shots[k + 1]!.reveal = true;
  }
  const sat = median(stats.map((s) => s.sat));
  const mean = median(stats.map((s) => s.mean));
  const warm = median(stats.map((s) => s.warm));
  const mood: LookMood =
    sat < 0.08
      ? 'mono'
      : sat > 0.45
        ? 'vibrant'
        : warm > 0.08 && sat < 0.3
          ? 'vintage'
          : mean > 0.62 && sat < 0.3
            ? 'pastel'
            : 'clean';
  const openSat = stats.slice(0, 3).map((s) => s.sat);
  const laterSat = stats.slice(3, 10).map((s) => s.sat);
  const bwOpening = median(openSat) < 0.08 && median(laterSat) > 0.15;
  const tail = stats.slice(-5);
  const flashEnding = Math.max(...tail.map((s) => s.mean)) > Math.max(0.75, mean + 0.25);
  // Loops: the end matches the start (not just both fading to black).
  const a = stats[Math.min(stats.length - 1, 4)]!;
  const z = stats.at(-1)!;
  const loops = a.mean > 0.1 && z.mean > 0.1 && histDist(a.hist, z.hist) < 0.15 && shots.length > 2;
  return { duration, shots, mood, bwOpening, flashEnding, loops };
}
