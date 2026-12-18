import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';
import { parseContext, type ContextHints } from '../context/context.ts';

interface ProjectState {
  /** The optional "What's this for?" text, shared by every module. */
  context: string;
  hints: ContextHints;
  setContext: (text: string) => void;
  reset: () => void;
}

export const useProject = create<ProjectState>((set) => ({
  context: '',
  hints: parseContext(''),
  setContext: (context) => set({ context, hints: parseContext(context) }),
  reset: () => set({ context: '', hints: parseContext('') }),
}));

onStartOver(() => useProject.getState().reset());
