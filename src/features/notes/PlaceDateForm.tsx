import { useId } from 'react';
import { plural } from '../../lib/format.ts';
import type { MediaItem } from '../media/types.ts';
import { fold } from '../places/lookup.ts';
import { PlaceField } from './PlaceField.tsx';
import { dayOf, useNotes, type PhotoLabel } from './store.ts';
import './notes.css';

interface PlaceDateFormProps {
  /** The photos being changed. */
  items: MediaItem[];
  /** Every photo shown, for "use it for the whole day". */
  all: MediaItem[];
  labelFor: (item: MediaItem) => PhotoLabel;
}

const same = <T,>(v: T[]): T | null => (v.length && v.every((x) => x === v[0]) ? v[0]! : null);

/** Add or change the place and date of one photo, or of several at once. */
export function PlaceDateForm({ items, all, labelFor }: PlaceDateFormProps) {
  const notes = useNotes((s) => s.byId);
  const change = useNotes((s) => s.change);
  const changeEach = useNotes((s) => s.changeEach);
  const id = useId();
  const ids = items.map((i) => i.id);
  const days = items.map((i) => dayOf(i, notes[i.id]));
  const day = same(days);
  const place = same(items.map((i) => labelFor(i).place));
  const sameDay = items.length === 1 && day ? all.filter((i) => dayOf(i, notes[i.id]) === day) : [];
  const edited = items.some((i) => notes[i.id]?.place || notes[i.id]?.date !== undefined);
  const first = items[0];
  if (!first) return null;

  const wholeDay = () => {
    const l = labelFor(first);
    change(
      sameDay.map((i) => i.id),
      { place: { name: l.place, region: l.region, country: l.country, city: l.city } },
    );
  };

  return (
    <div className="note-form">
      <PlaceField
        key={`${ids.join()}|${place}`}
        id={`${id}-place`}
        value={place ?? ''}
        mixed={place === null}
        gps={items.length === 1 ? first.gps : undefined}
        onSave={(p, typed) => {
          if (!typed || !p.name) {
            change(ids, { place: p });
            return;
          }
          // A name of the user's own, somewhere in the city the photo is from.
          changeEach(
            Object.fromEntries(
              items.map((i) => {
                const l = labelFor(i);
                const city = l.city || l.place;
                return [
                  i.id,
                  {
                    place:
                      city && fold(city) !== fold(p.name)
                        ? { name: p.name, region: l.region, country: l.country, city }
                        : p,
                  },
                ];
              }),
            ),
          );
        }}
      />
      <label className="nf-label" htmlFor={`${id}-date`}>
        Date
      </label>
      <input
        id={`${id}-date`}
        type="date"
        value={day ?? ''}
        max="9999-12-31"
        onChange={(e) => change(ids, { date: e.target.value })}
      />
      {day === null && <p className="muted nf-hint">These photos have different dates.</p>}
      {sameDay.length > 1 && place && (
        <button type="button" className="btn btn-sm" onClick={wholeDay}>
          Use “{place}” for all {plural(sameDay.length, 'photo')} from this day
        </button>
      )}
      {edited && (
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => change(ids, { place: undefined, date: undefined })}
        >
          Back to what the photo says
        </button>
      )}
    </div>
  );
}
