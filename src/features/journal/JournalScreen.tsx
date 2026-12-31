import { useEffect, useMemo, useRef, useState } from 'react';
import { plural } from '../../lib/format.ts';
import { PHONE, useMatchMedia } from '../../lib/useMatchMedia.ts';
import { BookDownload } from '../books/BookDownload.tsx';
import { BookPreview } from '../books/BookPreview.tsx';
import { BookTools } from '../books/BookTools.tsx';
import '../books/books.css';
import '../edit/edit.css';
import { suggestTitles } from '../books/chapters.ts';
import { CoverFields } from '../books/CoverFields.tsx';
import { bookPhotos } from '../books/photos.ts';
import { trimOf } from '../books/size.ts';
import { SizeFields } from '../books/SizeFields.tsx';
import { StyleTile } from '../books/StyleTile.tsx';
import { PickerPanel } from '../media/PickerPanel.tsx';
import '../media/media.css';
import { useMedia } from '../media/store.ts';
import type { MediaItem } from '../media/types.ts';
import { ExactPlacesBar } from '../notes/ExactPlacesBar.tsx';
import { useNotes, type PhotoLabel } from '../notes/store.ts';
import { useLabels } from '../notes/useLabels.ts';
import { BottomSheet } from '../output/ResultsChrome.tsx';
import { useUnsaved } from '../output/unsaved.ts';
import { useProject } from '../project/store.ts';
import { useFocus } from '../people/focus.ts';
import { stampItems } from '../stamps/store.ts';
import { useAnalysis } from '../analysis/store.ts';
import { CaptionEditor } from './CaptionEditor.tsx';
import { LOOKS } from './draw.ts';
import { layoutPage } from './layout.ts';
import { buildJournal, linesFor, softPages } from './model.ts';
import { PhotoSpots } from './PhotoSpots.tsx';
import type { JournalStyleId, PerPage } from './plan.ts';
import { useJournal } from './store.ts';
import './journal.css';

const STYLES = Object.keys(LOOKS) as JournalStyleId[];
const PER_PAGE: ReadonlyArray<[PerPage, string]> = [
  ['mix', 'A changing mix'],
  [1, '1'],
  [2, '2'],
  [3, '3'],
  [4, '4'],
  [6, '6'],
];

interface PartProps {
  items: MediaItem[];
  labelFor: (item: MediaItem) => PhotoLabel;
}

export function JournalScreen({ onBack }: { onBack: () => void }) {
  const items = useMedia((s) => s.items);
  const pending = useMedia((s) => s.pending);
  const addFiles = useMedia((s) => s.addFiles);
  const focus = useFocus((s) => s.ids);
  const notes = useNotes((s) => s.byId);
  const step = useJournal((s) => s.step);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- read inside stampItems
  const photos = useMemo(() => stampItems(items), [items, focus, notes]);
  const labelFor = useLabels(photos);

  return (
    <main className="screen journal">
      <h1 className="screen-title">Momento Journal</h1>
      <PickerPanel onPick={(files) => void addFiles(files)} compact={photos.length > 0} />
      {pending > 0 && <p className="muted">Reading {plural(pending, 'file')}…</p>}
      {photos.length === 0 ? (
        <>
          <p className="muted">
            Every photo you add goes into one book, in date order, with its place and date written
            by it. Videos are left out.
          </p>
          <button type="button" className="btn btn-ghost" onClick={onBack}>
            Back
          </button>
        </>
      ) : step === 'setup' ? (
        <>
          <ExactPlacesBar items={photos} />
          <Setup items={photos} labelFor={labelFor} />
        </>
      ) : (
        <>
          <ExactPlacesBar items={photos} />
          <Preview items={photos} labelFor={labelFor} />
        </>
      )}
    </main>
  );
}

function Setup({ items, labelFor }: PartProps) {
  const j = useJournal();
  const { set } = j;
  const trim = trimOf(j.size);
  const shape = trim ?? { w: 210, h: 270 };
  const hint = useMemo(
    () => suggestTitles(bookPhotos(items, labelFor), 'Photos'),
    [items, labelFor],
  );
  return (
    <>
      <section className="book-step">
        <h2>1. Choose a style</h2>
        <div className="book-styles">
          {STYLES.map((id) => {
            const book = buildJournal(
              items,
              labelFor,
              {},
              {
                style: id,
                trim: shape,
                perPage: j.perPage,
                cover: j.cover,
              },
            );
            return (
              <StyleTile
                key={id}
                name={LOOKS[id].name}
                hint={LOOKS[id].hint}
                on={j.style === id}
                pictureKey={`tile|${book.keyOf(0)}`}
                draw={() => book.picture(0, 360 * Math.min(1, shape.w / shape.h))}
                onPick={() => set({ style: id })}
              />
            );
          })}
        </div>
      </section>
      <section className="book-step">
        <h2>2. Choose the page</h2>
        <SizeFields value={j.size} onChange={(size) => set({ size })} />
      </section>
      <section className="book-step">
        <h2>3. Make the cover yours</h2>
        <CoverFields
          value={j.cover}
          items={items}
          titleHint={hint.title}
          subtitleHint={hint.subtitle}
          onChange={(patch) => set({ cover: { ...useJournal.getState().cover, ...patch } })}
        />
      </section>
      <div className="book-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!trim}
          onClick={() => {
            useUnsaved.getState().mark('journal', true);
            set({ step: 'preview', page: 0 });
          }}
        >
          Show my journal
        </button>
        {!trim && (
          <span className="muted">
            Choose a page size{j.size.size ? ' and direction' : ''} first.
          </span>
        )}
      </div>
    </>
  );
}

function Preview({ items, labelFor }: PartProps) {
  const j = useJournal();
  const { set, style, perPage, cover, words } = j;
  const trim = trimOf(j.size);
  const notes = useNotes((s) => s.byId);
  const phone = useMatchMedia(PHONE);
  const seen = useAnalysis((s) => s.results);
  const occasion = useProject((s) => s.hints.occasion);
  // Always written, for the ideas; only printed when the user wants them.
  const lines = useMemo(
    () => linesFor(items, labelFor, notes, occasion),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `seen` is read inside linesFor
    [items, labelFor, notes, occasion, seen],
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const w = trim?.w;
  const h = trim?.h;
  const book = useMemo(
    () =>
      w && h
        ? buildJournal(items, labelFor, notes, {
            style,
            trim: { w, h },
            perPage,
            cover,
            lines: words === 'written' ? lines : undefined,
          })
        : null,
    [items, labelFor, notes, style, w, h, perPage, cover, words, lines],
  );

  const pageOf = (id: string) =>
    book?.pages.findIndex((p) => p.kind === 'photos' && p.photos.some((x) => x.id === id)) ?? -1;
  // A new date or page size can move the photo being edited: turn to where it went.
  const where = selected ? pageOf(selected) : -1;
  const was = useRef({ id: selected, page: where });
  useEffect(() => {
    if (selected && was.current.id === selected && was.current.page !== where && where >= 0)
      set({ page: where });
    was.current = { id: selected, page: where };
  }, [selected, where, set]);
  const select = (id: string) => {
    setSelected(id);
    const page = pageOf(id);
    if (page >= 0) set({ page });
  };
  const soft = useMemo(() => (book ? softPages(book) : null), [book]);
  const editor = (
    <CaptionEditor
      lines={lines}
      written={words === 'written'}
      items={items}
      labelFor={labelFor}
      selected={selected}
      onSelect={select}
    />
  );
  return (
    <>
      <BookTools title="Style, page and captions" needed={!trim}>
        <label className="bf-field">
          <span>Style</span>
          <select value={style} onChange={(e) => set({ style: e.target.value as JournalStyleId })}>
            {STYLES.map((id) => (
              <option key={id} value={id}>
                {LOOKS[id].name}
              </option>
            ))}
          </select>
        </label>
        <SizeFields value={j.size} onChange={(size) => set({ size })} />
        <label className="bf-field">
          <span>Photos on a page</span>
          <select
            value={String(perPage)}
            onChange={(e) =>
              set({
                perPage: (e.target.value === 'mix' ? 'mix' : Number(e.target.value)) as PerPage,
              })
            }
          >
            {PER_PAGE.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="bf-field">
          <span>Captions</span>
          <select
            value={words}
            onChange={(e) => set({ words: e.target.value as 'written' | 'none' })}
          >
            <option value="written">Written for you</option>
            <option value="none">Only place and date</option>
          </select>
        </label>
        <button type="button" className="btn btn-sm" onClick={() => set({ step: 'setup' })}>
          Change the cover
        </button>
      </BookTools>
      {!book || !trim ? (
        <p className="muted">Choose a direction to see the journal.</p>
      ) : (
        <>
          <div className="journal-layout">
            <BookPreview
              count={book.pages.length}
              aspect={trim.w / trim.h}
              at={j.page}
              onAt={(page) => set({ page })}
              keyOf={book.keyOf}
              render={book.picture}
              overlay={(i) => {
                const page = book.pages[i]!;
                return (
                  page.kind === 'photos' && (
                    <PhotoSpots
                      cells={layoutPage(page, trim, style, book.input.captionOf)}
                      trim={trim}
                      captionOf={book.input.captionOf}
                      selected={selected}
                      onPick={(id) => {
                        setSelected(id);
                        setSheet(true);
                      }}
                    />
                  )
                );
              }}
              describe={(i) => {
                const page = book.pages[i]!;
                if (page.kind === 'cover') return `Cover: ${book.title}`;
                if (page.kind === 'back') return 'Back cover';
                if (page.kind !== 'photos') return `Page ${i + 1}`;
                const said = page.photos.map((p) => {
                  const c = book.input.captionOf(p.id);
                  return [c.line, c.place, c.date].filter(Boolean).join(', ') || 'no caption';
                });
                return `Page ${i + 1}: ${plural(page.photos.length, 'photo')} (${said.join('; ')})`;
              }}
            />
            {!phone && (
              <aside className="card journal-side" aria-label="Caption">
                {editor}
              </aside>
            )}
          </div>
          <BookDownload
            heading="Download journal"
            trim={trim}
            pages={book.pages.length}
            draw={book.draw}
            title={book.title}
            fileName={book.title}
            backdrop={LOOKS[style].backdrop}
            warning={soft?.photos ? softText(soft) : null}
            onSaved={() => {
              useUnsaved.getState().mark('journal', false);
              useUnsaved.getState().mark('notes', false);
            }}
          />
          {phone && (
            <BottomSheet title="Edit the captions" open={sheet} onOpenChange={setSheet}>
              {editor}
            </BottomSheet>
          )}
        </>
      )}
    </>
  );
}

const softText = ({ photos, pages }: { photos: number; pages: number[] }) => {
  const list = pages.slice(0, 6).join(', ') + (pages.length > 6 ? '…' : '');
  return `${plural(photos, 'photo')} may look soft in print, because the ${
    photos === 1 ? 'original is' : 'originals are'
  } small (page ${list}). More photos on a page, or a smaller page, makes them sharper.`;
};
