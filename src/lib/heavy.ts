/**
 * One heavy job at a time (making a video). Phones have little memory:
 * two videos rendering together can crash the tab, so later jobs wait
 * for the one before to finish.
 */
let tail: Promise<unknown> = Promise.resolve();
let running = 0;

/** True while a heavy job runs or waits. */
export function heavyBusy(): boolean {
  return running > 0;
}

/**
 * Run `job` after any heavy job already running. `onWait` is called first
 * when it has to wait.
 */
export function runHeavy<T>(job: () => Promise<T>, onWait?: () => void): Promise<T> {
  if (running > 0) onWait?.();
  running += 1;
  const result = tail.then(job, job);
  tail = result.then(
    () => undefined,
    () => undefined,
  );
  return result.finally(() => {
    running -= 1;
  });
}
