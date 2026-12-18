/** A picked file plus the folder it came from, relative to what the user picked. */
export interface PickedFile {
  file: File;
  folder: string;
}

/** Files from an <input type="file">, with folder paths when it was a folder pick. */
export function fromFileList(list: FileList | readonly File[]): PickedFile[] {
  return Array.from(list, (file) => {
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? '';
    const folder = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
    return { file, folder };
  });
}

// Minimal shapes of the File and Directory Entries API, so the traversal can
// be tested without a browser.
export interface EntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath?: string;
  file?: (ok: (file: File) => void, fail: (err: unknown) => void) => void;
  createReader?: () => {
    readEntries: (ok: (entries: EntryLike[]) => void, fail: (err: unknown) => void) => void;
  };
}

const MAX_WALK = 5000;

async function walk(entry: EntryLike, folder: string, out: PickedFile[]): Promise<void> {
  if (out.length >= MAX_WALK) return;
  if (entry.isFile && entry.file) {
    const file = await new Promise<File>((ok, fail) => entry.file!(ok, fail));
    out.push({ file, folder });
    return;
  }
  if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader();
    const child = folder ? `${folder}/${entry.name}` : entry.name;
    // readEntries returns results in batches; keep reading until it returns none.
    for (;;) {
      const batch = await new Promise<EntryLike[]>((ok, fail) => reader.readEntries(ok, fail));
      if (batch.length === 0) break;
      for (const e of batch) await walk(e, child, out);
      if (out.length >= MAX_WALK) break;
    }
  }
}

/** Files from a drop, walking into dropped folders where the browser allows it. */
export async function fromDataTransfer(dt: DataTransfer): Promise<PickedFile[]> {
  const items = Array.from(dt.items ?? []).filter((i) => i.kind === 'file');
  const entries = items
    .map((i) =>
      typeof i.webkitGetAsEntry === 'function' ? (i.webkitGetAsEntry() as EntryLike | null) : null,
    )
    .filter((e): e is EntryLike => e !== null);

  if (entries.length === 0) return fromFileList(dt.files);
  return fromEntries(entries);
}

export async function fromEntries(entries: readonly EntryLike[]): Promise<PickedFile[]> {
  const out: PickedFile[] = [];
  for (const entry of entries) await walk(entry, '', out);
  return out;
}
