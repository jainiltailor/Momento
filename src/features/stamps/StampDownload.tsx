import { useRef, useState } from 'react';
import { downloadBlob, slugify } from '../../lib/download.ts';
import { lowMemoryDevice } from '../../lib/device.ts';
import { formatBytes, plural } from '../../lib/format.ts';
import { runHeavy } from '../../lib/heavy.ts';
import { keepAwake } from '../../lib/wakeLock.ts';
import type { MediaItem } from '../media/types.ts';
import { labelsFor } from '../notes/useLabels.ts';
import { useUnsaved } from '../output/unsaved.ts';
import { useProject } from '../project/store.ts';
import {
  PART_BYTES,
  TYPICAL_BYTES,
  zipStamps,
  type StampFormat,
  type ZipPart,
} from './download.ts';
import { stampSharpness } from './engine.ts';
import { styleOf, useStamps } from './store.ts';

/** A finished ZIP waiting for a tap, because phones block downloads nobody asked for. */
interface Waiting {
  part: ZipPart;
  name: string;
  next: (go: boolean) => void;
}

export function StampDownload({ items }: { items: MediaItem[] }) {
  const title = useProject((s) => s.hints.title);
  const [format, setFormat] = useState<StampFormat>('jpg');
  const [progress, setProgress] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const abort = useRef<AbortController | null>(null);

  const guess = items.length * TYPICAL_BYTES[format];
  const parts = Math.max(1, Math.ceil(guess / PART_BYTES()));

  const start = async () => {
    const ctl = new AbortController();
    abort.current = ctl;
    setNote(null);
    setProgress('Getting ready…');
    const release = await keepAwake();
    const base = slugify(`${title || 'momento'}-stamps`);
    const state = useStamps.getState();
    try {
      const labels = await labelsFor(items);
      const small = items.filter(
        (i) => stampSharpness(i, styleOf(state, i.id), labels.get(i.id)!) !== '4k',
      ).length;
      const failed = await runHeavy(
        () =>
          zipStamps({
            items,
            format,
            signal: ctl.signal,
            styleFor: (id) => styleOf(state, id),
            labelFor: (i) => labels.get(i.id)!,
            onProgress: (d, t) => setProgress(`Drawing stamp ${d} of ${t} in 4K…`),
            onPart: (part) => {
              const many = part.part > 1 || !part.last;
              const name = `${base}${many ? `-part-${part.part}` : ''}.zip`;
              // One ZIP, or a computer: save it straight away. Phones ask for a tap for each.
              if (part.last && part.part === 1) downloadBlob(part.blob, name);
              else if (!lowMemoryDevice()) downloadBlob(part.blob, name);
              else
                return new Promise<boolean>((next) => setWaiting({ part, name, next })).finally(
                  () => setWaiting(null),
                );
              return Promise.resolve(true);
            },
          }),
        () => setProgress('Waiting for another job to finish…'),
      );
      if (ctl.signal.aborted) {
        setNote('Stopped.');
        return;
      }
      useUnsaved.getState().mark('stamps', false);
      useUnsaved.getState().mark('notes', false);
      setNote(
        [
          failed
            ? `Saved, but ${plural(failed, 'stamp')} could not be drawn. Try again with fewer photos.`
            : `${plural(items.length, 'stamp')} saved in 4K.`,
          small
            ? `${plural(small, 'photo')} had fewer pixels than 4K, so ${small === 1 ? 'it was' : 'they were'} enlarged.`
            : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
    } catch (err) {
      console.error(err);
      setNote('Making the ZIP failed, most likely for lack of memory. Try fewer photos, or JPG.');
    } finally {
      release();
      setProgress(null);
      abort.current = null;
    }
  };

  return (
    <section className="card stamp-download" aria-label="Download all stamps">
      <div>
        <h2>Download all stamps</h2>
        <p className="muted">
          {plural(items.length, 'stamp')} in 4K as a ZIP, about {formatBytes(guess)}
          {parts > 1 && `, in about ${parts} parts`}.
        </p>
      </div>
      <label className="edit-field">
        <span>File type</span>
        <select
          value={format}
          disabled={!!progress}
          onChange={(e) => setFormat(e.target.value as StampFormat)}
        >
          <option value="jpg">JPG (smaller)</option>
          <option value="png">PNG (cut-out edges, much larger)</option>
        </select>
      </label>
      {progress ? (
        <button
          type="button"
          className="btn"
          onClick={() => {
            abort.current?.abort();
            waiting?.next(false);
          }}
        >
          Stop
        </button>
      ) : (
        <button type="button" className="btn btn-primary" onClick={() => void start()}>
          Download all stamps
        </button>
      )}
      {waiting ? (
        <p className="sd-line" role="status">
          Part {waiting.part.part} is ready ({plural(waiting.part.stamps, 'stamp')}).{' '}
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => {
              downloadBlob(waiting.part.blob, waiting.name);
              waiting.next(true);
            }}
          >
            {waiting.part.last ? 'Save it' : 'Save it and carry on'}
          </button>
        </p>
      ) : (
        (progress || note) && (
          <p className="sd-line" role="status">
            {progress ?? note}
          </p>
        )
      )}
    </section>
  );
}
