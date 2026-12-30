import { isTouchDevice } from '../../lib/device.ts';
import { useState } from 'react';
import type { Tier } from '../analysis/capability.ts';
import { canShareFiles, downloadBlob, shareFiles, slugify, zipFiles } from '../../lib/download.ts';
import { ensureFonts } from '../../lib/render/fonts.ts';
import { PhotoPicker } from '../media/PhotoPicker.tsx';
import { sortByDate, useMedia } from '../media/store.ts';
import { renderFull, type Variant } from '../output/outputStore.ts';
import { chooseQuality } from '../output/quality.ts';
import { VariantResults } from '../output/VariantResults.tsx';
import { NewPhotos } from '../create/NewPhotos.tsx';
import { useProject } from '../project/store.ts';
import { Wizard } from '../wizard/Wizard.tsx';
import './image.css';
import { MovePanel } from './MovePanel.tsx';
import {
  bestSize,
  IMAGE_QUESTIONS,
  IMAGE_SIZES,
  MAX_IMAGE_PHOTOS,
  type ImageSize,
} from './questions.ts';
import {
  canShuffleImage,
  currentImageAnswers,
  generateImages,
  shuffleImage,
  useImage,
  useImageOutput,
} from './store.ts';
import { STORY_ASPECT } from './templates.ts';

interface ImageScreenProps {
  onBack: () => void;
}

export function ImageScreen({ onBack }: ImageScreenProps) {
  const { phase, picked, setPhase, answer, togglePick, cutoutsOff } = useImage();
  useImage((s) => s.answers);
  const title = useProject((s) => s.hints.title);
  const items = useMedia((s) => s.items);
  const answers = currentImageAnswers();
  const photos = sortByDate(items.filter((i) => i.kind === 'image' && i.status === 'ready'));

  const start = async () => {
    await ensureFonts();
    await generateImages();
  };

  return (
    <main className="screen image">
      <h1 className="screen-title">Story image</h1>

      {phase === 'wizard' && (
        <Wizard
          title="Story image"
          questions={IMAGE_QUESTIONS}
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
            Choose 1 to {MAX_IMAGE_PHOTOS} photos. We suggest layouts that fit how many you pick.{' '}
            <span className="muted">{picked.length} selected.</span>
          </p>
          <PhotoPicker
            items={photos}
            picked={picked}
            onToggle={togglePick}
            max={MAX_IMAGE_PHOTOS}
          />
          <div className="action-bar">
            <button type="button" className="btn btn-ghost" onClick={() => setPhase('wizard')}>
              Back
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={picked.length < 1}
              onClick={() => void start()}
            >
              Show my options
            </button>
          </div>
        </section>
      )}

      {phase === 'results' && (
        <>
          <NewPhotos module="image" onPick={() => setPhase('pick')} />
          <div className="results-head">
            <p className="muted">
              9:16 stories, with text kept clear of Instagram's name bar and reply box. Pick one,
              change anything, then download.
            </p>
            <button type="button" className="btn btn-sm" onClick={() => setPhase('wizard')}>
              Change answers
            </button>
          </div>
          {cutoutsOff && (
            <p className="notice">
              Cut-out stories (you cut out of the photo, text behind you) need the free cut-out
              model. Run <code>npm run setup:models</code> once, then make the options again.
            </p>
          )}
          <VariantResults
            store={useImageOutput}
            unit="page"
            aspect={STORY_ASPECT}
            onShuffle={(id) => void shuffleImage(id)}
            canShuffle={canShuffleImage}
            renderDownload={(v) => (
              <>
                <ImageDownload variant={v} />
                {/* A changed story starts a fresh video. */}
                <MovePanel key={`${v.id}:${JSON.stringify(v.pages)}`} variant={v} title={title} />
              </>
            )}
          />
        </>
      )}
    </main>
  );
}

function ImageDownload({ variant }: { variant: Variant }) {
  const ids = variant.pages.flatMap((p) => p.cells.map((c) => c.itemId));
  const tierSizes: Record<Tier, { width: number; height: number }> = {
    '4k': IMAGE_SIZES['4k'],
    '2k': IMAGE_SIZES['2k'],
    '1080p': IMAGE_SIZES['1080'],
    '720p': IMAGE_SIZES['1080'],
  };
  const quality = chooseQuality(ids, tierSizes);
  const [size, setSize] = useState<ImageSize>(bestSize(quality.tier));
  const [format, setFormat] = useState<'png' | 'jpeg'>('jpeg');
  const [busy, setBusy] = useState<string | null>(null);
  const title = useProject((s) => s.hints.title);

  const render = async (): Promise<File[]> => {
    setBusy('Rendering full size…');
    try {
      await ensureFonts();
      const { width, height } = IMAGE_SIZES[size];
      const type = format === 'png' ? 'image/png' : 'image/jpeg';
      const blobs = await renderFull(variant.pages, width, height, undefined, 0.93, type);
      const base = slugify(`${title || 'momento'}-story`);
      return blobs.map(
        (b, i) =>
          new File(
            [b],
            `${base}${blobs.length > 1 ? `-${i + 1}` : ''}.${format === 'png' ? 'png' : 'jpg'}`,
            {
              type,
            },
          ),
      );
    } finally {
      setBusy(null);
    }
  };

  const multi = variant.pages.length > 1;
  const download = async () => {
    const files = await render();
    if (files.length === 1) downloadBlob(files[0]!, files[0]!.name);
    else
      downloadBlob(
        await zipFiles(files.map((f) => ({ name: f.name, blob: f }))),
        `${slugify(`${title || 'momento'}-${variant.name}`)}.zip`,
      );
    useImageOutput.getState().markSaved();
  };

  // On phones, sharing (to Photos or straight to Instagram) is the main way to save.
  const sharePrimary = isTouchDevice() && typeof navigator.share === 'function';
  const share = async () => {
    const files = await render();
    if (canShareFiles(files) && (await shareFiles(files, title || 'Momento')))
      useImageOutput.getState().markSaved();
  };

  return (
    <section className="download-panel card">
      <h3>Download</h3>
      <div className="image-download-options">
        <label className="edit-field">
          <span>Size</span>
          <select value={size} onChange={(e) => setSize(e.target.value as ImageSize)}>
            {(Object.keys(IMAGE_SIZES) as ImageSize[]).map((k) => (
              <option key={k} value={k}>
                {IMAGE_SIZES[k].label}
              </option>
            ))}
          </select>
        </label>
        <label className="edit-field">
          <span>Format</span>
          <select value={format} onChange={(e) => setFormat(e.target.value as 'png' | 'jpeg')}>
            <option value="jpeg">JPEG (smaller)</option>
            <option value="png">PNG (sharpest)</option>
          </select>
        </label>
      </div>
      {quality.notice && size !== '1080' && (
        <p className="quality-notice">
          Your photos are fairly small: {IMAGE_SIZES[bestSize(quality.tier)].label} will look
          sharpest.
        </p>
      )}
      <div className="download-actions">
        {sharePrimary && (
          <button
            type="button"
            className="btn btn-primary"
            disabled={!!busy}
            onClick={() => void share()}
          >
            Share or save to photos
          </button>
        )}
        <button
          type="button"
          className={sharePrimary ? 'btn' : 'btn btn-primary'}
          disabled={!!busy}
          onClick={() => void download()}
        >
          {multi ? `Download ${variant.pages.length} frames (ZIP)` : 'Download'}
        </button>
        {!sharePrimary && typeof navigator.share === 'function' && (
          <button type="button" className="btn" disabled={!!busy} onClick={() => void share()}>
            Share or save to photos
          </button>
        )}
      </div>
      {busy && (
        <p className="download-progress" aria-live="polite">
          {busy}
        </p>
      )}
      <SafeZonePreview variant={variant} />
      <p className="muted image-tip">
        {variant.id.includes('covers')
          ? 'In Instagram, add each one as a story, then choose it as a highlight cover: the middle circle is what shows.'
          : multi
            ? 'Post the frames as stories one after another, in order, so they run on as people tap.'
            : 'In Instagram, add it as a story from your gallery.'}
      </p>
    </section>
  );
}

/** The story as it will look in Instagram: name bar, reply box and room for stickers marked. */
function SafeZonePreview({ variant }: { variant: Variant }) {
  const urls = useImageOutput((s) => s.previews[variant.id]) ?? [];
  const [show, setShow] = useState(true);
  const [frame, setFrame] = useState(0);
  const src = urls[Math.min(frame, urls.length - 1)];
  if (!src) return null;
  return (
    <div className="safe-preview">
      <label className="pe-check">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
        Show Instagram's buttons and sticker space
      </label>
      <div className="safe-phone">
        <img src={src} alt={`${variant.name}, frame ${frame + 1}`} />
        {show && (
          <div className="safe-overlay" aria-hidden="true">
            <div className="safe-top">
              <span className="safe-bars">
                {urls.map((u, i) => (
                  <i key={u} className={i <= frame ? 'is-on' : ''} />
                ))}
              </span>
              <span className="safe-user">
                <b /> your name · 1m
              </span>
            </div>
            <div className="safe-stickers">Room for a poll, link or music sticker</div>
            <div className="safe-bottom">
              <span>Send message</span>
              <span>♡ ➤</span>
            </div>
          </div>
        )}
      </div>
      {urls.length > 1 && (
        <div className="segmented safe-frames" role="group" aria-label="Frame">
          {urls.map((u, i) => (
            <button
              key={u}
              type="button"
              className={i === frame ? 'is-on' : ''}
              onClick={() => setFrame(i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
