import { describe, expect, it } from 'vitest';
import { fromEntries, fromFileList, type EntryLike } from './collect.ts';

function fileEntry(name: string): EntryLike {
  const file = new File(['x'], name);
  return { isFile: true, isDirectory: false, name, file: (ok) => ok(file) };
}

function dirEntry(name: string, children: EntryLike[], batch = 2): EntryLike {
  return {
    isFile: false,
    isDirectory: true,
    name,
    createReader: () => {
      let pos = 0;
      return {
        readEntries: (ok) => {
          const out = children.slice(pos, pos + batch);
          pos += batch;
          ok(out);
        },
      };
    },
  };
}

describe('collect', () => {
  it('walks dropped folders, reading every batch', async () => {
    const tree = dirEntry('Trip', [
      fileEntry('a.jpg'),
      fileEntry('b.jpg'),
      dirEntry('Day 2', [fileEntry('c.mp4')]),
      fileEntry('d.jpg'),
    ]);
    const out = await fromEntries([tree, fileEntry('loose.png')]);
    expect(out.map((p) => `${p.folder}|${p.file.name}`)).toEqual([
      'Trip|a.jpg',
      'Trip|b.jpg',
      'Trip/Day 2|c.mp4',
      'Trip|d.jpg',
      '|loose.png',
    ]);
  });

  it('reads folder paths from a folder pick', () => {
    const file = new File(['x'], 'a.jpg');
    Object.defineProperty(file, 'webkitRelativePath', { value: 'Holiday/Beach/a.jpg' });
    expect(fromFileList([file])[0]?.folder).toBe('Holiday/Beach');
  });
});
