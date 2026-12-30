import { useRef, useState } from 'react';
import { downloadBlob, slugify } from '../../lib/download.ts';
import { runHeavy } from '../../lib/heavy.ts';
import { keepAwake } from '../../lib/wakeLock.ts';
import type { Trim } from '../album/layouts.ts';
import { buildBook, pageScale, Stopped, type BookFormat, type DrawPage } from './export.ts';
import { sizeLabel } from './size.ts';

interface BookDownloadProps {
  heading: string;
  trim: Trim;
  pages: number;
  draw: DrawPage;
  title: string;
  fileName: string;
  backdrop?: string;
  onSaved: () => void;
  /** Said above the buttons, e.g. photos too small for print. */
  warning?: string | null;
}

const FILES: Record<BookFormat, { label: string; hint: string; suffix: string }> = {
  print: {
    label: 'Print PDF',
    hint: 'For a print shop: full quality, with a 3 mm margin to trim',
    suffix: 'print.pdf',
  },
  digital: {
    label: 'Digital PDF',
    hint: 'Lighter, for reading and sharing',
    suffix: 'digital.pdf',
  },
  file: {
    label: 'Page-turning file',
    hint: 'Opens in any browser, works offline',
    suffix: 'book.html',
  },
};

export function BookDownload(props: BookDownloadProps) {
  const { heading, trim, pages, draw, title, fileName, backdrop, onSaved, warning } = props;
  const [progress, setProgress] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const make = async (format: BookFormat) => {
    const ctl = new AbortController();
    abort.current = ctl;
    setNote(null);
    setProgress('Getting ready…');
    const release = await keepAwake();
    try {
      const blob = await runHeavy(
        () =>
          buildBook(
            {
              trim,
              pages,
              draw,
              title,
              backdrop,
              signal: ctl.signal,
              onProgress: (d, t) => setProgress(`Drawing page ${d} of ${t}…`),
            },
            format,
          ),
        () => setProgress('Waiting for another job to finish…'),
      );
      downloadBlob(blob, `${slugify(fileName)}-${FILES[format].suffix}`);
      onSaved();
    } catch (err) {
      if (err instanceof Stopped) setNote('Stopped.');
      else {
        console.error(err);
        setNote(
          'Making the file failed, most likely for lack of memory. Try a smaller page size or fewer photos.',
        );
      }
    } finally {
      release();
      setProgress(null);
      abort.current = null;
    }
  };

  const dpi = Math.round(pageScale(trim, 'print') * 25.4);
  return (
    <section className="card book-download" aria-label={heading}>
      <h2>{heading}</h2>
      <p className="muted">
        {pages} pages, {sizeLabel(trim)}. Print PDF at {dpi} DPI.
      </p>
      {warning && <p className="quality-notice">{warning}</p>}
      <div className="bd-files">
        {(Object.keys(FILES) as BookFormat[]).map((f) => (
          <button
            key={f}
            type="button"
            className={`btn${f === 'print' ? ' btn-primary' : ''}`}
            disabled={!!progress}
            onClick={() => void make(f)}
          >
            <span>
              {FILES[f].label}
              <small>{FILES[f].hint}</small>
            </span>
          </button>
        ))}
      </div>
      {(progress || note) && (
        <p className="bd-line" role="status">
          {progress ?? note}
          {progress && (
            <button type="button" className="btn btn-sm" onClick={() => abort.current?.abort()}>
              Stop
            </button>
          )}
        </p>
      )}
    </section>
  );
}
