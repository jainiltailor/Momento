import { useMemo } from 'react';
import { BookDownload } from '../books/BookDownload.tsx';
import { BookPreview } from '../books/BookPreview.tsx';
import { BookTools } from '../books/BookTools.tsx';
import '../books/books.css';
import { suggestTitles } from '../books/chapters.ts';
import { CoverFields } from '../books/CoverFields.tsx';
import { bookPhotos } from '../books/photos.ts';
import { trimOf } from '../books/size.ts';
import { SizeFields } from '../books/SizeFields.tsx';
import { StyleTile } from '../books/StyleTile.tsx';
import type { Trim } from '../album/layouts.ts';
import type { MediaItem } from '../media/types.ts';
import type { PhotoLabel } from '../notes/store.ts';
import { useUnsaved } from '../output/unsaved.ts';
import type { StampStyle } from '../stamps/types.ts';
import { LOOKS } from './draw.ts';
import { buildStampBook } from './model.ts';
import type { BookStyleId, Density } from './plan.ts';
import { useStampBook } from './store.ts';

interface StampBookProps {
  items: MediaItem[];
  styleFor: (id: string) => StampStyle;
  labelFor: (item: MediaItem) => PhotoLabel;
}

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
  const hint = useMemo(
    () => suggestTitles(bookPhotos(items, labelFor), 'Stamps'),
    [items, labelFor],
  );
  const bookFor = (s: BookStyleId, t: Trim) =>
    buildStampBook(items, styleFor, labelFor, { style: s, trim: t, density, cover: book.cover });

  if (book.step === 'setup') {
    const tile = trim ?? { w: 210, h: 270 };
    return (
      <div className="stamp-book is-setup">
        <section className="book-step">
          <h2>1. Choose a style</h2>
          <div className="book-styles">
            {(Object.keys(LOOKS) as BookStyleId[]).map((id) => {
              const model = bookFor(id, tile);
              return (
                <StyleTile
                  key={id}
                  name={LOOKS[id].name}
                  hint={LOOKS[id].hint}
                  on={style === id}
                  pictureKey={`tile|${model.keyOf(0)}`}
                  draw={() => model.picture(0, 360 * Math.min(1, tile.w / tile.h))}
                  onPick={() => set({ style: id })}
                />
              );
            })}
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

  const model = bookFor(style, trim);
  const { pages, title } = model;

  return (
    <div className="stamp-book">
      <BookTools title="Style and page">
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
      </BookTools>
      <BookPreview
        count={pages.length}
        aspect={trim.w / trim.h}
        at={book.page}
        onAt={(page) => set({ page })}
        keyOf={model.keyOf}
        render={model.picture}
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
        draw={model.draw}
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
