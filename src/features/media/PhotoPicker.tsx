import type { MediaItem } from './types.ts';

interface PhotoPickerProps {
  items: readonly MediaItem[];
  picked: readonly string[];
  onToggle: (id: string) => void;
  max: number;
}

/** Tap photos to choose them; the number shows the order. */
export function PhotoPicker({ items, picked, onToggle, max }: PhotoPickerProps) {
  return (
    <ul className="media-grid picker-grid" aria-label={`Choose up to ${max} photos`}>
      {items.map((item) => {
        const n = picked.indexOf(item.id);
        const on = n >= 0;
        return (
          <li key={item.id} className={`media-tile is-ready${on ? ' is-picked' : ''}`}>
            <button
              type="button"
              className="pick-button"
              aria-pressed={on}
              aria-label={`${on ? 'Unselect' : 'Select'} ${item.name}`}
              onClick={() => onToggle(item.id)}
              disabled={!on && picked.length >= max}
            >
              {item.thumbUrl && <img src={item.thumbUrl} alt="" />}
              {on && <span className="pick-number">{n + 1}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
