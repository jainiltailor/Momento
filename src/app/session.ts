import { useMedia } from '../features/media/store.ts';

type Reset = () => void;
const resets = new Set<Reset>();

/** Register a reset for module state that must be wiped on "Start over". */
export function onStartOver(reset: Reset): () => void {
  resets.add(reset);
  return () => resets.delete(reset);
}

/** Wipe everything the user picked or made in this tab. */
export function startOver() {
  resets.forEach((reset) => reset());
  useMedia.getState().clear();
}
