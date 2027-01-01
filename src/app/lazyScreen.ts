import { createElement, lazy, type ComponentType } from 'react';

const renewals = new Set<() => void>();

/**
 * A screen whose code is fetched when it is first opened. React remembers a
 * failed fetch for good; after renewScreens() the next try fetches again.
 */
export function lazyScreen<P extends object>(
  load: () => Promise<ComponentType<P>>,
): ComponentType<P> {
  const make = () => lazy(() => load().then((c) => ({ default: c })));
  let Current = make();
  renewals.add(() => {
    Current = make();
  });
  return function LazyScreen(props: P) {
    return createElement(Current as unknown as ComponentType<P>, props);
  };
}

/** Let every screen be fetched again. Call only when none is showing (after an error). */
export function renewScreens(): void {
  renewals.forEach((renew) => renew());
}

/** Did a screen's code fail to arrive (offline, or replaced by a newer release)? */
export function isMissingCode(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error);
  return /dynamically imported module|importing a module script failed|preload css/i.test(text);
}
