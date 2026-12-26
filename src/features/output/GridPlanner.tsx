import { useEffect, useRef, useState } from 'react';
import './grid.css';

interface Option {
  id: string;
  name: string;
  src: string | null;
}

interface Tile {
  key: string;
  src: string | null;
  isNew?: boolean;
}

/**
 * Plan how the new post sits on your profile grid: add pictures of your last
 * posts (kept only on this page, never uploaded or saved), try each option
 * in its place and drag tiles to try orders. Grid tiles show the middle 3:4.
 */
export function GridPlanner({
  options,
  selected,
  aspect,
}: {
  options: readonly Option[];
  selected: string;
  aspect: number;
}) {
  // Follows the chosen option until another is picked here.
  const [picked, setShown] = useState<string | null>(null);
  const shown = picked ?? selected;
  const [recent, setRecent] = useState<Array<{ key: string; src: string }>>([]);
  const [order, setOrder] = useState<string[]>(['new']);
  const [drag, setDrag] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const current = options.find((o) => o.id === shown) ?? options[0];
  const tiles: Tile[] = order
    .map((k): Tile | null =>
      k === 'new'
        ? { key: 'new', src: current?.src ?? null, isNew: true }
        : (recent.find((r) => r.key === k) ?? null),
    )
    .filter((t): t is Tile => !!t);
  const blanks = Math.max(0, Math.ceil(Math.max(6, tiles.length) / 3) * 3 - tiles.length);

  const add = (files: FileList | null) => {
    if (!files) return;
    const fresh = [...files]
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, 12 - recent.length)
      .map((f, i) => {
        const src = URL.createObjectURL(f);
        urls.current.push(src);
        return { key: `r${Date.now()}-${i}`, src };
      });
    setRecent((r) => [...r, ...fresh]);
    setOrder((o) => [...o, ...fresh.map((f) => f.key)]);
    if (input.current) input.current.value = '';
  };

  const move = (from: string, to: string) => {
    if (from === to) return;
    setOrder((o) => {
      const next = o.filter((k) => k !== from);
      next.splice(next.indexOf(to) + (o.indexOf(from) < o.indexOf(to) ? 1 : 0), 0, from);
      return next;
    });
  };

  const cropped = Math.abs(aspect - 3 / 4) > 0.01;
  return (
    <figure className="grid-preview grid-planner">
      <div className="grid-tiles" role="list" aria-label="Your profile grid">
        {tiles.map((t) => (
          <div
            key={t.key}
            role="listitem"
            className={`grid-tile${t.isNew ? ' is-new' : ''}${drag === t.key ? ' is-drag' : ''}`}
            draggable
            onDragStart={() => setDrag(t.key)}
            onDragEnd={() => setDrag(null)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (drag) move(drag, t.key);
              setDrag(null);
            }}
          >
            {t.src && (
              <img
                src={t.src}
                alt={t.isNew ? 'Your new post' : 'One of your posts'}
                draggable={false}
              />
            )}
          </div>
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          <div key={`b${i}`} className="grid-tile" aria-hidden="true" />
        ))}
      </div>
      <figcaption className="muted">
        {cropped
          ? 'On your profile grid, Instagram shows the middle 3:4 of it.'
          : 'This fills a profile grid tile exactly.'}{' '}
        Drag tiles to try another order.
      </figcaption>
      <div className="grid-planner-tools">
        {options.length > 1 && (
          <label className="edit-row">
            <span>Show</span>
            <select value={current?.id} onChange={(e) => setShown(e.target.value)}>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => input.current?.click()}
          disabled={recent.length >= 12}
        >
          Add your recent posts
        </button>
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          hidden
          data-testid="grid-input"
          onChange={(e) => add(e.target.files)}
        />
      </div>
      {recent.length === 0 && (
        <p className="muted grid-planner-hint">
          Add screenshots or the photos of your last few posts to see how this one fits. They stay
          on this page only.
        </p>
      )}
    </figure>
  );
}
