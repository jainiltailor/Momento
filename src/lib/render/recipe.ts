/**
 * A recipe describes one output (a post, an album page) as data: which photos
 * go where, the look and the text. Outputs are rendered from recipes, so edits
 * only change the recipe and re-render; no pixels are kept between edits.
 */

export type LookMood = 'clean' | 'vibrant' | 'vintage' | 'pastel' | 'mono';
export type FontId = 'sans' | 'serif' | 'script' | 'bold';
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
  texture?: 'paper' | 'linen' | 'grain' | 'none';
  /** A small decoration drawn on the page (album designs). */
  ornament?: 'none' | 'frame' | 'stamp' | 'confetti' | 'sprockets' | 'rule';
  /** Colour for the ornament. */
  accent?: string;
  /** Words in a travel stamp, e.g. "GOA · 2026". */
  stampText?: string;
  /** Printed small at the foot of album pages. */
  pageNumber?: number;
  /** Free text boxes, drawn last. */
  boxes?: TextBox[];
}

export const NEUTRAL_LOOK: Look = { mood: 'clean', strength: 0.6, brightness: 0, warmth: 0 };

export function cloneRecipe<T>(recipe: T): T {
  return structuredClone(recipe);
}
