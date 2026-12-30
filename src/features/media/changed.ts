/**
 * Tells everything that keeps something about a photo's pixels (faces, masks,
 * colours, drawn previews) that the picture itself is about to change.
 */
type Listener = (id: string) => void;
const listeners = new Set<Listener>();

export function onPictureChanged(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function pictureChanged(id: string): void {
  for (const fn of listeners) fn(id);
}

/** Collects changes for a moment, so cropping ten photos in a row redraws once. */
export function onPicturesSettled(fn: (ids: string[]) => void, wait = 900): () => void {
  let ids = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  return onPictureChanged((id) => {
    ids.add(id);
    clearTimeout(timer);
    timer = setTimeout(() => {
      const done = [...ids];
      ids = new Set();
      fn(done);
    }, wait);
  });
}

/** Names a photo as it looks now, for caches and preview keys. */
export const pictureKey = (item: { id: string; rev?: number }) =>
  item.rev ? `${item.id}~${item.rev}` : item.id;
