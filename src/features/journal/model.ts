/** The journal as it stands: its pages and how to draw them, for the preview and the files alike. */
import { canvasToBlob, releaseCanvas } from '../../lib/canvas.ts';
import { ensureFonts } from '../../lib/render/fonts.ts';
import type { Trim } from '../album/layouts.ts';
import { suggestTitles } from '../books/chapters.ts';
import { coverItem, type CoverChoice } from '../books/cover.ts';
import type { DrawPage } from '../books/export.ts';
import { bookPhotos } from '../books/photos.ts';
import type { MediaItem } from '../media/types.ts';
import { dateText, type PhotoLabel } from '../notes/store.ts';
import { drawJournalPage, type JournalInput } from './draw.ts';
import type { Caption } from './layout.ts';
import { planJournal, type JournalPage, type JournalStyleId, type PerPage } from './plan.ts';

export interface JournalChoices {
  style: JournalStyleId;
  trim: Trim;
  perPage: PerPage;
  cover: CoverChoice;
}

export interface Journal {
  title: string;
  subtitle: string;
  pages: JournalPage[];
  input: JournalInput;
  /** Changes when page `i` would look different. */
  keyOf: (i: number) => string;
  draw: DrawPage;
  /** One page as a small picture. */
  picture: (i: number, width: number) => Promise<Blob>;
}

export function captionFrom(label: PhotoLabel): Caption {
  return { line: '', place: label.place, date: dateText(label.date), hidden: false };
}

export function buildJournal(
  items: readonly MediaItem[],
  labelFor: (item: MediaItem) => PhotoLabel,
  o: JournalChoices,
): Journal {
  const photos = bookPhotos(items, labelFor);
  const hint = suggestTitles(photos, 'Photos');
  const title = o.cover.title.trim() || hint.title;
  const subtitle = o.cover.subtitle.trim() || hint.subtitle;
  const byId = new Map(items.map((i) => [i.id, i]));
  const front = coverItem(o.cover, items);
  const extras = [...photos]
    .sort((a, b) => b.score - a.score)
    .map((p) => byId.get(p.id)!)
    .filter((i) => i.id !== front?.id)
    .slice(0, 2);
  const input: JournalInput = {
    style: o.style,
    trim: o.trim,
    title,
    subtitle,
    cover: front,
    extras,
    photo: (id) => byId.get(id),
    captionOf: (id) => captionFrom(labelFor(byId.get(id)!)),
  };
  const pages = planJournal(photos, o.trim, o.perPage);
  const base = `journal|${o.style}|${o.trim.w}x${o.trim.h}`;
  const words = `${title}|${subtitle}`;
  const draw: DrawPage = (i, scale, bleed) => drawJournalPage(input, pages[i]!, i, scale, bleed);
  return {
    title,
    subtitle,
    pages,
    input,
    keyOf: (i) => {
      const page = pages[i]!;
      if (page.kind === 'cover')
        return `${base}|cover|${words}|${front?.id}|${extras.map((e) => e.id).join()}`;
      if (page.kind === 'opening') return `${base}|${words}|${JSON.stringify(page.chapters)}`;
      if (page.kind !== 'photos') return `${base}|${page.kind}|${i}`;
      const each = page.photos.map((p) => p.id + JSON.stringify(input.captionOf(p.id)));
      return `${base}|${i}|${JSON.stringify(page.heading)}|${each.join('+')}`;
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
