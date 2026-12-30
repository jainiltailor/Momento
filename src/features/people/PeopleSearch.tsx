import { useMemo, useState } from 'react';
import { useAnalysis } from '../analysis/store.ts';
import { themeOf } from '../captions/themes.ts';
import { useMedia, visible } from '../media/store.ts';
import { useFocus } from './focus.ts';
import { searchItems, type SearchItem } from './search.ts';
import { personName, usePeople } from './store.ts';
import './people.css';

const EXAMPLES = ['the beach day', 'Riya in the evening', 'day 2 videos', 'dinner with everyone'];

/**
 * Choose which photos the three outputs use: find people (faces grouped on
 * this device, named by you) or describe what you want.
 */
export function PeopleSearch() {
  const items = useMedia((s) => s.items);
  const results = useAnalysis((s) => s.results);
  const { status, progress, people, run, rename, merge, hide } = usePeople();
  const focus = useFocus();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [merging, setMerging] = useState<string | null>(null);

  const searchList: SearchItem[] = useMemo(
    () =>
      visible(items)
        .filter((i) => i.status === 'ready')
        .map((i) => {
          const r = results[i.id];
          const img = r?.kind === 'image' ? r : null;
          return {
            id: i.id,
            kind: i.kind,
            takenAt: i.takenAt,
            theme: themeOf({
              id: i.id,
              takenAt: i.takenAt,
              faces: img?.faces?.length ?? 0,
              labels: img?.labels ?? null,
              scene: img?.metrics.scene ?? null,
            }).theme,
            labels: (img?.labels ?? []).map((l) => l.name.toLowerCase()),
            people: people.filter((p) => p.itemIds.includes(i.id)).map((p) => p.id),
          };
        }),
    [items, results, people],
  );
  const named = people.map((p, i) => ({ id: p.id, name: personName(p, i) }));
  const found = query.trim() ? searchItems(searchList, query, named) : null;

  const applyPeople = (ids: string[]) => {
    setPicked(ids);
    if (ids.length === 0) {
      focus.clear();
      return;
    }
    const chosen = people.filter((p) => ids.includes(p.id));
    const set = new Set(chosen.flatMap((p) => p.itemIds));
    const both =
      chosen.length > 1
        ? [...set].filter((id) => chosen.every((p) => p.itemIds.includes(id)))
        : [...set];
    const label = chosen.map((p) => personName(p, people.indexOf(p))).join(' and ');
    focus.set(both.length >= 2 ? both : [...set], `with ${label}`);
  };

  const thumbs = (ids: readonly string[]) =>
    ids
      .slice(0, 12)
      .map((id) => items.find((i) => i.id === id))
      .filter((i) => i?.thumbUrl);

  return (
    <section className="card people-search" aria-label="Choose photos">
      <h2 className="people-h">Choose photos</h2>
      <p className="muted">
        Optional. Pick people or describe what you want; everything you make then use only those
        photos. Make them again after changing this.
      </p>

      {focus.ids && (
        <p className="notice people-focus" role="status">
          Using {focus.ids.length} photos and videos {focus.label}.{' '}
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              focus.clear();
              setPicked([]);
            }}
          >
            Use everything
          </button>
        </p>
      )}

      <div className="people-find">
        <label htmlFor="photo-search">
          <strong>Describe the photos</strong>
        </label>
        <input
          id="photo-search"
          type="search"
          value={query}
          placeholder={`e.g. "${EXAMPLES[0]}" or "${EXAMPLES[2]}"`}
          onChange={(e) => setQuery(e.target.value)}
        />
        {found && (
          <div className="people-results">
            {found.ids.length === 0 ? (
              <p className="muted">
                Nothing matched. Try a place or thing (beach, food, dog), a time (evening, day 2), a
                month or a person's name.
              </p>
            ) : (
              <>
                <p className="muted">
                  {found.ids.length} match{found.ids.length === 1 ? '' : 'es'}
                  {found.loose ? ' (matching part of what you wrote)' : ''}
                  {found.criteria.unknown.length
                    ? `. Didn't use: ${found.criteria.unknown.join(', ')}`
                    : ''}
                  .
                </p>
                <ul className="people-thumbs">
                  {thumbs(found.ids).map((i) => (
                    <li key={i!.id}>
                      <img src={i!.thumbUrl} alt="" />
                    </li>
                  ))}
                  {found.ids.length > 12 && (
                    <li className="people-more">+{found.ids.length - 12}</li>
                  )}
                </ul>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={found.ids.length < 2}
                  onClick={() => {
                    setPicked([]);
                    focus.set(found.ids, `for "${query.trim()}"`);
                  }}
                >
                  Use these for everything
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="people-list">
        <div className="people-row">
          <strong>People</strong>
          <button
            type="button"
            className="btn btn-sm"
            disabled={status === 'loading' || status === 'running'}
            onClick={() => void run()}
          >
            {status === 'done' ? 'Find people again' : 'Find people'}
          </button>
        </div>
        {status === 'missing' && (
          <p className="muted">
            Finding people needs the free face models. Run <code>npm run setup:models</code>, then
            reload.
          </p>
        )}
        {status === 'error' && <p className="notice is-warn">Finding people stopped. Try again.</p>}
        {(status === 'loading' || status === 'running') && (
          <p className="muted" role="status">
            {progress
              ? `Looking at faces… ${progress.done} of ${progress.total} photos`
              : 'Starting…'}
          </p>
        )}
        {status === 'done' && people.length === 0 && (
          <p className="muted">No one appears in more than one photo.</p>
        )}
        {people.length > 0 && (
          <>
            <p className="muted">
              Grouped on this device; faces never leave it. Name people to use them in searches and
              album chapters. Tap faces to use only their photos.
            </p>
            <ul className="people-grid">
              {people.map((p, i) => {
                const on = picked.includes(p.id);
                return (
                  <li key={p.id} className={`person${on ? ' is-on' : ''}`}>
                    <button
                      type="button"
                      className="person-face"
                      aria-pressed={on}
                      aria-label={`Only photos with ${personName(p, i)}`}
                      onClick={() =>
                        applyPeople(on ? picked.filter((x) => x !== p.id) : [...picked, p.id])
                      }
                    >
                      {p.thumb ? <img src={p.thumb} alt="" /> : <span>?</span>}
                    </button>
                    <input
                      type="text"
                      aria-label={`Name for person ${i + 1}`}
                      placeholder={`Person ${i + 1}`}
                      defaultValue={p.name}
                      onBlur={(e) => rename(p.id, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur();
                      }}
                    />
                    <span className="muted person-count">{p.itemIds.length} photos</span>
                    {merging === p.id ? (
                      <select
                        aria-label="Same person as"
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) merge(e.target.value, p.id);
                          setMerging(null);
                        }}
                      >
                        <option value="">Same person as…</option>
                        {people
                          .filter((o) => o.id !== p.id)
                          .map((o) => (
                            <option key={o.id} value={o.id}>
                              {personName(o, people.indexOf(o))}
                            </option>
                          ))}
                      </select>
                    ) : (
                      <span className="person-actions">
                        <button type="button" className="link-btn" onClick={() => setMerging(p.id)}>
                          Same as…
                        </button>
                        <button type="button" className="link-btn" onClick={() => hide(p.id)}>
                          Hide
                        </button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
