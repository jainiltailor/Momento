import { useState } from 'react';
import { canShareFiles, downloadBlob, shareFiles, slugify, zipFiles } from '../../lib/download.ts';
import { isTouchDevice } from '../../lib/device.ts';
import { ensureFonts } from '../../lib/render/fonts.ts';
import { PhotoPicker } from '../media/PhotoPicker.tsx';
import { sortByDate, useMedia } from '../media/store.ts';
import { renderFull, type Variant } from '../output/outputStore.ts';
import { chooseQuality } from '../output/quality.ts';
import { GridPreview } from '../output/GridPreview.tsx';
import { VariantResults } from '../output/VariantResults.tsx';
import { useProject } from '../project/store.ts';
import { Wizard } from '../wizard/Wizard.tsx';
import {
  currentAnswers,
  currentRatio,
  generatePosts,
  postSizes,
  usePost,
  usePostOutput,
} from './store.ts';
import { FORMAT_LIMITS, POST_QUESTIONS, RATIO_ASPECT, type PostFormat } from './questions.ts';

interface PostScreenProps {
  onBack: () => void;
}

export function PostScreen({ onBack }: PostScreenProps) {
  const { phase, picked, setPhase, answer, togglePick } = usePost();
  usePost((s) => s.answers); // re-render on answers
  useProject((s) => s.hints); // defaults follow the context
  const items = useMedia((s) => s.items);
  const answers = currentAnswers();
  const format = answers.format as PostFormat;
  const limits = FORMAT_LIMITS[format];
  const photos = sortByDate(items.filter((i) => i.kind === 'image' && i.status === 'ready'));

  const start = async () => {
    await ensureFonts();
    await generatePosts();
  };

  return (
    <main className="screen post">
      <h1 className="screen-title">Insta post</h1>

      {phase === 'wizard' && (
        <Wizard
          title="Insta post"
          questions={POST_QUESTIONS}
          answers={answers}
          onAnswer={answer}
          onBack={onBack}
          onDone={() => (answers.photos === 'manual' ? setPhase('pick') : void start())}
          doneLabel={answers.photos === 'manual' ? 'Choose photos' : 'Show my options'}
        />
      )}

      {phase === 'pick' && (
        <section>
          <p>
            Choose {limits.min === limits.max ? limits.min : `${limits.min} to ${limits.max}`}{' '}
            photos. <span className="muted">{picked.length} selected.</span>
          </p>
          <PhotoPicker items={photos} picked={picked} onToggle={togglePick} max={limits.max} />
          <div className="action-bar">
            <button type="button" className="btn btn-ghost" onClick={() => setPhase('wizard')}>
              Back
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={picked.length < limits.min}
              onClick={() => void start()}
            >
              Show my options
            </button>
          </div>
        </section>
      )}

      {phase === 'results' && (
        <>
          <div className="results-head">
            <p className="muted">Pick one, change anything you like, then download.</p>
            <button type="button" className="btn btn-sm" onClick={() => setPhase('wizard')}>
              Change answers
            </button>
          </div>
          <VariantResults
            store={usePostOutput}
            unit="slide"
            aspect={RATIO_ASPECT[currentRatio()]}
            renderDownload={(v) => <PostDownload variant={v} />}
          />
        </>
      )}
    </main>
  );
}

function PostDownload({ variant }: { variant: Variant }) {
  const [progress, setProgress] = useState<string | null>(null);
  const ids = variant.pages.flatMap((p) => p.cells.map((c) => c.itemId));
  const quality = chooseQuality(ids, postSizes(currentRatio()));
  const { width, height } = quality.size;
  const title = useProject((s) => s.hints.title);
  const base = slugify(title || 'momento-post');
  const multi = variant.pages.length > 1;
  const firstSlide = usePostOutput((s) => s.previews[variant.id]?.[0] ?? null);

  const render = async () => {
    setProgress('Preparing full quality…');
    try {
      await ensureFonts();
      const blobs = await renderFull(variant.pages, width, height, (d, t) =>
        setProgress(`Rendering ${d} of ${t}…`),
      );
      return blobs.map(
        (blob, i) =>
          new File(
            [blob],
            multi ? `${base}-${String(i + 1).padStart(2, '0')}.jpg` : `${base}.jpg`,
            { type: 'image/jpeg' },
          ),
      );
    } finally {
      setProgress(null);
    }
  };

  const download = async () => {
    const files = await render();
    if (files.length === 1) downloadBlob(files[0]!, files[0]!.name);
    else downloadBlob(await zipFiles(files.map((f) => ({ name: f.name, blob: f }))), `${base}.zip`);
    usePostOutput.getState().markSaved();
  };

  const share = async () => {
    const files = await render();
    if (canShareFiles(files) && (await shareFiles(files, title || 'Momento')))
      usePostOutput.getState().markSaved();
  };

  return (
    <section className="download-panel card">
      <h3>Download</h3>
      <p className="muted" style={{ margin: 0 }}>
        {multi ? `${variant.pages.length} slides` : '1 image'}, {width}×{height} JPEG
        {multi ? ' (ZIP)' : ''}.
      </p>
      {quality.notice && <p className="quality-notice">{quality.notice}</p>}
      <div className="download-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!!progress}
          onClick={() => void download()}
        >
          {multi ? 'Download ZIP' : 'Download'}
        </button>
        {isTouchDevice() && typeof navigator.share === 'function' && (
          <button type="button" className="btn" disabled={!!progress} onClick={() => void share()}>
            Save to gallery
          </button>
        )}
      </div>
      {progress && (
        <p className="download-progress" aria-live="polite">
          {progress}
        </p>
      )}
      <GridPreview src={firstSlide} aspect={width / height} />
    </section>
  );
}
