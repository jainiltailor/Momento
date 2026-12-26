/** The three kinds of post that suit these photos best. Pure. */
import type { PostFormat } from '../post/questions.ts';
import { topThree, type MediaProfile, type Pick } from './profile.ts';

export function suggestPosts(p: MediaProfile): Pick<PostFormat>[] {
  const c: Array<{ value: PostFormat; score: number; why: string }> = [];
  const n = p.photos;
  if (n >= 2)
    c.push({
      value: 'carousel',
      score: 50 + Math.min(30, n * 2),
      why: `${n} photos: swipe through them`,
    });
  if (n >= 2)
    c.push({
      value: 'collage',
      score: 40 + (n >= 4 && n <= 9 ? 20 : 0),
      why: n <= 9 ? `${n} photos in one picture` : 'Your best few in one picture',
    });
  if (n >= 3 && p.landscapes >= 0.3)
    c.push({
      value: 'panorama',
      score: 45 + p.landscapes * 40,
      why: 'Wide shots that flow across the slides',
    });
  else if (n >= 3)
    c.push({ value: 'panorama', score: 30, why: 'One picture that flows as you swipe' });
  c.push({
    value: 'single',
    score: n <= 2 ? 80 : 34,
    why: n <= 2 ? 'One strong photo' : 'Just your best shot',
  });
  return topThree(c);
}
