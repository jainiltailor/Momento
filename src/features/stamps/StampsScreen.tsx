import { useCallback, useMemo, useRef, useState } from 'react';
import { plural } from '../../lib/format.ts';
import { PHONE, useMatchMedia } from '../../lib/useMatchMedia.ts';
import { useCrop } from '../crop/store.ts';
import { PickerPanel } from '../media/PickerPanel.tsx';
import '../media/media.css';
import { useMedia } from '../media/store.ts';
import type { MediaItem } from '../media/types.ts';
import { ExactPlacesBar } from '../notes/ExactPlacesBar.tsx';
import { PlaceDateForm } from '../notes/PlaceDateForm.tsx';
import { dateText, useNotes } from '../notes/store.ts';
import { useLabels } from '../notes/useLabels.ts';
import { BottomSheet } from '../output/ResultsChrome.tsx';
import { useFocus } from '../people/focus.ts';
import { StampBook } from '../stampbook/StampBook.tsx';
import { useStampBook } from '../stampbook/store.ts';
import { StampDownload } from './StampDownload.tsx';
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
  const focus = useFocus((s) => s.ids);
  // A new date moves a stamp to its place in the order.
  const notes = useNotes((s) => s.byId);
  const s = useStamps();
  const { all, byId } = s;
  const styleFor = useCallback((id: string) => styleOf({ all, byId }, id), [all, byId]);
  const step = useStampBook((b) => b.step);
  const setBook = useStampBook((b) => b.set);
  const crop = useCrop((b) => b.open);
  const phone = useMatchMedia(PHONE);
  const save = useRef<HTMLDivElement>(null);
  const [sheet, setSheet] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- read inside stampItems
  const stamps = useMemo(() => stampItems(items), [items, focus, notes]);
  const labelFor = useLabels(stamps);
  const blank = stamps.filter((i) => !labelFor(i).place);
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
          <div className="sp-details">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => crop(chosen.map((i) => i.id))}
            >
              Crop {chosen.length === 1 ? 'photo' : 'photos'}
            </button>
            <PlaceDateForm items={chosen} all={stamps} labelFor={labelFor} />
          </div>
        )
      }
    />
  );

  if (step !== 'off' && stamps.length > 0)
    return (
      <main className="screen stamps">
        <h1 className="screen-title">Stamp book</h1>
        <StampBook items={stamps} styleFor={styleFor} labelFor={labelFor} />
      </main>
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
              <span className="muted"> · tap one to change only that</span>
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
          {phone && (
            <div className="stamps-quick">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => save.current?.scrollIntoView({ behavior: 'smooth' })}
              >
                Download all
              </button>
              <button type="button" className="btn" onClick={() => setBook({ step: 'setup' })}>
                Stamp book
              </button>
            </div>
          )}
          {blank.length > 0 && (
            <div className="notice stamps-blank">
              <span>
                {blank.length === stamps.length && isAndroid()
                  ? 'Android hides where photos were taken from websites, so the place is blank. Add places here, or use a computer to have them filled in.'
                  : `${plural(blank.length, 'stamp')} ${blank.length === 1 ? 'has' : 'have'} no place, because the photo doesn't say. Leave it blank, or add one.`}
              </span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  s.select(blank.map((i) => i.id));
                  setSheet(true);
                }}
              >
                Select {blank.length === 1 ? 'it' : 'them'}
              </button>
            </div>
          )}
          <ExactPlacesBar items={stamps} />
          <div className="stamps-save" ref={save}>
            <StampDownload items={stamps} />
            <section className="card stamp-download" aria-label="Download stamp book">
              <div>
                <h2>Download stamp book</h2>
                <p className="muted">
                  Choose a style, page and cover, look through it, then save it.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setBook({ step: 'setup' })}
              >
                Make my stamp book
              </button>
            </section>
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

const isAndroid = () => /Android/i.test(navigator.userAgent);
