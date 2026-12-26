import { useMemo, useState } from 'react';
import { plural } from '../../lib/format.ts';
import { dateGroups } from './dates.ts';
import { useMedia, visible } from './store.ts';

/**
 * Keep only the photos from a time: last 7 days, this month or a trip.
 * Phones can't filter the camera roll before picking, so people pick a lot
 * and narrow it down here. The rest are set aside, never deleted.
 */
export function DatePick() {
  const items = visible(useMedia((s) => s.items)).filter((i) => i.status === 'ready');
  const aside = visible(useMedia((s) => s.setAside));
  const keepOnly = useMedia((s) => s.keepOnly);
  const bringBack = useMedia((s) => s.bringBack);
  const groups = useMemo(() => dateGroups(items), [items]);
  const [asking, setAsking] = useState<string | null>(null);
  const chosen = groups.find((g) => g.id === asking) ?? null;

  if (!aside.length && (items.length < 6 || !groups.length)) return null;

  return (
    <section className="date-pick" aria-label="Pick by date">
      {aside.length > 0 ? (
        <p className="date-pick-aside" role="status">
          {plural(aside.length, 'photo')} set aside.{' '}
          <button type="button" className="btn btn-sm" onClick={bringBack}>
            Bring them back
          </button>
        </p>
      ) : (
        <>
          <span className="date-pick-label">Pick by date</span>
          <div className="date-pick-chips">
            {groups.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`chip${asking === g.id ? ' is-on' : ''}`}
                aria-pressed={asking === g.id}
                onClick={() => setAsking(asking === g.id ? null : g.id)}
              >
                {g.label}
                <span className="chip-count">{g.ids.length}</span>
              </button>
            ))}
          </div>
          {chosen && (
            <div className="date-pick-confirm">
              <p>
                Keep the {plural(chosen.ids.length, 'photo')} from{' '}
                <strong>
                  {chosen.label.toLowerCase().startsWith('last')
                    ? 'the last 7 days'
                    : chosen.label === 'This month'
                      ? 'this month'
                      : chosen.label}
                </strong>
                {chosen.detail ? ` (${chosen.detail})` : ''} and set the other{' '}
                {items.length - chosen.ids.length} aside?
              </p>
              <div className="date-pick-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    keepOnly(chosen.ids);
                    setAsking(null);
                  }}
                >
                  Keep only these
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setAsking(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
