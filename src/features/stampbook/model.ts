/** The stamp book as it stands: its pages and how to draw them, for the preview and the files alike. */
import { canvasToBlob, releaseCanvas } from '../../lib/canvas.ts';
import { ensureFonts } from '../../lib/render/fonts.ts';
import type { Trim } from '../album/layouts.ts';
import { suggestTitles } from '../books/chapters.ts';
import { coverItem, type CoverChoice } from '../books/cover.ts';
import type { DrawPage } from '../books/export.ts';
import { bookPhotos } from '../books/photos.ts';
import { pictureKey } from '../media/changed.ts';
import type { MediaItem } from '../media/types.ts';
import type { PhotoLabel } from '../notes/store.ts';
import { landscapeOf, renderStamp } from '../stamps/engine.ts';
import { DEFAULT_STYLE, type StampStyle } from '../stamps/types.ts';
import { drawStampPage, pageKey, type StampBookInput } from './draw.ts';
import { planStampBook, type BookStyleId, type Density, type StampPage } from './plan.ts';

export interface StampBookChoices {
  style: BookStyleId;
  trim: Trim;
  density: Density;
  cover: CoverChoice;
}

export interface StampBookModel {
  title: string;
  subtitle: string;
  pages: StampPage[];
  /** Changes when page `i` would look different. */
  keyOf: (i: number) => string;
  draw: DrawPage;
  /** One page as a small picture. */
  picture: (i: number, width: number) => Promise<Blob>;
}

const NO_WORDS: PhotoLabel = { place: '', region: '', country: '', date: null };
const COVER_STYLE: StampStyle = { ...DEFAULT_STYLE, design: 'modern' };

export function buildStampBook(
  items: readonly MediaItem[],
  styleFor: (id: string) => StampStyle,
  labelFor: (item: MediaItem) => PhotoLabel,
  o: StampBookChoices,
): StampBookModel {
  const photos = bookPhotos(items, labelFor);
  const hint = suggestTitles(photos, 'Stamps');
  const title = o.cover.title.trim() || hint.title;
  const subtitle = o.cover.subtitle.trim() || hint.subtitle;
  const front = coverItem(o.cover, items);
  const byId = new Map(items.map((i) => [i.id, i]));
  const labels = new Map(photos.map((p) => [p.id, p.label]));
  const input: StampBookInput = {
    style: o.style,
    trim: o.trim,
    title,
    subtitle,
    cover: async (long) => (front ? renderStamp(front, COVER_STYLE, NO_WORDS, long) : null),
    coverAspect: front && landscapeOf(front, COVER_STYLE) ? 1.25 : 0.8,
    stamp: async (id, long) => {
      const item = byId.get(id);
      return item ? renderStamp(item, styleFor(id), labelFor(item), long) : null;
    },
    landscape: (id) => {
      const item = byId.get(id);
      return !!item && landscapeOf(item, styleFor(id));
    },
  };
  const pages = planStampBook(photos, o.trim, o.style, o.density);
  const stampKey = (p: { id: string }) =>
    `${pictureKey(byId.get(p.id)!)}${JSON.stringify(styleFor(p.id))}${JSON.stringify(labels.get(p.id))}`;
  const draw: DrawPage = (i, scale, bleed) => drawStampPage(input, pages[i]!, i, scale, bleed);
  return {
    title,
    subtitle,
    pages,
    keyOf: (i) => {
      const page = pages[i]!;
      const own =
        page.kind === 'cover' || page.kind === 'owner'
          ? `${front && pictureKey(front)}|${title}|${subtitle}`
          : i;
      return `stampbook|${o.style}|${o.trim.w}x${o.trim.h}|${own}|${pageKey(page, stampKey)}`;
    },
    draw,
    picture: async (i, width) => {
      await ensureFonts();
      const c = await draw(i, width / o.trim.w, 0);
      try {
        return await canvasToBlob(c, 'image/jpeg', 0.88);
      } finally {
        releaseCanvas(c);
      }
    },
  };
}
