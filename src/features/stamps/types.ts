export type DesignId =
  | 'classic'
  | 'engraved'
  | 'modern'
  | 'heritage'
  | 'airmail'
  | 'classic-postmark'
  | 'heritage-postmark';

export type StampShape = 'auto' | 'portrait' | 'landscape';

/** How one stamp looks. Everything here is the user's choice. */
export interface StampStyle {
  design: DesignId;
  /** null: as the design usually has it. */
  postmark: boolean | null;
  /** Airmail stripes. null: taken from the photo. */
  border: { main: string; second: string } | null;
  shape: StampShape;
  /** Where the photo sits in its window, 0..1 each way. null: placed by faces. */
  position: { x: number; y: number } | null;
  zoom: number;
}

export interface DesignInfo {
  id: DesignId;
  name: string;
  hint: string;
  /** The place and date are only in the postmark, not printed on the stamp as well. */
  markOnly?: boolean;
  postmark: boolean;
}

export const DESIGNS: readonly DesignInfo[] = [
  { id: 'classic', name: 'Classic', hint: 'White border, name underneath', postmark: true },
  {
    id: 'classic-postmark',
    name: 'Classic Postmark',
    hint: 'Place and date only in the postmark',
    postmark: true,
    markOnly: true,
  },
  { id: 'heritage', name: 'Heritage', hint: 'Fine patterned border', postmark: true },
  {
    id: 'heritage-postmark',
    name: 'Heritage Postmark',
    hint: 'Patterned border, postmark only',
    postmark: true,
    markOnly: true,
  },
  { id: 'engraved', name: 'Engraved', hint: 'Line engraving in one ink', postmark: false },
  { id: 'modern', name: 'Modern', hint: 'Photo to the edge, bold name', postmark: false },
  { id: 'airmail', name: 'Airmail', hint: 'Striped border in your colours', postmark: false },
];

export const designInfo = (id: DesignId): DesignInfo => DESIGNS.find((d) => d.id === id)!;

export const DEFAULT_STYLE: StampStyle = {
  design: 'classic',
  postmark: null,
  border: null,
  shape: 'auto',
  position: null,
  zoom: 1,
};

/** 4K: the long side of a finished stamp, in pixels. */
export const LONG_4K = 3840;

/** Stamps are always 5:4 or 4:5, so the holes meet exactly at the corners. */
export function stampSize(long: number, landscape: boolean) {
  const l = Math.max(30, Math.round(long / 30) * 30);
  const s = (l * 4) / 5;
  return landscape ? { width: l, height: s } : { width: s, height: l };
}

export const isLandscape = (shape: StampShape, w: number, h: number) =>
  shape === 'auto' ? w > h * 1.05 : shape === 'landscape';
