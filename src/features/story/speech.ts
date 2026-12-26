import type { Word } from '../speech/words.ts';
import { wordsBetween } from '../speech/words.ts';
import type { CaptionStyle, StoryPlan } from './plan.ts';

/**
 * Put each video's spoken words on the shots that show it, in the shot's
 * own time. Slow-motion shots get none (their sound isn't used either).
 */
export function attachSpeech(
  plan: StoryPlan,
  words: Readonly<Record<string, readonly Word[]>>,
  style: CaptionStyle = 'pop',
): StoryPlan {
  let any = false;
  const shots = plan.shots.map((s) => {
    const item = s.items[0];
    if (!item || item.kind !== 'video' || s.ramp || s.items.length > 1) return s;
    const list = words[item.id];
    if (!list?.length) return s;
    const said = wordsBetween(list, item.srcIn, item.srcIn + (s.end - s.start));
    if (!said.length) return s;
    any = true;
    return { ...s, speech: said };
  });
  return any ? { ...plan, shots, captionStyle: style } : plan;
}
