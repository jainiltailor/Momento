import {
  isSquare,
  pageMm,
  type PageOrientation,
  type PageSize,
  type Trim,
} from '../album/layouts.ts';

/** The page a book is made on. Nothing is chosen for the user: they are asked. */
export interface BookSize {
  size: PageSize | 'custom' | null;
  orientation: PageOrientation | null;
  /** Millimetres, for 'custom'. */
  custom: Trim;
}

export const NO_SIZE: BookSize = {
  size: null,
  orientation: null,
  custom: { w: 200, h: 250 },
};

/** Smallest and largest page side, in millimetres. */
export const MM_LIMITS = { min: 100, max: 420 };

export const SIZES: ReadonlyArray<{ id: PageSize; label: string; hint: string }> = [
  { id: 'a4', label: 'A4', hint: '21 × 29.7 cm' },
  { id: 'a5', label: 'A5', hint: '14.8 × 21 cm' },
  { id: 'a3', label: 'A3', hint: '29.7 × 42 cm' },
  { id: 'square', label: 'Square', hint: '21 × 21 cm' },
  { id: 'square30', label: 'Large square', hint: '30 × 30 cm' },
  { id: 'cm20', label: '20 × 20 cm', hint: 'Photo book' },
  { id: 'in8', label: '8 × 8 in', hint: '20.3 × 20.3 cm' },
  { id: 'in8x11', label: '8.5 × 11 in', hint: '21.6 × 27.9 cm' },
  { id: 'in12', label: '12 × 12 in', hint: '30.5 × 30.5 cm' },
];

const clampMm = (v: number) =>
  Math.round(Math.min(MM_LIMITS.max, Math.max(MM_LIMITS.min, v || MM_LIMITS.min)));

/** Square and custom pages have no direction to ask about. */
export const needsDirection = (s: BookSize) =>
  s.size !== null && s.size !== 'custom' && !isSquare(s.size);

/** The page in millimetres, or null while something is still to be chosen. */
export function trimOf(s: BookSize): Trim | null {
  if (!s.size) return null;
  if (s.size === 'custom') return { w: clampMm(s.custom.w), h: clampMm(s.custom.h) };
  if (needsDirection(s) && !s.orientation) return null;
  return pageMm(s.size, s.orientation ?? 'portrait');
}

export const sizeLabel = (t: Trim) =>
  `${(t.w / 10).toLocaleString('en', { maximumFractionDigits: 1 })} × ${(t.h / 10).toLocaleString('en', { maximumFractionDigits: 1 })} cm`;
