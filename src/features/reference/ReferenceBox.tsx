import { useRef } from 'react';
import { showReferenceOption } from '../story/store.ts';
import { useReference } from './store.ts';
import './reference.css';

/** Optional: a reel the user likes. Its edit becomes one more option, with their photos and song. */
export function ReferenceBox() {
  const { status, name, progress, message, summary, load, clear } = useReference();
  const input = useRef<HTMLInputElement>(null);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (await load(file)) showReferenceOption();
  };
  return (
    <section className="reference-box card" aria-label="Reference reel">
      <div className="reference-head">
        <div>
          <strong>Got a reel you like?</strong>
          <p className="muted">
            Drop in its video and you get one more option that copies its edit (cuts, moves,
            transitions, text and look) with your photos and your song.
          </p>
        </div>
        {status === 'ready' ? (
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => {
              clear();
              showReferenceOption();
            }}
          >
            Remove
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-sm"
            disabled={status === 'reading'}
            onClick={() => input.current?.click()}
          >
            Add a reel
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="video/*,.mp4,.mov,.m4v,.webm"
        hidden
        data-testid="reference-input"
        onChange={(e) => {
          void pick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {status === 'reading' && (
        <p role="status">
          Reading the edit of {name}… {Math.round(progress * 100)}%
        </p>
      )}
      {status === 'ready' && (
        <p role="status" className="reference-done">
          Added <em>Like your reference</em>: {summary.join('; ')}. Effects Momento doesn't have yet
          are swapped for the closest ones.
        </p>
      )}
      {status === 'error' && message && <p className="notice">{message}</p>}
      <p className="muted reference-small">
        Links aren't opened: save or screen-record the reel, then drop the file here. It's read on
        this device, kept only while the page is open, and none of its footage, words or song go
        into your video. Use reels you're allowed to take ideas from.
      </p>
    </section>
  );
}
