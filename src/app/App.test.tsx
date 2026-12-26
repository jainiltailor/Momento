import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App.tsx';
import { useScreen } from './screens.ts';

describe('App', () => {
  it('shows the three modules and the privacy promise', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Story video' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Insta post' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'E-album' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Story image' })).toBeInTheDocument();
    expect(screen.getByText(/never leave your device/i)).toBeInTheDocument();
  });

  it('opens the library from Get started', () => {
    useScreen.setState({ screen: 'home' });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Get started' }));
    expect(screen.getByRole('heading', { name: 'Your photos and videos' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /choose files|choose from gallery/i }),
    ).toBeInTheDocument();
  });
});

describe('Landing page demo', () => {
  it('switches the phone between story, image, post and album', () => {
    useScreen.setState({ screen: 'home' });
    render(<App />);
    fireEvent.click(screen.getByRole('tab', { name: 'Album' }));
    expect(screen.getByRole('button', { name: /turn the page/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Image' }));
    expect(screen.getByRole('button', { name: /another layout/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Post' }));
    expect(screen.getByRole('button', { name: 'Slide 2' })).toBeInTheDocument();
  });
});

describe('App focus', () => {
  it('moves focus to the new screen heading', async () => {
    useScreen.setState({ screen: 'home' });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Get started' }));
    await new Promise((r) => setTimeout(r, 5));
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: 'Your photos and videos' }),
    );
  });
});
