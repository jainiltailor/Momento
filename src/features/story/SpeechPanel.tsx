import { useEffect } from 'react';
import { useMedia } from '../media/store.ts';
import { LANGUAGES, useSpeech } from '../speech/store.ts';
import { groupWords } from '../speech/words.ts';
import type { CaptionStyle } from './plan.ts';
import { itemOrder, refreshStoryPlans, useStory, type StoryVariantState } from './store.ts';

const STYLES: Array<[CaptionStyle, string]> = [
  ['pop', 'Pop: the spoken word grows'],
  ['karaoke', 'Karaoke: words light up'],
  ['boxed', 'Boxed: white on black'],
  ['clean', 'Clean: one quiet line'],
  ['bold', 'Bold: one big word at a time'],
];

const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** Captions from what people say in the videos, found on this device. */
export function SpeechPanel({ variant }: { variant: StoryVariantState }) {
  const setOptions = useStory((s) => s.setOptions);
  const items = useMedia((s) => s.items);
  const { model, language, status, words, progress, setLanguage, check, run, editLine } =
    useSpeech();
  const videos = itemOrder(variant.plan)
    .map((id) => items.find((i) => i.id === id))
    .filter((i): i is NonNullable<typeof i> => !!i && i.kind === 'video');
  const o = variant.options;

  useEffect(() => {
    if (videos.length) void check();
  }, [videos.length, check]);

  if (videos.length === 0) return null;
  const found = videos.filter((v) => (words[v.id]?.length ?? 0) > 0);
  const anyDone = videos.some((v) => status[v.id] && status[v.id] !== 'working');

  const find = async () => {
    await run(videos.map((v) => v.id));
    setOptions(variant.id, { speech: true, captionStyle: o.captionStyle ?? 'pop' });
  };

  return (
    <div className="speech-panel">
      <h4>Captions from speech</h4>
      {model === 'missing' ? (
        <p className="muted">
          Speech captions need the free speech model on this computer. Run{' '}
          <code>npm run setup:models</code> once, then reload the page.
        </p>
      ) : (
        <>
          <p className="muted">
            Finds what people say in your videos and shows it as captions. It runs on this device;
            the sound never leaves it.
          </p>
          <div className="speech-row">
            <label className="edit-field">
              <span>Language</span>
              <select value={language} onChange={(e) => setLanguage(e.target.value)}>
                {LANGUAGES.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={model !== 'ready' || !!progress}
              onClick={() => void find()}
            >
              {model === 'checking' || model === 'unknown'
                ? 'Checking…'
                : anyDone
                  ? 'Find speech again'
                  : 'Find speech'}
            </button>
          </div>
          {progress && (
            <p className="muted" role="status">
              Listening… {progress.done} of {progress.total} videos (the first run loads the model,
              which takes a moment).
            </p>
          )}
          {anyDone && !progress && found.length === 0 && (
            <p className="muted">No speech found in these videos.</p>
          )}
        </>
      )}

      {found.length > 0 && (
        <>
          <div className="speech-row">
            <label className="pe-check">
              <input
                type="checkbox"
                checked={!!o.speech}
                onChange={(e) => setOptions(variant.id, { speech: e.target.checked })}
              />
              Show captions in the video
            </label>
            <label className="edit-field">
              <span>Caption style</span>
              <select
                value={o.captionStyle ?? 'pop'}
                onChange={(e) =>
                  setOptions(variant.id, {
                    captionStyle: e.target.value as CaptionStyle,
                    speech: true,
                  })
                }
              >
                {STYLES.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="muted">Fix any words below; press Enter or click away to apply.</p>
          {found.map((v, k) => (
            <div key={v.id} className="speech-lines">
              <h5>Video {videos.indexOf(v) + 1 || k + 1}</h5>
              {groupWords(words[v.id]!, 8, 0.9).map((g) => (
                <label key={`${g.start}-${g.words.length}`} className="speech-line">
                  <span className="muted">{mmss(g.words[0]!.start)}</span>
                  <input
                    type="text"
                    defaultValue={g.words.map((w) => w.text).join(' ')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                    onBlur={(e) => {
                      const before = g.words.map((w) => w.text).join(' ');
                      if (e.target.value === before) return;
                      editLine(v.id, g.words[0]!.start, g.words.at(-1)!.end, e.target.value);
                      refreshStoryPlans();
                    }}
                  />
                </label>
              ))}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
