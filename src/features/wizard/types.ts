export interface Choice<V extends string = string> {
  value: V;
  label: string;
  hint?: string;
}

export interface Question<V extends string = string> {
  id: string;
  title: string;
  help?: string;
  /** Ask only when this is true of the answers so far. */
  when?: (answers: Answers) => boolean;
  /** Short answers (numbers): smaller choices, more to a row. */
  compact?: boolean;
  options: ReadonlyArray<Choice<V>>;
}

export type Answers = Record<string, string>;

/** Answers with defaults filled in for anything not answered yet. */
export function withDefaults(
  questions: readonly Question[],
  answers: Answers,
  defaults: Answers,
): Answers {
  const out: Answers = {};
  for (const q of questions) out[q.id] = answers[q.id] ?? defaults[q.id] ?? q.options[0]!.value;
  return out;
}
