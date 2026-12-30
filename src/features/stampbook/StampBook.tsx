import { useMemo } from 'react';
import { canvasToBlob, releaseCanvas } from '../../lib/canvas.ts';
import { ensureFonts } from '../../lib/render/fonts.ts';
import { BookDownload } from '../books/BookDownload.tsx';
import { BookPreview } from '../books/BookPreview.tsx';
import '../books/books.css';
import { suggestTitles } from '../books/chapters.ts';
import { coverItem } from '../books/cover.ts';
import { CoverFields } from '../books/CoverFields.tsx';
import type { DrawPage } from '../books/export.ts';
import { bookPhotos } from '../books/photos.ts';
import { trimOf } from '../books/size.ts';
import { SizeFields } from '../books/SizeFields.tsx';
import { StyleTile } from '../books/StyleTile.tsx';
import type { Trim } from '../album/layouts.ts';
import type { MediaItem } from '../media/types.ts';
import type { PhotoLabel } from '../notes/store.ts';
import { useUnsaved } from '../output/unsaved.ts';
import { landscapeOf, renderStamp } from '../stamps/engine.ts';
import { DEFAULT_STYLE, type StampStyle } from '../stamps/types.ts';
import { drawStampPage, LOOKS, pageKey, type StampBookInput } from './draw.ts';
import { planStampBook, type BookStyleId, type Density } from './plan.ts';
import { useStampBook } from './store.ts';

interface StampBookProps {
  items: MediaItem[];
  styleFor: (id: string) => StampStyle;
  labelFor: (item: MediaItem) => PhotoLabel;
}

const NO_WORDS: PhotoLabel = { place: '', region: '', country: '', date: null };
const COVER_STYLE: StampStyle = { ...DEFAULT_STYLE, design: 'modern' };
const DENSITY: ReadonlyArray<[Density, string]> = [
  ['few', 'Fewer, larger'],
  ['auto', 'Balanced'],
  ['many', 'More, smaller'],
];

/** The stamp book: a few questions, a preview to leaf through, then the files. */
export function StampBook({ items, styleFor, labelFor }: StampBookProps) {
  const book = useStampBook();
  const { style, size, density, set } = book;
  const trim = trimOf(size);
  const photos = useMemo(() => bookPhotos(items, labelFor), [items, labelFor]);
  const hint = useMemo(() => suggestTitles(photos, 'Stamps'), [photos]);
  const front = coverItem(book.cover, items);
  const title = book.cover.title.trim() || hint.title;
  const subtitle = book.cover.subtitle.trim() || hint.subtitle;

  const inputFor = (s: BookStyleId, t: Trim): StampBookInput => {
    const byId = new Map(items.map((i) => [i.id, i]));
    return {
      style: s,
      trim: t,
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
  };
  const coverKey = `${front?.id}|${title}|${subtitle}`;

  if (book.step === 'setup') {
    const tile = trim ?? { w: 210, h: 270 };
    return (
      <div className="stamp-book">
        <section className="book-step">
          <h2>1. Choose a style</h2>
          <div className="book-styles">
            {(Object.keys(LOOKS) as BookStyleId[]).map((id) => (
              <StyleTile
                key={id}
                name={LOOKS[id].name}
                hint={LOOKS[id].hint}
                on={style === id}
                pictureKey={`tile|${id}|${tile.w}x${tile.h}|${coverKey}`}
                draw={async () => {
                  await ensureFonts();
                  const scale = 360 / Math.max(tile.w, tile.h);
                  const c = await drawStampPage(inputFor(id, tile), { kind: 'cover' }, 0, scale, 0);
                  try {
                    return await canvasToBlob(c, 'image/jpeg', 0.88);
                  } finally {
                    releaseCanvas(c);
                  }
                }}
                onPick={() => set({ style: id })}
              />
            ))}
          </div>
        </section>
        <section className="book-step">
          <h2>2. Choose the page</h2>
          <SizeFields value={size} onChange={(next) => set({ size: next })} />
        </section>
        <section className="book-step">
          <h2>3. Make the cover yours</h2>
          <CoverFields
            value={book.cover}
            items={items}
            titleHint={hint.title}
            subtitleHint={hint.subtitle}
            onChange={(patch) => set({ cover: { ...useStampBook.getState().cover, ...patch } })}
          />
        </section>
        <div className="book-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={!trim}
            onClick={() => {
              useUnsaved.getState().mark('stamps', true);
              set({ step: 'preview', page: 0 });
            }}
          >
            Show my book
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => set({ step: 'off' })}>
            Back to the stamps
          </button>
          {!trim && (
            <span className="muted">
              Choose a page size{size.size ? ' and direction' : ''} first.
            </span>
          )}
        </div>
      </div>
    );
  }

  if (!trim) {
    return (
      <div className="card">
        <SizeFields value={size} onChange={(next) => set({ size: next })} />
        <p className="muted">Choose a direction to see the book.</p>
      </div>
    );
  }

  const pages = planStampBook(photos, trim, style, density);
  const input = inputFor(style, trim);
  const labels = new Map(photos.map((p) => [p.id, p.label]));
  const stampKey = (p: { id: string }) =>
    `${p.id}${JSON.stringify(styleFor(p.id))}${JSON.stringify(labels.get(p.id))}`;
  const base = `${style}|${trim.w}x${trim.h}`;
  const draw: DrawPage = (i, scale, bleed) => drawStampPage(input, pages[i]!, i, scale, bleed);

  return (
    <div className="stamp-book">
      <div className="card book-tools">
        <label className="bf-field">
          <span>Style</span>
          <select value={style} onChange={(e) => set({ style: e.target.value as BookStyleId })}>
            {(Object.keys(LOOKS) as BookStyleId[]).map((id) => (
              <option key={id} value={id}>
                {LOOKS[id].name}
              </option>
            ))}
          </select>
        </label>
        <SizeFields value={size} onChange={(next) => set({ size: next })} />
        <label className="bf-field">
          <span>Stamps on a page</span>
          <select value={density} onChange={(e) => set({ density: e.target.value as Density })}>
            {DENSITY.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn btn-sm" onClick={() => set({ step: 'setup' })}>
          Change the cover
        </button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => set({ step: 'off' })}>
          Back to the stamps
        </button>
      </div>
      <BookPreview
        count={pages.length}
        aspect={trim.w / trim.h}
        at={book.page}
        onAt={(page) => set({ page })}
        keyOf={(i) => {
          const page = pages[i]!;
          const own = page.kind === 'cover' || page.kind === 'owner' ? coverKey : '';
          return `${base}|${i}|${own}|${pageKey(page, stampKey)}`;
        }}
        render={async (i, width) => {
          await ensureFonts();
          const c = await draw(i, width / trim.w, 0);
          try {
            return await canvasToBlob(c, 'image/jpeg', 0.88);
          } finally {
            releaseCanvas(c);
          }
        }}
        describe={(i) => {
          const page = pages[i]!;
          if (page.kind === 'cover') return `Cover: ${title}`;
          if (page.kind === 'chapter') return `Page ${i + 1}: ${page.chapter.title}`;
          if (page.kind === 'stamps')
            return `Page ${i + 1}: ${page.stamps.length} stamps, ${page.heading}`;
          return page.kind === 'back' ? 'Back cover' : `Page ${i + 1}`;
        }}
      />
      <BookDownload
        heading="Download stamp book"
        trim={trim}
        pages={pages.length}
        draw={draw}
        title={title}
        fileName={title}
        backdrop={LOOKS[style].backdrop}
        onSaved={() => {
          useUnsaved.getState().mark('stamps', false);
          useUnsaved.getState().mark('notes', false);
        }}
      />
    </div>
  );
}
