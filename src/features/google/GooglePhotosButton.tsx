import { useEffect, useRef, useState } from 'react';
import type { PickedFile } from '../media/collect.ts';
import { MAX_ITEMS, TOTAL_LIMIT_LABEL } from '../media/limits.ts';
import { totals, useMedia } from '../media/store.ts';
import { getStatus, GoogleError, type GoogleStatus } from './client.ts';
import { pickFromGooglePhotos, roomLeft, type FlowStep } from './flow.ts';

interface Props {
  onPick: (files: PickedFile[]) => void;
}

/** "Choose from Google Photos". Shown only when the local server is running and set up. */
export function GooglePhotosButton({ onPick }: Props) {
  const [status, setStatus] = useState<GoogleStatus | null>(null);
  const [step, setStep] = useState<FlowStep | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    let alive = true;
    void getStatus().then((s) => alive && setStatus(s));
    return () => {
      alive = false;
      abort.current?.abort();
    };
  }, []);

  if (!status?.configured) return null;

  const busy = step !== null && step.step !== 'done';

  const start = async () => {
    setError(null);
    abort.current = new AbortController();
    const t = totals(useMedia.getState().items);
    try {
      const files = await pickFromGooglePhotos({
        room: roomLeft(t.count, t.bytes),
        onStep: setStep,
        signal: abort.current.signal,
      });
      if (files.length) onPick(files.map((file) => ({ file, folder: 'Google Photos' })));
    } catch (err) {
      if ((err as DOMException).name !== 'AbortError') {
        setError(
          err instanceof GoogleError ? err.message : 'Google Photos did not respond. Try again.',
        );
      }
      setStep(null);
    }
  };

  const label =
    step?.step === 'signing-in'
      ? 'Signing in…'
      : step?.step === 'picking'
        ? 'Pick in the Google window…'
        : step?.step === 'downloading'
          ? `Getting ${step.done + 1} of ${step.total}…`
          : 'Google Photos';

  return (
    <>
      <button type="button" className="btn" disabled={busy} onClick={() => void start()}>
        {label}
      </button>
      {busy && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => abort.current?.abort()}
        >
          Cancel
        </button>
      )}
      {step?.step === 'done' && step.skipped > 0 && (
        <span className="muted picker-note">
          {step.skipped} skipped to stay within {MAX_ITEMS} items and {TOTAL_LIMIT_LABEL}.
        </span>
      )}
      {error && <span className="picker-note picker-error">{error}</span>}
    </>
  );
}
