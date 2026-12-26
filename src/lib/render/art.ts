/**
 * Page art for albums, all generated (no image files): background patterns,
 * colour washes and blobs, a softened photo as the background, and a middle
 * layer of washi tape, torn paper, labels and doodles that overlaps the
 * photos. Deterministic from a seed, so preview and PDF match.
 */
import { alphaContext2d, createCanvas, type AnyCanvas, type AnyContext2D } from '../canvas.ts';
import { fontCss } from './fonts.ts';
import type { FontId } from './recipe.ts';

export type PatternKind =
  | 'floral'
  | 'paisley'
  | 'mandala'
  | 'confetti'
  | 'geometric'
  | 'gingham'
  | 'terrazzo'
  | 'stripes'
  | 'hearts'
  | 'stars'
  | 'waves';

export interface PageArt {
  pattern?: {
    kind: PatternKind;
    color: string;
    opacity: number;
    scale?: number;
    colors?: string[];
  };
  washes?: Array<{
    shape: 'blob' | 'band' | 'circle' | 'corner' | 'card';
    color: string;
    /** Centre and size, 0..1 of the page (r is a share of the width). */
    x: number;
    y: number;
    r: number;
    rot?: number;
    /** A card's height, as a share of the page height. */
    h?: number;
  }>;
  /** The page's background is this photo, softened and tinted. */
  photoBg?: { itemId: string; blur: number; tint: string; opacity: number };
  mid?: MidItem[];
}

export type MidItem =
  | { kind: 'tape'; x: number; y: number; w: number; rot: number; color: string }
  | { kind: 'torn'; x: number; y: number; w: number; h: number; rot: number; color: string }
  | {
      kind: 'label';
      x: number;
      y: number;
      rot: number;
      text: string;
      color: string;
      ink: string;
      font?: FontId;
    }
  | {
      kind: 'doodle';
      shape: 'star' | 'heart' | 'arrow' | 'swirl' | 'sparkle' | 'squiggle';
      x: number;
      y: number;
      size: number;
      rot: number;
      color: string;
    };

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

const tiles = new Map<string, AnyCanvas>();

function heartPath(ctx: AnyContext2D, x: number, y: number, s: number) {
  ctx.moveTo(x, y + s * 0.35);
  ctx.bezierCurveTo(x - s * 0.9, y - s * 0.3, x - s * 0.4, y - s * 0.95, x, y - s * 0.4);
  ctx.bezierCurveTo(x + s * 0.4, y - s * 0.95, x + s * 0.9, y - s * 0.3, x, y + s * 0.35);
}

function starPath(ctx: AnyContext2D, x: number, y: number, r: number, points = 5, inner = 0.45) {
  for (let i = 0; i < points * 2; i += 1) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * inner : r;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** One tile of a pattern, drawn once and reused. */
function tile(kind: PatternKind, color: string, size: number, colors: string[] = []): AnyCanvas {
  const key = `${kind}|${color}|${Math.round(size)}|${colors.join()}`;
  const have = tiles.get(key);
  if (have) return have;
  const c = createCanvas(size, size);
  const t = alphaContext2d(c);
  const s = size;
  const r = rng(kind.length * 977 + Math.round(size));
  t.fillStyle = color;
  t.strokeStyle = color;
  t.lineWidth = Math.max(1, s * 0.02);
  const pal = colors.length ? colors : [color];
  switch (kind) {
    case 'floral':
      for (const [cx, cy, k] of [
        [0.25, 0.25, 1],
        [0.75, 0.75, 0.8],
      ] as const) {
        for (let p = 0; p < 5; p += 1) {
          const a = (p / 5) * Math.PI * 2;
          t.beginPath();
          t.ellipse(
            cx * s + Math.cos(a) * s * 0.07 * k,
            cy * s + Math.sin(a) * s * 0.07 * k,
            s * 0.06 * k,
            s * 0.035 * k,
            a,
            0,
            Math.PI * 2,
          );
          t.fill();
        }
        t.beginPath();
        t.ellipse(
          cx * s + s * 0.13 * k,
          cy * s + s * 0.1 * k,
          s * 0.05 * k,
          s * 0.02 * k,
          0.7,
          0,
          Math.PI * 2,
        );
        t.fill();
      }
      break;
    case 'paisley':
      for (const [cx, cy, rot] of [
        [0.3, 0.3, 0.4],
        [0.78, 0.72, -2.6],
      ] as const) {
        t.save();
        t.translate(cx * s, cy * s);
        t.rotate(rot);
        t.beginPath();
        t.moveTo(0, -s * 0.16);
        t.bezierCurveTo(s * 0.16, -s * 0.12, s * 0.14, s * 0.12, 0, s * 0.12);
        t.bezierCurveTo(-s * 0.12, s * 0.12, -s * 0.12, -s * 0.02, 0, -s * 0.16);
        t.stroke();
        t.beginPath();
        t.arc(s * 0.02, s * 0.04, s * 0.035, 0, Math.PI * 2);
        t.fill();
        t.restore();
      }
      break;
    case 'mandala': {
      t.translate(s / 2, s / 2);
      for (let ring = 1; ring <= 3; ring += 1) {
        const n = 6 * ring + 2;
        for (let p = 0; p < n; p += 1) {
          t.save();
          t.rotate((p / n) * Math.PI * 2);
          t.beginPath();
          t.ellipse(0, -s * 0.11 * ring, s * 0.025 * (4 - ring * 0.6), s * 0.05, 0, 0, Math.PI * 2);
          if (ring === 2) t.fill();
          else t.stroke();
          t.restore();
        }
      }
      break;
    }
    case 'confetti':
      for (let i = 0; i < 14; i += 1) {
        t.fillStyle = pal[i % pal.length]!;
        t.save();
        t.translate(r() * s, r() * s);
        t.rotate(r() * Math.PI);
        if (i % 3 === 0) {
          t.beginPath();
          t.arc(0, 0, s * 0.02, 0, Math.PI * 2);
          t.fill();
        } else t.fillRect(-s * 0.03, -s * 0.01, s * 0.06, s * 0.02);
        t.restore();
      }
      break;
    case 'geometric':
      t.beginPath();
      t.moveTo(s * 0.1, s * 0.9);
      t.lineTo(s * 0.5, s * 0.15);
      t.lineTo(s * 0.9, s * 0.9);
      t.closePath();
      t.stroke();
      t.beginPath();
      t.arc(s * 0.5, s * 0.62, s * 0.08, 0, Math.PI * 2);
      t.stroke();
      break;
    case 'gingham':
      t.globalAlpha = 0.5;
      t.fillRect(0, 0, s / 2, s);
      t.fillRect(0, 0, s, s / 2);
      break;
    case 'terrazzo':
      for (let i = 0; i < 12; i += 1) {
        t.fillStyle = pal[i % pal.length]!;
        const cx = r() * s;
        const cy = r() * s;
        const rr = s * (0.02 + r() * 0.04);
        t.beginPath();
        for (let k = 0; k < 5; k += 1) {
          const a = (k / 5) * Math.PI * 2 + r();
          const d = rr * (0.6 + r() * 0.6);
          if (k === 0) t.moveTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
          else t.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
        }
        t.closePath();
        t.fill();
      }
      break;
    case 'stripes':
      t.lineWidth = s * 0.12;
      for (let k = -1; k <= 2; k += 1) {
        t.beginPath();
        t.moveTo(k * s * 0.5 - s * 0.5, s * 1.5);
        t.lineTo(k * s * 0.5 + s, -s * 0);
        t.stroke();
      }
      break;
    case 'hearts':
      t.beginPath();
      heartPath(t, s * 0.25, s * 0.3, s * 0.12);
      heartPath(t, s * 0.75, s * 0.78, s * 0.1);
      t.fill();
      break;
    case 'stars':
      t.beginPath();
      starPath(t, s * 0.25, s * 0.28, s * 0.07);
      starPath(t, s * 0.72, s * 0.7, s * 0.05);
      t.fill();
      t.beginPath();
      t.arc(s * 0.8, s * 0.2, s * 0.012, 0, Math.PI * 2);
      t.arc(s * 0.2, s * 0.8, s * 0.012, 0, Math.PI * 2);
      t.fill();
      break;
    case 'waves':
      t.lineWidth = Math.max(1, s * 0.025);
      for (const y0 of [0.25, 0.75]) {
        t.beginPath();
        for (let x = 0; x <= s; x += s / 24) {
          const y = y0 * s + Math.sin((x / s) * Math.PI * 2) * s * 0.06;
          if (x === 0) t.moveTo(x, y);
          else t.lineTo(x, y);
        }
        t.stroke();
      }
      break;
  }
  tiles.set(key, c);
  return c;
}

export function drawPattern(
  ctx: AnyContext2D,
  art: NonNullable<PageArt['pattern']>,
  W: number,
  H: number,
) {
  const size = Math.max(24, Math.round(W * 0.14 * (art.scale ?? 1)));
  const p = ctx.createPattern(
    tile(art.kind, art.color, size, art.colors) as CanvasImageSource,
    'repeat',
  );
  if (!p) return;
  ctx.save();
  ctx.globalAlpha = art.opacity;
  ctx.fillStyle = p;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

export function drawWashes(
  ctx: AnyContext2D,
  washes: NonNullable<PageArt['washes']>,
  W: number,
  H: number,
  seed: number,
) {
  const r = rng(seed);
  for (const w of washes) {
    ctx.save();
    ctx.translate(w.x * W, w.y * H);
    ctx.rotate(((w.rot ?? 0) * Math.PI) / 180);
    ctx.fillStyle = w.color;
    const R = w.r * W;
    ctx.beginPath();
    if (w.shape === 'circle') ctx.arc(0, 0, R, 0, Math.PI * 2);
    else if (w.shape === 'band') ctx.rect(-W * 1.5, -R / 2, W * 3, R);
    else if (w.shape === 'corner') ctx.arc(0, 0, R, 0, Math.PI * 2);
    else if (w.shape === 'card') {
      // A flat card with a soft shadow: a photo-booth strip, a note.
      const ch = (w.h ?? 0.3) * H;
      ctx.shadowColor = 'rgba(20,16,40,0.22)';
      ctx.shadowBlur = W * 0.02;
      ctx.shadowOffsetY = W * 0.006;
      ctx.roundRect(-R / 2, -ch / 2, R, ch, W * 0.012);
    } else {
      // An organic blob: a circle with a wobbly edge.
      const n = 9;
      const pts = Array.from({ length: n }, (_, k) => {
        const a = (k / n) * Math.PI * 2;
        const d = R * (0.78 + r() * 0.4);
        return [Math.cos(a) * d, Math.sin(a) * d] as const;
      });
      ctx.moveTo((pts[0]![0] + pts[n - 1]![0]) / 2, (pts[0]![1] + pts[n - 1]![1]) / 2);
      for (let k = 0; k < n; k += 1) {
        const a = pts[k]!;
        const b = pts[(k + 1) % n]!;
        ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      }
    }
    ctx.fill();
    ctx.restore();
  }
}

/** A softened copy of a photo across the page, under everything. */
export function drawPhotoBg(
  ctx: AnyContext2D,
  image: CanvasImageSource & { width: number; height: number },
  bg: NonNullable<PageArt['photoBg']>,
  W: number,
  H: number,
) {
  const k = Math.max(W / image.width, H / image.height) * 1.08;
  const w = image.width * k;
  const h = image.height * k;
  ctx.save();
  ctx.globalAlpha = bg.opacity;
  if ('filter' in ctx) ctx.filter = `blur(${Math.round(W * bg.blur)}px) saturate(0.85)`;
  ctx.drawImage(image, (W - w) / 2, (H - h) / 2, w, h);
  ctx.filter = 'none';
  ctx.globalAlpha = 1;
  ctx.fillStyle = bg.tint;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function tornEdge(ctx: AnyContext2D, w: number, h: number, seed: number) {
  const r = rng(seed);
  const step = w / 18;
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2);
  for (let x = -w / 2; x <= w / 2; x += step) ctx.lineTo(x, -h / 2 + (r() - 0.5) * h * 0.18);
  ctx.lineTo(w / 2, h / 2);
  for (let x = w / 2; x >= -w / 2; x -= step) ctx.lineTo(x, h / 2 + (r() - 0.5) * h * 0.18);
  ctx.closePath();
}

/** The middle layer. `under`: torn paper (behind photos); otherwise tape, labels and doodles (over them). */
export function drawMid(
  ctx: AnyContext2D,
  items: readonly MidItem[],
  W: number,
  H: number,
  under: boolean,
  seed: number,
) {
  items.forEach((it, k) => {
    if ((it.kind === 'torn') !== under) return;
    ctx.save();
    ctx.translate(it.x * W, it.y * H);
    ctx.rotate((it.rot * Math.PI) / 180);
    switch (it.kind) {
      case 'torn': {
        ctx.shadowColor = 'rgba(0,0,0,0.12)';
        ctx.shadowBlur = W * 0.01;
        ctx.fillStyle = it.color;
        tornEdge(ctx, it.w * W, it.h * H, seed + k);
        ctx.fill();
        break;
      }
      case 'tape': {
        const tw = it.w * W;
        const th = W * 0.036;
        ctx.fillStyle = it.color;
        ctx.beginPath();
        // Notched ends, like torn washi tape.
        ctx.moveTo(-tw / 2, -th / 2);
        ctx.lineTo(tw / 2, -th / 2);
        for (let i = 0; i <= 4; i += 1)
          ctx.lineTo(tw / 2 + (i % 2 ? -th * 0.12 : 0), -th / 2 + (th * i) / 4);
        ctx.lineTo(-tw / 2, th / 2);
        for (let i = 4; i >= 0; i -= 1)
          ctx.lineTo(-tw / 2 + (i % 2 ? th * 0.12 : 0), -th / 2 + (th * i) / 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        for (let x = -tw / 2 + th * 0.4; x < tw / 2; x += th * 0.7)
          ctx.fillRect(x, -th / 2, th * 0.25, th);
        break;
      }
      case 'label': {
        const px = W * 0.026;
        ctx.font = fontCss(it.font ?? 'mono', px);
        const tw = ctx.measureText(it.text).width;
        const pad = px * 0.55;
        ctx.shadowColor = 'rgba(0,0,0,0.15)';
        ctx.shadowBlur = W * 0.008;
        ctx.fillStyle = it.color;
        ctx.beginPath();
        // A luggage-tag shape: a notch and a hole on the left.
        const w = tw + pad * 2.6;
        const h = px * 1.8;
        ctx.moveTo(-w / 2 + h * 0.4, -h / 2);
        ctx.lineTo(w / 2, -h / 2);
        ctx.lineTo(w / 2, h / 2);
        ctx.lineTo(-w / 2 + h * 0.4, h / 2);
        ctx.lineTo(-w / 2, 0);
        ctx.closePath();
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.arc(-w / 2 + h * 0.45, 0, px * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = it.ink;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(it.text, -w / 2 + h * 0.4 + pad * 0.9, 0);
        break;
      }
      case 'doodle': {
        const s = it.size * W;
        ctx.strokeStyle = it.color;
        ctx.fillStyle = it.color;
        ctx.lineWidth = Math.max(1.5, W * 0.004);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        if (it.shape === 'star') {
          starPath(ctx, 0, 0, s * 0.5);
          ctx.stroke();
        } else if (it.shape === 'heart') {
          heartPath(ctx, 0, 0, s * 0.6);
          ctx.stroke();
        } else if (it.shape === 'sparkle') {
          starPath(ctx, 0, 0, s * 0.5, 4, 0.18);
          ctx.fill();
        } else if (it.shape === 'arrow') {
          ctx.moveTo(-s * 0.5, s * 0.15);
          ctx.quadraticCurveTo(0, -s * 0.35, s * 0.45, 0);
          ctx.moveTo(s * 0.45, 0);
          ctx.lineTo(s * 0.25, -s * 0.12);
          ctx.moveTo(s * 0.45, 0);
          ctx.lineTo(s * 0.28, s * 0.15);
          ctx.stroke();
        } else if (it.shape === 'swirl') {
          for (let a = 0; a < Math.PI * 5; a += 0.2) {
            const rr = (a / (Math.PI * 5)) * s * 0.5;
            const x = Math.cos(a) * rr;
            const y = Math.sin(a) * rr;
            if (a === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        } else {
          for (let x = -s * 0.5; x <= s * 0.5; x += s / 16) {
            const y = Math.sin((x / s) * Math.PI * 4) * s * 0.12;
            if (x === -s * 0.5) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        break;
      }
    }
    ctx.restore();
  });
}
