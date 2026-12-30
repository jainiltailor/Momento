import { useState } from 'react';
import { useAnalysis } from '../analysis/store.ts';
import { totals, useMedia } from '../media/store.ts';
import { useProject } from '../project/store.ts';
import {
  downloadEverything,
  makeAll as makeEverything,
  MODULES,
  STATUS_LABEL,
  useStatuses,
  type ModuleId,
} from './everything.ts';
import type { Maker } from './upToDate.ts';
import { PeopleSearch } from '../people/PeopleSearch.tsx';
import { TemplateCard } from '../templates/TemplateCard.tsx';
import './create.css';

export type { ModuleId };

const KEPT_NAME: Record<Maker, string> = {
  post: 'post',
  album: 'album',
  image: 'story image',
  story: 'story video',
};
const keptText = (kept: Maker[]) =>
  `Your ${kept.map((m) => KEPT_NAME[m]).join(' and ')} ${kept.length > 1 ? 'have' : 'has'} your own changes or choice of photos, so the new photos weren't added there.`;

interface ChooseScreenProps {
  onChoose: (id: ModuleId) => void;
  onBack: () => void;
}

/**
 * The overview after the upload: one shared "What's this for?", the six
 * outputs with their status, "Make all six" and "Download everything".
 */
export function ChooseScreen({ onChoose, onBack }: ChooseScreenProps) {
  const t = totals(useMedia((s) => s.items));
  const running = useAnalysis((s) => s.running);
  const statuses = useStatuses();
  const context = useProject((s) => s.context);
  const setContext = useProject((s) => s.setContext);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const anyMade = MODULES.some((m) => statuses[m.id] !== 'new');

  const makeAll = async () => {
    setNote(null);
    setBusy('Making your post, story image, album and stamps…');
    try {
      const result = await makeEverything();
      const waiting = [
        result.music && 'The story video needs a song, or "No music".',
        result.page && 'The journal needs a page size and direction.',
        result.kept.length > 0 && keptText(result.kept),
      ].filter(Boolean);
      setNote(
        waiting.length
          ? `The rest is ready. ${waiting.join(' ')} Open ${waiting.length > 1 ? 'those tabs' : 'that tab'} to choose.`
          : 'All six are ready. Open a tab to pick and change, or download everything.',
      );
    } catch (err) {
      console.error('Make all six failed', err);
      setNote(
        'Something went wrong while making them. Open each tab to make it on its own, or try again with fewer photos.',
      );
    } finally {
      setBusy(null);
    }
  };

  const downloadAll = async () => {
    setNote(null);
    setBusy('Preparing…');
    try {
      const r = await downloadEverything(setBusy);
      setNote(
        [
          r.included.length ? 'Downloaded what you made.' : 'Nothing to download yet.',
          r.skipped.includes('story') &&
            'The story video isn\u2019t made yet: open Story and press "Make video" to add it next time.',
          r.kept.length > 0 && keptText(r.kept),
          r.skipped.includes('stamps') &&
            'There are too many 4K stamps for one file: download them from the Stamps tab.',
        ]
          .filter(Boolean)
          .join(' '),
      );
    } catch (err) {
      console.error(err);
      setNote('Something failed while preparing the files. Try downloading from each tab.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="screen create">
      <h1 className="screen-title">Make your stories, post, stamps and books</h1>
      <p className="muted">
        Using {t.photos} photo{t.photos === 1 ? '' : 's'} and {t.videos} video
        {t.videos === 1 ? '' : 's'}. Everything you make here uses the same upload, and nothing is
        lost when you switch between tabs.
        {running && ' Quality checks are still running; results so far will be used.'}
      </p>

      <section className="card create-context">
        <label htmlFor="hub-context">
          <strong>What's this for?</strong>{' '}
          <span className="muted">Optional, used for titles, captions and looks.</span>
        </label>
        <textarea
          id="hub-context"
          className="context-input"
          rows={2}
          maxLength={200}
          placeholder="e.g. Riya's 21st birthday weekend in Goa"
          value={context}
          onChange={(e) => setContext(e.target.value)}
        />
      </section>

      <PeopleSearch />
      <TemplateCard />

      <div className="module-grid">
        {MODULES.map((m) => {
          const status = statuses[m.id];
          return (
            <button
              key={m.id}
              type="button"
              className="card module-card module-choice"
              disabled={t.photos === 0}
              onClick={() => onChoose(m.id)}
            >
              <h2>{m.title}</h2>
              <p>{m.text}</p>
              <span className={`module-status is-${status}`}>{STATUS_LABEL[status]}</span>
            </button>
          );
        })}
      </div>

      <div className="create-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!!busy || t.photos === 0}
          onClick={() => void makeAll()}
        >
          Make all six
        </button>
        <button
          type="button"
          className="btn"
          disabled={!!busy || !anyMade}
          onClick={() => void downloadAll()}
        >
          Download everything
        </button>
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          Back to photos
        </button>
      </div>
      {busy && (
        <p className="download-progress" aria-live="polite">
          {busy}
        </p>
      )}
      {note && (
        <p className="notice" role="status">
          {note}
        </p>
      )}
    </main>
  );
}
