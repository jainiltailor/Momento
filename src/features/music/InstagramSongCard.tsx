import { formatClock } from './tapFormat.ts';

/**
 * For a video made without sound: how to add the same song in Instagram so
 * the cuts land on the beat. Shown with the finished video.
 */
export function InstagramSongCard({
  song,
  start,
  length,
}: {
  song: string;
  start: number;
  length: number;
}) {
  return (
    <section className="ig-song card" aria-label="Add the song in Instagram">
      <h4>Add the song in Instagram</h4>
      <ol>
        <li>Share this video to your story or as a reel.</li>
        <li>
          Tap the music button and search for {song ? <strong>“{song}”</strong> : 'your song'}.
        </li>
        <li>
          Set the song to start at <strong>{formatClock(start)}</strong>
          {length ? ` and play for ${length} seconds` : ''}. The cuts then land on the beat.
        </li>
      </ol>
      <p className="muted">If the cuts feel early or late, move the start by half a second.</p>
    </section>
  );
}
