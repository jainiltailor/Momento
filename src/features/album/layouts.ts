import type { AlbumStyle, Occasion, ThemeColor } from '../context/context.ts';
import { CaptionWriter, detailLine } from '../captions/captions.ts';
import type { PhotoInsight } from '../captions/themes.ts';
import { chapterStory } from '../captions/story.ts';
import type { Cell, FontId, Frame, Look, Page, TextBlock } from '../../lib/render/recipe.ts';
import { fitToTemplate, type PhotoInfo } from '../post/layouts.ts';
import { DESIGNS, type Design, type DesignId, type Texture } from './designs.ts';

export type PageSize =
  'a3' | 'a4' | 'a5' | 'square' | 'square30' | 'cm20' | 'in8' | 'in8x11' | 'in12';
export type PageOrientation = 'portrait' | 'landscape';

/** Trim size in millimetres, portrait (width ≤ height). */
export const PAGE_MM: Record<PageSize, { w: number; h: number }> = {
  a3: { w: 297, h: 420 },
  a4: { w: 210, h: 297 },
  a5: { w: 148, h: 210 },
  square: { w: 210, h: 210 },
  square30: { w: 300, h: 300 },
  // Common photo-book sizes.
  cm20: { w: 200, h: 200 },
  in8: { w: 203.2, h: 203.2 },
  in8x11: { w: 215.9, h: 279.4 },
  in12: { w: 304.8, h: 304.8 },
};

export interface Trim {
  /** Millimetres. */
  w: number;
  h: number;
}

/** Trim size for a page size and orientation. Square pages ignore orientation. */
export function pageMm(size: PageSize, orientation: PageOrientation = 'portrait'): Trim {
  const { w, h } = PAGE_MM[size];
  return orientation === 'landscape' ? { w: h, h: w } : { w, h };
}

export const isSquare = (size: PageSize) => PAGE_MM[size].w === PAGE_MM[size].h;

export interface AlbumOptions {
  style: AlbumStyle;
  size: PageSize;
  orientation: PageOrientation;
  /** Total pages wanted, including cover and end page, or 'auto'. */
  pages: 'auto' | number;
  /** smart: a short caption from what the photos show, plus day/time; dates: a date where each day starts. */
  captions: 'smart' | 'dates' | 'none';
  theme: ThemeColor;
  title: string;
  subtitle: string;
  /** The context's occasion, for caption wording. */
  occasion?: Occasion;
  /** What each photo shows, by id, for smart captions. */
  insights?: ReadonlyMap<string, PhotoInsight>;
  /** A named design (wedding, travel…); 'auto' keeps style and page colour. */
  design?: DesignId;
  /** A divider page before each day (or month) of a long album. */
  chapters?: boolean;
  /** Chapter pages carry a short story paragraph about the day. */
  chapterStories?: boolean;
  /** The place from the context, for chapter stories. */
  place?: string;
  /** Paper texture for "From my style"; 'auto' follows the style. */
  texture?: Texture | 'auto';
  /** People found in the photos: a chapter for each, in this order (photo ids). */
  people?: ReadonlyArray<{ name: string; ids: readonly string[] }>;
}

export interface AlbumRecipe {
  id: string;
  name: string;
  description: string;
  pages: Page[];
}

type Rect = [number, number, number, number];
/** A slot with an optional rotation (collage). */
type Slot = Rect | [number, number, number, number, number];

const THEME: Record<ThemeColor, { paper: string; ink: string }> = {
  white: { paper: '#ffffff', ink: '#231e30' },
  cream: { paper: '#f6efe2', ink: '#2b2418' },
  dark: { paper: '#1b1820', ink: '#f4efe6' },
  pastel: { paper: '#f3e9f1', ink: '#3b2f45' },
  kraft: { paper: '#e5d6b8', ink: '#2f261b' },
  blush: { paper: '#f8e6e4', ink: '#47282c' },
  sage: { paper: '#e3eadd', ink: '#283526' },
  navy: { paper: '#1c2a48', ink: '#f2eee4' },
};

const LOOK: Record<AlbumStyle, Look> = {
  classic: { mood: 'clean', strength: 0.5, brightness: 0, warmth: 0.02 },
  collage: { mood: 'vintage', strength: 0.45, brightness: 0.02, warmth: 0 },
  magazine: { mood: 'vibrant', strength: 0.45, brightness: 0, warmth: 0 },
};

/** Templates per style and photo count, in 0..1 of the content area. */
const TEMPLATES: Record<AlbumStyle, Record<number, Slot[][]>> = {
  classic: {
    1: [[[0.12, 0.05, 0.76, 0.86]], [[0, 0.2, 1, 0.58]], [[0.06, 0.12, 0.88, 0.74]]],
    2: [
      [
        [0, 0.02, 1, 0.46],
        [0, 0.52, 1, 0.46],
      ],
      [
        [0, 0.16, 0.48, 0.66],
        [0.52, 0.16, 0.48, 0.66],
      ],
      [
        [0, 0, 0.62, 0.46],
        [0.38, 0.52, 0.62, 0.48],
      ],
    ],
    3: [
      [
        [0, 0, 1, 0.46],
        [0, 0.52, 0.48, 0.48],
        [0.52, 0.52, 0.48, 0.48],
      ],
      [
        [0, 0, 0.48, 0.48],
        [0.52, 0, 0.48, 0.48],
        [0, 0.54, 1, 0.46],
      ],
    ],
  },
  collage: {
    1: [[[0.5, 0.5, 0.82, 0, -2]]],
    2: [
      [
        [0.36, 0.3, 0.64, 0, -5],
        [0.62, 0.72, 0.64, 0, 4],
      ],
      [
        [0.32, 0.5, 0.52, 0, -4],
        [0.7, 0.46, 0.52, 0, 5],
      ],
    ],
    3: [
      [
        [0.3, 0.22, 0.52, 0, -6],
        [0.7, 0.45, 0.52, 0, 5],
        [0.38, 0.77, 0.54, 0, -2],
      ],
      [
        [0.66, 0.22, 0.5, 0, 5],
        [0.3, 0.48, 0.5, 0, -5],
        [0.66, 0.78, 0.52, 0, 3],
      ],
    ],
    4: [
      [
        [0.28, 0.24, 0.46, 0, -6],
        [0.72, 0.27, 0.46, 0, 5],
        [0.3, 0.74, 0.46, 0, 4],
        [0.72, 0.72, 0.46, 0, -4],
      ],
      [
        [0.5, 0.2, 0.5, 0, 3],
        [0.26, 0.5, 0.44, 0, -6],
        [0.74, 0.52, 0.44, 0, 6],
        [0.5, 0.82, 0.48, 0, -2],
      ],
    ],
    5: [
      [
        [0.27, 0.18, 0.42, 0, -6],
        [0.73, 0.21, 0.42, 0, 6],
        [0.5, 0.5, 0.44, 0, -2],
        [0.27, 0.8, 0.42, 0, 5],
        [0.73, 0.79, 0.42, 0, -5],
      ],
    ],
  },
  magazine: {
    1: [[[0, 0, 1, 1]]],
    2: [
      [
        [0, 0, 1, 0.6],
        [0, 0.6, 1, 0.4],
      ],
      [
        [0, 0, 0.5, 1],
        [0.5, 0, 0.5, 1],
      ],
    ],
    3: [
      [
        [0, 0, 1, 0.56],
        [0, 0.56, 0.5, 0.44],
        [0.5, 0.56, 0.5, 0.44],
      ],
      [
        [0, 0, 0.6, 1],
        [0.6, 0, 0.4, 0.5],
        [0.6, 0.5, 0.4, 0.5],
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
        [0, 0, 1, 0.5],
        [0, 0.5, 1 / 3, 0.5],
        [1 / 3, 0.5, 1 / 3, 0.5],
        [2 / 3, 0.5, 1 / 3, 0.5],
      ],
    ],
  },
};

/** Photos per page, repeated through the album, per style and variation. */
const DENSITY: Record<AlbumStyle, Record<'balanced' | 'airy' | 'rich', number[]>> = {
  classic: { balanced: [1, 2, 2, 1, 2, 2], airy: [1, 1, 2, 1, 1], rich: [2, 3, 2, 2, 3] },
  collage: { balanced: [3, 4, 3, 5, 4], airy: [2, 3, 2, 3], rich: [4, 5, 4, 5] },
  magazine: { balanced: [1, 3, 2, 4, 2, 3], airy: [1, 2, 1, 2, 3], rich: [3, 4, 2, 4] },
};

const MAX_PER_PAGE: Record<AlbumStyle, number> = { classic: 3, collage: 5, magazine: 4 };

/** Group photos taken close together (same day, within 3 hours). */
export function moments(photos: readonly PhotoInfo[], gapMs = 3 * 3600e3): PhotoInfo[][] {
  const sorted = [...photos].sort((a, b) => a.takenAt - b.takenAt);
  const groups: PhotoInfo[][] = [];
  for (const p of sorted) {
    const last = groups.at(-1)?.at(-1);
    const sameDay =
      last && new Date(last.takenAt).toDateString() === new Date(p.takenAt).toDateString();
    if (last && sameDay && p.takenAt - last.takenAt <= gapMs) groups.at(-1)!.push(p);
    else groups.push([p]);
  }
  return groups;
}

/**
 * Split photos into pages using a density pattern, cutting at moment
 * boundaries where possible so a page doesn't mix two days.
 */
export function paginate(
  photos: readonly PhotoInfo[],
  pattern: readonly number[],
  maxPerPage: number,
): PhotoInfo[][] {
  const groups = moments(photos);
  const pages: PhotoInfo[][] = [];
  let k = 0;
  for (const group of groups) {
    let i = 0;
    while (i < group.length) {
      const want = Math.min(maxPerPage, pattern[k % pattern.length]!);
      k += 1;
      let take = Math.min(want, group.length - i);
      // Avoid leaving a single photo behind in this moment if the page can take it.
      if (group.length - i - take === 1 && take < maxPerPage) take += 1;
      pages.push(group.slice(i, i + take));
      i += take;
    }
  }
  return pages;
}

/** A density pattern scaled so the album lands near `pages` total pages. */
export function patternForPages(photoCount: number, pages: number, maxPerPage: number): number[] {
  const content = Math.max(1, pages - 2);
  const per = Math.min(maxPerPage, Math.max(1, photoCount / content));
  const lo = Math.floor(per);
  const hi = Math.min(maxPerPage, Math.ceil(per));
  if (lo === hi) return [lo];
  // Mix lo and hi in the right proportion.
  const hiShare = per - lo;
  return Array.from({ length: 10 }, (_, i) =>
    Math.floor((i + 1) * hiShare) > Math.floor(i * hiShare) ? hi : lo,
  );
}

function slotRatio(slot: Slot, aspect: number, style: AlbumStyle): number {
  if (style === 'collage') return aspect * 0.86; // polaroid photo area
  return (slot[2] * aspect) / slot[3];
}

function matchScore(
  photos: readonly PhotoInfo[],
  template: readonly Slot[],
  aspect: number,
  style: AlbumStyle,
) {
  const ratios = template.map((s) => slotRatio(s, aspect, style)).sort((a, b) => b - a);
  const orient = [...photos]
    .map((p) => (p.orientation === 'landscape' ? 1.5 : p.orientation === 'portrait' ? 0.75 : 1))
    .sort((a, b) => b - a);
  return ratios.reduce((sum, r, i) => sum - Math.abs(Math.log(r / (orient[i] ?? 1))), 0);
}

function dateCaption(t: number): string {
  const d = new Date(t);
  const weekday = d.toLocaleDateString('en-GB', { weekday: 'long' });
  const month = d.toLocaleDateString('en-GB', { month: 'long' });
  return `${weekday}, ${d.getDate()} ${month}`;
}

function shortDate(t: number): string {
  const d = new Date(t);
  return `${d.getDate()} ${d.toLocaleDateString('en-GB', { month: 'short' })}`;
}

interface BuildContext {
  o: AlbumOptions;
  aspect: number;
  theme: { paper: string; ink: string };
  design: Design | null;
}

function base(ctx: BuildContext, extra: Partial<Page> = {}): Page {
  const { o, theme, design } = ctx;
  const style = o.style;
  return {
    cells: [],
    background: theme.paper,
    // Film pages keep photos clear of the sprocket strips.
    margin:
      design?.ornament === 'sprockets'
        ? 0.1
        : style === 'magazine'
          ? 0
          : style === 'collage'
            ? 0.05
            : 0.09,
    gap: style === 'magazine' ? 0.012 : 0.05,
    look: { ...(design?.look ?? LOOK[style]) },
    texture:
      design?.texture ??
      (o.texture && o.texture !== 'auto' ? o.texture : style === 'collage' ? 'paper' : 'none'),
    ...(design
      ? {
          ornament: design.ornament,
          accent: design.accent,
          ...(design.ornament === 'stamp' && o.subtitle
            ? { stampText: o.subtitle.toUpperCase() }
            : {}),
        }
      : {}),
    ...extra,
  };
}

/** Title font for covers and dividers. */
const titleFont = (ctx: BuildContext, fallback: FontId): FontId => ctx.design?.font ?? fallback;

/** A page caption: the short line as the title, the day or date under it. */
function caption(
  ctx: BuildContext,
  title: string,
  detail: string,
  position: TextBlock['position'],
): TextBlock {
  const { o } = ctx;
  return {
    title,
    subtitle: detail,
    position,
    font:
      ctx.design?.captionFont ??
      (o.style === 'collage' ? 'script' : o.style === 'magazine' ? 'bold' : 'serif'),
    size: o.style === 'collage' ? 0.62 : o.style === 'magazine' ? 0.5 : 0.46,
    align: o.style === 'magazine' ? 'left' : 'center',
    color: 'auto',
  };
}

/**
 * Classic pages read like a book: the caption sits just under the photos.
 * Magazine full-bleed and collage pages keep their caption at the page edge.
 */
function captionPosition(style: AlbumOptions['style'], cellCount: number): TextBlock['position'] {
  if (style === 'collage') return 'top';
  if (style === 'classic') return 'below';
  return cellCount === 1 ? 'bottom' : 'below';
}

/** Space kept free for the caption, as a share of the content height. */
interface Band {
  top: number;
  bottom: number;
}

function cellsFor(
  ctx: BuildContext,
  photos: readonly PhotoInfo[],
  template: readonly Slot[],
  band: Band,
  photoCaption: (p: PhotoInfo) => string | undefined,
): Cell[] {
  const { o, aspect } = ctx;
  const { top, bottom } = band;
  const span = 1 - top - bottom;
  const frame: Frame =
    o.style === 'collage'
      ? 'polaroid'
      : (ctx.design?.frame ?? (o.style === 'classic' ? 'shadow' : 'none'));
  if (o.style === 'collage') {
    return template.map((slot, i) => {
      const [cx, cy0, w0, , rot] = slot as [number, number, number, number, number];
      const p = photos[i]!;
      // Polaroids shrink a little when a caption band takes space.
      const w = w0 * Math.min(1, span + 0.1);
      const h = (w * aspect) / 0.86;
      const cy = top + cy0 * span;
      // Keep tilted polaroids clear of the page edge and the page number.
      const y = Math.max(top, Math.min(cy - h / 2, 1 - bottom - h - 0.045));
      return {
        itemId: p.id,
        x: cx - w / 2,
        y,
        w,
        h,
        frame,
        rotate: rot,
        tape: i % 2 === 0,
        caption: photoCaption(p),
      };
    });
  }
  const rects = template.map((s) => s.slice(0, 4) as Rect);
  const fitted = fitToTemplate(photos, rects, aspect / span);
  const cells: Cell[] = rects.map(([x, y, w, h], i) => ({
    itemId: fitted[i]!.id,
    x,
    y: top + y * span,
    w,
    h: h * span,
    frame,
  }));
  return shapeCells(o.style, cells, aspect, ctx.design);
}

function idHash(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h;
}

/** Make a cell square on the page (for a round photo), keeping its centre. */
function squareCell(c: Cell, aspect: number): Cell {
  const side = Math.min(c.w * aspect, c.h) * 0.94;
  const w = side / aspect;
  return { ...c, x: c.x + (c.w - w) / 2, y: c.y + (c.h - side) / 2, w, h: side };
}

/**
 * Give photos a little character: rounded corners, window arches,
 * photo-mount corners and round insets, varied from page to page but always
 * the same for the same photos. Full-bleed photos stay rectangular.
 */
export function shapeCells(
  style: AlbumOptions['style'],
  cells: Cell[],
  aspect: number,
  design: Design | null = null,
): Cell[] {
  if (style === 'collage' || cells.length === 0) return cells;
  const seed = idHash(cells[0]!.itemId);
  const ratio = (c: Cell) => (c.w * aspect) / c.h;
  const bleed = cells.length === 1 && cells[0]!.w >= 0.99 && cells[0]!.h >= 0.99;
  if (bleed) return cells;
  const out = cells.map((c) => ({ ...c }));
  if (design) {
    // Designs bring their own shapes; arches only suit taller photos.
    out.forEach((c, i) => {
      let shape = design.shapes[(seed + i) % design.shapes.length]!;
      if (shape === 'arch' && ratio(c) >= 1.05) shape = 'rounded';
      if (shape === 'circle' && (ratio(c) < 0.7 || ratio(c) > 1.45)) shape = 'oval';
      out[i] = shape === 'circle' ? { ...squareCell(c, aspect), shape } : { ...c, shape };
      if (design.corners && (shape === 'rect' || shape === 'rounded')) out[i]!.corners = true;
    });
    return out;
  }
  if (style === 'classic') {
    if (out.length === 1) {
      const c = out[0]!;
      const pick = seed % 4;
      if (pick === 1 && ratio(c) < 1.05) c.shape = 'arch';
      else if (pick === 2) c.corners = true;
      else c.shape = 'rounded';
      return out;
    }
    const mounts = seed % 3 === 0;
    for (const c of out) {
      if (mounts) c.corners = true;
      else c.shape = 'rounded';
    }
  } else {
    // Magazine pages keep crisp rectangles, with an occasional round inset.
    for (const c of out) c.shape = 'rect';
  }
  // With three or more photos, the smallest roughly square one becomes a round inset.
  if (out.length >= 3 && seed % 2 === 0) {
    let k = -1;
    for (let i = 0; i < out.length; i += 1) {
      const r = ratio(out[i]!);
      if (r > 0.7 && r < 1.45 && (k < 0 || out[i]!.w * out[i]!.h < out[k]!.w * out[k]!.h)) k = i;
    }
    if (k >= 0) {
      out[k] = { ...squareCell(out[k]!, aspect), shape: 'circle', corners: false };
    }
  }
  return out;
}

function coverPage(ctx: BuildContext, ranked: readonly PhotoInfo[]): Page {
  const { o, theme } = ctx;
  const title = o.title || 'Our Album';
  const text: TextBlock = {
    title,
    subtitle: o.subtitle,
    position: o.style === 'classic' ? 'bottom' : 'top',
    font: titleFont(
      ctx,
      o.style === 'collage' ? 'script' : o.style === 'magazine' ? 'bold' : 'serif',
    ),
    size: o.style === 'magazine' ? 1.35 : o.style === 'collage' ? 1.4 : 1.1,
    align: o.style === 'magazine' ? 'left' : 'center',
    color: o.style === 'magazine' ? 'auto' : theme.ink,
  };
  const best = ranked[0]!;
  if (o.style === 'magazine')
    return base(ctx, { cells: [{ itemId: best.id, x: 0, y: 0, w: 1, h: 1, frame: 'none' }], text });
  if (o.style === 'collage') {
    const picks = ranked.slice(0, 3);
    const tpl = TEMPLATES.collage[picks.length]![0]!;
    const cells = cellsFor(ctx, picks, tpl, { top: 0.24, bottom: 0 }, () => undefined);
    return base(ctx, { cells, text });
  }
  return base(ctx, {
    margin: 0.11,
    cells: [{ itemId: best.id, x: 0.04, y: 0.02, w: 0.92, h: 0.72, frame: 'shadow' }],
    text,
  });
}

/** A chapter divider: "Day 2", its date, and a small round photo of the day. */
function dividerPage(
  ctx: BuildContext,
  n: number,
  group: readonly PhotoInfo[],
  pageNumber: number,
  story = '',
  heading?: { title: string; subtitle: string },
): Page {
  const { o, theme, aspect } = ctx;
  const best = [...group].sort((a, b) => b.score - a.score)[0]!;
  const side = 0.34;
  const w = side / aspect;
  const cell: Cell = {
    itemId: best.id,
    x: 0.5 - w / 2,
    y: 0.2,
    w,
    h: side,
    frame: ctx.design?.frame ?? 'shadow',
    shape: 'circle',
  };
  return base(ctx, {
    cells: [cell],
    margin: 0,
    pageNumber,
    text: {
      title: heading?.title ?? `Day ${n}`,
      subtitle: heading?.subtitle ?? dateCaption(group[0]!.takenAt),
      position: 'below',
      font: titleFont(ctx, o.style === 'collage' ? 'script' : 'serif'),
      size: 1.1,
      align: 'center',
      color: theme.ink,
      ...(story ? { body: story } : {}),
    },
  });
}

function endPage(ctx: BuildContext, photo: PhotoInfo | undefined): Page {
  const { o, theme } = ctx;
  const text: TextBlock = {
    title: o.title || 'Until next time',
    subtitle: o.subtitle,
    position: 'bottom',
    font: titleFont(ctx, o.style === 'collage' ? 'script' : 'serif'),
    size: 0.8,
    align: 'center',
    color: theme.ink,
  };
  const cells: Cell[] = photo
    ? [
        {
          itemId: photo.id,
          x: 0.22,
          y: 0.12,
          w: 0.56,
          h: 0.46,
          frame: o.style === 'collage' ? 'polaroid' : (ctx.design?.frame ?? 'shadow'),
          rotate: o.style === 'collage' ? 3 : undefined,
          ...(ctx.design && o.style !== 'collage' ? { shape: ctx.design.shapes[0] } : {}),
        },
      ]
    : [];
  return base(ctx, { margin: 0.1, cells, text });
}

function buildOne(
  photos: readonly PhotoInfo[],
  o: AlbumOptions,
  aspect: number,
  density: 'balanced' | 'airy' | 'rich',
  seed: number,
): Page[] {
  const design = o.design && o.design !== 'auto' ? DESIGNS[o.design] : null;
  const ctx: BuildContext = {
    o,
    aspect,
    theme: design ? { paper: design.paper, ink: design.ink } : THEME[o.theme],
    design,
  };
  const ranked = [...photos].sort((a, b) => b.score - a.score);
  const max = MAX_PER_PAGE[o.style];
  const pattern =
    o.pages === 'auto'
      ? DENSITY[o.style][density]
      : patternForPages(
          photos.length,
          Math.round(o.pages * (density === 'airy' ? 1.25 : density === 'rich' ? 0.8 : 1)),
          max,
        );
  // People chapters: each person's photos together (each photo once), then everything else.
  const personStart = new Map<number, string>();
  let groups: PhotoInfo[][];
  if (o.people?.length) {
    groups = [];
    const used = new Set<string>();
    const sections = [
      ...o.people.map((pp) => ({ name: pp.name, ids: new Set(pp.ids) })),
      { name: 'Everyone else', ids: null as Set<string> | null },
    ];
    for (const sec of sections) {
      const mine = photos.filter((p) => !used.has(p.id) && (!sec.ids || sec.ids.has(p.id)));
      if (mine.length === 0 || (!sec.ids && mine.length < 2)) continue;
      mine.forEach((p) => used.add(p.id));
      personStart.set(groups.length, sec.name);
      groups.push(...paginate(mine, pattern, max));
    }
  } else groups = paginate(photos, pattern, max);

  const pages: Page[] = [coverPage(ctx, ranked)];
  const writer = new CaptionWriter(o.occasion ?? 'general', seed);
  const insight = (p: PhotoInfo): PhotoInsight =>
    o.insights?.get(p.id) ?? { id: p.id, takenAt: p.takenAt, faces: 0, labels: null, scene: null };
  const times = photos.map((p) => p.takenAt);
  const firstDay = times.length ? Math.min(...times) : 0;
  const dayCount = new Set(times.map((t) => new Date(t).toDateString())).size;
  const multiDay = dayCount > 1;
  const photoCaption = (p: PhotoInfo) =>
    o.captions === 'none'
      ? undefined
      : (o.captions === 'smart' && writer.photo(insight(p))) || shortDate(p.takenAt);

  let lastTemplate = '';
  let lastDay = '';
  let chapter = 0;
  let spreads = 0;
  const scoreCut =
    [...photos].sort((a, b) => b.score - a.score)[Math.floor(photos.length / 4)]?.score ?? 0;
  groups.forEach((group, gi) => {
    // A divider page where each day starts (multi-day albums, when chapters are on).
    const groupDay = new Date(group[0]!.takenAt).toDateString();
    const who = personStart.get(gi);
    if (who) {
      // The person's chapter: their name, how many photos, and their best photo in a circle.
      const count = groups
        .slice(gi, [...personStart.keys()].find((k) => k > gi) ?? groups.length)
        .reduce((a, g) => a + g.length, 0);
      pages.push(
        dividerPage(ctx, 0, group, pages.length + 1, '', {
          title: who,
          subtitle: `${count} photo${count === 1 ? '' : 's'}`,
        }),
      );
    } else if (o.chapters && !o.people?.length && multiDay && groupDay !== lastDay) {
      chapter += 1;
      const story = o.chapterStories
        ? chapterStory({
            day: chapter,
            days: dayCount,
            photos: photos
              .filter((p) => new Date(p.takenAt).toDateString() === groupDay)
              .map(insight),
            occasion: o.occasion,
            place: o.place,
          })
        : '';
      pages.push(dividerPage(ctx, chapter, group, pages.length + 1, story));
    }
    // Now and then a strong landscape photo runs across two facing pages (left page = even number).
    const lone = group.length === 1 ? group[0]! : null;
    if (
      lone &&
      o.style !== 'collage' &&
      lone.orientation === 'landscape' &&
      lone.score >= scoreCut &&
      spreads < 2 &&
      (pages.length + 1) % 2 === 0
    ) {
      spreads += 1;
      lastDay = groupDay;
      const title = o.captions === 'smart' ? writer.page([insight(lone)]) : '';
      const detail = o.captions !== 'none' ? dateCaption(lone.takenAt) : '';
      const cell: Cell = { itemId: lone.id, x: 0, y: 0, w: 2, h: 1, frame: 'none' };
      pages.push(base(ctx, { cells: [cell], margin: 0, gap: 0, pageNumber: pages.length + 1 }));
      pages.push(
        base(ctx, {
          cells: [{ ...cell, x: -1 }],
          margin: 0,
          gap: 0,
          pageNumber: pages.length + 1,
          ...(title || detail ? { text: caption(ctx, title, detail, 'bottom') } : {}),
        }),
      );
      return;
    }
    const options =
      TEMPLATES[o.style][group.length] ?? TEMPLATES[o.style][Math.min(group.length, max)]!;
    const scored = options
      .map((t, i) => ({
        t,
        key: `${group.length}:${i}`,
        score:
          matchScore(group, t, aspect, o.style) +
          ((i + seed + gi) % options.length === 0 ? 0.15 : 0),
      }))
      .sort((a, b) => b.score - a.score);
    const pick = scored.find((s) => s.key !== lastTemplate) ?? scored[0]!;
    lastTemplate = pick.key;

    const first = group[0]!.takenAt;
    const day = new Date(first).toDateString();
    const newDay = day !== lastDay;
    lastDay = day;

    // Smart: a short caption on every page, with the date where a day starts.
    // Dates: just the date where a day starts. Collage pages also caption each polaroid.
    let title = '';
    let detail = '';
    if (o.captions === 'smart') {
      title = writer.page(group.slice(0, pick.t.length).map(insight));
      detail = newDay ? dateCaption(first) : detailLine(first, firstDay, multiDay);
    } else if (o.captions === 'dates' && newDay) {
      title = dateCaption(first);
    }
    const hasText = Boolean(title || detail);
    const fullBleed = o.style === 'magazine' && pick.t.length === 1;
    const band: Band =
      !hasText || fullBleed
        ? { top: o.style === 'collage' ? 0.02 : 0, bottom: 0 }
        : o.style === 'collage'
          ? { top: 0.13, bottom: 0 }
          : { top: 0, bottom: o.style === 'magazine' ? 0.13 : 0.15 };
    // A polaroid never repeats the page title above it.
    const cells = cellsFor(ctx, group.slice(0, pick.t.length), pick.t, band, (p) => {
      const c = photoCaption(p);
      return c && c.toLowerCase() === title.toLowerCase() ? shortDate(p.takenAt) : c;
    });
    pages.push(
      base(ctx, {
        cells,
        text: hasText
          ? caption(ctx, title, detail, captionPosition(o.style, cells.length))
          : undefined,
        pageNumber: pages.length + 1,
      }),
    );
  });

  const used = new Set(pages.flatMap((p) => p.cells.map((c) => c.itemId)));
  const endPhoto = ranked[1] ?? ranked.find((p) => !used.has(p.id)) ?? ranked[0];
  pages.push(endPage(ctx, endPhoto));
  return pages;
}

export function buildAlbumRecipes(photos: readonly PhotoInfo[], o: AlbumOptions): AlbumRecipe[] {
  if (photos.length === 0) return [];
  const { w, h } = pageMm(o.size, o.orientation);
  const aspect = w / h;
  const make = (
    id: string,
    name: string,
    desc: string,
    density: 'balanced' | 'airy' | 'rich',
    seed: number,
  ): AlbumRecipe => {
    const pages = buildOne(photos, o, aspect, density, seed);
    return { id, name, description: `${pages.length} pages · ${desc}`, pages };
  };
  return [
    make('album-balanced', 'Balanced', 'a mix of single photos and groups', 'balanced', 0),
    make('album-airy', 'Airy', 'fewer photos per page, more space', 'airy', 1),
    make('album-rich', 'Rich', 'more photos per page, fewer pages', 'rich', 2),
  ];
}
