import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  onReset: () => void;
}

interface State {
  error: Error | null;
}

/** Catches a crash in a screen and offers a way back instead of a blank page. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Momento crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="screen" role="alert">
        <h1 className="screen-title">Something went wrong</h1>
        <p className="lead">
          This screen ran into a problem. Your photos are still loaded; you can go back and try
          again.
        </p>
        <p className="muted">
          If it keeps happening, the device may be low on memory: try fewer or smaller photos and
          videos, or close other tabs.
        </p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            this.setState({ error: null });
            this.props.onReset();
          }}
        >
          Back to the start
        </button>
      </main>
    );
  }
}
