import { useState } from 'react';
import { useAnalysis } from '../analysis/store.ts';
import { totals, useMedia } from '../media/store.ts';
import { useUnsaved } from '../output/unsaved.ts';
import { useProject } from '../project/store.ts';
import {
  downloadEverything,
  makeAll as makeEverything,
  MODULES,
  STATUS_LABEL,
  statusOf,
  type ModuleId,
} from './everything.ts';
import { PeopleSearch } from '../people/PeopleSearch.tsx';
import { TemplateCard } from '../templates/TemplateCard.tsx';
import './create.css';

export type { ModuleId };

interface ChooseScreenProps {
  onChoose: (id: ModuleId) => void;
  onBack: () => void;
}

/**
 * The overview after the upload: one shared "What's this for?", the four
 * outputs with their status, "Make all four" and "Download everything".
 */
export function ChooseScreen({ onChoose, onBack }: ChooseScreenProps) {
  const t = totals(useMedia((s) => s.items));
  const running = useAnalysis((s) => s.running);
  const pending = useUnsaved((s) => s.pending);
  const context = useProject((s) => s.context);
  const setContext = useProject((s) => s.setContext);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const anyMade = MODULES.some((m) => statusOf(pending, m.id) !== 'new');

  const makeAll = async () => {
    setNote(null);
    setBusy('Making your post, story image and album options…');
    try {
      const result = await makeEverything();
      if (result === 'needs-music') {
        setNote(
          'Your post, story image and album are ready. The story video needs a song (or "No music") first.',
        );
        onChoose('story');
      } else {
        setNote('All four are ready. Open a tab to pick and change, or download everything.');
      }
    } catch (err) {
      console.error('Make all four failed', err);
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
        r.skipped.includes('story')
          ? 'Downloaded. The story video isn\u2019t made yet: open Story and press "Make video" to add it next time.'
          : 'Downloaded everything you made.',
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
      <h1 className="screen-title">Make your stories, post and album</h1>
      <p className="muted">
        Using {t.photos} photo{t.photos === 1 ? '' : 's'} and {t.videos} video
        {t.videos === 1 ? '' : 's'}. Everything you make here uses the same upload, and nothing is
        lost when you switch between tabs.
        {running && ' Quality checks are still running; results so far will be used.'}
      </p>

      <section className="card create-context">
        <label htmlFor="hub-context">
          <strong>What's this for?</strong>{' '}
          <span className="muted">Optional, used by all four.</span>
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
          const status = statusOf(pending, m.id);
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
              {/* Stamps are always ready: they need no making. */}
              {m.id !== 'stamps' && (
                <span className={`module-status is-${status}`}>{STATUS_LABEL[status]}</span>
              )}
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
          Make all four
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
