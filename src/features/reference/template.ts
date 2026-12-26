/**
 * Turns a reference reel's edit (analyse.ts) into a story design, timed in
 * beats of the reference's own music, so it re-times to the user's song.
 * The reference's words, footage and song are never used. Pure.
 */
import type { BlockSpec, Design, LayerSpec, TextLayer } from '../story/design/types.ts';
import type { RefEdit } from './analyse.ts';

const fadeKeys = [
  { at: 0, opacity: 0 },
  { at: 0.08, opacity: 1 },
  { at: 0.9, opacity: 1 },
  { at: 1, opacity: 0 },
];

export interface RefDesign {
  design: Design;
  /** What was matched, in a few short lines for the option. */
  summary: string[];
  loops: boolean;
}

const LABEL: Partial<Record<string, string>> = {
  flash: 'flash',
  dip: 'dip to black',
  whip: 'whip',
  whipUp: 'vertical whip',
  zoomblur: 'zoom blur',
  fade: 'fade',
  cut: 'hard cut',
};

export function refToDesign(
  edit: RefEdit,
  refBeat: number,
  id: string,
  name = 'Like your reference',
): RefDesign {
  const beat = Math.max(0.25, Math.min(1.2, refBeat || 0.5));
  let texts = 0;
  const blocks: BlockSpec[] = edit.shots.map((s, k) => {
    const beats = Math.max(0.5, Math.round(((s.end - s.start) / beat) * 2) / 2);
    const layers: LayerSpec[] = [];
    if (s.text) {
      const big = s.text.size > 0.06;
      const slot =
        texts === 0 ? '{title}' : texts === 1 && !big ? '{subtitle}' : big ? '{title}' : '{date}';
      texts += 1;
      const t: TextLayer = {
        kind: 'text',
        text: slot,
        role: slot === '{date}' ? 'caption' : 'title',
        font: big ? 'display' : 'auto',
        size: Math.min(0.2, Math.max(0.035, s.text.size * 1.1)),
        color: '#ffffff',
        x: Math.min(0.85, Math.max(0.15, s.text.x)),
        y: Math.min(0.88, Math.max(0.1, s.text.y)),
        align: 'center',
        shadow: true,
        upper: big,
        keys: s.text.builds ? [{ at: 0, opacity: 1 }] : fadeKeys,
        ...(s.text.builds
          ? { anim: { by: 'letter' as const, style: 'blur' as const, onBeats: true, at: 0.04 } }
          : {}),
      };
      layers.push(t);
    }
    const prevFlash = k > 0 && edit.shots[k]!.transition === 'flash';
    return {
      beats,
      camera: s.camera,
      transition: k === 0 ? 'fade' : s.transition,
      layout: s.layout,
      ...(s.shake ? { shake: true } : {}),
      ...(k === 0 && edit.bwOpening
        ? { fx: [{ kind: 'bw' as const, until: 0.3 }] }
        : prevFlash
          ? { fx: [{ kind: 'settle' as const, until: 0.25 }] }
          : {}),
      ...(s.reveal ? { cutout: 'reveal' as const, flicks: 3, match: true } : {}),
      ...(k === 0 ? { pick: 'best' as const } : {}),
      ...(layers.length ? { layers } : {}),
    };
  });
  if (edit.flashEnding && blocks.length) {
    const last = blocks.at(-1)!;
    last.layers = [
      ...(last.layers ?? []),
      {
        kind: 'shape',
        shape: 'lightbar',
        color: '#fff',
        x: 0,
        w: 0.2,
        keys: [
          { at: 0, x: -0.3, opacity: 0 },
          { at: 0.6, x: -0.3, opacity: 0 },
          { at: 0.62, opacity: 1 },
          { at: 1, x: 1.3, opacity: 1, ease: 'inOut' },
        ],
      },
    ];
  }
  const n = blocks.length;
  const k = n <= 2 ? 1 : Math.max(1, Math.floor(n / 3));
  const design: Design = {
    id,
    name,
    hint: 'The edit of your reference reel, with your photos and song',
    mood: edit.mood,
    font: blocks.some((b) => b.layers?.some((l) => l.kind === 'text' && l.font === 'display'))
      ? 'display'
      : 'bold',
    defaultTitle: '',
    minItems: 1,
    intro: blocks.slice(0, k),
    body: n > 2 ? blocks.slice(k, n - 1) : [],
    outro: n > 1 ? blocks.slice(n - 1) : [],
    fit: () => null,
    usesSubject: edit.shots.some((s) => s.reveal),
  };
  // What we matched, for the option's description.
  const counts = new Map<string, number>();
  for (const s of edit.shots.slice(1))
    counts.set(s.transition, (counts.get(s.transition) ?? 0) + 1);
  const kinds = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([t, c]) => {
      const w = LABEL[t] ?? t;
      return `${c} ${c === 1 ? w : w.endsWith('sh') ? `${w}es` : w.startsWith('dip') ? w.replace('dip', 'dips') : `${w}s`}`;
    });
  const summary = [
    `${edit.shots.length} shots in ${edit.duration.toFixed(0)} s${kinds.length ? `: ${kinds.join(', ')}` : ''}`,
  ];
  const moves = new Set(edit.shots.map((s) => s.camera).filter((c) => c !== 'still'));
  if (moves.size)
    summary.push(
      `camera: ${[...moves]
        .slice(0, 3)
        .join(', ')
        .replace(/([A-Z])/g, ' $1')
        .toLowerCase()}`,
    );
  if (texts)
    summary.push(
      edit.shots.some((s) => s.text?.builds)
        ? 'title builds letter by letter'
        : 'text in the same places',
    );
  if (edit.bwOpening) summary.push('opens in black and white');
  if (edit.shots.some((s) => s.reveal)) summary.push('held cut-out moments');
  if (edit.flashEnding) summary.push('ends on a flash');
  if (edit.loops) summary.push('loops back to the start');
  return { design, summary, loops: edit.loops };
}
