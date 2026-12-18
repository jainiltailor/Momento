import { render, screen } from '@testing-library/react';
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
});
