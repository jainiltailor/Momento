/** Where everything goes on a journal page, in millimetres. Shared by the drawing and the tap targets. */
import type { Trim } from '../album/layouts.ts';
import type { Box } from '../books/arrange.ts';
import { hashId } from '../stamps/geometry.ts';
import { placePhotos, type JournalPage, type JournalStyleId } from './plan.ts';

export interface Caption {
  /** Words the user wrote. */
  line: string;
  place: string;
  date: string;
  hidden: boolean;
}

export interface Cell {
  id: string;
  photo: Box;
  /** The space for the caption, below the photo or on it. */
  caption: Box;
  /** Degrees. */
  tilt: number;
  /** The photo fills the whole page, to the edge. */
  full: boolean;
  /** Shown on an instant-photo frame. */
  frame: Box | null;
}

/** Everything is a little larger on large pages and smaller on small ones. */
export const unit = (trim: Trim) => Math.min(1.25, Math.max(0.7, Math.min(trim.w, trim.h) / 210));

const MARGIN: Record<JournalStyleId, number> = {
  travel: 17,
  editorial: 18,
  field: 18,
  midnight: 18,
  instant: 15,
};
const TILT: Record<JournalStyleId, number> = {
  travel: 1.3,
  editorial: 0,
  field: 0,
  midnight: 0,
  instant: 2.4,
};

/** An instant photo's frame around a 1 × 1 picture. */
export const FRAME = { side: 0.055, foot: 0.25 };
const FRAME_ASPECT = (1 + 2 * FRAME.side) / (1 + FRAME.side + FRAME.foot);

export const shown = (c: Caption) => !c.hidden && !!(c.line || c.place || c.date);

export function headingHeight(trim: Trim, style: JournalStyleId): number {
  return (style === 'editorial' ? 45 : 31) * unit(trim);
}

export function layoutPage(
  page: Extract<JournalPage, { kind: 'photos' }>,
  trim: Trim,
  style: JournalStyleId,
  captionOf: (id: string) => Caption,
): Cell[] {
  const u = unit(trim);
  const m = MARGIN[style] * u;
  const top = page.heading ? m * 0.85 + headingHeight(trim, style) : m;
  const area = { x: m, y: top, w: trim.w - 2 * m, h: trim.h - top - m * 0.95 };
  const captions = page.photos.map((p) => captionOf(p.id));
  const tilt = (id: string) => (((hashId(id) % 1000) / 1000) * 2 - 1) * TILT[style];

  const only = page.photos.length === 1 && !page.heading ? page.photos[0]! : null;
  if (style === 'editorial' && only) {
    const pa = trim.w / trim.h;
    // Only when most of the photo survives filling the page.
    if (Math.min(pa / only.aspect, only.aspect / pa) > 0.6) {
      const all = { x: 0, y: 0, w: trim.w, h: trim.h };
      const h = 26 * u;
      return [
        {
          id: only.id,
          photo: all,
          caption: { x: m, y: trim.h - h, w: trim.w - 2 * m, h },
          tilt: 0,
          full: true,
          frame: null,
        },
      ];
    }
  }

  if (style === 'instant') {
    const frames = placePhotos(
      page.photos.map(() => FRAME_ASPECT),
      area,
      9 * u,
      0,
    );
    return frames.map((f, i) => {
      // One alone would be larger than any instant photo.
      const k = Math.min(1, (165 * u) / f.h);
      const frame = {
        x: f.x + (f.w * (1 - k)) / 2,
        y: f.y + (f.h * (1 - k)) / 2,
        w: f.w * k,
        h: f.h * k,
      };
      const s = frame.w / (1 + 2 * FRAME.side);
      const side = s * FRAME.side;
      const id = page.photos[i]!.id;
      return {
        id,
        photo: { x: frame.x + side, y: frame.y + side, w: s, h: s },
        caption: { x: frame.x + side, y: frame.y + side + s, w: s, h: s * FRAME.foot },
        tilt: tilt(id),
        full: false,
        frame,
      };
    });
  }

  const any = captions.some(shown);
  const lines = captions.some((c) => shown(c) && c.line);
  const room = any ? (lines ? 15 : 8.5) * u : 0;
  const aspects = page.photos.map((p) => Math.min(2.4, Math.max(0.58, p.aspect)));
  return placePhotos(aspects, area, 8 * u, room, 42 * u).map((photo, i) => ({
    id: page.photos[i]!.id,
    photo,
    caption: { x: photo.x, y: photo.y + photo.h, w: photo.w, h: room },
    // A wide photo turns less, so its corner stays off the caption.
    tilt: tilt(page.photos[i]!.id) * Math.min(1, (60 * u) / photo.w),
    full: false,
    frame: null,
  }));
}
