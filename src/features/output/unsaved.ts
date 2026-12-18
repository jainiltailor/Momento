import { useEffect } from 'react';
import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';

interface UnsavedState {
  /** Outputs made but not downloaded yet, by module. */
  pending: Record<string, boolean>;
  mark: (module: string, unsaved: boolean) => void;
}

export const useUnsaved = create<UnsavedState>((set) => ({
  pending: {},
  mark: (module, unsaved) => set((s) => ({ pending: { ...s.pending, [module]: unsaved } })),
}));

onStartOver(() => useUnsaved.setState({ pending: {} }));

/** Warn before leaving the page while something made here hasn't been downloaded. */
export function useLeaveWarning() {
  const any = useUnsaved((s) => Object.values(s.pending).some(Boolean));
  useEffect(() => {
    if (!any) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [any]);
}
