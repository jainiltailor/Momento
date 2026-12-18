/** What this device can render, checked before any heavy work. */

export type Tier = '4k' | '2k' | '1080p' | '720p';

export interface Capabilities {
  cores: number;
  /** navigator.deviceMemory (Chromium only), in GB. */
  memoryGb: number | null;
  webCodecs: boolean;
  /** Hardware/software H.264 encode support per vertical story size. */
  encode: Record<Tier, boolean>;
  offscreenCanvas: boolean;
  crossOriginIsolated: boolean;
  touch: boolean;
}

/** Story video size (9:16) per tier. */
export const STORY_SIZE: Record<Tier, { width: number; height: number }> = {
  '4k': { width: 2160, height: 3840 },
  '2k': { width: 1440, height: 2560 },
  '1080p': { width: 1080, height: 1920 },
  '720p': { width: 720, height: 1280 },
};

const ORDER: Tier[] = ['4k', '2k', '1080p', '720p'];

// H.264 High profile at levels that cover each size.
const AVC_LEVEL: Record<Tier, string> = {
  '4k': 'avc1.640034',
  '2k': 'avc1.640033',
  '1080p': 'avc1.64002a',
  '720p': 'avc1.64001f',
};

async function canEncode(tier: Tier): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined') return false;
  const { width, height } = STORY_SIZE[tier];
  try {
    const res = await VideoEncoder.isConfigSupported({
      codec: AVC_LEVEL[tier],
      width,
      height,
      bitrate: width * height * 3,
      framerate: 30,
      avc: { format: 'avc' },
    });
    return res.supported === true;
  } catch {
    return false;
  }
}

export async function detectCapabilities(): Promise<Capabilities> {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const encode = {} as Record<Tier, boolean>;
  for (const tier of ORDER) encode[tier] = await canEncode(tier);
  return {
    cores: nav.hardwareConcurrency || 2,
    memoryGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    webCodecs: typeof VideoEncoder !== 'undefined',
    encode,
    offscreenCanvas: typeof OffscreenCanvas !== 'undefined',
    crossOriginIsolated: globalThis.crossOriginIsolated === true,
    touch: window.matchMedia?.('(pointer: coarse)').matches ?? false,
  };
}

/**
 * Highest video tier the device can handle. 4K needs encoder support plus
 * enough cores and memory, since 3840 px frames are four times the work of 1080p.
 */
export function deviceTier(c: Capabilities): Tier {
  const mem = c.memoryGb ?? (c.touch ? 4 : 8);
  if (c.encode['4k'] && c.cores >= 6 && mem >= 6) return '4k';
  if (c.encode['2k'] && c.cores >= 4 && mem >= 4) return '2k';
  if (c.encode['1080p']) return '1080p';
  return '720p';
}

/**
 * Highest tier the inputs justify: the short side of typical inputs should be
 * at least 2/3 of the output's short side (about 1.5x upscaling at most).
 * Uses the median so one small photo doesn't lower everything.
 */
export function inputTier(shortSides: readonly number[]): Tier {
  if (shortSides.length === 0) return '4k';
  const sorted = [...shortSides].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)]!;
  for (const tier of ORDER) {
    if (median * 1.5 >= STORY_SIZE[tier].width) return tier;
  }
  return '720p';
}

export function lowerTier(a: Tier, b: Tier): Tier {
  return ORDER[Math.max(ORDER.indexOf(a), ORDER.indexOf(b))]!;
}

export const TIER_LABEL: Record<Tier, string> = {
  '4k': '4K',
  '2k': '2K',
  '1080p': '1080p',
  '720p': '720p',
};
