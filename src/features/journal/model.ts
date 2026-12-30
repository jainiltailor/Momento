/** The journal as it stands: its pages and how to draw them, for the preview and the files alike. */
import { canvasToBlob, releaseCanvas } from '../../lib/canvas.ts';
import { ensureFonts } from '../../lib/render/fonts.ts';
import type { Trim } from '../album/layouts.ts';
import { suggestTitles } from '../books/chapters.ts';
import { coverItem, type CoverChoice } from '../books/cover.ts';
import type { DrawPage } from '../books/export.ts';
import { bookPhotos } from '../books/photos.ts';
import { photoInsights } from '../captions/insights.ts';
import type { Occasion } from '../context/context.ts';
import { pictureKey } from '../media/changed.ts';
import type { MediaItem } from '../media/types.ts';
import { dateText, type PhotoLabel, type PhotoNote } from '../notes/store.ts';
import { drawJournalPage, type JournalInput } from './draw.ts';
import { layoutPage, type Caption } from './layout.ts';
import { writeLines } from './lines.ts';
import { planJournal, type JournalPage, type JournalStyleId, type PerPage } from './plan.ts';

export interface JournalChoices {
  style: JournalStyleId;
  trim: Trim;
  perPage: PerPage;
  cover: CoverChoice;
  /** Captions written for the photos, by id: the first is used, the rest are other ideas. */
  lines?: Map<string, string[]>;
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

/** The user's own line wins, even an empty one; otherwise the one written for the photo. */
export function captionFrom(label: PhotoLabel, note?: PhotoNote, written = ''): Caption {
  return {
    line: note?.line?.trim() ?? written,
    place: label.place,
    date: dateText(label.date),
    hidden: !!note?.hidden,
  };
}

/** What a caption still lacks, or null. One left out on purpose lacks nothing. */
export function missing(c: Caption): 'place and date' | 'place' | 'date' | null {
  if (c.hidden || (c.place && c.date)) return null;
  return !c.place && !c.date ? 'place and date' : c.place ? 'date' : 'place';
}

/** Pages where a photo has too few pixels to print sharply (under 150 DPI). */
export function softPages(j: Journal): { photos: number; pages: number[] } {
  let photos = 0;
  const pages = new Set<number>();
  j.pages.forEach((page, i) => {
    if (page.kind !== 'photos') return;
    for (const c of layoutPage(page, j.input.trim, j.input.style, j.input.captionOf)) {
      const item = j.input.photo(c.id);
      if (!item?.width || !item.height) continue;
      const dpi = Math.min(item.width / c.photo.w, item.height / c.photo.h) * 25.4;
      if (dpi >= 150) continue;
      photos += 1;
      pages.add(i + 1);
    }
  });
  return { photos, pages: [...pages] };
}

/** A caption for every photo, from what it shows, its place and its time. */
export function linesFor(
  items: readonly MediaItem[],
  labelFor: (item: MediaItem) => PhotoLabel,
  notes: Record<string, PhotoNote>,
  occasion: Occasion,
): Map<string, string[]> {
  const seen = photoInsights(items);
  return writeLines(
    items.map((i) => {
      const l = labelFor(i);
      return {
        insight: seen.get(i.id)!,
        place: l.place,
        city: l.city ?? '',
        timed: i.dateSource === 'metadata' && notes[i.id]?.date === undefined,
      };
    }),
    occasion,
  );
}

export function buildJournal(
  items: readonly MediaItem[],
  labelFor: (item: MediaItem) => PhotoLabel,
  notes: Record<string, PhotoNote>,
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
    captionOf: (id) => captionFrom(labelFor(byId.get(id)!), notes[id], o.lines?.get(id)?.[0]),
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
        return `${base}|cover|${words}|${front && pictureKey(front)}|${extras.map(pictureKey).join()}`;
      if (page.kind === 'opening') return `${base}|${words}|${JSON.stringify(page.chapters)}`;
      if (page.kind !== 'photos') return `${base}|${page.kind}|${i}`;
      const each = page.photos.map(
        (p) => pictureKey(byId.get(p.id)!) + JSON.stringify(input.captionOf(p.id)),
      );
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
