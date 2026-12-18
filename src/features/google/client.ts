/** Talks to the local server's /api/google endpoints. Media is streamed through it, never stored. */

export interface GoogleStatus {
  configured: boolean;
  signedIn: boolean;
}

export interface PickedItem {
  id: string;
  type: 'image' | 'video';
  filename: string;
  mimeType: string | null;
  createTime: string | null;
  width: number | null;
  height: number | null;
  ready: boolean;
}

export interface PickerSession {
  id: string;
  pickerUri: string;
  pollIntervalMs: number;
  timeoutMs: number;
}

export class GoogleError extends Error {
  constructor(
    message: string,
    readonly status = 0,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/google${path}`, { credentials: 'same-origin', ...init });
  } catch {
    throw new GoogleError('The Momento server is not running. Start it with npm run server.');
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new GoogleError(body.error ?? `Request failed (${res.status}).`, res.status);
  return body as T;
}

/** null when the server isn't running. */
export async function getStatus(): Promise<GoogleStatus | null> {
  try {
    return await call<GoogleStatus>('/status');
  } catch {
    return null;
  }
}

export const createSession = () => call<PickerSession>('/sessions', { method: 'POST' });
export const getSession = (id: string) =>
  call<{ mediaItemsSet: boolean }>(`/sessions/${encodeURIComponent(id)}`);
export const listItems = (id: string) =>
  call<PickedItem[]>(`/sessions/${encodeURIComponent(id)}/items`);
export const deleteSession = (id: string) =>
  call<void>(`/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => undefined);
export const signOut = () => call<void>('/signout', { method: 'POST' }).catch(() => undefined);

/** Download one picked item through the server as a File. */
export async function downloadItem(
  sessionId: string,
  item: PickedItem,
  signal?: AbortSignal,
): Promise<File> {
  const res = await fetch(
    `/api/google/media/${encodeURIComponent(sessionId)}/${encodeURIComponent(item.id)}`,
    {
      credentials: 'same-origin',
      signal,
    },
  );
  if (!res.ok) throw new GoogleError(`Could not download ${item.filename}.`, res.status);
  const blob = await res.blob();
  const lastModified = item.createTime ? Date.parse(item.createTime) : Date.now();
  return new File([blob], item.filename, { type: item.mimeType ?? blob.type, lastModified });
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Poll until `done()` is true or the time runs out. */
export async function waitFor(
  done: () => Promise<boolean>,
  intervalMs: number,
  timeoutMs: number,
  signal?: AbortSignal,
) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    if (await done()) return true;
    await sleep(intervalMs);
  }
  return false;
}
