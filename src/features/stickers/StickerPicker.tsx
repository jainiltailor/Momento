import { dateStamp, PACK, type PackItem } from './pack.ts';
import './stickers.css';

/** Pick a sticker to put on the page. */
export function StickerPicker({
  takenAt,
  onPick,
}: {
  takenAt?: number;
  onPick: (item: PackItem) => void;
}) {
  const stamp = dateStamp(takenAt);
  return (
    <div className="pe-panel sticker-picker">
      <h4>Stickers</h4>
      <button type="button" className="btn btn-sm" onClick={() => onPick(stamp)}>
        Date stamp · {stamp.sticker.label}
      </button>
      {PACK.map((group) => (
        <div key={group.name} className="sticker-group">
          <span className="muted">{group.name}</span>
          <ul>
            {group.items.map((it) => (
              <li key={it.label}>
                <button
                  type="button"
                  aria-label={it.label}
                  title={it.label}
                  onClick={() => onPick(it)}
                >
                  {it.sticker.kind === 'emoji' ? (
                    <span className="sticker-emoji">{it.sticker.emoji}</span>
                  ) : (
                    <span
                      className={`sticker-shape is-${it.sticker.shape}`}
                      style={{ color: it.sticker.color }}
                      aria-hidden="true"
                    />
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="muted">Drag a sticker on the page to move it. Click it to size or tilt it.</p>
    </div>
  );
}
