import { useState } from 'react';
import { plural } from '../../lib/format.ts';
import { PHONE, useMatchMedia } from '../../lib/useMatchMedia.ts';
import { PickerPanel } from '../media/PickerPanel.tsx';
import '../media/media.css';
import { useMedia } from '../media/store.ts';
import type { MediaItem } from '../media/types.ts';
import { dateText, labelOf, useNotes } from '../notes/store.ts';
import { BottomSheet } from '../output/ResultsChrome.tsx';
import { useFocus } from '../people/focus.ts';
import { StampImage } from './StampImage.tsx';
import { StampPanel } from './StampPanel.tsx';
import { StampViewer } from './StampViewer.tsx';
import { stampItems, styleOf, useStamps } from './store.ts';
import '../edit/edit.css';
import './stamps.css';

export function StampsScreen({ onBack }: { onBack: () => void }) {
  const items = useMedia((s) => s.items);
  const pending = useMedia((s) => s.pending);
  const addFiles = useMedia((s) => s.addFiles);
  useFocus((s) => s.ids);
  const notes = useNotes((s) => s.byId);
  const s = useStamps();
  const phone = useMatchMedia(PHONE);
  const [sheet, setSheet] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);

  const stamps = stampItems(items);
  const labelFor = (item: MediaItem) => labelOf(item, notes[item.id]);
  const chosen = stamps.filter((i) => s.selected.includes(i.id));
  const targets = chosen.length ? chosen : stamps;
  const viewed = stamps.find((i) => i.id === viewing);

  const nameOf = (item: MediaItem) => {
    const l = labelFor(item);
    return [l.place, dateText(l.date)].filter(Boolean).join(', ') || item.name;
  };

  const panel = stamps.length > 0 && (
    <StampPanel
      targets={targets}
      total={stamps.length}
      labelFor={labelFor}
      details={
        chosen.length > 0 && (
          <PlaceField key={chosen.map((i) => i.id).join()} items={chosen} labelFor={labelFor} />
        )
      }
    />
  );

  return (
    <main className="screen stamps">
      <h1 className="screen-title">Stamps</h1>
      <PickerPanel onPick={(files) => void addFiles(files)} compact={stamps.length > 0} />
      {pending > 0 && <p className="muted">Reading {plural(pending, 'file')}…</p>}
      {stamps.length === 0 ? (
        <>
          <p className="muted">
            Every photo you add becomes a stamp, with the date it was taken. Videos are left out.
          </p>
          <button type="button" className="btn btn-ghost" onClick={onBack}>
            Back
          </button>
        </>
      ) : (
        <>
          <div className="stamps-bar">
            <p>
              <strong>{plural(stamps.length, 'stamp')}</strong>
              <span className="muted"> · tap a stamp to change only that one</span>
            </p>
            <div className="stamps-tools">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  s.select(chosen.length === stamps.length ? [] : stamps.map((i) => i.id))
                }
              >
                {chosen.length === stamps.length ? 'Select none' : 'Select all'}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => s.shuffle(stamps.map((i) => i.id))}
              >
                Mix the designs
              </button>
            </div>
          </div>
          <div className="stamps-layout">
            <ul className="stamp-grid">
              {stamps.map((item) => {
                const on = s.selected.includes(item.id);
                return (
                  <li key={item.id} className={`stamp-card${on ? ' is-on' : ''}`}>
                    <button
                      type="button"
                      className="stamp-pick"
                      aria-pressed={on}
                      onClick={() => s.toggle(item.id)}
                    >
                      <StampImage
                        item={item}
                        style={styleOf(s, item.id)}
                        label={labelFor(item)}
                        long={phone ? 510 : 630}
                        alt={`Stamp: ${nameOf(item)}`}
                      />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost stamp-open"
                      onClick={() => setViewing(item.id)}
                      aria-label={`See ${nameOf(item)} in 4K`}
                    >
                      See in 4K
                    </button>
                  </li>
                );
              })}
            </ul>
            {!phone && <aside className="card stamps-side">{panel}</aside>}
          </div>
          {phone && (
            <BottomSheet
              title={
                chosen.length ? `Change ${plural(chosen.length, 'stamp')}` : 'Change all stamps'
              }
              open={sheet}
              onOpenChange={setSheet}
            >
              {panel}
            </BottomSheet>
          )}
        </>
      )}
      {viewed && (
        <StampViewer
          key={viewed.id}
          item={viewed}
          style={styleOf(s, viewed.id)}
          label={labelFor(viewed)}
          onClose={() => setViewing(null)}
        />
      )}
    </main>
  );
}

function PlaceField({
  items,
  labelFor,
}: {
  items: MediaItem[];
  labelFor: (item: MediaItem) => { place: string };
}) {
  const setPlace = useNotes((s) => s.setPlace);
  const places = new Set(items.map((i) => labelFor(i).place));
  const [text, setText] = useState(places.size === 1 ? [...places][0]! : '');
  const save = () => {
    if (places.size > 1 && !text.trim()) return;
    setPlace(
      items.map((i) => i.id),
      text.trim(),
    );
  };
  return (
    <form
      className="sp-group sp-place"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label htmlFor="stamp-place" className="sp-label">
        Place
      </label>
      <input
        id="stamp-place"
        type="text"
        maxLength={60}
        value={text}
        placeholder={places.size > 1 ? 'Different places' : 'Blank: tap to add one'}
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
      />
    </form>
  );
}
