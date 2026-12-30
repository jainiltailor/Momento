import { useEffect, useId, useState } from 'react';
import { plural } from '../../lib/format.ts';
import type { MediaItem } from '../media/types.ts';
import { ExactPlace } from '../places/ExactPlace.tsx';
import { fold, placeLine, suggestPlaces, type Place } from '../places/lookup.ts';
import { loadCities, usePlaces } from '../places/store.ts';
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
  const [finding, setFinding] = useState<string | null>(null);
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
      {finding === ids.join() ? (
        <ExactPlace
          key={ids.join()}
          gps={items.length === 1 ? first.gps : undefined}
          onChoose={(p) => {
            change(ids, { place: p });
            setFinding(null);
          }}
          onClose={() => setFinding(null)}
        />
      ) : (
        <button type="button" className="btn btn-sm" onClick={() => setFinding(ids.join())}>
          Find exact place
        </button>
      )}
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

interface PlaceFieldProps {
  id: string;
  value: string;
  mixed: boolean;
  onSave: (place: Place, typed: boolean) => void;
}

function PlaceField({ id, value, mixed, onSave }: PlaceFieldProps) {
  const cities = usePlaces((s) => s.cities);
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  useEffect(() => {
    if (open) void loadCities();
  }, [open]);
  const found = open && cities && text !== value ? suggestPlaces(cities, text) : [];

  const save = (p: Place, typed = false) => {
    setText(p.name);
    setOpen(false);
    setAt(-1);
    onSave(p, typed);
  };
  const typed = () => {
    const name = text.trim();
    if (name === value || (mixed && !name)) {
      setOpen(false);
      return;
    }
    // A city typed in full is that city, chosen from the list or not.
    const known = cities && suggestPlaces(cities, name, 1)[0];
    if (known && fold(known.name) === fold(name)) save(known);
    else save({ name, region: '', country: '' }, true);
  };

  return (
    <div
      className="nf-place"
      onBlur={(e) => {
        // Leaving the field keeps what was typed; choosing from the list is not leaving.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) typed();
      }}
    >
      <label className="nf-label" htmlFor={id}>
        Place
      </label>
      <input
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-expanded={found.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined}
        maxLength={60}
        value={text}
        placeholder={mixed ? 'Different places' : 'Add a place'}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setAt(-1);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && found.length) {
            e.preventDefault();
            setAt((n) => (n + 1) % found.length);
          } else if (e.key === 'ArrowUp' && found.length) {
            e.preventDefault();
            setAt((n) => (n <= 0 ? found.length - 1 : n - 1));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            const pick = found[at];
            if (pick) save(pick);
            else typed();
          } else if (e.key === 'Escape' && open) {
            e.stopPropagation();
            setText(value);
            setOpen(false);
          }
        }}
      />
      {found.length > 0 && (
        <ul className="nf-list" id={`${id}-list`} role="listbox">
          {found.map((p, i) => (
            <li key={`${p.name}|${placeLine(p)}|${i}`} role="presentation">
              <button
                type="button"
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === at}
                tabIndex={-1}
                className={i === at ? 'is-on' : ''}
                onClick={() => save(p)}
              >
                {p.name} <small>{placeLine(p)}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
