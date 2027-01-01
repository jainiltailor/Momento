import { Component, type ErrorInfo, type ReactNode } from 'react';
import { isMissingCode } from '../app/lazyScreen.ts';

interface Props {
  children: ReactNode;
  onReset: () => void;
  /** Before trying a screen again whose code didn't arrive. */
  onRetry?: () => void;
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

  /** The screen's code couldn't be fetched: the photos are fine, so say that and offer another try. */
  missingCode() {
    return (
      <main className="screen" role="alert">
        <h1 className="screen-title">This page didn’t load</h1>
        <p className="lead">
          Your photos and everything you made are still here. Check your internet connection, then
          try again.
        </p>
        <p className="muted">
          If it still doesn’t load, Momento was probably updated while you had it open. Download
          what you have made from the other tabs first: reloading gets the new version, but clears
          your photos.
        </p>
        <div className="create-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              this.props.onRetry?.();
              this.setState({ error: null });
            }}
          >
            Try again
          </button>
          <button type="button" className="btn" onClick={() => window.location.reload()}>
            Reload Momento
          </button>
        </div>
      </main>
    );
  }

  render() {
    if (!this.state.error) return this.props.children;
    if (isMissingCode(this.state.error)) return this.missingCode();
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
