import { useMedia, visible } from '../media/store.ts';
import type { MediaItem } from '../media/types.ts';
import { deviceNotes, TIER_LABEL } from './capability.ts';
import { useAnalysis } from './store.ts';
import './analysis.css';

/** Progress of the quality checks and a one-line summary of what was found. */
export function AnalysisStatus() {
  const { running, done, total, results, facesAvailable, tier, capabilities } = useAnalysis();
  const notes = capabilities ? deviceNotes(capabilities) : [];
  const items = visible(useMedia((s) => s.items));

  let blurry = 0;
  let similar = 0;
  let withFaces = 0;
  for (const item of items) {
    const r = results[item.id];
    if (r?.kind !== 'image') continue;
    if (r.flags.blurry) blurry += 1;
    if (r.duplicateOf) similar += 1;
    if (r.faces?.length) withFaces += 1;
  }
  const pct = total ? Math.round((done / total) * 100) : 0;
  const parts = [
    facesAvailable === false ? null : `${withFaces} with faces`,
    `${blurry} blurry`,
    `${similar} near-duplicate${similar === 1 ? '' : 's'}`,
  ].filter(Boolean);

  return (
    <div className="analysis-status" aria-live="polite">
      {running ? (
        <div className="analysis-progress">
          <span>
            Checking quality… {done} of {total}
          </span>
          <div className="meter-track">
            <div className="meter-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>
      ) : (
        done > 0 && <p className="analysis-summary">Checked: {parts.join(' · ')}.</p>
      )}
      {facesAvailable === false && (
        <p className="muted analysis-hint">
          Faces can’t be found on this device, so photos are framed by their middle. Everything else
          works.
        </p>
      )}
      {tier && (
        <p className="muted analysis-hint">This device can make videos up to {TIER_LABEL[tier]}.</p>
      )}
      {notes.map((n) => (
        <p key={n} className="notice device-note">
          {n}
        </p>
      ))}
    </div>
  );
}

/** Small badges on each tile: blurry, similar, dark, faces. */
export function AnalysisBadges({ item }: { item: MediaItem }) {
  const r = useAnalysis((s) => s.results[item.id]);
  if (!r) return null;
  const badges: Array<{ text: string; tone: string; title: string }> = [];
  if (r.kind === 'image') {
    if (r.duplicateOf)
      badges.push({ text: 'Similar', tone: 'info', title: 'A better near-identical photo exists' });
    if (r.flags.blurry) badges.push({ text: 'Blurry', tone: 'warn', title: 'Looks out of focus' });
    if (r.flags.dark) badges.push({ text: 'Dark', tone: 'warn', title: 'Underexposed' });
    if (r.flags.bright) badges.push({ text: 'Bright', tone: 'warn', title: 'Overexposed' });
    if (r.faces?.length)
      badges.push({ text: `☺ ${r.faces.length}`, tone: 'good', title: 'Faces found' });
  } else if (r.moments.length) {
    badges.push({
      text: `${r.moments.length} moments`,
      tone: 'good',
      title: 'Best moments picked',
    });
  }
  if (!badges.length) return null;
  return (
    <span className="tile-badges">
      {badges.map((b) => (
        <span key={b.text} className={`tile-chip is-${b.tone}`} title={b.title}>
          {b.text}
        </span>
      ))}
    </span>
  );
}
