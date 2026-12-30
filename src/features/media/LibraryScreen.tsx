import { formatBytes, plural } from '../../lib/format.ts';
import { MAX_ITEMS, MAX_TOTAL_BYTES, TOTAL_LIMIT_LABEL } from './limits.ts';
import { useCrop } from '../crop/store.ts';
import { DatePick } from './DatePick.tsx';
import { MediaGrid } from './MediaGrid.tsx';
import { PickerPanel } from './PickerPanel.tsx';
import { sortByDate, totals, useMedia, visible } from './store.ts';
import type { MediaItem } from './types.ts';
import './media.css';

interface LibraryScreenProps {
  /** Shown under the grid once something is selected, e.g. a Continue button. */
  actions?: React.ReactNode;
  renderBadges?: (item: MediaItem) => React.ReactNode;
  /** Shown above the grid, e.g. analysis progress. */
  status?: React.ReactNode;
}

export function LibraryScreen({ actions, renderBadges, status }: LibraryScreenProps) {
  const items = visible(useMedia((s) => s.items));
  const notices = useMedia((s) => s.notices);
  const pending = useMedia((s) => s.pending);
  const addFiles = useMedia((s) => s.addFiles);
  const remove = useMedia((s) => s.remove);
  const dismissNotice = useMedia((s) => s.dismissNotice);

  const crop = useCrop((s) => s.open);

  const sorted = sortByDate(items);
  const photos = sorted.filter((i) => i.kind === 'image' && i.status === 'ready');
  const cropFrom = (id?: string) =>
    crop(
      photos.map((i) => i.id),
      id,
    );
  const t = totals(items);
  const empty = items.length === 0;

  return (
    <main className="screen library">
      <h1 className="screen-title">Your photos and videos</h1>

      <PickerPanel onPick={(files) => void addFiles(files)} compact={!empty} />

      {notices.length > 0 && (
        <ul className="notices" aria-live="polite">
          {notices.map((n) => (
            <li key={n.id} className={`notice is-${n.tone}`}>
              <span>{n.text}</span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => dismissNotice(n.id)}
                aria-label="Dismiss"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {!empty && (
        <>
          <div className="usage" aria-live="polite">
            <p>
              <strong>{plural(t.photos, 'photo')}</strong>,{' '}
              <strong>{plural(t.videos, 'video')}</strong>
              {pending > 0 && <span className="muted"> · reading {pending}…</span>}
            </p>
            <div className="meters">
              <Meter
                label="Items"
                value={t.count}
                max={MAX_ITEMS}
                text={`${t.count} / ${MAX_ITEMS}`}
              />
              <Meter
                label="Size"
                value={t.bytes}
                max={MAX_TOTAL_BYTES}
                text={`${formatBytes(t.bytes)} / ${TOTAL_LIMIT_LABEL}`}
              />
            </div>
          </div>
          {status}
          <DatePick />
          {photos.length > 0 && (
            <div className="crop-hint">
              <button type="button" className="btn btn-sm" onClick={() => cropFrom()}>
                Crop photos
              </button>
              <span className="muted">
                Go through them all, or use the crop button on one photo. Everything you make uses
                the cropped photo.
              </span>
            </div>
          )}
          <MediaGrid
            items={sorted}
            onRemove={remove}
            onCrop={cropFrom}
            renderBadges={renderBadges}
          />
          {actions && <div className="action-bar">{actions}</div>}
        </>
      )}
    </main>
  );
}

function Meter({
  label,
  value,
  max,
  text,
}: {
  label: string;
  value: number;
  max: number;
  text: string;
}) {
  const pct = Math.min(100, (value / max) * 100);
  return (
    <div className="meter">
      <span className="meter-label">{label}</span>
      <div
        className="meter-track"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
      >
        <div className={`meter-fill${pct > 90 ? ' is-high' : ''}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="meter-text">{text}</span>
    </div>
  );
}
