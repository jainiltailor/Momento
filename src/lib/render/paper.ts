/** Paper, cloth and leather grain, drawn from small repeating tiles. */
import { alphaContext2d, createCanvas, type AnyCanvas, type AnyContext2D } from '../canvas.ts';
import { rng } from '../../features/stamps/geometry.ts';

const tiles = new Map<string, AnyCanvas>();
const MAX_TILES = 40;

/** A grey noise tile: `amp` is how strong, `scale` how coarse in pixels. */
export function noiseTile(size: number, amp: number, seed: number, scale = 1): AnyCanvas {
  const s = Math.max(1, Math.round(scale));
  const key = `${size}|${amp}|${seed}|${s}`;
  const hit = tiles.get(key);
  if (hit) return hit;
  let tile = createCanvas(size, size);
  const ctx = alphaContext2d(tile);
  const img = ctx.createImageData(size, size);
  const r = rng(seed);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (r() + r() + r() - 1.5) * amp;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  if (s > 1) {
    const big = createCanvas(size * s, size * s);
    alphaContext2d(big).drawImage(tile, 0, 0, size * s, size * s);
    tile = big;
  }
  if (tiles.size >= MAX_TILES) tiles.delete(tiles.keys().next().value!);
  tiles.set(key, tile);
  return tile;
}

/** A woven cloth tile. */
export function clothTile(scale = 1): AnyCanvas {
  const key = `cloth|${scale}`;
  const hit = tiles.get(key);
  if (hit) return hit;
  const s = Math.max(1, Math.round(scale));
  const tile = createCanvas(8 * s, 8 * s);
  const ctx = alphaContext2d(tile);
  const rect = (c: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(x * s, y * s, w * s, h * s);
  };
  rect('#808080', 0, 0, 8, 8);
  rect('#b6b6b6', 0, 0, 4, 2);
  rect('#b6b6b6', 4, 4, 4, 2);
  rect('#4a4a4a', 0, 3, 4, 1);
  rect('#4a4a4a', 4, 7, 4, 1);
  tiles.set(key, tile);
  return tile;
}

/** Cover an area with a tile, blended into what is already there. */
export function tileOver(
  ctx: AnyContext2D,
  tile: AnyCanvas,
  width: number,
  height: number,
  alpha: number,
  op: GlobalCompositeOperation = 'soft-light',
): void {
  const pattern = ctx.createPattern(tile, 'repeat');
  if (!pattern) return;
  ctx.save();
  ctx.globalCompositeOperation = op;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

/** Metal foil: a gradient with soft highlights. */
export function foil(
  ctx: AnyContext2D,
  box: { x: number; y: number; w: number; h: number },
  metal: 'gold' | 'silver',
): CanvasGradient {
  const g = ctx.createLinearGradient(box.x, box.y, box.x + box.w, box.y + box.h);
  const stops =
    metal === 'gold'
      ? ['#8f6a24', '#ecd595', '#b58c3c', '#fbecbd', '#b98f3f', '#ecd595', '#93691f']
      : ['#8b9096', '#eef1f4', '#a4a9af', '#fbfcfd', '#a4a9af', '#eef1f4', '#9a9fa5'];
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

export function forgetTiles(): void {
  tiles.clear();
}
