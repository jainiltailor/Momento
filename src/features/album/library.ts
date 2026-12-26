/**
 * The album layout library: 100+ page layouts for 1 to 9 photos, made by
 * rule rather than drawn one by one. Families: grids, a hero with
 * thumbnails, film strips, mosaics (photos split again and again), magazine
 * pages (a full-bleed photo with insets) and scrapbook clusters (tilted,
 * overlapping polaroids). Each layout is in 0..1 of the page's content area.
 * Pure.
 */
import type { AlbumStyle } from '../context/context.ts';

export type Rect = [number, number, number, number];
/** Scrapbook: centre x, centre y, width, (unused), rotation in degrees. */
export type Spot = [number, number, number, number, number];

export type Family = 'grid' | 'hero' | 'strip' | 'mosaic' | 'magazine' | 'scrapbook' | 'bleed';

export interface Layout {
  id: string;
  family: Family;
  /** Rects for every family but scrapbook, which uses spots. */
  slots: Array<Rect | Spot>;
}

const G = 0.03;

function gridRects(rows: number[], gap = G): Rect[] {
  // rows: photos in each row, top to bottom.
  const out: Rect[] = [];
  const h = (1 - gap * (rows.length - 1)) / rows.length;
  rows.forEach((n, r) => {
    const w = (1 - gap * (n - 1)) / n;
    for (let c = 0; c < n; c += 1) out.push([c * (w + gap), r * (h + gap), w, h]);
  });
  return out;
}

function transpose(rects: Rect[]): Rect[] {
  return rects.map(([x, y, w, h]) => [y, x, h, w]);
}

/** Every way to put n photos in 1..3 rows of 1..4. */
function rowSplits(n: number): number[][] {
  const out: number[][] = [];
  const rec = (left: number, rows: number[]) => {
    if (left === 0) {
      if (rows.length <= 3) out.push(rows);
      return;
    }
    if (rows.length >= 3) return;
    for (let k = 1; k <= Math.min(4, left); k += 1) rec(left - k, [...rows, k]);
  };
  rec(n, []);
  // Rows that differ by at most two photos look tidy.
  return out.filter((r) => Math.max(...r) - Math.min(...r) <= 2);
}

/** Splits a box again and again: a mosaic. `dirs` and `ratios` vary the look. */
function mosaic(n: number, seed: number, gap = G): Rect[] {
  const boxes: Rect[] = [[0, 0, 1, 1]];
  let k = 0;
  while (boxes.length < n) {
    // Split the biggest box, along its longer side (or across, now and then).
    boxes.sort((a, b) => b[2] * b[3] - a[2] * a[3]);
    const [x, y, w, h] = boxes.shift()!;
    const ratio = [0.5, 0.62, 0.38, 0.55, 0.45][(seed + k) % 5]!;
    const across = (seed >> k) & 1 ? w > h * 1.4 : w >= h;
    if (across) {
      const w1 = w * ratio - gap / 2;
      boxes.push([x, y, w1, h], [x + w1 + gap, y, w - w1 - gap, h]);
    } else {
      const h1 = h * ratio - gap / 2;
      boxes.push([x, y, w, h1], [x, y + h1 + gap, w, h - h1 - gap]);
    }
    k += 1;
  }
  return boxes.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

function hero(n: number, where: 'top' | 'left' | 'centre' | 'bottom', gap = G): Rect[] {
  const rest = n - 1;
  if (where === 'centre' && rest === 4)
    return [
      [0.22, 0.22, 0.56, 0.56],
      [0, 0, 0.2, 0.2],
      [0.8, 0, 0.2, 0.2],
      [0, 0.8, 0.2, 0.2],
      [0.8, 0.8, 0.2, 0.2],
    ];
  const big = rest <= 2 ? 0.62 : rest <= 4 ? 0.6 : 0.52;
  const thumbsRows = rest <= 4 ? 1 : 2;
  const perRow = Math.ceil(rest / thumbsRows);
  const thumbs: Rect[] = [];
  const th = (1 - big - gap - gap * (thumbsRows - 1)) / thumbsRows;
  for (let r = 0; r < thumbsRows; r += 1) {
    const inRow = Math.min(perRow, rest - r * perRow);
    const tw = (1 - gap * (inRow - 1)) / inRow;
    for (let c = 0; c < inRow; c += 1)
      thumbs.push([c * (tw + gap), big + gap + r * (th + gap), tw, th]);
  }
  const top: Rect[] = [[0, 0, 1, big], ...thumbs];
  if (where === 'top') return top;
  if (where === 'bottom') return top.map(([x, y, w, h]) => [x, 1 - y - h, w, h]);
  return transpose(top);
}

function strip(n: number, vertical: boolean, gap = G * 0.7): Rect[] {
  const rows = Array.from({ length: n }, () => 1);
  const r = gridRects(rows, gap);
  return vertical ? r : transpose(r);
}

function magazine(n: number, v: number): Rect[] {
  // A full-bleed photo with insets along one edge (the rest of the page is the photo).
  const out: Rect[] = [[0, 0, 1, 1]];
  const s = n <= 2 ? 0.34 : 0.26;
  for (let i = 1; i < n; i += 1) {
    const k = i - 1;
    if (v === 0) out.push([0.06 + k * (s + 0.03), 0.66, s, s * 0.78]);
    else if (v === 1) out.push([0.66, 0.06 + k * (s + 0.03), s * 0.9, s]);
    else out.push([0.06, 0.06 + k * (s + 0.03), s * 0.9, s]);
  }
  return out;
}

/** Overlapping, tilted polaroids in a loose cluster. */
function scrapbook(n: number, seed: number): Spot[] {
  const cols = n <= 2 ? 1 : n <= 4 ? 2 : 3;
  const rows = Math.ceil(n / cols);
  const w = Math.min(0.64, 1.15 / cols) * (n >= 7 ? 0.95 : 1);
  const out: Spot[] = [];
  for (let i = 0; i < n; i += 1) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const inRow = Math.min(cols, n - r * cols);
    const cx = (c + 0.5 + (cols - inRow) / 2) / cols;
    const cy = (r + 0.5) / rows;
    const j = (seed * 7 + i * 13) % 11;
    out.push([
      Math.min(0.85, Math.max(0.15, cx + (j - 5) * 0.012)),
      Math.min(0.85, Math.max(0.15, cy + (((j * 3) % 7) - 3) * 0.012)),
      w,
      0,
      ((j % 2 ? 1 : -1) * (2 + (j % 5))) as number,
    ]);
  }
  return out;
}

function make(): Layout[] {
  const out: Layout[] = [];
  const add = (family: Family, slots: Array<Rect | Spot>, tag: string | number) =>
    out.push({ id: `${family}-${slots.length}-${tag}`, family, slots });
  add('bleed', [[0, 0, 1, 1]], 0);
  for (let n = 1; n <= 9; n += 1) {
    rowSplits(n)
      .slice(0, 4)
      .forEach((rows, i) => {
        add('grid', gridRects(rows), `r${i}`);
        if (n > 1 && rows.length > 1) add('grid', transpose(gridRects(rows)), `c${i}`);
      });
    if (n >= 2 && n <= 7)
      (['top', 'left', 'bottom', 'centre'] as const).forEach((w) => {
        if (w === 'centre' && n !== 5) return;
        add('hero', hero(n, w), w);
      });
    if (n >= 2 && n <= 5) {
      add('strip', strip(n, true), 'v');
      add('strip', strip(n, false), 'h');
    }
    if (n >= 3) for (let s = 0; s < 6; s += 1) add('mosaic', mosaic(n, s * 5 + n), s);
    if (n >= 1 && n <= 4)
      for (let v = 0; v < (n === 1 ? 1 : 3); v += 1) add('magazine', magazine(n, v), v);
    if (n >= 2) for (let s = 0; s < 2; s += 1) add('scrapbook', scrapbook(n, s + n), s);
  }
  // Drop exact duplicates (the same rects from two rules).
  const seen = new Set<string>();
  return out.filter((l) => {
    const k =
      l.family === 'scrapbook'
        ? l.id
        : JSON.stringify(l.slots.map((s) => s.map((v) => +v.toFixed(3))));
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export const LAYOUTS: Layout[] = make();

/** Which families each album style draws from. */
export const STYLE_FAMILIES: Record<AlbumStyle, Family[]> = {
  classic: ['grid', 'hero', 'strip', 'mosaic'],
  magazine: ['bleed', 'magazine', 'hero', 'mosaic', 'grid'],
  collage: ['scrapbook'],
};

/** Layouts for n photos in a style. */
export function layoutsFor(style: AlbumStyle, n: number): Layout[] {
  const fams = STYLE_FAMILIES[style];
  return LAYOUTS.filter((l) => l.slots.length === n && fams.includes(l.family));
}
