import { describe, expect, it } from 'vitest';
import { deviceNotes, deviceTier, inputTier, lowerTier, type Capabilities } from './capability.ts';

const base: Capabilities = {
  cores: 8,
  memoryGb: 8,
  webCodecs: true,
  encode: { '4k': true, '2k': true, '1080p': true, '720p': true },
  offscreenCanvas: true,
  crossOriginIsolated: true,
  touch: false,
};

describe('capability', () => {
  it('picks the highest tier the device supports', () => {
    expect(deviceTier(base)).toBe('4k');
    expect(deviceTier({ ...base, cores: 4 })).toBe('2k');
    expect(deviceTier({ ...base, encode: { ...base.encode, '4k': false, '2k': false } })).toBe(
      '1080p',
    );
    expect(
      deviceTier({
        ...base,
        webCodecs: false,
        encode: { '4k': false, '2k': false, '1080p': false, '720p': false },
      }),
    ).toBe('720p');
  });

  it('limits the tier by input resolution', () => {
    expect(inputTier([3024, 3024, 2160])).toBe('4k');
    expect(inputTier([1080, 1080, 1200])).toBe('2k');
    expect(inputTier([720, 720, 800])).toBe('1080p');
    expect(inputTier([400, 480, 300])).toBe('720p');
    expect(lowerTier('4k', '1080p')).toBe('1080p');
  });
});

describe('deviceNotes', () => {
  const base = {
    cores: 8,
    memoryGb: 8,
    webCodecs: true,
    encode: { '4k': true, '2k': true, '1080p': true, '720p': true },
    offscreenCanvas: true,
    crossOriginIsolated: true,
    touch: false,
  };
  it('says nothing on a capable computer', () => {
    expect(deviceNotes(base)).toEqual([]);
  });
  it('explains missing video support and low memory in plain words', () => {
    const notes = deviceNotes({ ...base, webCodecs: false, touch: true, cores: 2, memoryGb: null });
    expect(notes).toHaveLength(2);
    expect(notes[0]).toMatch(/720p/);
    expect(notes[1]).toMatch(/one video at a time/);
  });
});
