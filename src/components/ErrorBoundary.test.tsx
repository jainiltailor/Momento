import { fireEvent, render, screen } from '@testing-library/react';
import { Suspense } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { lazyScreen, renewScreens } from '../app/lazyScreen.ts';
import { ErrorBoundary } from './ErrorBoundary.tsx';

function Boom(): never {
  throw new Error('boom');
}

describe('a screen whose code did not arrive', () => {
  it('says the photos are safe and tries again on the same screen', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const load = vi
      .fn<() => Promise<() => string>>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch dynamically imported module: /a.js'))
      .mockResolvedValue(() => 'The stamps');
    const Stamps = lazyScreen(load);
    const onReset = vi.fn();
    render(
      <ErrorBoundary onReset={onReset} onRetry={renewScreens}>
        <Suspense>
          <Stamps />
        </Suspense>
      </ErrorBoundary>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('still here');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('The stamps')).toBeInTheDocument();
    expect(onReset).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('ErrorBoundary', () => {
  it('shows a way back instead of a blank page', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onReset = vi.fn();
    render(
      <ErrorBoundary onReset={onReset}>
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    fireEvent.click(screen.getByRole('button', { name: 'Back to the start' }));
    expect(onReset).toHaveBeenCalled();
    spy.mockRestore();
  });
});
