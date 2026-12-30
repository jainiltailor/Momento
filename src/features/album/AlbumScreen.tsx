import { eAlbumHtml } from './ealbum.ts';
import { useMusic } from '../music/store.ts';
import { useState } from 'react';
import { downloadBlob, slugify, zipFiles } from '../../lib/download.ts';
import { ensureFonts } from '../../lib/render/fonts.ts';
import { keepAwake } from '../../lib/wakeLock.ts';
import { PhotoPicker } from '../media/PhotoPicker.tsx';
import { sortByDate, useMedia } from '../media/store.ts';
import { renderFull, type Variant } from '../output/outputStore.ts';
import { VariantResults } from '../output/VariantResults.tsx';
import { NewPhotos } from '../create/NewPhotos.tsx';
import { useProject } from '../project/store.ts';
import { Wizard } from '../wizard/Wizard.tsx';
import { pageMm, type PageOrientation, type PageSize, type Trim } from './layouts.ts';
import './album.css';
import { FlipbookPanel } from './FlipbookPanel.tsx';
import { buildAlbumPdf, pagePixels, softPhotos, type PdfMode } from './pdf.ts';
import { ALBUM_QUESTIONS } from './questions.ts';
import {
  currentAlbumAnswers,
  generateAlbums,
  MAX_ALBUM_PHOTOS,
  useAlbum,
  useAlbumOutput,
  canShuffleAlbum,
  shuffleAlbum,
} from './store.ts';

const MIN_PHOTOS = 2;

export function AlbumScreen({ onBack }: { onBack: () => void }) {
  const { phase, picked, setPhase, answer, togglePick } = useAlbum();
  useAlbum((s) => s.answers);
  useProject((s) => s.hints);
  const items = useMedia((s) => s.items);
  const answers = currentAlbumAnswers();
  const trim = pageMm(answers.size as PageSize, answers.orientation as PageOrientation);
  const { w, h } = trim;
  const photos = sortByDate(items.filter((i) => i.kind === 'image' && i.status === 'ready'));

  const start = async () => {
    await ensureFonts();
    await generateAlbums();
  };

  return (
    <main className="screen album">
      <h1 className="screen-title">E-album</h1>

      {phase === 'wizard' && (
        <Wizard
          title="E-album"
          questions={ALBUM_QUESTIONS}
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
            Choose the photos for your album, in any order; pages follow the date they were taken.{' '}
            <span className="muted">{picked.length} selected.</span>
          </p>
          <PhotoPicker
            items={photos}
            picked={picked}
            onToggle={togglePick}
            max={MAX_ALBUM_PHOTOS}
          />
          <div className="action-bar">
            <button type="button" className="btn btn-ghost" onClick={() => setPhase('wizard')}>
              Back
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={picked.length < MIN_PHOTOS}
              onClick={() => void start()}
            >
              Show my options
            </button>
          </div>
        </section>
      )}

      {phase === 'results' && (
        <>
          <NewPhotos module="album" onPick={() => setPhase('pick')} />
          <div className="results-head">
            <p className="muted">Pick one, change any page, then download a print-ready PDF.</p>
            <button type="button" className="btn btn-sm" onClick={() => setPhase('wizard')}>
              Change answers
            </button>
          </div>
          <VariantResults
            store={useAlbumOutput}
            unit="page"
            mode="book"
            aspect={w / h}
            renderDownload={(v) => <AlbumDownload variant={v} trim={trim} />}
            onShuffle={(id) => void shuffleAlbum(id)}
            canShuffle={canShuffleAlbum}
          />
        </>
      )}
    </main>
  );
}

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function AlbumDownload({ variant, trim }: { variant: Variant; trim: Trim }) {
  const [progress, setProgress] = useState<string | null>(null);
  const [withSong, setWithSong] = useState(true);
  const title = useProject((s) => s.hints.title);
  const base = slugify(title || 'momento-album');
  const soft = softPhotos(variant.pages, trim);
  const softPages = [...new Set(soft.map((s) => s.page))];
  const { w, h } = trim;
  const printDpi = pagePixels(trim, 'print').dpi;

  const pdf = async (mode: PdfMode) => {
    setProgress('Preparing…');
    const release = await keepAwake();
    try {
      await ensureFonts();
      const blob = await buildAlbumPdf(variant.pages, trim, mode, title, (d, t) =>
        setProgress(`Rendering page ${d} of ${t}…`),
      );
      downloadBlob(blob, `${base}-${mode}.pdf`);
      useAlbumOutput.getState().markSaved();
    } catch (err) {
      console.error(err);
      setProgress(null);
      window.alert(
        'Making the PDF failed, most likely for lack of memory. Try a smaller page size or fewer pages.',
      );
    } finally {
      release();
      setProgress(null);
    }
  };

  const images = async () => {
    setProgress('Preparing…');
    try {
      await ensureFonts();
      const px = pagePixels(trim, 'digital');
      const blobs = await renderFull(
        variant.pages,
        px.width,
        px.height,
        (d, t) => setProgress(`Rendering page ${d} of ${t}…`),
        0.88,
      );
      const zip = await zipFiles(
        blobs.map((blob, i) => ({
          name: `${base}-page-${String(i + 1).padStart(2, '0')}.jpg`,
          blob,
        })),
      );
      downloadBlob(zip, `${base}-pages.zip`);
      useAlbumOutput.getState().markSaved();
    } finally {
      setProgress(null);
    }
  };

  const ealbum = async () => {
    setProgress('Preparing…');
    const release = await keepAwake();
    try {
      await ensureFonts();
      // Screen size: about 1400 px on the long side keeps the file small and sharp.
      const k = 1400 / Math.max(w, h);
      const blobs = await renderFull(
        variant.pages,
        Math.round(w * k),
        Math.round(h * k),
        (d, t) => setProgress(`Rendering page ${d} of ${t}…`),
        0.82,
      );
      const pages = await Promise.all(blobs.map(dataUrl));
      const m = useMusic.getState();
      const music = withSong && m.file ? { url: await dataUrl(m.file), start: m.start } : undefined;
      const html = eAlbumHtml({ title: title || 'Our album', pages, aspect: w / h, music });
      downloadBlob(new Blob([html], { type: 'text/html' }), `${base}-e-album.html`);
      useAlbumOutput.getState().markSaved();
    } finally {
      release();
      setProgress(null);
    }
  };
  const songReady = useMusic((s) => s.status === 'ready' && !!s.file);

  return (
    <section className="download-panel card">
      <h3>Download</h3>
      <p className="muted" style={{ margin: 0 }}>
        {variant.pages.length} pages, {w / 10} × {h / 10} cm.
      </p>
      {softPages.length > 0 && (
        <p className="quality-notice">
          Some photos are small for print and may look soft on page{softPages.length > 1 ? 's' : ''}{' '}
          {softPages.join(', ')}. Try “replace photo” or a layout with smaller photos there.
        </p>
      )}
      <div className="download-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!!progress}
          onClick={() => void pdf('print')}
        >
          Print PDF
        </button>
        <button
          type="button"
          className="btn"
          disabled={!!progress}
          onClick={() => void pdf('digital')}
        >
          Digital PDF
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={!!progress}
          onClick={() => void images()}
        >
          Page images (ZIP)
        </button>
      </div>
      <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>
        Print PDF: {printDpi} DPI with 3 mm bleed, for a print shop. Digital PDF: lighter, for
        screens and sharing.
      </p>
      {progress && (
        <p className="download-progress" aria-live="polite">
          {progress}
        </p>
      )}
      <div className="ealbum-box">
        <h4>E-album</h4>
        <p className="muted" style={{ margin: 0 }}>
          One file that opens in any browser and turns its pages like a book: click, swipe or use
          the arrow keys. It works offline, so you can send it on WhatsApp or by email.
        </p>
        {songReady && (
          <label className="check">
            <input
              type="checkbox"
              checked={withSong}
              onChange={(e) => setWithSong(e.target.checked)}
            />{' '}
            Play the song from the Story tab
          </label>
        )}
        <button type="button" className="btn" disabled={!!progress} onClick={() => void ealbum()}>
          Download e-album (HTML)
        </button>
      </div>
      <FlipbookPanel pages={variant.pages} aspect={w / h} title={title || 'Momento'} />
    </section>
  );
}
