import type { StoreApi, UseBoundStore } from 'zustand';
import { EditPanel } from '../edit/EditPanel.tsx';
import { KindBadge, KindFilter } from '../kinds/KindFilter.tsx';
import { useKinds, visibleByKind } from '../kinds/kinds.ts';
import { BookCover, BookPages } from './BookView.tsx';
import { PageEditor } from './PageEditor.tsx';
import type { OutputState, Variant } from './outputStore.ts';
import './output.css';
import { BottomSheet, CarouselCount, carouselKeys, PreviewDialog } from './ResultsChrome.tsx';
import { PHONE, useMatchMedia } from '../../lib/useMatchMedia.ts';
import { useRef, useState } from 'react';

interface VariantResultsProps {
  store: UseBoundStore<StoreApi<OutputState>>;
  unit: 'slide' | 'page';
  /** Width / height of one page, for preview boxes. */
  aspect: number;
  renderDownload: (variant: Variant) => React.ReactNode;
  /** "book" shows albums as books with a page grid; "strip" scrolls slides. */
  mode?: 'strip' | 'book';
  /** Shuffle an option: the same look, made again with other layouts. */
  onShuffle?: (id: string) => void;
  canShuffle?: (id: string) => boolean;
}

/** Three variations to choose from, then the chosen one large with edits and download. */
export function VariantResults({
  store,
  unit,
  aspect,
  renderDownload,
  mode = 'strip',
  onShuffle,
  canShuffle,
}: VariantResultsProps) {
  const { variants: all, previews, selected, rendering, history, feedback } = store();
  const phone = useMatchMedia(PHONE);
  const [viewing, setViewing] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const kindsOn = useKinds((k) => k.on);
  const variants = visibleByKind(all, kindsOn);
  const chosen = all.find((v) => v.id === selected) ?? null;

  const editPanel = (c: Variant) => {
    const panel = (
      <EditPanel
        variantId={c.id}
        pages={c.pages}
        store={store.getState}
        feedback={feedback}
        canUndo={(history[c.id]?.length ?? 0) > 0}
        busy={!!rendering[c.id]}
        unit={unit}
      />
    );
    if (!phone) return panel;
    // Phones: edits in a sheet from the bottom, with the preview at its top.
    const url = previews[c.id]?.[0];
    return (
      <BottomSheet
        title="Make changes"
        open={sheet}
        onOpenChange={setSheet}
        preview={
          url ? <img src={url} alt={`${c.name} preview`} style={{ aspectRatio: aspect }} /> : null
        }
        action={
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() =>
              document
                .querySelector('.download-panel')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
          >
            Download
          </button>
        }
      >
        {panel}
      </BottomSheet>
    );
  };

  if (all.length === 0) {
    return (
      <p className="muted">No photos to work with yet. Add some photos to the library first.</p>
    );
  }

  return (
    <div className="results">
      <KindFilter items={all} />
      {variants.length > 3 && (
        <p className="muted carousel-note">
          {variants.length} options, best first. Scroll sideways to see them all.
        </p>
      )}
      <ul
        ref={list}
        className={`variant-grid${variants.length > 3 || phone ? ' variant-carousel' : ''}`}
        aria-label="Options"
        onKeyDown={carouselKeys}
      >
        {variants.length === 0 && (
          <li className="muted">No options of this kind. Choose another above, or All.</li>
        )}
        {variants.map((v) => {
          const urls = previews[v.id] ?? [];
          const isSel = v.id === selected;
          return (
            <li key={v.id} className={`variant-card card${isSel ? ' is-selected' : ''}`}>
              <button
                type="button"
                className="variant-pick"
                onClick={() => store.getState().select(v.id)}
                aria-pressed={isSel}
              >
                {mode === 'book' ? (
                  <BookCover variant={v} urls={urls} aspect={aspect} />
                ) : (
                  <div className="variant-preview" style={{ aspectRatio: aspect }}>
                    {urls[0] ? (
                      <img src={urls[0]} alt={`${v.name} preview`} />
                    ) : (
                      <div className="media-placeholder" />
                    )}
                    {v.pages.length > 1 && (
                      <span className="tile-badge variant-count">
                        {v.pages.length} {unit}s
                      </span>
                    )}
                  </div>
                )}
                <span className="variant-name">{v.name}</span>
                <KindBadge kind={v.kind} />
                <span className="variant-desc muted">{v.description}</span>
                <span className="btn btn-sm variant-choose">
                  {isSel ? 'Selected' : 'Choose this'}
                </span>
              </button>
              <button
                type="button"
                className="btn btn-sm btn-ghost variant-view"
                disabled={!urls[0]}
                onClick={() => setViewing(v.id)}
                aria-label={`View larger: ${v.name}`}
              >
                View larger
              </button>
              {onShuffle && (canShuffle?.(v.id) ?? true) && (
                <button
                  type="button"
                  className="btn btn-sm btn-ghost variant-shuffle"
                  disabled={!!rendering[v.id]}
                  onClick={() => onShuffle(v.id)}
                  aria-label={`Shuffle ${v.name}`}
                >
                  Shuffle
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {phone && variants.length > 1 && <CarouselCount list={list} count={variants.length} />}
      {viewing &&
        (() => {
          const v = all.find((x) => x.id === viewing);
          if (!v) return null;
          return (
            <PreviewDialog
              title={v.name}
              urls={previews[v.id] ?? []}
              aspect={aspect}
              chosen={v.id === selected}
              onChoose={() => store.getState().select(v.id)}
              onClose={() => setViewing(null)}
            />
          );
        })()}

      {chosen && mode === 'book' && (
        <section className="book-detail" aria-label={`${chosen.name}, selected`}>
          <div className="book-detail-head">
            <h2>
              {chosen.name} <span className="muted">· {chosen.pages.length} pages</span>
            </h2>
            {rendering[chosen.id] && <span className="detail-busy is-inline">Updating…</span>}
          </div>
          <p className="muted book-hint">Tap a page to see it larger.</p>
          <BookPages
            store={store}
            variant={chosen}
            urls={previews[chosen.id] ?? []}
            aspect={aspect}
          />
          <div className="book-side">
            {editPanel(chosen)}
            {renderDownload(chosen)}
          </div>
          <PageEditor
            store={store}
            variant={chosen}
            urls={previews[chosen.id] ?? []}
            aspect={aspect}
            unit={unit}
          />
        </section>
      )}

      {chosen && mode === 'strip' && (
        <section className="variant-detail" aria-label={`${chosen.name}, selected`}>
          <h2 className="visually-hidden">{chosen.name}, selected</h2>
          <div className="detail-strip">
            {(previews[chosen.id] ?? []).map((url, i) => (
              <figure key={url} className="detail-page" style={{ aspectRatio: aspect }}>
                <img src={url} alt={`${unit} ${i + 1}`} />
                {chosen.pages.length > 1 && <figcaption>{i + 1}</figcaption>}
              </figure>
            ))}
            {rendering[chosen.id] && <div className="detail-busy">Updating…</div>}
          </div>
          <div className="detail-side">
            {editPanel(chosen)}
            {renderDownload(chosen)}
          </div>
        </section>
      )}
      {chosen && mode === 'strip' && (
        <PageEditor
          store={store}
          variant={chosen}
          urls={previews[chosen.id] ?? []}
          aspect={aspect}
          unit={unit}
        />
      )}
    </div>
  );
}
