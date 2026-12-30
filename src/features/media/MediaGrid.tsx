import { formatDuration } from '../../lib/format.ts';
import type { MediaItem } from './types.ts';

interface MediaGridProps {
  items: readonly MediaItem[];
  onRemove?: (id: string) => void;
  /** Opens the cropper for a photo. */
  onCrop?: (id: string) => void;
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

export function MediaGrid({ items, onRemove, onCrop, renderBadges }: MediaGridProps) {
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
          {onCrop && item.kind === 'image' && item.status === 'ready' && (
            <button
              type="button"
              className={`tile-crop${item.edit ? ' is-on' : ''}`}
              onClick={() => onCrop(item.id)}
              aria-label={`Crop ${item.name}${item.edit ? ' (cropped)' : ''}`}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7 2v15h15M2 7h15v15" />
              </svg>
            </button>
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
