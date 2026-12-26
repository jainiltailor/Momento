import { useEffect, useState } from 'react';

/** True while the media query matches, e.g. a phone-sized screen. */
export function useMatchMedia(query: string): boolean {
  const get = () => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches;
  const [on, setOn] = useState(get);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const update = () => setOn(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [query]);
  return on;
}

/** Phones: narrow screens, or short ones turned sideways. */
export const PHONE = '(max-width: 640px), (max-height: 480px) and (pointer: coarse)';
