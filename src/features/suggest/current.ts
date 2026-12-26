/** The profile of what's loaded now: photos, videos, the song and the context. */
import { useAnalysis } from '../analysis/store.ts';
import { themeOf } from '../captions/themes.ts';
import { visible, useMedia } from '../media/store.ts';
import { useMusic } from '../music/store.ts';
import { applyFocus } from '../people/focus.ts';
import { useProject } from '../project/store.ts';
import { useSpeech } from '../speech/store.ts';
import { buildProfile, type MediaProfile, type ProfileItem } from './profile.ts';

export function currentProfile(): MediaProfile {
  const items = applyFocus(visible(useMedia.getState().items).filter((i) => i.status === 'ready'));
  const results = useAnalysis.getState().results;
  const words = useSpeech.getState().words;
  const list: ProfileItem[] = items.map((i) => {
    const r = results[i.id];
    const img = r?.kind === 'image' ? r : null;
    return {
      kind: i.kind,
      takenAt: i.takenAt,
      orientation: i.orientation,
      faces: img?.faces?.length ?? 0,
      theme: themeOf({
        id: i.id,
        takenAt: i.takenAt,
        faces: img?.faces?.length ?? 0,
        labels: img?.labels ?? null,
        scene: img?.metrics.scene ?? null,
      }).theme,
      duration: i.duration,
      live: !!i.live,
      speech: (words[i.id]?.length ?? 0) > 0,
    };
  });
  const a = useMusic.getState().analysis;
  const music = a
    ? {
        bpm: a.bpm,
        pace: a.pace,
        hits: a.hits.length,
        energy: a.energy.length ? a.energy.reduce((x, y) => x + y, 0) / a.energy.length : 0.5,
      }
    : null;
  return buildProfile(list, useProject.getState().hints.occasion, music);
}
