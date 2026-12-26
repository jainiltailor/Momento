import { useRef, useState } from 'react';
import { bpmFromTaps, MAX_BPM, MIN_BPM, parseTime } from './tap.ts';
import { useMusic } from './store.ts';

/**
 * No song file: tap along to the song (playing in Instagram, Spotify or
 * anywhere) or type its BPM. The video is cut to that beat and made without
 * sound; you add the song in Instagram afterwards.
 */
export function TapBeat() {
  const setTapped = useMusic((s) => s.setTapped);
  const taps = useRef<number[]>([]);
  const [tapBpm, setTapBpm] = useState<number | null>(null);
  const [count, setCount] = useState(0);
  const [typed, setTyped] = useState('');
  const [song, setSong] = useState('');
  const [start, setStart] = useState('');
  const [drop, setDrop] = useState('');
  const [error, setError] = useState<string | null>(null);

  const tap = () => {
    taps.current.push(performance.now());
    if (taps.current.length > 16) taps.current.shift();
    setCount(taps.current.length);
    setTapBpm(bpmFromTaps(taps.current));
  };

  const typedBpm = typed.trim() ? Number(typed) : null;
  const bpm = typedBpm ?? tapBpm;

  const use = () => {
    if (!bpm || !Number.isFinite(bpm) || bpm < MIN_BPM || bpm > MAX_BPM) {
      setError(`Tap at least 4 times, or type a BPM between ${MIN_BPM} and ${MAX_BPM}.`);
      return;
    }
    const igStart = start.trim() ? parseTime(start) : 0;
    const dropAt = drop.trim() ? parseTime(drop) : null;
    if (igStart === null || (drop.trim() && dropAt === null)) {
      setError('Write times like 0:42 or 42.');
      return;
    }
    setError(null);
    setTapped({ bpm: Math.round(bpm), drop: dropAt, song: song.trim(), igStart });
  };

  return (
    <details className="tap-beat">
      <summary>No song file? Tap the beat</summary>
      <div className="tap-beat-body">
        <p className="muted">
          Play your song anywhere, for example in Instagram or Spotify, and tap along with the beat
          8 times or more. Or type its BPM if you know it.
        </p>
        <div className="tap-row">
          <button type="button" className="btn tap-pad" onClick={tap} aria-describedby="tap-read">
            Tap
          </button>
          <p id="tap-read" className="tap-read" aria-live="polite">
            {tapBpm ? (
              <>
                <strong>{tapBpm}</strong> BPM
              </>
            ) : count ? (
              `${count} tap${count === 1 ? '' : 's'}, keep going…`
            ) : (
              'Tap along to start'
            )}
          </p>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              taps.current = [];
              setCount(0);
              setTapBpm(null);
            }}
          >
            Start again
          </button>
        </div>
        <div className="tap-fields">
          <label className="edit-field">
            <span>Or type the BPM</span>
            <input
              type="number"
              inputMode="numeric"
              min={MIN_BPM}
              max={MAX_BPM}
              value={typed}
              placeholder="e.g. 120"
              onChange={(e) => setTyped(e.target.value)}
            />
          </label>
          <label className="edit-field">
            <span>Song name (optional)</span>
            <input
              type="text"
              value={song}
              placeholder="e.g. Golden Hour"
              onChange={(e) => setSong(e.target.value)}
            />
          </label>
          <label className="edit-field">
            <span>Start the song in Instagram at</span>
            <input
              type="text"
              inputMode="numeric"
              value={start}
              placeholder="0:42"
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <label className="edit-field">
            <span>Big moment after (optional)</span>
            <input
              type="text"
              inputMode="numeric"
              value={drop}
              placeholder="0:12"
              onChange={(e) => setDrop(e.target.value)}
            />
          </label>
        </div>
        {error && (
          <p className="notice is-warn" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="btn btn-primary" onClick={use}>
          Use this beat
        </button>
      </div>
    </details>
  );
}
