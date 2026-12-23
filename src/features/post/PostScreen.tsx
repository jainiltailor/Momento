import { useState } from 'react';
import { canShareFiles, downloadBlob, shareFiles, slugify, zipFiles } from '../../lib/download.ts';
import { isTouchDevice } from '../../lib/device.ts';
import { ensureFonts } from '../../lib/render/fonts.ts';
import { PhotoPicker } from '../media/PhotoPicker.tsx';
import { sortByDate, useMedia } from '../media/store.ts';
import { renderFull, type Variant } from '../output/outputStore.ts';
import { chooseQuality } from '../output/quality.ts';
import { GridPreview } from '../output/GridPreview.tsx';
import { postCaption, themesFor } from './caption.ts';
import './post.css';
import { ReelPanel } from './ReelPanel.tsx';
import { renderVideoSlide, videoOf } from './videoSlide.ts';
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
      // Photo slides become JPEGs; video slides become short MP4s at the same size.
      const isVideo = variant.pages.map((p) => videoOf(p));
      const stills = variant.pages.filter((_, i) => !isVideo[i]);
      const blobs = await renderFull(stills, width, height, (d, t) =>
        setProgress(`Rendering ${d} of ${t}…`),
      );
      const files: File[] = [];
      let k = 0;
      for (const [i, vid] of isVideo.entries()) {
        const num = multi ? `-${String(i + 1).padStart(2, '0')}` : '';
        if (vid) {
          setProgress(`Making video slide ${i + 1}…`);
          const blob = await renderVideoSlide(vid, width, height);
          files.push(new File([blob], `${base}${num}.mp4`, { type: 'video/mp4' }));
        } else {
          files.push(new File([blobs[k]!], `${base}${num}.jpg`, { type: 'image/jpeg' }));
          k += 1;
        }
      }
      return files;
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
        {multi ? `${variant.pages.length} slides` : '1 image'}, {width}×{height}{' '}
        {variant.pages.some((p) => videoOf(p)) ? 'JPEG and MP4' : 'JPEG'}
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
      <CaptionIdeas ids={[...new Set(ids)]} />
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
function CaptionIdeas({ ids }: { ids: string[] }) {
  const hints = useProject((s) => s.hints);
  const [copied, setCopied] = useState<number | null>(null);
  const idea = postCaption(themesFor(ids), hints, ids.length);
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
    </div>
  );
}
