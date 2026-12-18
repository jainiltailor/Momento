import { useAnalysis } from '../analysis/store.ts';
import { totals, useMedia } from '../media/store.ts';
import './create.css';

export type ModuleId = 'post' | 'album' | 'story';

interface ModuleCard {
  id: ModuleId;
  title: string;
  text: string;
  ready: boolean;
  needs?: string;
}

const MODULES: ModuleCard[] = [
  {
    id: 'post',
    title: 'Insta post',
    text: 'A single photo, a carousel of up to 10, or a collage.',
    ready: true,
  },
  {
    id: 'album',
    title: 'E-album',
    text: 'A classic, collage or magazine-style album, ready to print.',
    ready: false,
    needs: 'Coming in the next update',
  },
  {
    id: 'story',
    title: 'Story video',
    text: 'A 30-second video cut to the beat of your music.',
    ready: false,
    needs: 'Coming soon',
  },
];

interface ChooseScreenProps {
  onChoose: (id: ModuleId) => void;
  onBack: () => void;
}

export function ChooseScreen({ onChoose, onBack }: ChooseScreenProps) {
  const t = totals(useMedia((s) => s.items));
  const running = useAnalysis((s) => s.running);

  return (
    <main className="screen create">
      <h1 className="screen-title">What would you like to make?</h1>
      <p className="muted">
        Using {t.photos} photo{t.photos === 1 ? '' : 's'} and {t.videos} video
        {t.videos === 1 ? '' : 's'}.
        {running && ' Quality checks are still running; results so far will be used.'}
      </p>
      <div className="module-grid">
        {MODULES.map((m) => (
          <button
            key={m.id}
            type="button"
            className="card module-card module-choice"
            disabled={!m.ready || t.photos === 0}
            onClick={() => onChoose(m.id)}
          >
            <h2>{m.title}</h2>
            <p>{m.text}</p>
            {!m.ready && <span className="module-soon">{m.needs}</span>}
          </button>
        ))}
      </div>
      <button type="button" className="btn btn-ghost" onClick={onBack}>
        Back to photos
      </button>
    </main>
  );
}
