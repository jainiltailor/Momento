import { useState } from 'react';
import { useProject } from '../project/store.ts';
import type { Answers, Question } from './types.ts';
import './wizard.css';

interface WizardProps {
  title: string;
  questions: readonly Question[];
  /** Answers so far, with defaults already applied. */
  answers: Answers;
  onAnswer: (id: string, value: string) => void;
  onDone: () => void;
  onBack: () => void;
  doneLabel?: string;
}

const OCCASION_LABEL: Record<string, string> = {
  birthday: 'Birthday',
  wedding: 'Wedding',
  anniversary: 'Anniversary',
  graduation: 'Graduation',
  trip: 'Trip',
  festival: 'Festival',
  baby: 'Baby',
  party: 'Party',
  family: 'Family',
  friends: 'Friends',
  general: '',
};

/** One question per step: the shared "What's this for?" first, then the module's questions. */
export function Wizard({
  title,
  questions: allQuestions,
  answers,
  onAnswer,
  onDone,
  onBack,
  doneLabel = 'Show my options',
}: WizardProps) {
  const context = useProject((s) => s.context);
  // Context given on the overview already: start with the module's own questions.
  const [step, setStep] = useState(() => (useProject.getState().context.trim() ? 1 : 0));
  const hints = useProject((s) => s.hints);
  const setContext = useProject((s) => s.setContext);
  // Some questions only matter after an earlier answer ("How many?" only when we pick).
  const questions = allQuestions.filter((q) => !q.when || q.when(answers));
  const total = questions.length + 1;
  const isLast = step === total - 1;
  const next = () => (isLast ? onDone() : setStep(step + 1));
  const back = () => (step === 0 ? onBack() : setStep(step - 1));
  const question = step > 0 ? (questions[step - 1] ?? null) : null;

  const detected = [
    OCCASION_LABEL[hints.occasion],
    hints.title && `"${hints.title}"`,
    hints.subtitle,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section className="wizard card" aria-label={title}>
      <header className="wizard-head">
        <p className="wizard-kicker">{title}</p>
        <p className="wizard-count" aria-hidden="true">
          {step + 1} of {total}
        </p>
        <ol className="wizard-dots" aria-label={`Step ${step + 1} of ${total}`}>
          {Array.from({ length: total }, (_, i) => (
            <li key={i} className={i === step ? 'is-current' : i < step ? 'is-done' : ''} />
          ))}
        </ol>
      </header>

      {question === null ? (
        <div className="wizard-step">
          <h2>What's this for?</h2>
          <p className="muted">
            Optional. A few words help us pick titles, captions and a fitting style. It stays on
            this device.
          </p>
          <label className="visually-hidden" htmlFor="context-input">
            What's this for?
          </label>
          <textarea
            id="context-input"
            className="context-input"
            rows={2}
            maxLength={200}
            placeholder="e.g. Riya's 21st birthday weekend in Goa"
            value={context}
            onChange={(e) => setContext(e.target.value)}
          />
          {context.trim() && detected && (
            <p className="context-detected">
              <span className="muted">We'll use:</span> {detected}
            </p>
          )}
        </div>
      ) : (
        <div className="wizard-step" role="radiogroup" aria-labelledby={`q-${question.id}`}>
          <h2 id={`q-${question.id}`}>{question.title}</h2>
          {question.help && <p className="muted">{question.help}</p>}
          <div className={`choice-grid${question.compact ? ' is-compact' : ''}`}>
            {question.options.map((o) => {
              const selected = answers[question.id] === o.value;
              return (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`choice${selected ? ' is-selected' : ''}`}
                  onClick={() => onAnswer(question.id, o.value)}
                >
                  <span className="choice-label">{o.label}</span>
                  {o.hint && <span className="choice-hint">{o.hint}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <footer className="wizard-actions">
        <button type="button" className="btn btn-ghost" onClick={back}>
          Back
        </button>
        <div className="wizard-actions-right">
          {!isLast && (
            <button type="button" className="btn" onClick={onDone}>
              Skip to results
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={next}>
            {isLast ? doneLabel : 'Next'}
          </button>
        </div>
      </footer>
    </section>
  );
}
