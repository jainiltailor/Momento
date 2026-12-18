import { onStartOver } from '../../app/session.ts';
import { MAX_ITEMS, MAX_TOTAL_BYTES } from '../media/limits.ts';
import {
  createSession,
  deleteSession,
  downloadItem,
  getSession,
  getStatus,
  GoogleError,
  listItems,
  signOut,
  waitFor,
  type PickedItem,
} from './client.ts';

export type FlowStep =
  | { step: 'signing-in' }
  | { step: 'picking' }
  | { step: 'downloading'; done: number; total: number }
  | { step: 'done'; added: number; skipped: number };

// Start over also signs out of Google Photos and drops the server-side session.
onStartOver(() => void signOut());

const POPUP = 'momento-google';
const POPUP_FEATURES = 'popup=yes,width=520,height=720';

/**
 * Sign in (if needed), let the user pick in Google Photos, then download the
 * picked items through the local server. `room` says how many items and bytes
 * the library can still take.
 */
export async function pickFromGooglePhotos(opts: {
  room: { items: number; bytes: number };
  onStep: (s: FlowStep) => void;
  signal: AbortSignal;
}): Promise<File[]> {
  const { onStep, signal } = opts;
  // Open the popup straight away, in the click, so browsers don't block it.
  let popup = window.open('about:blank', POPUP, POPUP_FEATURES);
  if (!popup)
    throw new GoogleError(
      'Your browser blocked the Google window. Allow pop-ups for this page and try again.',
    );

  const status = await getStatus();
  if (!status) {
    popup.close();
    throw new GoogleError('The Momento server is not running. Start it with npm run server.');
  }
  if (!status.configured) {
    popup.close();
    throw new GoogleError('Google Photos is not set up yet. See "Google Photos" in the README.');
  }

  if (!status.signedIn) {
    onStep({ step: 'signing-in' });
    popup.location.href = '/api/google/start';
    // The popup goes to Google and back; cross-origin isolation cuts the link
    // to it, so watch the server for the sign-in instead.
    const ok = await waitFor(
      async () => (await getStatus())?.signedIn === true,
      1000,
      5 * 60_000,
      signal,
    );
    if (!ok) throw new GoogleError('Sign-in timed out. Try again.');
  }

  onStep({ step: 'picking' });
  const session = await createSession();
  try {
    popup = window.open(`${session.pickerUri}/autoclose`, POPUP, POPUP_FEATURES) ?? popup;
    const picked = await waitFor(
      async () => (await getSession(session.id)).mediaItemsSet,
      Math.max(1000, session.pollIntervalMs),
      Math.min(session.timeoutMs, 20 * 60_000),
      signal,
    );
    if (!picked) throw new GoogleError('Nothing was picked in time. Try again.');

    const items = await listItems(session.id);
    const usable = items.filter((i) => i.ready);
    const wanted: PickedItem[] = usable.slice(0, Math.max(0, opts.room.items));
    const files: File[] = [];
    let bytes = 0;
    let skipped = items.length - wanted.length;
    for (const [n, item] of wanted.entries()) {
      onStep({ step: 'downloading', done: n, total: wanted.length });
      const file = await downloadItem(session.id, item, signal);
      if (bytes + file.size > opts.room.bytes) {
        skipped += wanted.length - n;
        break;
      }
      bytes += file.size;
      files.push(file);
    }
    onStep({ step: 'done', added: files.length, skipped });
    return files;
  } finally {
    void deleteSession(session.id);
  }
}

export function roomLeft(count: number, bytes: number) {
  return { items: MAX_ITEMS - count, bytes: MAX_TOTAL_BYTES - bytes };
}
