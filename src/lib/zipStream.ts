import { Zip, ZipPassThrough } from 'fflate';

/**
 * A ZIP built one file at a time. Each finished file moves into a Blob, which
 * browsers can keep on disk, so hundreds of large pictures don't all have to
 * fit in memory at once (as they would with zipFiles).
 */
export class ZipBuilder {
  private parts: Blob[] = [];
  private chunks: Uint8Array[] = [];
  private failed: Error | null = null;
  private readonly names = new Set<string>();
  private readonly zip = new Zip((err, chunk) => {
    if (err) this.failed = err;
    else this.chunks.push(chunk);
  });
  bytes = 0;
  count = 0;

  async add(name: string, blob: Blob): Promise<void> {
    const entry = new ZipPassThrough(this.unique(name));
    this.zip.add(entry);
    entry.push(new Uint8Array(await blob.arrayBuffer()), true);
    this.flush();
    this.count += 1;
  }

  finish(): Blob {
    this.zip.end();
    this.flush();
    return new Blob(this.parts, { type: 'application/zip' });
  }

  private unique(name: string): string {
    const dot = name.lastIndexOf('.');
    let out = name;
    for (let n = 2; this.names.has(out); n += 1)
      out = dot > 0 ? `${name.slice(0, dot)}-${n}${name.slice(dot)}` : `${name}-${n}`;
    this.names.add(out);
    return out;
  }

  private flush() {
    if (this.failed) throw this.failed;
    if (!this.chunks.length) return;
    const part = new Blob(this.chunks as BlobPart[]);
    this.bytes += part.size;
    this.parts.push(part);
    this.chunks = [];
  }
}
