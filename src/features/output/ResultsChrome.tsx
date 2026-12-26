/**
 * Pieces that make results comfortable on every screen: a bottom sheet for
 * editing on phones, a full-screen preview, and a "3 of 14" counter for
 * swipeable carousels.
 */
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import './results-chrome.css';

/** A sheet that slides up from the bottom; the handle row is always visible. */
export function BottomSheet({
  title,
  open,
  onOpenChange,
  preview,
  action,
  children,
}: {
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preview?: ReactNode;
  /** A button beside the handle, such as Download. */
  action?: ReactNode;
  children: ReactNode;
}) {
  // On top of everything, whatever the page's layers: rendered at the end of the page.
  return createPortal(
    <section className={`sheet${open ? ' is-open' : ''}`} aria-label={title}>
      <div className="sheet-bar">
        <button
          type="button"
          className="sheet-handle"
          aria-expanded={open}
          onClick={() => onOpenChange(!open)}
        >
          <span className="sheet-grip" aria-hidden="true" />
          <span className="sheet-title">{open ? 'Done' : title}</span>
        </button>
        {!open && action}
      </div>
      {open && (
        <div className="sheet-body">
          {preview && <div className="sheet-preview">{preview}</div>}
          {children}
        </div>
      )}
    </section>,
    document.querySelector('.app') ?? document.body,
  );
}

/** Pages of an option, full screen: swipe or use the arrow keys, Escape to close. */
export function PreviewDialog({
  title,
  urls,
  aspect,
  onClose,
  onChoose,
  chosen,
}: {
  title: string;
  urls: string[];
  aspect: number;
  onClose: () => void;
  onChoose: () => void;
  chosen: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [i, setI] = useState(0);
  const start = useRef<number | null>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal?.();
    return () => d?.close?.();
  }, []);
  const go = (step: number) => setI((n) => Math.min(urls.length - 1, Math.max(0, n + step)));
  return (
    <dialog
      ref={ref}
      className="preview-dialog"
      aria-label={`${title}, full screen`}
      onClose={onClose}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(1);
        if (e.key === 'ArrowLeft') go(-1);
      }}
    >
      <div className="pd-top">
        <h2 className="pd-title">{title}</h2>
        <button
          type="button"
          className="btn btn-ghost pd-close"
          onClick={() => ref.current?.close()}
        >
          Close
        </button>
      </div>
      <div
        className="pd-stage"
        onPointerDown={(e) => (start.current = e.clientX)}
        onPointerUp={(e) => {
          if (start.current === null) return;
          const dx = e.clientX - start.current;
          start.current = null;
          if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
        }}
      >
        {urls[i] && (
          <img
            src={urls[i]}
            alt={`${title}, ${i + 1} of ${urls.length}`}
            style={{ aspectRatio: aspect }}
          />
        )}
      </div>
      <div className="pd-bottom">
        {urls.length > 1 && (
          <div className="pd-nav">
            <button
              type="button"
              className="btn btn-sm"
              disabled={i === 0}
              onClick={() => go(-1)}
              aria-label="Previous"
            >
              ‹
            </button>
            <span className="pd-count">
              {i + 1} of {urls.length}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              disabled={i >= urls.length - 1}
              onClick={() => go(1)}
              aria-label="Next"
            >
              ›
            </button>
          </div>
        )}
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            onChoose();
            ref.current?.close();
          }}
        >
          {chosen ? 'Selected' : 'Choose this'}
        </button>
      </div>
    </dialog>
  );
}

/** Which card is in view in a sideways-scrolling list: "3 of 14", for phones. */
export function useCarouselIndex(list: RefObject<HTMLElement | null>, count: number): number {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const update = () => {
      const items = [...el.children] as HTMLElement[];
      const mid = el.scrollLeft + el.clientWidth / 2;
      let best = 0;
      let bestD = Infinity;
      items.forEach((c, k) => {
        const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid);
        if (d < bestD) {
          bestD = d;
          best = k;
        }
      });
      setIndex(best);
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    return () => el.removeEventListener('scroll', update);
  }, [list, count]);
  return index;
}

/** Arrow keys move along a carousel (keyboards, TV remotes). */
export function carouselKeys(e: React.KeyboardEvent<HTMLElement>) {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  const card = (e.target as HTMLElement).closest('li');
  const next = (
    e.key === 'ArrowRight' ? card?.nextElementSibling : card?.previousElementSibling
  ) as HTMLElement | null | undefined;
  const target = next?.querySelector<HTMLElement>('button, [tabindex]');
  if (target) {
    e.preventDefault();
    target.focus();
    next!.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }
}

/** "2 of 9 · swipe for more", for a phone carousel. */
export function CarouselCount({
  list,
  count,
}: {
  list: RefObject<HTMLElement | null>;
  count: number;
}) {
  const i = useCarouselIndex(list, count);
  return (
    <p className="carousel-count" aria-live="polite">
      {i + 1} of {count} <span className="muted">· swipe for more</span>
    </p>
  );
}
