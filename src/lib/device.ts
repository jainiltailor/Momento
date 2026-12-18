/** True on phones and tablets (touch first, no hover). */
export function isTouchDevice(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return (
    window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(hover: hover)').matches
  );
}

/** Folder picking works reliably on desktop browsers only. */
export function canPickFolders(): boolean {
  if (typeof document === 'undefined' || isTouchDevice()) return false;
  return 'webkitdirectory' in document.createElement('input');
}
