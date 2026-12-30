import type { Trim } from '../album/layouts.ts';
import type { Cell } from './layout.ts';
import type { Caption } from './layout.ts';
import { missing } from './model.ts';

interface PhotoSpotsProps {
  cells: Cell[];
  trim: Trim;
  captionOf: (id: string) => Caption;
  selected: string | null;
  onPick: (id: string) => void;
}

/** The photos of a page as buttons over its picture. Their labels are only on screen. */
export function PhotoSpots({ cells, trim, captionOf, selected, onPick }: PhotoSpotsProps) {
  return cells.map((c) => {
    const b = c.frame ?? {
      ...c.photo,
      h: c.full ? c.photo.h : c.photo.h + c.caption.h,
    };
    const caption = captionOf(c.id);
    const lacks = missing(caption);
    const said = [caption.line, caption.place, caption.date].filter(Boolean).join(', ');
    return (
      <button
        key={c.id}
        type="button"
        className={`photo-spot${selected === c.id ? ' is-on' : ''}`}
        style={{
          left: `${(b.x / trim.w) * 100}%`,
          top: `${(b.y / trim.h) * 100}%`,
          width: `${(b.w / trim.w) * 100}%`,
          height: `${(b.h / trim.h) * 100}%`,
          rotate: c.frame ? `${c.tilt}deg` : undefined,
        }}
        aria-label={`Edit the caption: ${caption.hidden ? 'left out' : said || 'empty'}`}
        aria-pressed={selected === c.id}
        onClick={() => onPick(c.id)}
      >
        {(lacks || caption.hidden) && (
          <span className="ps-tag">{caption.hidden ? 'No caption' : `Add ${lacks}`}</span>
        )}
      </button>
    );
  });
}
