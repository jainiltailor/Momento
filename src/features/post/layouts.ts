import type { Mood } from '../context/context.ts';
import type { Cell, FontId, Look, Page, TextBlock } from '../../lib/render/recipe.ts';
import { RATIO_ASPECT, type PostFormat, type PostRatio } from './questions.ts';

/** What the layout needs to know about each photo. */
export interface PhotoInfo {
  id: string;
  orientation: 'portrait' | 'landscape' | 'square';
  takenAt: number;
  score: number;
  /** Width / height, when known. */
  aspect?: number;
  /** Videos only appear as Full bleed carousel slides. */
  kind?: 'image' | 'video';
  /** Where it was taken, when known (album route map). */
  gps?: { lat: number; lon: number };
  /** Faces seen in it. */
  faces?: number;
}

export interface PostOptions {
  format: PostFormat;
  /** Post shape; 3:4 when not given. */
  ratio?: PostRatio;
  mood: Mood;
  text: 'none' | 'title' | 'titleDate';
  strength: 'natural' | 'light' | 'strong';
  title: string;
  subtitle: string;
}

export interface PostRecipe {
  id: string;
  name: string;
  description: string;
  pages: Page[];
}

const STRENGTH = { natural: 0.35, light: 0.65, strong: 1 } as const;
const PAPER: Record<Mood, string> = {
  clean: '#ffffff',
  vibrant: '#fff6ea',
  vintage: '#efe6d4',
  pastel: '#f8eef2',
};
const BACKDROP: Record<Mood, string> = {
  clean: '#e8e4de',
  vibrant: '#f2c14e',
  vintage: '#c8b596',
  pastel: '#e6dcf4',
};
const FONT: Record<Mood, FontId> = {
  clean: 'sans',
  vibrant: 'bold',
  vintage: 'serif',
  pastel: 'script',
};

function look(o: PostOptions): Look {
  return { mood: o.mood, strength: STRENGTH[o.strength], brightness: 0, warmth: 0 };
}

function text(o: PostOptions, overrides: Partial<TextBlock> = {}): TextBlock | undefined {
  if (o.text === 'none' || (!o.title && !o.subtitle)) return undefined;
  return {
    title: o.title,
    subtitle: o.text === 'titleDate' ? o.subtitle : '',
    position: 'bottom',
    font: FONT[o.mood],
    size: 1,
    align: 'left',
    color: 'auto',
    ...overrides,
  };
}

const full = (itemId: string): Cell => ({ itemId, x: 0, y: 0, w: 1, h: 1, frame: 'none' });

function page(o: PostOptions, cells: Cell[], extra: Partial<Page> = {}): Page {
  return { cells, background: PAPER[o.mood], margin: 0, gap: 0, look: look(o), ...extra };
}

/** Best first slide, the rest in capture order. */
function carouselOrder(photos: readonly PhotoInfo[]): PhotoInfo[] {
  if (photos.length < 2) return [...photos];
  const best = photos.reduce((b, p) => (p.score > b.score ? p : b));
  return [best, ...photos.filter((p) => p !== best).sort((a, b) => a.takenAt - b.takenAt)];
}

type Rect = [number, number, number, number];

/** Collage templates per count. Each is a list of [x, y, w, h] in 0..1. */
const COLLAGE: Record<number, Rect[][]> = {
  2: [
    [
      [0, 0, 0.5, 1],
      [0.5, 0, 0.5, 1],
    ],
    [
      [0, 0, 1, 0.5],
      [0, 0.5, 1, 0.5],
    ],
  ],
  3: [
    [
      [0, 0, 0.6, 1],
      [0.6, 0, 0.4, 0.5],
      [0.6, 0.5, 0.4, 0.5],
    ],
    [
      [0, 0, 1, 0.55],
      [0, 0.55, 0.5, 0.45],
      [0.5, 0.55, 0.5, 0.45],
    ],
  ],
  4: [
    [
      [0, 0, 0.5, 0.5],
      [0.5, 0, 0.5, 0.5],
      [0, 0.5, 0.5, 0.5],
      [0.5, 0.5, 0.5, 0.5],
    ],
    [
      [0, 0, 1, 0.58],
      [0, 0.58, 1 / 3, 0.42],
      [1 / 3, 0.58, 1 / 3, 0.42],
      [2 / 3, 0.58, 1 / 3, 0.42],
    ],
  ],
  5: [
    [
      [0, 0, 0.5, 0.5],
      [0.5, 0, 0.5, 0.5],
      [0, 0.5, 1 / 3, 0.5],
      [1 / 3, 0.5, 1 / 3, 0.5],
      [2 / 3, 0.5, 1 / 3, 0.5],
    ],
    [
      [0, 0, 0.62, 0.6],
      [0.62, 0, 0.38, 0.3],
      [0.62, 0.3, 0.38, 0.3],
      [0, 0.6, 0.5, 0.4],
      [0.5, 0.6, 0.5, 0.4],
    ],
  ],
  6: [
    [
      [0, 0, 0.5, 1 / 3],
      [0.5, 0, 0.5, 1 / 3],
      [0, 1 / 3, 0.5, 1 / 3],
      [0.5, 1 / 3, 0.5, 1 / 3],
      [0, 2 / 3, 0.5, 1 / 3],
      [0.5, 2 / 3, 0.5, 1 / 3],
    ],
    [
      [0, 0, 2 / 3, 0.5],
      [2 / 3, 0, 1 / 3, 0.25],
      [2 / 3, 0.25, 1 / 3, 0.25],
      [0, 0.5, 1 / 3, 0.5],
      [1 / 3, 0.5, 1 / 3, 0.5],
      [2 / 3, 0.5, 1 / 3, 0.5],
    ],
  ],
};

/** Grid and mosaic templates for 7 to 9 photos, built row by row. */
function rowsTemplate(n: number, hero: boolean): Rect[] {
  const out: Rect[] = [];
  let top = 0;
  let rest = n;
  if (hero) {
    out.push([0, 0, 1, 0.42]);
    top = 0.42;
    rest -= 1;
  }
  const rows = Math.ceil(rest / 3);
  const h = (1 - top) / rows;
  // Spread photos evenly over the rows, so no row has a lone photo (7 = 3 + 2 + 2).
  const base = Math.floor(rest / rows);
  const extra = rest % rows;
  for (let r = 0; r < rows; r += 1) {
    const cols = base + (r < extra ? 1 : 0);
    for (let c = 0; c < cols; c += 1) out.push([c / cols, top + r * h, 1 / cols, h]);
  }
  return out;
}
for (const n of [7, 8, 9]) COLLAGE[n] = [rowsTemplate(n, false), rowsTemplate(n, true)];

/**
 * Polaroids for any count and page shape: rows of tilted cards, sized to fit.
 * Used for wide pages and for 7 or more photos.
 */
export function polaroidGrid(
  n: number,
  aspect: number,
  top: number,
): Array<[number, number, number, number]> {
  const wide = aspect > 1.2;
  const rows = wide ? (n <= 5 ? 1 : 2) : Math.ceil(n / 3);
  const cols = Math.ceil(n / rows);
  let w = (0.94 / cols) * 1.06;
  const hOf = (x: number) => (x * aspect) / 0.86;
  const room = ((1 - top) * 0.92) / rows;
  if (hOf(w) > room * 1.08) w = (room * 1.08 * 0.86) / aspect;
  const out: Array<[number, number, number, number]> = [];
  for (let i = 0; i < n; i += 1) {
    const r = Math.floor(i / cols);
    const inRow = Math.min(cols, n - r * cols);
    const c = i - r * cols;
    const x = (c + 0.5 + (cols - inRow) / 2) / cols;
    const y = (r + 0.5) / rows + (c % 2 ? 0.025 : -0.025) / rows;
    const rot = (i % 2 ? 1 : -1) * (3 + ((i * 7) % 4));
    out.push([x, y, w, rot]);
  }
  return out;
}

/** Scattered polaroids: [centre x, centre y, width, rotation] per count. */
const POLAROID: Record<number, Array<[number, number, number, number]>> = {
  2: [
    [0.33, 0.4, 0.56, -5],
    [0.66, 0.62, 0.56, 4],
  ],
  3: [
    [0.3, 0.3, 0.5, -6],
    [0.7, 0.42, 0.5, 5],
    [0.42, 0.72, 0.52, -2],
  ],
  4: [
    [0.28, 0.27, 0.46, -6],
    [0.72, 0.3, 0.46, 5],
    [0.3, 0.72, 0.46, 4],
    [0.72, 0.7, 0.46, -4],
  ],
  5: [
    [0.27, 0.22, 0.42, -6],
    [0.73, 0.25, 0.42, 6],
    [0.5, 0.5, 0.44, -2],
    [0.27, 0.78, 0.42, 5],
    [0.73, 0.77, 0.42, -5],
  ],
  6: [
    [0.26, 0.2, 0.4, -6],
    [0.74, 0.2, 0.4, 5],
    [0.26, 0.5, 0.4, 4],
    [0.74, 0.52, 0.4, -4],
    [0.27, 0.8, 0.4, -3],
    [0.73, 0.8, 0.4, 6],
  ],
};

/**
 * Order photos to suit a template: the best photo takes the largest cell, then
 * landscape photos go into the widest remaining cells and portraits into tall ones.
 */
export function fitToTemplate(
  photos: readonly PhotoInfo[],
  rects: readonly Rect[],
  aspect: number,
): PhotoInfo[] {
  const out: PhotoInfo[] = new Array(rects.length);
  const area = rects.map((r, i) => ({ i, a: r[2] * r[3] })).sort((x, y) => y.a - x.a);
  const unequal = area.length > 1 && area[0]!.a > area[1]!.a * 1.3;
  let pool = [...photos];
  let slots = rects.map((r, i) => ({ i, ratio: (r[2] * aspect) / r[3] }));
  if (unequal) {
    const best = pool.reduce((b, p) => (p.score > b.score ? p : b));
    out[area[0]!.i] = best;
    pool = pool.filter((p) => p !== best);
    slots = slots.filter((s) => s.i !== area[0]!.i);
  }
  slots.sort((a, b) => b.ratio - a.ratio);
  const byWidth = pool.sort((a, b) => rank(b) - rank(a));
  slots.forEach((slot, k) => (out[slot.i] = byWidth[k]!));
  return out;
}
const rank = (p: PhotoInfo) =>
  p.orientation === 'landscape' ? 2 : p.orientation === 'square' ? 1 : 0;

/** Most slides a carousel can hold (Instagram's in-app limit). */
export const MAX_SLIDES = 20;

export function buildPostRecipes(input: readonly PhotoInfo[], o: PostOptions): PostRecipe[] {
  const clips = input.filter((p) => p.kind === 'video');
  const photos = input.filter((p) => p.kind !== 'video');
  if (photos.length === 0) return [];
  const ranked = [...photos].sort((a, b) => b.score - a.score);
  const aspect = RATIO_ASPECT[o.ratio ?? '3:4'];

  if (o.format === 'single') {
    const a = ranked[0]!;
    const b = ranked[1];
    return [
      {
        id: 'single-bleed',
        name: 'Full bleed',
        description: 'Your best photo, edge to edge.',
        pages: [page(o, [full(a.id)], { text: text(o) })],
      },
      {
        id: 'single-framed',
        name: 'Framed',
        description: 'A paper border with the text beneath.',
        pages: [
          page(o, [{ ...full(a.id), h: o.text === 'none' ? 1 : 0.82 }], {
            margin: 0.06,
            text: text(o, { position: 'bottom', align: 'center' }),
          }),
        ],
      },
      b
        ? {
            id: 'single-alt',
            name: 'Another pick',
            description: 'Your next best photo, text on top.',
            pages: [page(o, [full(b.id)], { text: text(o, { position: 'top' }) })],
          }
        : {
            id: 'single-mono',
            name: 'Black & white',
            description: 'The same photo in classic monochrome.',
            pages: [
              page(o, [full(a.id)], {
                look: { ...look(o), mood: 'mono', strength: 1 },
                text: text(o, { position: 'top' }),
              }),
            ],
          },
    ];
  }

  if (o.format === 'panorama') return panoramaRecipes(photos, o, aspect);

  if (o.format === 'carousel') {
    const ordered = carouselOrder(photos.slice(0, MAX_SLIDES));
    // Video slides go in time order among the photos, never first (the cover has the title).
    const withClips = clips.length
      ? [
          ordered[0]!,
          ...[...ordered.slice(1), ...clips.slice(0, 3)]
            .sort((a, b) => a.takenAt - b.takenAt)
            .slice(0, MAX_SLIDES - 1),
        ]
      : ordered;
    const bleed = withClips.map((p, i) =>
      page(o, [full(p.id)], { text: i === 0 ? text(o) : undefined }),
    );
    const framed = ordered.map((p, i) =>
      page(o, [{ ...full(p.id), h: i === 0 && o.text !== 'none' ? 0.82 : 1 }], {
        margin: 0.06,
        text: i === 0 ? text(o, { align: 'center' }) : undefined,
      }),
    );
    // Editorial: cover, then landscape pairs stacked on one slide, portraits on their own.
    const editorial: Page[] = [
      page(o, [full(ordered[0]!.id)], {
        text: text(o, { position: 'center', align: 'center', size: 1.15 }),
      }),
    ];
    const rest = ordered.slice(1);
    for (let i = 0; i < rest.length; i += 1) {
      const p = rest[i]!;
      const q = rest[i + 1];
      // Two landscape photos stack on one slide, unless the slide itself is wide.
      if (aspect <= 1 && p.orientation === 'landscape' && q?.orientation === 'landscape') {
        editorial.push(
          page(
            o,
            [
              { ...full(p.id), h: 0.5 },
              { ...full(q.id), y: 0.5, h: 0.5 },
            ],
            { margin: 0.05, gap: 0.03 },
          ),
        );
        i += 1;
      } else {
        editorial.push(page(o, [full(p.id)], { margin: 0.05 }));
      }
    }
    return [
      {
        id: 'carousel-bleed',
        name: 'Full bleed',
        description: `${bleed.length} slides, edge to edge.`,
        pages: bleed,
      },
      {
        id: 'carousel-framed',
        name: 'Framed',
        description: `${framed.length} slides with a paper border.`,
        pages: framed,
      },
      {
        id: 'carousel-editorial',
        name: 'Editorial',
        description: `${editorial.length} slides, magazine style.`,
        pages: editorial,
      },
    ];
  }

  // Collage
  const n = Math.max(2, Math.min(9, photos.length));
  const chosen = ranked.slice(0, n).sort((a, b) => a.takenAt - b.takenAt);
  if (chosen.length === 1) return buildPostRecipes(photos, { ...o, format: 'single' });
  const [t1, t2] = COLLAGE[chosen.length]!;
  const hasText = text(o) !== undefined;
  const toCells = (rects: Rect[], band = 0) => {
    const fitted = fitToTemplate(chosen, rects, aspect * (1 / (1 - band)));
    // With a text band at the bottom, the photos share the space above it.
    return rects.map(([x, y, w, h], i) => ({
      itemId: fitted[i]!.id,
      x,
      y: y * (1 - band),
      w,
      h: h * (1 - band),
      frame: 'none' as const,
    }));
  };
  // Polaroids move down and shrink a little to leave the top for the title.
  const top = hasText ? 0.17 : 0;
  const grid = aspect > 1.2 || !POLAROID[chosen.length];
  const spots = grid ? polaroidGrid(chosen.length, aspect, top) : POLAROID[chosen.length]!;
  const polaroids: Cell[] = spots.map(([cx, cy, w0, rotate], i) => {
    // Hand-placed layouts are for tall pages; on others the cards keep their height.
    const w = grid ? w0 : w0 * (hasText ? 0.9 : 1) * Math.min(1, 0.8 / aspect);
    const h = (w * aspect) / 0.86; // polaroid card is a little taller than wide
    const y = top + cy * (1 - top);
    return { itemId: chosen[i]!.id, x: cx - w / 2, y: y - h / 2, w, h, frame: 'polaroid', rotate };
  });
  return [
    {
      id: 'collage-grid',
      name: 'Grid',
      description: `${chosen.length} photos with clean gaps.`,
      pages: [
        page(o, toCells(t1!, hasText ? 0.17 : 0), {
          margin: 0.035,
          gap: 0.025,
          text: text(o, { position: 'bottom', align: 'center' }),
        }),
      ],
    },
    {
      id: 'collage-mosaic',
      name: 'Mosaic',
      description: 'A hero photo with the rest around it.',
      pages: [
        page(o, toCells(t2!), {
          margin: 0,
          gap: 0.012,
          background: '#ffffff',
          text: text(o, { position: 'top' }),
        }),
      ],
    },
    {
      id: 'collage-polaroid',
      name: 'Polaroids',
      description: 'Scattered prints on a coloured backdrop.',
      pages: [
        page(o, polaroids, {
          background: BACKDROP[o.mood],
          texture: 'paper',
          text: text(o, {
            position: 'top',
            align: 'center',
            font: 'script',
            color: '#2a2433',
            size: 0.9,
          }),
        }),
      ],
    },
  ];
}

/** Every photo id a recipe uses, in order. */
export function photosIn(recipe: PostRecipe): string[] {
  return recipe.pages.flatMap((p) => p.cells.map((c) => c.itemId));
}

/**
 * Cut one long strip into slides: a cell at strip x 1.4 with width 0.8 shows
 * on slides 2 and 3 (x 0.4 and -0.6), so it flows across the swipe.
 */
function splitStrip(o: PostOptions, cells: Cell[], slides: number, extra: Partial<Page>): Page[] {
  return Array.from({ length: slides }, (_, k) => {
    const on = cells.filter((c) => c.x < k + 1 && c.x + c.w > k).map((c) => ({ ...c, x: c.x - k }));
    return page(o, on, { ...extra, margin: 0, gap: 0, ...(k === 0 ? { text: text(o) } : {}) });
  });
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Seamless carousels: one panorama across the slides, a polaroid strip, and a panel strip. */
function panoramaRecipes(
  photos: readonly PhotoInfo[],
  o: PostOptions,
  aspect: number,
): PostRecipe[] {
  const ranked = [...photos].sort((a, b) => b.score - a.score);
  const ordered = carouselOrder(photos.slice(0, 15));
  // The widest good photo makes the panorama.
  const wide = [...ranked].sort(
    (a, b) =>
      (b.aspect ?? (b.orientation === 'landscape' ? 1.5 : 0.75)) -
        (a.aspect ?? (a.orientation === 'landscape' ? 1.5 : 0.75)) || b.score - a.score,
  )[0]!;
  const wideAspect = wide.aspect ?? (wide.orientation === 'landscape' ? 1.5 : 0.75);
  const panSlides = clamp(Math.round(wideAspect / aspect), 2, 5);
  const panorama = splitStrip(o, [{ ...full(wide.id), w: panSlides }], panSlides, {});

  // Polaroids along the strip; every other one straddles two slides.
  const m = Math.max(2, ordered.length);
  const stripSlides = clamp(Math.ceil(m / 1.5), 2, 10);
  const cardW = Math.min(0.62, 0.9 / Math.max(1, m / stripSlides));
  const cardH = (cardW * aspect) / 0.86;
  const polaroids: Cell[] = ordered.map((p, j) => {
    const cx = ((j + 0.5) * stripSlides) / m;
    const cy = j % 2 ? 0.6 : 0.4;
    return {
      itemId: p.id,
      x: cx - cardW / 2,
      y: clamp(cy - cardH / 2, 0.03, 0.97 - cardH),
      w: cardW,
      h: cardH,
      frame: 'polaroid',
      rotate: j % 2 ? 4 : -5,
    };
  });
  const strip = splitStrip(o, polaroids, stripSlides, {
    background: BACKDROP[o.mood],
    texture: 'paper',
  });

  // Full-height panels of changing widths, running across the slides with thin gaps.
  const widths = ordered.map((p, j) => (p.orientation === 'landscape' ? 1.25 : j % 2 ? 0.7 : 0.85));
  const totalW = widths.reduce((a, b) => a + b, 0);
  const panelSlides = clamp(Math.round(totalW), 2, 10);
  const scale = panelSlides / totalW;
  const gap = 0.012;
  let x = 0;
  const panels: Cell[] = ordered.map((p, j) => {
    const w = widths[j]! * scale;
    const cell: Cell = { itemId: p.id, x: x + gap / 2, y: 0, w: w - gap, h: 1, frame: 'none' };
    x += w;
    return cell;
  });
  const panelPages = splitStrip(o, panels, panelSlides, { background: '#ffffff' });

  return [
    {
      id: 'panorama-photo',
      name: 'Panorama',
      description: `Your widest photo across ${panSlides} slides.`,
      pages: panorama,
    },
    {
      id: 'panorama-polaroids',
      name: 'Polaroid strip',
      description: `${ordered.length} prints across ${stripSlides} slides.`,
      pages: strip,
    },
    {
      id: 'panorama-panels',
      name: 'Panels',
      description: `${ordered.length} photos flowing across ${panelSlides} slides.`,
      pages: panelPages,
    },
  ];
}
