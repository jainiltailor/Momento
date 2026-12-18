import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App.tsx';

describe('App', () => {
  it('shows the three modules and the privacy promise', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Story video' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Insta post' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'E-album' })).toBeInTheDocument();
    expect(screen.getByText(/never leave your device/i)).toBeInTheDocument();
  });

  it('opens the library from Get started', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Get started' }));
    expect(screen.getByRole('heading', { name: 'Your photos and videos' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /choose files|choose from gallery/i }),
    ).toBeInTheDocument();
  });
});
