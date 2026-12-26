import { useState } from 'react';
import { freeMusicLinks, MOODS, PACES, type Mood, type Pace } from './freeMusic.ts';

/**
 * Where to find free songs, by mood and pace. Links only: Momento never
 * downloads music, and the song stays a file the user chooses.
 */
export function FreeMusic() {
  const [mood, setMood] = useState<Mood>('Happy');
  const [pace, setPace] = useState<Pace>('Upbeat');
  return (
    <details className="free-music">
      <summary>Find a free song</summary>
      <div className="free-music-body">
        <div className="free-music-row" role="group" aria-label="Mood">
          <span>Mood</span>
          {MOODS.map((m) => (
            <button
              key={m}
              type="button"
              className={`chip${mood === m ? ' is-on' : ''}`}
              aria-pressed={mood === m}
              onClick={() => setMood(m)}
            >
              {m}
            </button>
          ))}
        </div>
        <div className="free-music-row" role="group" aria-label="Pace">
          <span>Pace</span>
          {PACES.map((p) => (
            <button
              key={p}
              type="button"
              className={`chip${pace === p ? ' is-on' : ''}`}
              aria-pressed={pace === p}
              onClick={() => setPace(p)}
            >
              {p}
            </button>
          ))}
        </div>
        <ul className="free-music-links">
          {freeMusicLinks(mood, pace).map((l) => (
            <li key={l.name}>
              <a href={l.url} target="_blank" rel="noopener noreferrer">
                {l.name}
              </a>
              <span className="muted"> · {l.note}</span>
            </li>
          ))}
        </ul>
        <p className="muted free-music-credit">
          Download the song, then choose it above. If a track asks for a credit, put its title,
          artist and licence in your caption. Check each track's licence before you post.
        </p>
      </div>
    </details>
  );
}
