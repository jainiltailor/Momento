import { useCallback, useEffect, useRef, useState } from 'react';
import type { StoreApi, UseBoundStore } from 'zustand';
import type { OutputState, Variant } from './outputStore.ts';

interface BookCardProps {
  variant: Variant;
  urls: string[];
  aspect: number;
}

/** A variant shown as a little book: the cover large, the first pages beside it. */
export function BookCover({ variant, urls, aspect }: BookCardProps) {
  const inside = urls.slice(1, 4);
  return (
    <div className="book-cover">
      <div className="book-front" style={{ aspectRatio: aspect }}>
        {urls[0] ? (
          <img src={urls[0]} alt={`${variant.name}: cover`} />
        ) : (
          <div className="media-placeholder" />
        )}
      </div>
      <div className="book-inside" aria-hidden="true">
        {inside.map((u, i) => (
          <div key={u} className="book-thumb" style={{ aspectRatio: aspect }}>
            <img src={u} alt="" />
            <span>{i + 2}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

interface BookPagesProps {
  store: UseBoundStore<StoreApi<OutputState>>;
  variant: Variant;
  urls: string[];
  aspect: number;
}

/** Every page of the chosen album in a clear grid, with a close-up view. */
export function BookPages({ store, variant, urls, aspect }: BookPagesProps) {
  const [open, setOpen] = useState<number | null>(null);

  return (
    <>
      <ol className="book-pages" aria-label={`${variant.name}: ${variant.pages.length} pages`}>
        {urls.map((u, i) => (
          <li key={u}>
            <button
              type="button"
              className="book-page"
              style={{ aspectRatio: aspect }}
              onClick={() => setOpen(i)}
              aria-label={`Page ${i + 1}${i === 0 ? ', cover' : ''}: open larger`}
            >
              <img src={u} alt="" loading="lazy" />
            </button>
            <span className="book-page-label">
              {i === 0 ? 'Cover' : i === urls.length - 1 ? `${i + 1} · Last page` : i + 1}
            </span>
          </li>
        ))}
      </ol>
      {open !== null && (
        <Lightbox
          store={store}
          variant={variant}
          index={open}
          count={urls.length}
          fallback={urls[open]!}
          aspect={aspect}
          onIndex={setOpen}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

interface LightboxProps {
  store: UseBoundStore<StoreApi<OutputState>>;
  variant: Variant;
  index: number;
  count: number;
  fallback: string;
  aspect: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}

function Lightbox({
  store,
  variant,
  index,
  count,
  fallback,
  aspect,
  onIndex,
  onClose,
}: LightboxProps) {
  const [large, setLarge] = useState<{ index: number; url: string } | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const prev = useCallback(() => onIndex(Math.max(0, index - 1)), [index, onIndex]);
  const next = useCallback(() => onIndex(Math.min(count - 1, index + 1)), [index, count, onIndex]);

  // A sharper render of this page, made on demand.
  useEffect(() => {
    let alive = true;
    let url: string | null = null;
    const width = Math.min(
      1400,
      Math.round(window.innerWidth * (window.devicePixelRatio || 1) * 0.7),
    );
    void store
      .getState()
      .renderLarge(variant.id, index, Math.max(800, width))
      .then((u) => {
        url = u;
        if (alive && u) setLarge({ index, url: u });
        else if (u) URL.revokeObjectURL(u);
      });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [store, variant, index]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') prev();
      if (e.key === 'ArrowRight') next();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, prev, next]);

  const src = large?.index === index ? large.url : fallback;
  return (
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={`Page ${index + 1} of ${count}`}
      onClick={onClose}
    >
      <div className="lightbox-inner" onClick={(e) => e.stopPropagation()}>
        <img src={src} alt={`Page ${index + 1}`} style={{ aspectRatio: aspect }} />
        <div className="lightbox-bar">
          <button type="button" className="btn btn-sm" onClick={prev} disabled={index === 0}>
            ‹ Previous
          </button>
          <span>
            Page {index + 1} of {count}
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={next}
            disabled={index === count - 1}
          >
            Next ›
          </button>
          <button ref={closeRef} type="button" className="btn btn-sm btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
