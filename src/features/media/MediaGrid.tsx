import { formatDuration } from '../../lib/format.ts';
import type { MediaItem } from './types.ts';

interface MediaGridProps {
  items: readonly MediaItem[];
  onRemove?: (id: string) => void;
  /** Extra content per tile, e.g. analysis badges. */
  renderBadges?: (item: MediaItem) => React.ReactNode;
}

function formatSize(bytes: number): string {
  return bytes >= 1e6
    ? `${(bytes / 1e6).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1e3))} KB`;
}

const dateFmt = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export function MediaGrid({ items, onRemove, renderBadges }: MediaGridProps) {
  return (
    <ul className="media-grid" aria-label="Selected photos and videos">
      {items.map((item) => (
        <li key={item.id} className={`media-tile is-${item.status}`}>
          {item.thumbUrl ? (
            <img src={item.thumbUrl} alt={item.name} loading="lazy" decoding="async" />
          ) : (
            <div className="media-placeholder" aria-label={`Reading ${item.name}`} />
          )}
          {item.kind === 'video' && item.duration !== undefined && (
            <span className="tile-badge tile-duration">{formatDuration(item.duration)}</span>
          )}
          {renderBadges?.(item)}
          {item.status === 'ready' && (
            <span className="tile-date">{dateFmt.format(item.takenAt)}</span>
          )}
          {item.status === 'ready' && (
            <span className="tile-info" aria-hidden="true">
              <span className="tile-name">{item.name}</span>
              <span>
                {item.width && item.height ? `${item.width} × ${item.height} · ` : ''}
                {formatSize(item.size)}
              </span>
            </span>
          )}
          {onRemove && (
            <button
              type="button"
              className="tile-remove"
              onClick={() => onRemove(item.id)}
              aria-label={`Remove ${item.name}`}
            >
              ×
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
