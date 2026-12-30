import { useEffect, useState } from 'react';
import { plural } from '../../lib/format.ts';
import type { MediaItem } from '../media/types.ts';
import type { PhotoLabel } from '../notes/store.ts';
import { borderFrom, companion, PRESETS } from './colors.ts';
import { inksOf } from './engine.ts';
import { StampImage } from './StampImage.tsx';
import { styleOf, useStamps } from './store.ts';
import { designInfo, DESIGNS, type StampShape, type StampStyle } from './types.ts';

interface StampPanelProps {
  /** The stamps being changed: the selected ones, or all. */
  targets: MediaItem[];
  total: number;
  labelFor: (item: MediaItem) => PhotoLabel;
  /** Fields for the place (and later the date) of the selected stamps. */
  details?: React.ReactNode;
}

const SHAPES: ReadonlyArray<[StampShape, string]> = [
  ['auto', 'As photo'],
  ['portrait', 'Portrait'],
  ['landscape', 'Landscape'],
];

/** The one value all targets share, or null when they differ. */
function shared<T>(values: T[]): T | null {
  const first = values[0];
  return values.length && values.every((v) => v === first) ? first! : null;
}

export function StampPanel({ targets, total, labelFor, details }: StampPanelProps) {
  const s = useStamps();
  const styles = targets.map((t) => styleOf(s, t.id));
  const sample = targets[0];
  const first = styles[0];
  if (!sample || !first) return null;

  const some = s.selected.length > 0;
  const design = shared(styles.map((x) => x.design));
  const mark = shared(styles.map((x) => x.postmark ?? designInfo(x.design).postmark));
  const shape = shared(styles.map((x) => x.shape));
  const airmail = targets.filter((_, i) => styles[i]!.design === 'airmail');
  const onlyMark = design ? !!designInfo(design).markOnly : false;
  const one = targets.length === 1 && some;

  return (
    <div className="stamp-panel">
      <div className="sp-head">
        <h2>{some ? plural(targets.length, 'stamp') + ' selected' : `All ${total} stamps`}</h2>
        {some && (
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => s.select([])}>
            Clear
          </button>
        )}
      </div>
      <p className="muted sp-hint">
        {some
          ? 'Changes here apply to the stamps you selected.'
          : 'Changes here apply to every stamp. Tap stamps to change only those.'}
      </p>

      <fieldset className="sp-group">
        <legend>Design</legend>
        <div className="design-tiles">
          {DESIGNS.map((d) => (
            <button
              key={d.id}
              type="button"
              className={`design-tile${design === d.id ? ' is-on' : ''}`}
              aria-pressed={design === d.id}
              title={d.hint}
              onClick={() => s.change({ design: d.id, postmark: null })}
            >
              <StampImage
                item={sample}
                style={{ ...first, design: d.id, postmark: null }}
                label={labelFor(sample)}
                long={240}
                alt=""
              />
              <span>{d.name}</span>
            </button>
          ))}
        </div>
        {design === null && <p className="muted sp-hint">These stamps have different designs.</p>}
      </fieldset>

      {airmail.length > 0 && <AirmailColors item={airmail[0]!} />}

      {details}

      <div className="sp-group">
        <label className="sp-check">
          <input
            type="checkbox"
            checked={mark ?? false}
            ref={(el) => {
              if (el) el.indeterminate = mark === null;
            }}
            onChange={(e) => s.change({ postmark: e.target.checked })}
          />
          <span>
            Postmark
            {onlyMark && (
              <small className="muted"> (it holds the place and date on this design)</small>
            )}
          </span>
        </label>
      </div>

      <div className="sp-group">
        <span className="sp-label" id="stamp-shape">
          Direction
        </span>
        <div className="segmented" role="group" aria-labelledby="stamp-shape">
          {SHAPES.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={shape === id ? 'is-on' : ''}
              aria-pressed={shape === id}
              onClick={() => s.change({ shape: id })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {one ? (
        <PhotoPosition style={first} />
      ) : (
        <p className="muted sp-hint">Select one stamp to move or enlarge its photo.</p>
      )}

      <div className="sp-actions">
        <button type="button" className="btn btn-sm" disabled={!s.past.length} onClick={s.undo}>
          Undo
        </button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={s.clearChanges}>
          {some ? 'Same as the rest' : 'Start again'}
        </button>
      </div>
    </div>
  );
}

function PhotoPosition({ style }: { style: StampStyle }) {
  const change = useStamps((s) => s.change);
  const pos = style.position ?? { x: 0.5, y: 0.5 };
  const slider = (label: string, value: number, set: (v: number) => void, min = 0, max = 100) => (
    <label className="sp-slider">
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        value={Math.round(value * 100)}
        onChange={(e) => set(Number(e.target.value) / 100)}
      />
    </label>
  );
  return (
    <fieldset className="sp-group">
      <legend>Photo position</legend>
      {slider('Zoom', style.zoom, (zoom) => change({ zoom }), 100, 300)}
      {slider('Left and right', pos.x, (x) => change({ position: { ...pos, x } }))}
      {slider('Up and down', pos.y, (y) => change({ position: { ...pos, y } }))}
      {(style.position || style.zoom > 1) && (
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => change({ position: null, zoom: 1 })}
        >
          Place it for me
        </button>
      )}
    </fieldset>
  );
}

function AirmailColors({ item }: { item: MediaItem }) {
  const s = useStamps();
  const border = styleOf(s, item.id).border;
  const [found, setFound] = useState<{ id: string; inks: string[] }>({ id: '', inks: [] });
  useEffect(() => {
    let live = true;
    void inksOf(item).then((inks) => live && setFound({ id: item.id, inks }));
    return () => {
      live = false;
    };
  }, [item]);
  const inks = found.id === item.id ? found.inks : [];
  const now = border ?? borderFrom(inks);
  const pick = (main: string) => s.change({ border: { main, second: companion(main) } });
  const swatch = (hex: string, name: string) => (
    <button
      key={`${name}${hex}`}
      type="button"
      className={`sp-swatch${now.main === hex ? ' is-on' : ''}`}
      style={{ background: hex }}
      aria-label={name}
      aria-pressed={now.main === hex}
      title={name}
      onClick={() => pick(hex)}
    />
  );
  return (
    <fieldset className="sp-group">
      <legend>Airmail border</legend>
      {inks.length > 0 && (
        <div className="sp-swatches">
          <span className="sp-label">From the photo</span>
          {inks.map((c, i) => swatch(c, `Photo colour ${i + 1}`))}
        </div>
      )}
      <div className="sp-swatches">
        <span className="sp-label">Ready-made</span>
        {PRESETS.map((c) => swatch(c.hex, c.name))}
      </div>
      <div className="sp-pickers">
        <label>
          <input type="color" value={now.main} onChange={(e) => pick(e.target.value)} />
          Any colour
        </label>
        <label>
          <input
            type="color"
            value={now.second}
            onChange={(e) => s.change({ border: { ...now, second: e.target.value } })}
          />
          Second stripe
        </label>
      </div>
      {border ? (
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => s.change({ border: null })}
        >
          Back to the photo's colours
        </button>
      ) : (
        <p className="muted sp-hint">Each Airmail stamp takes its colours from its own photo.</p>
      )}
    </fieldset>
  );
}
