/** The stamps, stamp book and journal for "Download everything". */
import type { ZipBuilder } from '../../lib/zipStream.ts';
import { slugify } from '../../lib/download.ts';
import { buildBook } from '../books/export.ts';
import { trimOf } from '../books/size.ts';
import { buildJournal, linesFor } from '../journal/model.ts';
import { useJournal } from '../journal/store.ts';
import { useNotes } from '../notes/store.ts';
import { labelsFor } from '../notes/useLabels.ts';
import { useProject } from '../project/store.ts';
import { useUnsaved } from '../output/unsaved.ts';
import { buildStampBook } from '../stampbook/model.ts';
import { useStampBook } from '../stampbook/store.ts';
import { PART_BYTES, stampFile, stampFileName, TYPICAL_BYTES } from '../stamps/download.ts';
import { stampItems, styleOf, useStamps } from '../stamps/store.ts';
import type { MediaItem } from '../media/types.ts';
import { stampsFit } from './everything.ts';

export async function addKeepsakes(
  zip: ZipBuilder,
  pending: Record<string, boolean>,
  onProgress: (text: string) => void,
  included: string[],
  skipped: string[],
): Promise<void> {
  const items = stampItems();
  if (!items.length) return;
  const labels = await labelsFor(items);
  const labelFor = (i: MediaItem) => labels.get(i.id)!;
  const { mark } = useUnsaved.getState();

  if (pending.stamps !== undefined) {
    const looks = useStamps.getState();
    const styleFor = (id: string) => styleOf(looks, id);
    const fit = stampsFit(items.length, PART_BYTES(), TYPICAL_BYTES.jpg);
    if (fit) {
      for (const [i, item] of items.entries()) {
        onProgress(`Stamps: ${i + 1} of ${items.length}…`);
        const label = labelFor(item);
        const blob = await stampFile(item, styleFor(item.id), label, 'jpg');
        await zip.add(`stamps/${stampFileName(i, label, 'jpg')}`, blob);
      }
      included.push('stamps');
    } else skipped.push('stamps');
    const book = useStampBook.getState();
    const trim = trimOf(book.size);
    // Only a book the user has looked at.
    if (trim && book.step === 'preview') {
      const m = buildStampBook(items, styleFor, labelFor, { ...book, trim });
      const pdf = await buildBook(
        {
          trim,
          pages: m.pages.length,
          draw: m.draw,
          title: m.title,
          onProgress: (d, t) => onProgress(`Stamp book: page ${d} of ${t}…`),
        },
        'digital',
      );
      await zip.add(`${slugify(m.title)}-stamp-book.pdf`, pdf);
      included.push('stamp book');
    }
    if (fit) mark('stamps', false);
  }

  const j = useJournal.getState();
  const trim = trimOf(j.size);
  if (pending.journal !== undefined && trim) {
    const notes = useNotes.getState().byId;
    const lines =
      j.words === 'written'
        ? linesFor(items, labelFor, notes, useProject.getState().hints.occasion)
        : undefined;
    const m = buildJournal(items, labelFor, notes, { ...j, trim, lines });
    const pdf = await buildBook(
      {
        trim,
        pages: m.pages.length,
        draw: m.draw,
        title: m.title,
        onProgress: (d, t) => onProgress(`Journal: page ${d} of ${t}…`),
      },
      'digital',
    );
    await zip.add(`${slugify(m.title)}-journal.pdf`, pdf);
    included.push('journal');
    mark('journal', false);
    mark('notes', false);
  }
}
