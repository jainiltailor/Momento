import { useEffect, useRef, useState, type ReactNode } from 'react';
import { requestPreview } from '../../lib/previewQueue.ts';
import { useMatchMedia } from '../../lib/useMatchMedia.ts';

export interface BookPages {
  count: number;
  aspect: number;
  /** Changes whenever page `i` would look different. */
  keyOf: (i: number) => string;
  /** Page `i` as a picture about `width` pixels wide. */
  render: (i: number, width: number) => Promise<Blob>;
  /** What a screen reader says for page `i`. */
  describe: (i: number) => string;
}

interface BookPreviewProps extends BookPages {
  /** The page being looked at (0 = cover). */
  at: number;
  onAt: (page: number) => void;
  /** Things to tap on a page (captions). Placed over it in percent. */
  overlay?: (i: number) => ReactNode;
}

const PREVIEW_W = () =>
  Math.min(1100, Math.max(560, Math.round(360 * Math.min(2, window.devicePixelRatio || 1) * 1.4)));

/** The picture for one page. While a change is drawn, the last picture stays. */
function usePage(key: string, run: () => Promise<Blob>) {
  const [url, setUrl] = useState<string | null>(null);
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useEffect(
    () =>
      requestPreview(
        key,
        () => latest.current(),
        (u) => u && setUrl(u),
      ),
    [key],
  );
  return url;
}

function PageImage({ book, i, children }: { book: BookPages; i: number; children?: ReactNode }) {
  const width = PREVIEW_W();
  const url = usePage(`book|${width}|${book.keyOf(i)}`, () => book.render(i, width));
  return (
    <div className="bp-page" style={{ aspectRatio: book.aspect }}>
      {url ? (
        <img src={url} alt={book.describe(i)} draggable={false} />
      ) : (
        <span className="bp-wait" role="status">
          Drawing…
        </span>
      )}
      {children}
    </div>
  );
}

/** The two pages that lie open together: the cover alone, then 2–3, 4–5… */
export function spreadOf(page: number, count: number): [number | null, number | null] {
  if (page <= 0) return [null, 0];
  const left = page % 2 ? page : page - 1;
  return [left, left + 1 < count ? left + 1 : null];
}

/** A book to leaf through: pages turn, two at a time where there is room. */
export function BookPreview(props: BookPreviewProps) {
  const { count, aspect, at, onAt, overlay } = props;
  const narrow = useMatchMedia('(max-width: 760px)');
  const still = useMatchMedia('(prefers-reduced-motion: reduce)');
  const single = narrow && aspect > 0.6;
  const page = Math.min(at, count - 1);
  const [turn, setTurn] = useState<{ from: number; to: number } | null>(null);
  const x0 = useRef<number | null>(null);

  const [left, right] = spreadOf(page, count);
  const go = (d: 1 | -1) => {
    if (turn) return;
    let to = page + d;
    if (!single) {
      if (d > 0) to = left === null ? 1 : left + 2;
      if (d < 0) to = left === null ? -1 : left === 1 ? 0 : left - 2;
    }
    if (to < 0 || to >= count) return;
    if (!still && !single) setTurn({ from: page, to });
    onAt(to);
  };
  useEffect(() => {
    if (!turn) return;
    const id = window.setTimeout(() => setTurn(null), 720);
    return () => window.clearTimeout(id);
  }, [turn]);

  const slot = (i: number | null, side: string) => (
    <div className={`bp-slot is-${side}`}>
      {i !== null && (
        <PageImage key={i} book={props} i={i}>
          {!turn && overlay?.(i)}
        </PageImage>
      )}
    </div>
  );

  // While turning: the leaf carries the old page on its front and the new one on its back.
  const [fromL, fromR] = turn ? spreadOf(turn.from, count) : [null, null];
  const forward = turn ? turn.to > turn.from : true;
  const next = single
    ? [page + 1]
    : spreadOf(Math.min(count - 1, right === 0 ? 1 : (left ?? 0) + 2), count);
  const shown = single
    ? `Page ${page + 1} of ${count}`
    : left !== null && right !== null
      ? `Pages ${left + 1} and ${right + 1} of ${count}`
      : `Page ${page + 1} of ${count}`;
  const atEnd = single ? page >= count - 1 : right === null || right === count - 1;

  return (
    <div
      className={`book-preview${single ? ' is-single' : ''}`}
      style={{ '--aspect': aspect } as React.CSSProperties}
      role="region"
      aria-label="Book preview"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'ArrowRight') go(1);
        if (e.key === 'ArrowLeft') go(-1);
      }}
      onPointerDown={(e) => (x0.current = e.clientX)}
      onPointerUp={(e) => {
        const dx = x0.current === null ? 0 : e.clientX - x0.current;
        x0.current = null;
        if (Math.abs(dx) > 45) go(dx < 0 ? 1 : -1);
      }}
    >
      {/* Drawn ahead, so the next turn is instant. */}
      <div hidden>
        {next.map((i) =>
          i !== null && i < count && i !== page && i !== left && i !== right ? (
            <PageImage key={i} book={props} i={i} />
          ) : null,
        )}
      </div>
      <div className="bp-stage">
        {single ? (
          <div className="bp-book">{slot(page, 'one')}</div>
        ) : (
          <div
            className={`bp-book${left === null ? ' is-cover' : ''}${right === null ? ' is-end' : ''}`}
          >
            {slot(turn && forward ? fromL : left, 'left')}
            {slot(turn && !forward ? fromR : right, 'right')}
            {turn && (
              <div className={`bp-leaf ${forward ? 'is-next' : 'is-back'}`} aria-hidden="true">
                <div className="bp-face is-front">
                  {(forward ? fromR : right) !== null && (
                    <PageImage book={props} i={(forward ? fromR : right)!} />
                  )}
                </div>
                <div className="bp-face is-rear">
                  {(forward ? left : fromL) !== null && (
                    <PageImage book={props} i={(forward ? left : fromL)!} />
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="bp-nav">
        <button
          type="button"
          className="btn btn-sm"
          disabled={page === 0}
          onClick={() => go(-1)}
          aria-label="Previous page"
        >
          ‹
        </button>
        <input
          type="range"
          min={0}
          max={count - 1}
          value={page}
          aria-label="Go to page"
          aria-valuetext={shown}
          onChange={(e) => onAt(Number(e.target.value))}
        />
        <button
          type="button"
          className="btn btn-sm"
          disabled={atEnd}
          onClick={() => go(1)}
          aria-label="Next page"
        >
          ›
        </button>
        <span className="bp-count" aria-live="polite">
          {shown}
        </span>
      </div>
    </div>
  );
}
