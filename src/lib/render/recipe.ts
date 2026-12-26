/**
 * A recipe describes one output (a post, an album page) as data: which photos
 * go where, the look and the text. Outputs are rendered from recipes, so edits
 * only change the recipe and re-render; no pixels are kept between edits.
 */

export type LookMood = 'clean' | 'vibrant' | 'vintage' | 'pastel' | 'mono';
export type FontId = 'sans' | 'serif' | 'script' | 'bold' | 'display' | 'mono';
/** 'below' sits just under the photos, like a caption in a book. */
export type TextPosition = 'top' | 'center' | 'bottom' | 'below';
export type Frame = 'none' | 'border' | 'polaroid' | 'shadow';

export interface Look {
  mood: LookMood;
  /** 0..1.5: how strongly the mood is applied. */
  strength: number;
  /** -0.3..0.3 added brightness. */
  brightness: number;
  /** -0.3..0.3: negative is cooler, positive warmer. */
  warmth: number;
}

export interface Cell {
  itemId: string;
  /** The subject breaks out over the top of its frame (needs a subject mask). */
  breakout?: boolean;
  /** Position and size on the page, 0..1. */
  x: number;
  y: number;
  w: number;
  h: number;
  frame: Frame;
  /** Degrees; used by scrapbook and polaroid styles. */
  rotate?: number;
  /** Optional caption under a polaroid. */
  caption?: string;
  /** A strip of washi tape across the top edge (scrapbook style). */
  tape?: boolean;
  /** The photo's outline; a plain rectangle when not given. */
  shape?: PhotoShape;
  /** Dark photo-mount corners, as in an old album. */
  corners?: boolean;
  /** A crop chosen by hand: the centre of the view (0..1 of the photo) and zoom (1 = as large as fits). */
  crop?: CellCrop;
  /** Change what's behind the person: blurred, a colour, or nothing (the page shows through). */
  subject?: { bg: 'blur' | 'color' | 'none'; color?: string };
  /** Draw the person over the page's title (text behind them). */
  front?: boolean;
  /** A sticker-style outline round a cut-out (with the background removed), as a colour. */
  outline?: string;
  /** Things removed by hand: circles, as shares of the photo (x, y) and of its long side (r). */
  erase?: Array<{ x: number; y: number; r: number }>;
  /** 'contain' shows the whole photo; `fill` says what goes around it. */
  fit?: 'cover' | 'contain';
  fill?: 'blur' | 'mirror' | 'stretch' | 'color';
  fillColor?: string;
}

/** Something stuck on the page: a cut-out of a photo's subject, an emoji or a shape. */
export interface Sticker {
  id: string;
  kind: 'cutout' | 'emoji' | 'shape';
  itemId?: string;
  emoji?: string;
  shape?: 'heart' | 'star' | 'circle' | 'arrow' | 'tape' | 'stamp' | 'sparkle' | 'cloud';
  color?: string;
  /** Centre, 0..1 of the page. */
  x: number;
  y: number;
  /** Width as a share of the page width. */
  size: number;
  rotate?: number;
  /** Words on a stamp sticker, e.g. a date. */
  label?: string;
}

export interface CellCrop {
  x: number;
  y: number;
  zoom: number;
}

/** Free text placed by hand. */
export interface TextBox {
  id: string;
  text: string;
  /** Centre of the box, 0..1 of the page. */
  x: number;
  y: number;
  /** Font size as a share of the page width. */
  size: number;
  font: FontId;
  color: string;
  /** A soft pill behind the text. */
  pill?: boolean;
  /** Degrees. */
  rotate?: number;
}

export type PhotoShape = 'rect' | 'rounded' | 'arch' | 'circle' | 'oval';

export interface TextBlock {
  title: string;
  subtitle: string;
  position: TextPosition;
  font: FontId;
  /** Multiplier on the default size. */
  size: number;
  align: 'left' | 'center';
  /** CSS colour, or 'auto' for white on photos and ink on paper. */
  color: string;
  /** A short paragraph under the subtitle (album chapter stories). */
  body?: string;
  /** Moved by hand: centre x and centre y, 0..1 of the page. Overrides `position`. */
  x?: number;
  y?: number;
}

export interface Page {
  cells: Cell[];
  /** Page colour behind and between photos. */
  background: string;
  /** Inner margin as a share of the page width (0 = full bleed). */
  margin: number;
  /** Gap between cells as a share of the page width. */
  gap: number;
  text?: TextBlock;
  look: Look;
  /** Optional paper texture: scrapbook paper, wedding linen or film grain. */
  texture?: 'paper' | 'linen' | 'grain' | 'watercolor' | 'dots' | 'none';
  /** A small decoration drawn on the page (album designs). */
  ornament?:
    | 'none'
    | 'frame'
    | 'stamp'
    | 'confetti'
    | 'sprockets'
    | 'rule'
    | 'rangoli'
    | 'snow'
    | 'paws'
    | 'doodles'
    | 'waves';
  /** Colour for the ornament. */
  accent?: string;
  /** Words in a travel stamp, e.g. "GOA · 2026". */
  stampText?: string;
  /** Printed small at the foot of album pages. */
  pageNumber?: number;
  /** Free text boxes, drawn last. */
  boxes?: TextBox[];
  /** Stickers, drawn over everything. */
  stickers?: Sticker[];
  /** Layers of page art: a pattern, colour washes, a photo background, and tape, torn paper, labels and doodles. */
  art?: import('./art.ts').PageArt;
  /** A route map: where the photos were taken, as points 0..1 inside the map box, in time order. */
  map?: { points: Array<[number, number]>; stops: number; color: string; ink: string };
  /** Ruled lines for writing on (a notes and wishes page). */
  lines?: { count: number; color: string; top: number; bottom: number };
  /** Page art put aside by "plain pages", to bring back. */
  saved?: import('./art.ts').PageArt;
}

export const NEUTRAL_LOOK: Look = { mood: 'clean', strength: 0.6, brightness: 0, warmth: 0 };

export function cloneRecipe<T>(recipe: T): T {
  return structuredClone(recipe);
}
