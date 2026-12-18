import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useProject } from '../project/store.ts';
import { Wizard } from './Wizard.tsx';

const questions = [
  {
    id: 'format',
    title: 'What kind of post?',
    options: [
      { value: 'single', label: 'Single' },
      { value: 'carousel', label: 'Carousel' },
    ],
  },
];

describe('Wizard', () => {
  it('asks for the context first, shows what it understood, then the questions', () => {
    useProject.getState().reset();
    const onAnswer = vi.fn();
    const onDone = vi.fn();
    render(
      <Wizard
        title="Post"
        questions={questions}
        answers={{ format: 'single' }}
        onAnswer={onAnswer}
        onDone={onDone}
        onBack={() => {}}
      />,
    );
    fireEvent.change(screen.getByLabelText("What's this for?"), {
      target: { value: 'Diwali 2025 with family' },
    });
    expect(screen.getByText(/Festival/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Carousel' }));
    expect(onAnswer).toHaveBeenCalledWith('format', 'carousel');
    fireEvent.click(screen.getByRole('button', { name: 'Show my options' }));
    expect(onDone).toHaveBeenCalled();
    expect(useProject.getState().hints.title).toBe('Diwali 2025 with family');
  });
});
