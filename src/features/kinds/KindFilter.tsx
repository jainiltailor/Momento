import { KIND_LABEL, KINDS, kindOf, useKinds, type OptionKind } from './kinds.ts';
import { TREND_PACK_DATE } from '../trends/pack.ts';
import './kinds.css';

/** All · Suggested · Trending · Your reference: any mix of the kinds that are present. */
export function KindFilter({ items }: { items: ReadonlyArray<{ kind?: OptionKind }> }) {
  const { on, toggle, showAll } = useKinds();
  const counts = KINDS.map((k) => ({ k, n: items.filter((v) => kindOf(v) === k).length }));
  const present = counts.filter((c) => c.n > 0);
  // One kind only: nothing to filter.
  if (present.length < 2) return null;
  const all = KINDS.every((k) => on[k]);
  return (
    <div className="kind-filter" role="group" aria-label="Show options">
      <button
        type="button"
        className={`kind-chip${all ? ' is-on' : ''}`}
        aria-pressed={all}
        onClick={showAll}
      >
        All <span className="kind-count">{items.length}</span>
      </button>
      {present.map(({ k, n }) => (
        <button
          key={k}
          type="button"
          className={`kind-chip is-${k}${on[k] && !all ? ' is-on' : ''}`}
          aria-pressed={on[k]}
          onClick={() => (all ? KINDS.filter((x) => x !== k).forEach((x) => toggle(x)) : toggle(k))}
        >
          {KIND_LABEL[k]} <span className="kind-count">{n}</span>
        </button>
      ))}
      {present.some((c) => c.k === 'trending') && (
        <span className="kind-note muted">Trends as of {TREND_PACK_DATE}</span>
      )}
    </div>
  );
}

export function KindBadge({ kind }: { kind?: OptionKind }) {
  const k = kind ?? 'suggested';
  return <span className={`kind-badge is-${k}`}>{KIND_LABEL[k]}</span>;
}
