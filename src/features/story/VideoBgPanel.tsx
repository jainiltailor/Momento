import { useEffect } from 'react';
import { useCutouts } from '../cutout/store.ts';
import { useMedia } from '../media/store.ts';
import { itemOrder, useStory, type StoryVariantState } from './store.ts';

const COLOURS = ['#ffffff', '#1f1b2e', '#00b140', '#f6c9d4', '#d6e4f5', '#ffe36b'];

/** Change what's behind people in each video (the green-screen effect). */
export function VideoBgPanel({ variant }: { variant: StoryVariantState }) {
  const setOptions = useStory((s) => s.setOptions);
  const items = useMedia((s) => s.items);
  const { available, check } = useCutouts();
  const videos = itemOrder(variant.plan)
    .map((id) => items.find((i) => i.id === id))
    .filter((i): i is NonNullable<typeof i> => !!i && i.kind === 'video');
  useEffect(() => {
    if (videos.length) void check();
  }, [videos.length, check]);
  if (videos.length === 0) return null;
  const current = variant.options.videoBg ?? {};
  const set = (id: string, v: { bg: 'blur' | 'color'; color?: string } | null) => {
    const next = { ...current };
    if (v) next[id] = v;
    else delete next[id];
    setOptions(variant.id, { videoBg: next });
  };

  return (
    <div className="speech-panel">
      <h4>Video backgrounds</h4>
      {available === false ? (
        <p className="muted">
          This isn’t available right now. Check your internet connection and open this tab again.
        </p>
      ) : (
        <>
          <p className="muted">
            Blur or replace what's behind people in a video. It shows in the finished video (making
            it takes longer), not in this preview.
          </p>
          {videos.map((v, k) => {
            const now = current[v.id];
            return (
              <div key={v.id} className="speech-row">
                <label className="edit-field">
                  <span>Video {k + 1}</span>
                  <select
                    value={now?.bg ?? 'keep'}
                    onChange={(e) => {
                      const bg = e.target.value;
                      set(
                        v.id,
                        bg === 'keep'
                          ? null
                          : bg === 'color'
                            ? { bg: 'color', color: now?.color ?? '#00b140' }
                            : { bg: 'blur' },
                      );
                    }}
                  >
                    <option value="keep">Keep the background</option>
                    <option value="blur">Blur the background</option>
                    <option value="color">A colour behind them</option>
                  </select>
                </label>
                {now?.bg === 'color' && (
                  <div className="pe-swatches">
                    {COLOURS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`pe-swatch${now.color === c ? ' is-on' : ''}`}
                        style={{ background: c }}
                        aria-label={c}
                        onClick={() => set(v.id, { bg: 'color', color: c })}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
