import { MusicStep } from '../music/MusicStep.tsx';
import { useMusic } from '../music/store.ts';

/**
 * Story video. Music comes first so the video is built once, already cut to
 * the beat. Building the video arrives in the next milestone.
 */
export function StoryScreen({ onBack }: { onBack: () => void }) {
  const ready = useMusic((s) => s.status === 'ready');
  const skipped = useMusic((s) => s.skipped);

  return (
    <main className="screen story">
      <h1 className="screen-title">Story video</h1>
      <MusicStep />
      {(ready || skipped) && (
        <section className="card story-next" aria-live="polite">
          <h2>Next: your video</h2>
          <p className="muted">
            {skipped
              ? 'No music: the video will use a steady, medium pace.'
              : 'Your clip and its beats are ready.'}{' '}
            Building the video itself arrives in the next update.
          </p>
        </section>
      )}
      <div className="action-bar">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          Back
        </button>
      </div>
    </main>
  );
}
