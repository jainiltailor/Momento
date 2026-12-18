import { describe, expect, it } from 'vitest';
import { classifyFile, describeRejections, isHeic, planSelection } from './limits.ts';

const f = (name: string, size = 1000, type = '', lastModified = 1) => ({
  name,
  size,
  type,
  lastModified,
});
const none = { count: 0, bytes: 0, keys: new Set<string>() };

describe('classifyFile', () => {
  it('uses the mime type or the extension', () => {
    expect(classifyFile(f('a.jpg'))).toBe('image');
    expect(classifyFile(f('IMG_1.HEIC'))).toBe('image');
    expect(classifyFile(f('clip.MOV'))).toBe('video');
    expect(classifyFile(f('x', 1, 'video/mp4'))).toBe('video');
    expect(classifyFile(f('notes.pdf'))).toBeNull();
  });

  it('detects HEIC', () => {
    expect(isHeic(f('a.heic'))).toBe(true);
    expect(isHeic(f('a', 1, 'image/heif'))).toBe(true);
    expect(isHeic(f('a.jpg'))).toBe(false);
  });
});

describe('planSelection', () => {
  it('accepts up to the item limit and reports the rest', () => {
    const files = Array.from({ length: 5 }, (_, i) => f(`p${i}.jpg`, 10, '', i));
    const plan = planSelection({ count: 498, bytes: 0, keys: new Set() }, files);
    expect(plan.accepted).toHaveLength(2);
    expect(plan.rejected.map((r) => r.reason)).toEqual(['too-many', 'too-many', 'too-many']);
  });

  it('enforces the total size limit', () => {
    const plan = planSelection(none, [f('a.mp4', 60), f('b.mp4', 50), f('c.jpg', 30)], {
      maxItems: 100,
      maxBytes: 100,
    });
    expect(plan.accepted.map((a) => a.file.name)).toEqual(['a.mp4', 'c.jpg']);
    expect(plan.rejected).toEqual([{ name: 'b.mp4', reason: 'too-large' }]);
  });

  it('skips duplicates, empty files and unsupported files, and ignores system files silently', () => {
    const dup = f('a.jpg', 5, '', 7);
    const plan = planSelection(none, [
      dup,
      dup,
      f('e.jpg', 0),
      f('doc.txt'),
      f('.DS_Store'),
      f('Thumbs.db'),
    ]);
    expect(plan.accepted).toHaveLength(1);
    expect(plan.rejected.map((r) => r.reason)).toEqual(['duplicate', 'empty', 'unsupported']);
  });

  it('summarises rejections', () => {
    expect(
      describeRejections([
        { name: 'a', reason: 'too-many' },
        { name: 'b', reason: 'too-many' },
        { name: 'c', reason: 'unsupported' },
      ]),
    ).toEqual([
      '2 files skipped: the limit is 500 items.',
      '1 file skipped: not a photo or video.',
    ]);
  });
});
