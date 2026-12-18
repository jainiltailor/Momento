/**
 * Read the creation time of an MP4/MOV file from its `mvhd` box, reading only
 * small slices of the file. Returns ms since epoch, or null when the file has
 * no usable date.
 */

const MP4_EPOCH_OFFSET_S = 2082844800; // seconds between 1904-01-01 and 1970-01-01

async function readBytes(blob: Blob, start: number, length: number): Promise<DataView> {
  const buf = await blob.slice(start, start + length).arrayBuffer();
  return new DataView(buf);
}

function fourcc(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3),
  );
}

interface Box {
  type: string;
  start: number;
  headerSize: number;
  size: number;
}

async function readBoxHeader(blob: Blob, start: number, end: number): Promise<Box | null> {
  if (start + 8 > end) return null;
  const v = await readBytes(blob, start, 16);
  if (v.byteLength < 8) return null;
  let size = v.getUint32(0);
  const type = fourcc(v, 4);
  let headerSize = 8;
  if (size === 1) {
    if (v.byteLength < 16) return null;
    size = Number(v.getBigUint64(8));
    headerSize = 16;
  } else if (size === 0) {
    size = end - start;
  }
  if (size < headerSize || start + size > end + 8) return null;
  return { type, start, headerSize, size };
}

async function findBox(blob: Blob, type: string, start: number, end: number): Promise<Box | null> {
  let pos = start;
  for (let guard = 0; guard < 10000 && pos < end; guard += 1) {
    const box = await readBoxHeader(blob, pos, end);
    if (!box) return null;
    if (box.type === type) return box;
    pos += box.size;
  }
  return null;
}

export async function readMp4CreationTime(blob: Blob): Promise<number | null> {
  try {
    const moov = await findBox(blob, 'moov', 0, blob.size);
    if (!moov) return null;
    const mvhd = await findBox(blob, 'mvhd', moov.start + moov.headerSize, moov.start + moov.size);
    if (!mvhd) return null;
    const v = await readBytes(blob, mvhd.start + mvhd.headerSize, 12);
    const version = v.getUint8(0);
    const seconds = version === 1 ? Number(v.getBigUint64(4)) : v.getUint32(4);
    if (!seconds) return null;
    const ms = (seconds - MP4_EPOCH_OFFSET_S) * 1000;
    // Ignore obviously wrong dates (before 2000 or in the future).
    if (ms < Date.UTC(2000, 0, 1) || ms > Date.now() + 86400000) return null;
    return ms;
  } catch {
    return null;
  }
}
