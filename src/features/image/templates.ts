/**
 * Story image templates: 9:16 pages (1080 × 1920 and up) built as recipes,
 * so they render, edit and undo like posts and album pages. Text and faces
 * stay inside Instagram's safe zone: about 250 px clear at the top (profile
 * name, progress bars) and at the bottom (reply bar) of a 1920 px story.
 */
import type { Occasion } from '../context/context.ts';
import type { MidItem, PageArt } from '../../lib/render/art.ts';
import type { Cell, FontId, Look, Page, Sticker, TextBox } from '../../lib/render/recipe.ts';

/** Story width / height. */
export const STORY_ASPECT = 9 / 16;
/** The safe zone, as shares of the height: 250 / 1920 clear at each end. */
export const SAFE_TOP = 250 / 1920;
export const SAFE_BOTTOM = 1 - 250 / 1920;

export type ImageFamily =
  | 'single'
  | 'grid'
  | 'dump'
  | 'frames'
  | 'scrapbook'
  | 'film'
  | 'editorial'
  | 'text'
  | 'occasion'
  | 'versus'
  | 'cutout'
  | 'set'
  | 'cover';

export interface ImageContext {
  /** Photo ids, best first. */
  ids: string[];
  /** Width / height of each photo (1 when unknown). */
  aspects: number[];
  title: string;
  subtitle: string;
  /** e.g. "12 Mar 2026" or "Mar 2026". */
  date: string;
  place: string;
  occasion: Occasion;
  /** People named in the context, e.g. the birthday person. */
  names: string[];
  /** Colours taken from the photos, strongest first (hex). */
  colors: string[];
  look: Look;
  seed: number;
}

export interface ImageTemplate {
  id: string;
  name: string;
  family: ImageFamily;
  /** How many photos it takes. */
  min: number;
  max: number;
  /** Occasions it suits especially well. */
  occasions?: Occasion[];
  description: string;
  build: (c: ImageContext) => Page;
  /** A set of frames posted one after another (a ZIP); `build` gives the first. */
  buildSet?: (c: ImageContext) => Page[];
  /** Needs the subject cut out of its photo. */
  cutout?: boolean;
}

const A = STORY_ASPECT;
const INK = '#1c2152';
const PAPER = '#fbf6ec';

function rng(seed: number) {
  let s = seed >>> 0 || 7;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/** Mix a hex colour with white (t > 0) or black (t < 0). */
export function shade(hex: string, t: number): string {
  const n = Number.parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) =>
    Math.round(t >= 0 ? v + (255 - v) * t : v * (1 + t)),
  );
  return `#${ch.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function lum(hex: string): number {
  const n = Number.parseInt(hex.replace('#', '').slice(0, 6), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

/** Ink that reads on this colour. */
export function inkOn(hex: string): string {
  return lum(hex) > 0.58 ? INK : '#fffaf0';
}

const main = (c: ImageContext) => c.colors[0] ?? '#e8577b';
const second = (c: ImageContext) => c.colors[1] ?? shade(main(c), -0.35);
const titleOf = (c: ImageContext, fallback: string) => c.title || fallback;
const subOf = (c: ImageContext) => c.subtitle || [c.place, c.date].filter(Boolean).join(' · ');

function page(c: ImageContext, background: string, extra: Partial<Page> = {}): Page {
  return { cells: [], background, margin: 0, gap: 0, look: c.look, ...extra };
}

function cell(
  id: string | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  extra: Partial<Cell> = {},
): Cell[] {
  return id ? [{ itemId: id, x, y, w, h, frame: 'none', ...extra }] : [];
}

function box(
  id: string,
  text: string,
  x: number,
  y: number,
  size: number,
  font: FontId,
  color: string,
  extra: Partial<TextBox> = {},
): TextBox[] {
  if (!text.trim()) return [];
  // Shrink long words to fit across the page (a line is about 90% wide, less off-centre).
  const room = 2 * Math.min(x, 1 - x) * 0.92;
  const fitted = Math.min(size, room / Math.max(1, text.length * CHAR[font]));
  return [{ id, text, x, y, size: Math.round(fitted * 1000) / 1000, font, color, ...extra }];
}

/** Average glyph width as a share of the font size, per font. */
const CHAR: Record<FontId, number> = {
  display: 0.4,
  bold: 0.62,
  sans: 0.54,
  serif: 0.5,
  script: 0.42,
  mono: 0.62,
};

/** A title and an optional line under it, centred on y. */
function titled(
  c: ImageContext,
  y: number,
  color: string,
  opts: { font?: FontId; size?: number; fallback?: string; pill?: boolean; sub?: boolean } = {},
): TextBox[] {
  const size = opts.size ?? 0.1;
  const title = titleOf(c, opts.fallback ?? '');
  const sub = opts.sub === false ? '' : subOf(c);
  const subY = y + size * A * (title ? 1.05 : 0);
  return [
    ...box('title', title, 0.5, y, size, opts.font ?? 'display', color, { pill: opts.pill }),
    ...box('subtitle', sub, 0.5, subY, 0.04, 'sans', color, { pill: opts.pill }),
  ];
}

/** Evenly spaced rows and columns inside an area (shares of the page). */
function grid(
  ids: string[],
  cols: number,
  rows: number,
  area: { x: number; y: number; w: number; h: number },
  gap: number,
  extra: Partial<Cell> = {},
): Cell[] {
  const gx = gap;
  const gy = gap * A;
  const w = (area.w - gx * (cols - 1)) / cols;
  const h = (area.h - gy * (rows - 1)) / rows;
  return ids
    .slice(0, cols * rows)
    .flatMap((id, i) =>
      cell(
        id,
        area.x + (i % cols) * (w + gx),
        area.y + Math.floor(i / cols) * (h + gy),
        w,
        h,
        extra,
      ),
    );
}

/** A box of a given photo aspect, `w` wide, centred on (x, y). */
function fitBox(aspect: number, x: number, y: number, w: number) {
  const h = (w / aspect) * A;
  return { x: x - w / 2, y: y - h / 2, w, h };
}

const tape = (x: number, y: number, w: number, rot: number, color: string): MidItem => ({
  kind: 'tape',
  x,
  y,
  w,
  rot,
  color,
});

const doodle = (
  shape: 'star' | 'heart' | 'arrow' | 'swirl' | 'sparkle' | 'squiggle',
  x: number,
  y: number,
  size: number,
  rot: number,
  color: string,
): MidItem => ({ kind: 'doodle', shape, x, y, size, rot, color });

const sticker = (
  id: string,
  shape: NonNullable<Sticker['shape']>,
  x: number,
  y: number,
  size: number,
  color: string,
  extra: Partial<Sticker> = {},
): Sticker => ({ id, kind: 'shape', shape, x, y, size, color, ...extra });

/** Scattered, overlapping photos (dump, pile, circles). Deterministic from the seed. */
function scatter(
  c: ImageContext,
  n: number,
  area: { top: number; bottom: number },
  width: number,
  extra: (i: number) => Partial<Cell>,
): Cell[] {
  const r = rng(c.seed * 31 + n);
  const ids = c.ids.slice(0, n);
  const cols = n <= 3 ? 1 : n <= 6 ? 2 : 3;
  const rows = Math.ceil(ids.length / cols);
  const span = area.bottom - area.top;
  return ids.flatMap((id, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx =
      (col + 0.5) / cols + (r() - 0.5) * (0.16 / cols) + (cols === 1 ? (r() - 0.5) * 0.12 : 0);
    const cy = area.top + ((row + 0.5) / rows) * span + (r() - 0.5) * (span / rows) * 0.2;
    const asp = Math.min(1.5, Math.max(0.7, c.aspects[i] ?? 1));
    const b = fitBox(asp, cx, cy, width * (0.92 + r() * 0.16));
    return cell(id, b.x, b.y, b.w, b.h, { rotate: Math.round((r() - 0.5) * 16), ...extra(i) });
  });
}

// ---------------------------------------------------------------------------

export const TEMPLATES: ImageTemplate[] = [
  // Single photo ---------------------------------------------------------------
  {
    id: 'full-bleed',
    name: 'Full screen',
    family: 'single',
    min: 1,
    max: 1,
    description: 'Your best photo edge to edge, with the title low in the safe zone',
    build: (c) =>
      page(c, '#000', {
        cells: cell(c.ids[0], 0, 0, 1, 1),
        boxes: titled(c, 0.76, '#ffffff', { size: 0.12 }),
      }),
  },
  {
    id: 'colour-frame',
    name: 'Framed on colour',
    family: 'single',
    min: 1,
    max: 1,
    description: 'A simple frame on a colour taken from the photo',
    build: (c) => {
      const bg = shade(main(c), 0.55);
      const b = fitBox(Math.min(1, c.aspects[0] ?? 0.8), 0.5, 0.46, 0.78);
      return page(c, bg, {
        cells: cell(c.ids[0], b.x, b.y, b.w, b.h, { frame: 'border' }),
        boxes: titled(c, Math.min(0.82, b.y + b.h + 0.05), inkOn(bg), {
          font: 'serif',
          size: 0.065,
        }),
      });
    },
  },
  {
    id: 'arch',
    name: 'Arch',
    family: 'single',
    min: 1,
    max: 1,
    occasions: ['wedding', 'anniversary', 'baby'],
    description: 'An arched photo with a quiet caption underneath',
    build: (c) =>
      page(c, PAPER, {
        texture: 'linen',
        cells: cell(c.ids[0], 0.14, 0.17, 0.72, 0.5, { shape: 'arch' }),
        boxes: titled(c, 0.74, INK, { font: 'serif', size: 0.075 }),
      }),
  },
  {
    id: 'polaroid-single',
    name: 'One polaroid',
    family: 'frames',
    min: 1,
    max: 1,
    description: 'A taped polaroid with a handwritten line',
    build: (c) => {
      const bg = shade(main(c), 0.7);
      return page(c, bg, {
        texture: 'paper',
        cells: cell(c.ids[0], 0.13, 0.22, 0.74, 0.5, {
          frame: 'polaroid',
          rotate: -3,
          caption: titleOf(c, subOf(c)),
        }),
        art: { mid: [tape(0.5, 0.215, 0.26, -6, shade(second(c), 0.3))] },
        boxes: box('subtitle', c.title ? subOf(c) : '', 0.5, 0.8, 0.045, 'script', INK),
      });
    },
  },
  {
    id: 'magazine',
    name: 'Magazine cover',
    family: 'editorial',
    min: 1,
    max: 1,
    description: 'A full photo under a big masthead, with cover lines',
    build: (c) => {
      const mast = (c.title || c.place || 'MOMENTS').toUpperCase().slice(0, 14);
      return page(c, '#000', {
        cells: cell(c.ids[0], 0, 0, 1, 1, { front: true }),
        boxes: [
          ...box('title', mast, 0.5, 0.205, mast.length > 8 ? 0.15 : 0.22, 'display', '#ffffff'),
          ...box(
            'issue',
            (c.date || c.subtitle).toUpperCase(),
            0.5,
            0.145,
            0.03,
            'sans',
            '#ffffff',
          ),
          ...box('line1', 'the edit', 0.2, 0.7, 0.05, 'script', '#ffffff'),
          ...box('line2', 'MOMENTS WORTH', 0.24, 0.74, 0.04, 'bold', '#ffffff'),
          ...box('line3', 'KEEPING', 0.17, 0.765, 0.04, 'bold', main(c)),
        ],
      });
    },
  },
  {
    id: 'postcard',
    name: 'Postcard',
    family: 'editorial',
    min: 1,
    max: 2,
    occasions: ['trip'],
    description: 'A stamped postcard: "greetings from" the place you went',
    build: (c) => {
      const where = c.place || c.title || 'somewhere lovely';
      const b = fitBox(1.35, 0.5, 0.42, 0.84);
      return page(c, shade(main(c), 0.75), {
        texture: 'paper',
        ornament: 'stamp',
        accent: shade(second(c), -0.2),
        stampText: (c.place || c.date || 'MOMENTO').toUpperCase(),
        cells: [
          ...cell(c.ids[0], b.x, b.y, b.w, b.h, { frame: 'border', rotate: -2 }),
          ...cell(c.ids[1], 0.52, 0.6, 0.38, 0.17, { frame: 'border', rotate: 5 }),
        ],
        boxes: [
          ...box('greet', 'greetings from', 0.5, 0.22, 0.06, 'script', INK),
          ...box(
            'title',
            where,
            0.5,
            c.ids[1] ? 0.82 : 0.7,
            where.length > 10 ? 0.1 : 0.14,
            'display',
            INK,
          ),
        ],
      });
    },
  },
  {
    id: 'ticket',
    name: 'Ticket',
    family: 'editorial',
    min: 1,
    max: 1,
    occasions: ['trip', 'party', 'festival'],
    description: 'A boarding pass or gig ticket, with the photo as the picture',
    build: (c) => {
      const bg = shade(main(c), -0.55);
      return page(c, bg, {
        cells: cell(c.ids[0], 0.1, 0.16, 0.8, 0.44, { shape: 'rounded' }),
        art: {
          mid: [{ kind: 'torn', x: 0.5, y: 0.71, w: 0.8, h: 0.2, rot: 0, color: PAPER }],
        },
        boxes: [
          ...box('admit', 'ADMIT ONE', 0.5, 0.635, 0.035, 'mono', '#ffffff'),
          ...box('title', titleOf(c, c.place || 'the best day'), 0.5, 0.69, 0.085, 'display', INK),
          ...box('subtitle', subOf(c) || 'one night only', 0.5, 0.745, 0.035, 'mono', INK),
          ...box('seat', 'GATE 7 · SEAT 1A', 0.5, 0.78, 0.03, 'mono', shade(INK, 0.35)),
        ],
      });
    },
  },
  {
    id: 'quote',
    name: 'Quote',
    family: 'text',
    min: 1,
    max: 1,
    description: 'Big words over a soft, blurred photo',
    build: (c) => {
      const words = c.title || 'collect moments, not things';
      const art: PageArt = {
        photoBg: { itemId: c.ids[0] ?? '', blur: 0.03, tint: shade(main(c), -0.5), opacity: 0.45 },
      };
      return page(c, shade(main(c), -0.6), {
        art: c.ids[0] ? art : {},
        boxes: [
          ...box('mark', '“', 0.5, 0.33, 0.3, 'serif', main(c)),
          ...box('title', words, 0.5, 0.47, words.length > 24 ? 0.085 : 0.11, 'serif', '#fffaf0'),
          ...box('subtitle', subOf(c), 0.5, 0.66, 0.04, 'sans', '#fffaf0'),
        ],
      });
    },
  },
  {
    id: 'notes',
    name: 'Notes',
    family: 'text',
    min: 1,
    max: 2,
    description: 'A photo with a note card, like a page from your notes app',
    build: (c) =>
      page(c, shade(main(c), 0.6), {
        cells: [
          ...cell(c.ids[0], 0.08, 0.14, c.ids[1] ? 0.5 : 0.84, 0.42, { shape: 'rounded' }),
          ...cell(c.ids[1], 0.6, 0.14, 0.32, 0.42, { shape: 'rounded' }),
        ],
        art: { washes: [{ shape: 'card', color: '#ffffff', x: 0.5, y: 0.7, r: 0.84, h: 0.2 }] },
        boxes: [
          ...box('label', 'today', 0.2, 0.62, 0.04, 'bold', '#e0a400'),
          ...box(
            'title',
            titleOf(c, 'a little reminder to keep the good ones'),
            0.5,
            0.69,
            0.06,
            'sans',
            INK,
          ),
          ...box('subtitle', subOf(c), 0.5, 0.77, 0.035, 'sans', shade(INK, 0.4)),
        ],
      }),
  },
  // Two photos -----------------------------------------------------------------
  {
    id: 'this-or-that',
    name: 'This or that',
    family: 'versus',
    min: 2,
    max: 2,
    description: 'Two photos, top and bottom, for people to vote on',
    build: (c) =>
      page(c, '#000', {
        cells: [...cell(c.ids[0], 0, 0, 1, 0.497), ...cell(c.ids[1], 0, 0.503, 1, 0.497)],
        boxes: [
          ...box('a', 'THIS', 0.5, 0.36, 0.09, 'display', '#ffffff', { pill: true }),
          ...box('or', 'or', 0.5, 0.5, 0.07, 'script', INK, { pill: true }),
          ...box('b', 'THAT', 0.5, 0.64, 0.09, 'display', '#ffffff', { pill: true }),
        ],
      }),
  },
  {
    id: 'duo',
    name: 'Side by side',
    family: 'grid',
    min: 2,
    max: 2,
    occasions: ['wedding', 'anniversary', 'friends'],
    description: 'Two tall photos next to each other, title above',
    build: (c) => {
      const bg = shade(main(c), 0.65);
      return page(c, bg, {
        cells: grid(c.ids, 2, 1, { x: 0.05, y: 0.3, w: 0.9, h: 0.5 }, 0.02),
        boxes: titled(c, 0.2, inkOn(bg), { font: 'serif', size: 0.08 }),
      });
    },
  },
  {
    id: 'stacked',
    name: 'Stacked',
    family: 'grid',
    min: 2,
    max: 2,
    description: 'Two full-width photos with the title in a band between them',
    build: (c) => {
      const bg = main(c);
      return page(c, bg, {
        cells: [...cell(c.ids[0], 0, 0, 1, 0.44), ...cell(c.ids[1], 0, 0.56, 1, 0.44)],
        boxes: titled(c, 0.485, inkOn(bg), { size: 0.08 }),
      });
    },
  },
  {
    id: 'inset',
    name: 'Big and small',
    family: 'frames',
    min: 2,
    max: 2,
    description: 'One photo fills the screen, a second sits on top in a white frame',
    build: (c) =>
      page(c, '#000', {
        cells: [
          ...cell(c.ids[0], 0, 0, 1, 1),
          ...cell(c.ids[1], 0.47, 0.5, 0.42, 0.29, { frame: 'border', rotate: 4 }),
        ],
        boxes: titled(c, 0.22, '#ffffff', { size: 0.1 }),
      }),
  },
  // Three to six ---------------------------------------------------------------
  {
    id: 'rows-3',
    name: 'Three rows',
    family: 'grid',
    min: 3,
    max: 3,
    description: 'Three full-width photos, top to bottom',
    build: (c) =>
      page(c, '#ffffff', {
        cells: grid(c.ids, 1, 3, { x: 0, y: 0, w: 1, h: 1 }, 0.012),
        boxes: titled(c, 0.5, '#ffffff', { pill: true, size: 0.08, sub: false }),
      }),
  },
  {
    id: 'hero-2',
    name: 'One big, two small',
    family: 'grid',
    min: 3,
    max: 3,
    description: 'Your best photo large, two more underneath',
    build: (c) =>
      page(c, PAPER, {
        cells: [
          ...cell(c.ids[0], 0.05, 0.17, 0.9, 0.42),
          ...grid(c.ids.slice(1), 2, 1, { x: 0.05, y: 0.6, w: 0.9, h: 0.22 }, 0.02),
        ],
        boxes: box('title', titleOf(c, subOf(c)), 0.5, 0.115, 0.07, 'display', INK),
      }),
  },
  {
    id: 'arch-trio',
    name: 'Three arches',
    family: 'frames',
    min: 3,
    max: 3,
    occasions: ['wedding', 'baby', 'family'],
    description: 'Three arched photos in a row, soft and simple',
    build: (c) =>
      page(c, shade(main(c), 0.72), {
        cells: grid(c.ids, 3, 1, { x: 0.06, y: 0.38, w: 0.88, h: 0.3 }, 0.025, { shape: 'arch' }),
        boxes: titled(c, 0.26, INK, { font: 'serif', size: 0.08 }),
      }),
  },
  {
    id: 'polaroid-pile',
    name: 'Polaroid pile',
    family: 'frames',
    min: 3,
    max: 6,
    occasions: ['friends', 'party', 'trip'],
    description: 'A loose pile of polaroids, a little crooked',
    build: (c) => {
      const n = Math.min(6, c.ids.length);
      const bg = shade(main(c), 0.68);
      return page(c, bg, {
        texture: 'paper',
        cells: scatter(c, n, { top: 0.25, bottom: 0.8 }, n <= 3 ? 0.62 : 0.46, () => ({
          frame: 'polaroid',
        })),
        boxes: box('title', titleOf(c, subOf(c)), 0.5, 0.155, 0.075, 'script', INK),
      });
    },
  },
  {
    id: 'booth',
    name: 'Photo booth',
    family: 'film',
    min: 3,
    max: 4,
    occasions: ['friends', 'party', 'wedding'],
    description: 'A photo-booth strip on a colour from your photos',
    build: (c) => {
      const n = Math.min(4, c.ids.length);
      const bg = main(c);
      const top = 0.15;
      const h = 0.7;
      return page(c, bg, {
        art: {
          washes: [{ shape: 'card', color: '#ffffff', x: 0.5, y: top + h / 2, r: 0.42, h }],
        },
        cells: grid(
          c.ids.slice(0, n),
          1,
          n,
          { x: 0.32, y: top + 0.015, w: 0.36, h: h - 0.06 },
          0.025,
        ),
        boxes: box('title', titleOf(c, subOf(c)), 0.5, top + h - 0.02, 0.03, 'mono', INK),
      });
    },
  },
  {
    id: 'film',
    name: 'Film strip',
    family: 'film',
    min: 3,
    max: 5,
    occasions: ['trip', 'friends'],
    description: 'Frames down a strip of film, with sprocket holes',
    build: (c) => {
      const n = Math.min(5, c.ids.length);
      return page(c, '#151515', {
        ornament: 'sprockets',
        accent: '#f6f0e4',
        cells: grid(c.ids.slice(0, n), 1, n, { x: 0.15, y: 0.14, w: 0.7, h: 0.72 }, 0.02),
        boxes: box(
          'title',
          titleOf(c, subOf(c)).toUpperCase(),
          0.5,
          0.095,
          0.035,
          'mono',
          '#f4a51c',
        ),
      });
    },
  },
  {
    id: 'grid-4',
    name: 'Grid of four',
    family: 'grid',
    min: 4,
    max: 4,
    description: 'Four photos in a neat two-by-two',
    build: (c) =>
      page(c, '#ffffff', {
        cells: grid(c.ids, 2, 2, { x: 0.04, y: 0.2, w: 0.92, h: 0.62 }, 0.02),
        boxes: box('title', titleOf(c, subOf(c)), 0.5, 0.15, 0.07, 'display', INK),
      }),
  },
  {
    id: 'strips-4',
    name: 'Tall strips',
    family: 'grid',
    min: 4,
    max: 4,
    description: 'Four tall slices, side by side',
    build: (c) =>
      page(c, '#000', {
        cells: grid(c.ids, 4, 1, { x: 0, y: 0, w: 1, h: 1 }, 0.008),
        boxes: titled(c, 0.5, '#ffffff', { pill: true, size: 0.08, sub: false }),
      }),
  },
  {
    id: 'circles',
    name: 'Circles',
    family: 'frames',
    min: 3,
    max: 5,
    occasions: ['baby', 'family', 'birthday'],
    description: 'Round photos dotted over a colour',
    build: (c) => {
      const n = Math.min(5, c.ids.length);
      const bg = shade(main(c), 0.62);
      const spots: Array<[number, number, number]> = [
        [0.32, 0.3, 0.5],
        [0.7, 0.45, 0.42],
        [0.33, 0.61, 0.4],
        [0.72, 0.73, 0.32],
        [0.28, 0.8, 0.26],
      ];
      return page(c, bg, {
        cells: c.ids.slice(0, n).flatMap((id, i) => {
          const [x, y, w] = spots[i]!;
          return cell(id, x - w / 2, y - (w * A) / 2, w, w * A, { shape: 'circle' });
        }),
        boxes: box('title', titleOf(c, subOf(c)), 0.5, 0.16, 0.07, 'script', inkOn(bg)),
      });
    },
  },
  {
    id: 'torn',
    name: 'Torn paper',
    family: 'scrapbook',
    min: 2,
    max: 3,
    description: 'Photos on torn paper scraps, with tape',
    build: (c) => {
      const n = Math.min(3, c.ids.length);
      const ys = n === 2 ? [0.32, 0.62] : [0.26, 0.48, 0.7];
      const h = n === 2 ? 0.27 : 0.19;
      return page(c, shade(second(c), 0.55), {
        texture: 'paper',
        art: {
          mid: ys.slice(0, n).flatMap((y, i) => [
            {
              kind: 'torn' as const,
              x: 0.5,
              y,
              w: 0.86,
              h: h + 0.04,
              rot: i % 2 ? 2 : -2,
              color: PAPER,
            },
            tape(i % 2 ? 0.8 : 0.2, y - h / 2, 0.18, i % 2 ? 30 : -30, shade(main(c), 0.25)),
          ]),
        },
        cells: ys
          .slice(0, n)
          .flatMap((y, i) => cell(c.ids[i], 0.12, y - h / 2, 0.76, h, { rotate: i % 2 ? 2 : -2 })),
        boxes: box('title', titleOf(c, subOf(c)), 0.5, 0.13, 0.065, 'script', INK),
      });
    },
  },
  {
    id: 'hearts',
    name: 'With hearts',
    family: 'scrapbook',
    min: 2,
    max: 4,
    occasions: ['anniversary', 'wedding', 'friends'],
    description: 'Rounded photos on blush pink, with hearts',
    build: (c) => {
      const n = Math.min(4, c.ids.length);
      return page(c, '#fde4ea', {
        cells: grid(
          c.ids.slice(0, n),
          n === 2 ? 1 : 2,
          n === 2 ? 2 : 2,
          { x: 0.1, y: 0.22, w: 0.8, h: 0.56 },
          0.03,
          {
            shape: 'rounded',
          },
        ),
        stickers: [
          sticker('h1', 'heart', 0.12, 0.2, 0.12, '#e8577b', { rotate: -14 }),
          sticker('h2', 'heart', 0.88, 0.78, 0.15, '#e8577b', { rotate: 12 }),
          sticker('h3', 'heart', 0.83, 0.2, 0.07, '#f4a51c', { rotate: 8 }),
        ],
        boxes: box(
          'title',
          titleOf(c, 'my favourite people'),
          0.5,
          0.15,
          0.065,
          'script',
          '#b3264b',
        ),
      });
    },
  },
  {
    id: 'scrapbook',
    name: 'Scrapbook',
    family: 'scrapbook',
    min: 3,
    max: 6,
    description: 'Taped photos, a label and doodles on paper',
    build: (c) => {
      const n = Math.min(6, c.ids.length);
      const accent = shade(main(c), 0.2);
      const cells = scatter(c, n, { top: 0.26, bottom: 0.82 }, n <= 3 ? 0.6 : 0.44, (i) => ({
        frame: 'border',
        tape: i % 2 === 0,
      }));
      return page(c, '#f3ead8', {
        texture: 'paper',
        cells,
        art: {
          mid: [
            {
              kind: 'label',
              x: 0.5,
              y: 0.205,
              rot: -3,
              text: (c.date || 'good times').toLowerCase(),
              color: accent,
              ink: inkOn(accent),
              font: 'mono',
            },
            doodle('star', 0.86, 0.24, 0.06, 10, INK),
            doodle('swirl', 0.14, 0.85, 0.08, 0, INK),
            doodle('sparkle', 0.8, 0.86, 0.05, 0, accent),
          ],
        },
        boxes: box('title', titleOf(c, 'good times'), 0.5, 0.15, 0.08, 'script', INK, {
          rotate: -3,
        }),
      });
    },
  },
  {
    id: 'mosaic-5',
    name: 'Mosaic',
    family: 'grid',
    min: 5,
    max: 5,
    description: 'One tall photo on the left and four beside it',
    build: (c) =>
      page(c, '#ffffff', {
        cells: [
          ...cell(c.ids[0], 0, 0, 0.6, 1),
          ...grid(c.ids.slice(1), 1, 4, { x: 0.608, y: 0, w: 0.392, h: 1 }, 0.008),
        ],
        boxes: box('title', titleOf(c, ''), 0.3, 0.8, 0.07, 'display', '#ffffff'),
      }),
  },
  {
    id: 'hero-4',
    name: 'One big, four small',
    family: 'grid',
    min: 5,
    max: 5,
    description: 'Your best photo on top and a row of four below',
    build: (c) =>
      page(c, INK, {
        cells: [
          ...cell(c.ids[0], 0, 0, 1, 0.62),
          ...grid(c.ids.slice(1), 2, 2, { x: 0.04, y: 0.635, w: 0.92, h: 0.3 }, 0.015),
        ],
        boxes: titled(c, 0.22, '#ffffff', { size: 0.1 }),
      }),
  },
  {
    id: 'grid-6',
    name: 'Grid of six',
    family: 'grid',
    min: 6,
    max: 6,
    description: 'Six photos, two across and three down',
    build: (c) =>
      page(c, '#ffffff', {
        cells: grid(c.ids, 2, 3, { x: 0, y: 0, w: 1, h: 1 }, 0.008),
        boxes: titled(c, 0.5, '#ffffff', { pill: true, size: 0.075, sub: false }),
      }),
  },
  {
    id: 'hero-6',
    name: 'One big, six small',
    family: 'grid',
    min: 7,
    max: 7,
    description: 'A big photo and six around it',
    build: (c) =>
      page(c, PAPER, {
        cells: [
          ...cell(c.ids[0], 0.04, 0.16, 0.92, 0.4),
          ...grid(c.ids.slice(1), 3, 2, { x: 0.04, y: 0.575, w: 0.92, h: 0.29 }, 0.015),
        ],
        boxes: box('title', titleOf(c, subOf(c)), 0.5, 0.11, 0.065, 'display', INK),
      }),
  },
  {
    id: 'dump',
    name: 'Photo dump',
    family: 'dump',
    min: 5,
    max: 9,
    occasions: ['trip', 'friends', 'party', 'general'],
    description: 'A messy, happy spread of everything, with white borders',
    build: (c) => {
      const n = Math.min(9, c.ids.length);
      const bg = shade(main(c), 0.6);
      return page(c, bg, {
        cells: scatter(c, n, { top: 0.22, bottom: 0.84 }, n <= 6 ? 0.46 : 0.34, () => ({
          frame: 'border',
        })),
        boxes: box('title', c.title || 'photo dump', 0.5, 0.15, 0.08, 'script', inkOn(bg), {
          rotate: -4,
        }),
      });
    },
  },
  {
    id: 'grid-8',
    name: 'Grid of eight',
    family: 'grid',
    min: 8,
    max: 8,
    description: 'Eight photos, two across and four down',
    build: (c) =>
      page(c, '#ffffff', {
        cells: grid(c.ids, 2, 4, { x: 0, y: 0, w: 1, h: 1 }, 0.008),
        boxes: titled(c, 0.5, '#ffffff', { pill: true, size: 0.075, sub: false }),
      }),
  },
  {
    id: 'grid-9',
    name: 'Grid of nine',
    family: 'grid',
    min: 9,
    max: 9,
    description: 'Nine photos, three by three',
    build: (c) =>
      page(c, '#ffffff', {
        cells: grid(c.ids, 3, 3, { x: 0, y: 0.13, w: 1, h: 0.74 }, 0.008),
        boxes: [
          ...box('title', titleOf(c, subOf(c)), 0.5, 0.075, 0.06, 'display', INK),
          ...box('subtitle', c.title ? subOf(c) : '', 0.5, 0.925, 0.035, 'sans', INK),
        ],
      }),
  },
  // Occasions ------------------------------------------------------------------
  {
    id: 'birthday',
    name: 'Birthday',
    family: 'occasion',
    min: 1,
    max: 4,
    occasions: ['birthday'],
    description: 'Confetti, a big "happy birthday" and your photos as polaroids',
    build: (c) => {
      const n = Math.min(4, c.ids.length);
      const bg = shade(main(c), 0.7);
      const cells =
        n === 1
          ? cell(c.ids[0], 0.14, 0.33, 0.72, 0.42, { frame: 'polaroid', rotate: -3 })
          : scatter(c, n, { top: 0.4, bottom: 0.78 }, n === 2 ? 0.52 : 0.42, () => ({
              frame: 'polaroid',
            }));
      return page(c, bg, {
        ornament: 'confetti',
        accent: shade(main(c), -0.2),
        cells,
        boxes: [
          ...box('hb', 'happy', 0.5, 0.17, 0.09, 'script', INK),
          ...box('title', 'BIRTHDAY', 0.5, 0.24, 0.17, 'display', INK),
          ...box('subtitle', c.names[0] ?? c.title, 0.5, 0.31, 0.05, 'sans', INK),
        ],
      });
    },
  },
  {
    id: 'countdown',
    name: 'Countdown',
    family: 'occasion',
    min: 1,
    max: 1,
    occasions: ['wedding', 'birthday', 'festival', 'graduation'],
    description: 'A big number and "days to go" over your photo',
    build: (c) =>
      page(c, '#000', {
        cells: cell(c.ids[0], 0, 0, 1, 1),
        look: { ...c.look, brightness: Math.min(c.look.brightness, -0.12) },
        boxes: [
          ...box('num', '3', 0.5, 0.42, 0.5, 'display', '#ffffff'),
          ...box('label', 'days to go', 0.5, 0.58, 0.07, 'script', '#ffffff'),
          ...box('title', titleOf(c, ''), 0.5, 0.68, 0.05, 'bold', '#ffffff', { pill: true }),
        ],
      }),
  },
  {
    id: 'calendar',
    name: 'Date page',
    family: 'occasion',
    min: 1,
    max: 3,
    occasions: ['graduation', 'wedding', 'anniversary', 'festival', 'trip', 'family', 'general'],
    description: 'The day in big numbers, like a calendar page',
    build: (c) => {
      const n = Math.min(3, c.ids.length);
      const [day, ...rest] = (c.date || 'Today').split(' ');
      return page(c, PAPER, {
        cells:
          n === 1
            ? cell(c.ids[0], 0.08, 0.44, 0.84, 0.4, { shape: 'rounded' })
            : grid(c.ids.slice(0, n), n, 1, { x: 0.06, y: 0.5, w: 0.88, h: 0.3 }, 0.02, {
                shape: 'rounded',
              }),
        boxes: [
          ...box('day', day ?? '', 0.5, 0.26, 0.32, 'display', main(c)),
          ...box('month', rest.join(' ').toUpperCase(), 0.5, 0.36, 0.05, 'bold', INK),
          ...box('title', titleOf(c, ''), 0.5, 0.405, 0.045, 'serif', INK),
        ],
      });
    },
  },
];

/** Frames that run on from one to the next: photos and a band cross the edges as you tap through. */
function seamless(c: ImageContext): Page[] {
  const n = c.ids.length;
  const frames = Math.max(2, Math.min(5, Math.ceil(n / 2) + (n >= 3 ? 1 : 0)));
  const r = rng(c.seed * 7 + n);
  const bg = shade(main(c), 0.66);
  const band = shade(second(c), 0.25);
  // Photos along a strip `frames` wide; every other one straddles a frame edge.
  const strip: Cell[] = c.ids.flatMap((id, i) => {
    const cx = 0.5 + (i * (frames - 1)) / Math.max(1, n - 1);
    const asp = Math.min(1.4, Math.max(0.75, c.aspects[i] ?? 1));
    const b = fitBox(
      asp,
      Math.min(frames - 0.35, cx),
      0.43 + (i % 3) * 0.16 + (r() - 0.5) * 0.03,
      0.58,
    );
    return cell(id, b.x, b.y, b.w, b.h, { frame: 'border', rotate: Math.round((r() - 0.5) * 10) });
  });
  return Array.from({ length: frames }, (_, k) => {
    const cells = strip
      .filter((cl) => cl.x < k + 1 && cl.x + cl.w > k)
      .map((cl) => ({ ...cl, x: cl.x - k }));
    return page(c, bg, {
      art: {
        washes: [{ shape: 'band', color: band, x: 0.5, y: 0.52, r: 0.16, rot: -6 }],
        mid: [doodle(k % 2 ? 'squiggle' : 'sparkle', 0.15 + (k % 3) * 0.3, 0.84, 0.06, 0, INK)],
      },
      cells,
      boxes:
        k === 0
          ? titled(c, 0.16, inkOn(bg), { font: 'script', size: 0.085 })
          : k === frames - 1
            ? box('end', 'tap to replay', 0.5, 0.84, 0.035, 'mono', inkOn(bg))
            : [],
    });
  });
}

/** A cover, then the rest of the photos in a few grids and piles. */
function storySet(c: ImageContext): Page[] {
  const [hero, ...rest] = c.ids;
  const pages: Page[] = [
    page(c, '#000', {
      cells: cell(hero, 0, 0, 1, 1),
      boxes: titled(c, 0.74, '#ffffff', { size: 0.12 }),
    }),
  ];
  const groups: string[][] = [];
  for (let i = 0; i < rest.length && groups.length < 4; i += 4) groups.push(rest.slice(i, i + 4));
  groups.forEach((g, k) => {
    const sub: ImageContext = {
      ...c,
      ids: g,
      aspects: g.map(() => 1),
      title: '',
      subtitle: '',
      date: '',
    };
    const tmpl =
      g.length === 1
        ? 'colour-frame'
        : g.length === 2
          ? 'stacked'
          : g.length === 3
            ? k % 2
              ? 'polaroid-pile'
              : 'rows-3'
            : k % 2
              ? 'polaroid-pile'
              : 'grid-4';
    const t = TEMPLATES.find((x) => x.id === tmpl)!;
    pages.push(t.build({ ...sub, seed: c.seed + k }));
  });
  return pages;
}

/** Highlight covers: one per photo, round in the middle where Instagram crops them. */
function photoCovers(c: ImageContext): Page[] {
  return c.ids.slice(0, 5).map((id, i) => {
    const bg = shade(c.colors[i % c.colors.length] ?? main(c), 0.45);
    const w = 0.62;
    return page(c, bg, {
      cells: cell(id, 0.5 - w / 2, 0.5 - (w * A) / 2, w, w * A, { shape: 'circle' }),
    });
  });
}

const ICONS = ['heart', 'star', 'sparkle', 'arrow', 'swirl'] as const;

/** Highlight covers with a drawn icon on colours from the photos. */
function iconCovers(c: ImageContext): Page[] {
  return ICONS.map((shape, i) => {
    const bg = shade(c.colors[i % c.colors.length] ?? main(c), 0.5);
    return page(c, bg, { art: { mid: [doodle(shape, 0.5, 0.5, 0.34, 0, inkOn(bg))] } });
  });
}

/** Cut-out stories and sets, added to the list. */
TEMPLATES.push(
  {
    id: 'cutout-pop',
    name: 'Cut-out on colour',
    family: 'cutout',
    min: 1,
    max: 1,
    cutout: true,
    description: 'You, cut out with a white sticker edge, in front of the big title',
    build: (c) => {
      const bg = main(c);
      return page(c, bg, {
        cells: cell(c.ids[0], 0.04, 0.2, 0.92, 0.66, {
          subject: { bg: 'none' },
          outline: '#ffffff',
          front: true,
        }),
        art: {
          mid: [
            doodle('sparkle', 0.16, 0.24, 0.08, 0, '#ffffff'),
            doodle('star', 0.86, 0.66, 0.07, 12, inkOn(bg)),
            doodle('squiggle', 0.2, 0.8, 0.1, -10, '#ffffff'),
          ],
        },
        boxes: [
          ...box(
            'title',
            titleOf(c, c.place || 'main character').toUpperCase(),
            0.5,
            0.33,
            0.24,
            'display',
            inkOn(bg),
          ),
          ...box('subtitle', subOf(c), 0.5, 0.84, 0.04, 'bold', inkOn(bg), { pill: true }),
        ],
      });
    },
  },
  {
    id: 'behind-text',
    name: 'Title behind you',
    family: 'cutout',
    min: 1,
    max: 1,
    cutout: true,
    description: 'A full photo with the big title tucked behind the person',
    build: (c) =>
      page(c, '#000', {
        cells: cell(c.ids[0], 0, 0, 1, 1, { front: true }),
        boxes: [
          ...box(
            'title',
            titleOf(c, c.place || 'today').toUpperCase(),
            0.5,
            0.3,
            0.26,
            'display',
            '#ffffff',
          ),
          ...box('subtitle', subOf(c), 0.5, 0.82, 0.04, 'sans', '#ffffff'),
        ],
      }),
  },
  {
    id: 'out-of-phone',
    name: 'Out of your phone',
    family: 'cutout',
    min: 1,
    max: 1,
    cutout: true,
    description: 'A phone on colour, with you stepping out of its screen',
    build: (c) => {
      const bg = shade(main(c), 0.55);
      return page(c, bg, {
        art: {
          washes: [{ shape: 'card', color: '#14142a', x: 0.5, y: 0.6, r: 0.64, h: 0.48 }],
        },
        cells: cell(c.ids[0], 0.21, 0.375, 0.58, 0.45, { shape: 'rounded', breakout: true }),
        boxes: titled(c, 0.17, inkOn(bg), { size: 0.1 }),
      });
    },
  },
  {
    id: 'cutout-stickers',
    name: 'Sticker cut-outs',
    family: 'cutout',
    min: 2,
    max: 3,
    cutout: true,
    description: 'Two or three of you as stickers on paper, with doodles',
    build: (c) => {
      const n = Math.min(3, c.ids.length);
      const spots: Array<[number, number, number, number]> =
        n === 2
          ? [
              [0.06, 0.2, 0.62, 0.38],
              [0.34, 0.5, 0.62, 0.38],
            ]
          : [
              [0.04, 0.18, 0.56, 0.3],
              [0.42, 0.36, 0.56, 0.3],
              [0.08, 0.56, 0.56, 0.3],
            ];
      return page(c, '#f3ead8', {
        texture: 'paper',
        cells: c.ids.slice(0, n).flatMap((id, i) => {
          const [x, y, w, h] = spots[i]!;
          return cell(id, x, y, w, h, {
            subject: { bg: 'none' },
            outline: '#ffffff',
            rotate: i % 2 ? 5 : -5,
          });
        }),
        art: {
          mid: [
            doodle('heart', 0.84, 0.22, 0.07, 10, '#e8577b'),
            doodle('arrow', 0.2, 0.82, 0.1, 20, INK),
            doodle('sparkle', 0.82, 0.84, 0.06, 0, '#f4a51c'),
          ],
        },
        boxes: box('title', titleOf(c, 'us lately'), 0.5, 0.14, 0.08, 'script', INK, {
          rotate: -3,
        }),
      });
    },
  },
  {
    id: 'seamless-set',
    name: 'Seamless set',
    family: 'set',
    min: 3,
    max: 9,
    description: 'A set of frames where photos cross from one to the next as you tap',
    build: (c) => seamless(c)[0]!,
    buildSet: seamless,
  },
  {
    id: 'story-set',
    name: 'Story set',
    family: 'set',
    min: 3,
    max: 9,
    description: 'A cover frame, then the rest in grids and piles (2 to 5 frames)',
    build: (c) => storySet(c)[0]!,
    buildSet: storySet,
  },
  {
    id: 'covers-photo',
    name: 'Highlight covers',
    family: 'cover',
    min: 2,
    max: 5,
    description: 'Round photo covers for your profile highlights, one per photo',
    build: (c) => photoCovers(c)[0]!,
    buildSet: photoCovers,
  },
  {
    id: 'covers-icons',
    name: 'Highlight covers: icons',
    family: 'cover',
    min: 1,
    max: 9,
    description: 'Five drawn icons on colours from your photos, for highlights',
    build: (c) => iconCovers(c)[0]!,
    buildSet: iconCovers,
  },
);

export const TEMPLATE_IDS = TEMPLATES.map((t) => t.id);

export function templateById(id: string): ImageTemplate | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

/** Templates that take this many photos. */
export function templatesFor(count: number): ImageTemplate[] {
  return TEMPLATES.filter((t) => count >= t.min && count <= t.max);
}
