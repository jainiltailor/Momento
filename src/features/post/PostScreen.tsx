import { useState } from 'react';
import { canShareFiles, downloadBlob, shareFiles, slugify, zipFiles } from '../../lib/download.ts';
import { isTouchDevice } from '../../lib/device.ts';
import { ensureFonts } from '../../lib/render/fonts.ts';
import { PhotoPicker } from '../media/PhotoPicker.tsx';
import { sortByDate, useMedia } from '../media/store.ts';
import { type Variant } from '../output/outputStore.ts';
import { chooseQuality } from '../output/quality.ts';
import { GridPlanner } from '../output/GridPlanner.tsx';
import { captionFile, postCaption, slideCaptions, themesFor } from './caption.ts';
import './post.css';
import { ReelPanel } from './ReelPanel.tsx';
import { videoOf } from './videoSlide.ts';
import { postFiles, postFilesAllShapes } from './download.ts';
import { VariantResults } from '../output/VariantResults.tsx';
import { NewPhotos } from '../create/NewPhotos.tsx';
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
          <NewPhotos module="post" onPick={() => setPhase('pick')} />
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
  const variants = usePostOutput((s) => s.variants);
  const previews = usePostOutput((s) => s.previews);
  const allFirst = variants.map((v) => ({
    id: v.id,
    name: v.name,
    src: previews[v.id]?.[0] ?? null,
  }));

  const render = async () => {
    setProgress('Preparing full quality…');
    try {
      return await postFiles(variant, setProgress);
    } finally {
      setProgress(null);
    }
  };

  const download = async () => {
    const files = await render();
    if (files.length === 1) downloadBlob(files[0]!, files[0]!.name);
    else {
      // The caption, hashtags and a line for each slide, ready to paste.
      const idea = postCaption(
        themesFor([...new Set(ids)]),
        useProject.getState().hints,
        ids.length,
      );
      const slides = slideCaptions(
        variant.pages.map((p) => themesFor(p.cells.map((c) => c.itemId))),
        useProject.getState().hints,
      );
      const text = captionFile(idea.options[0] ?? '', idea.hashtags, slides);
      const entries = files.map((f) => ({ name: f.name, blob: f as Blob }));
      entries.push({ name: 'captions.txt', blob: new Blob([text], { type: 'text/plain' }) });
      downloadBlob(await zipFiles(entries), `${base}.zip`);
    }
    usePostOutput.getState().markSaved();
  };

  const downloadAll = async () => {
    setProgress('Preparing every shape…');
    try {
      const files = await postFilesAllShapes(variant, setProgress);
      downloadBlob(
        await zipFiles(files.map((f) => ({ name: f.name, blob: f }))),
        `${base}-all-shapes.zip`,
      );
      usePostOutput.getState().markSaved();
    } finally {
      setProgress(null);
    }
  };

  // On phones, sharing (to Photos or straight to Instagram) is the main way to save.
  const sharePrimary = isTouchDevice() && typeof navigator.share === 'function';
  const share = async () => {
    const files = await render();
    if (canShareFiles(files) && (await shareFiles(files, title || 'Momento')))
      usePostOutput.getState().markSaved();
  };

  return (
    <section className="download-panel card">
      <h3>Download</h3>
      <p className="muted" style={{ margin: 0 }}>
        {multi ? `${variant.pages.length} slides` : '1 image'}, {width}×{height}{' '}
        {variant.pages.some((p) => videoOf(p)) ? 'JPEG and MP4' : 'JPEG'}
        {multi ? ' (ZIP)' : ''}.
      </p>
      {quality.notice && <p className="quality-notice">{quality.notice}</p>}
      <div className="download-actions">
        {sharePrimary && (
          <button
            type="button"
            className="btn btn-primary"
            disabled={!!progress}
            onClick={() => void share()}
          >
            Save to gallery
          </button>
        )}
        <button
          type="button"
          className={sharePrimary ? 'btn' : 'btn btn-primary'}
          disabled={!!progress}
          onClick={() => void download()}
        >
          {multi ? 'Download ZIP' : 'Download'}
        </button>
        <button
          type="button"
          className="btn"
          disabled={!!progress}
          onClick={() => void downloadAll()}
          title="3:4, 4:5, square and landscape, in one ZIP"
        >
          Every shape (ZIP)
        </button>
      </div>
      {progress && (
        <p className="download-progress" aria-live="polite">
          {progress}
        </p>
      )}
      <GridPlanner options={allFirst} selected={variant.id} aspect={width / height} />
      <CaptionIdeas ids={[...new Set(ids)]} pages={variant.pages} />
      {multi && (
        <ReelPanel
          pages={variant.pages}
          slideWidth={width}
          slideHeight={height}
          title={title || 'Momento'}
        />
      )}
    </section>
  );
}

/** Caption and hashtags to copy, written from what the photos show. */
function CaptionIdeas({ ids, pages }: { ids: string[]; pages: Variant['pages'] }) {
  const hints = useProject((s) => s.hints);
  const [copied, setCopied] = useState<number | null>(null);
  const idea = postCaption(themesFor(ids), hints, ids.length);
  const slides =
    pages.length > 1
      ? slideCaptions(
          pages.map((p) => themesFor(p.cells.map((c) => c.itemId))),
          hints,
        )
      : [];
  const tags = idea.hashtags.join(' ');
  const copy = async (i: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(i);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      setCopied(null);
    }
  };
  return (
    <div className="caption-ideas">
      <h4>Caption ideas</h4>
      <ul>
        {idea.options.map((c, i) => (
          <li key={c}>
            <p>
              {c}
              {tags && <span className="caption-tags"> {tags}</span>}
            </p>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void copy(i, tags ? `${c}\n\n${tags}` : c)}
            >
              {copied === i ? 'Copied' : 'Copy'}
            </button>
          </li>
        ))}
      </ul>
      {slides.length > 0 && (
        <>
          <h4>Captions for each slide</h4>
          <p className="muted caption-hint">
            Instagram lets you add a line under each slide. These are in the ZIP too.
          </p>
          <ol className="slide-captions">
            {slides.map((c, i) => (
              <li key={i}>
                <p>{c}</p>
                <button type="button" className="btn btn-sm" onClick={() => void copy(100 + i, c)}>
                  {copied === 100 + i ? 'Copied' : 'Copy'}
                </button>
              </li>
            ))}
          </ol>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => void copy(99, slides.map((c, i) => `${i + 1}. ${c}`).join('\n'))}
          >
            {copied === 99 ? 'Copied' : 'Copy all slide captions'}
          </button>
        </>
      )}
    </div>
  );
}
