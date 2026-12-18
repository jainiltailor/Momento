import { useEffect } from 'react';
import { Header } from '../components/Header.tsx';
import { AnalysisBadges, AnalysisStatus } from '../features/analysis/AnalysisStatus.tsx';
import { startAnalysisSync } from '../features/analysis/store.ts';
import { LibraryScreen } from '../features/media/LibraryScreen.tsx';
import { useMedia } from '../features/media/store.ts';
import { HomeScreen } from './HomeScreen.tsx';
import { useScreen } from './screens.ts';
import { startOver } from './session.ts';

export function App() {
  const screen = useScreen((s) => s.screen);
  const go = useScreen((s) => s.go);
  const hasMedia = useMedia((s) => s.items.length > 0);

  useEffect(() => startAnalysisSync(), []);

  const confirmStartOver = () => {
    if (
      window.confirm(
        'Start over? All selected photos, videos and anything you made will be cleared.',
      )
    ) {
      startOver();
      go('home');
    }
  };

  return (
    <div className="app">
      <Header
        onHome={() => go('home')}
        right={
          hasMedia && (
            <button type="button" className="btn btn-sm" onClick={confirmStartOver}>
              Start over
            </button>
          )
        }
      />
      {screen === 'home' && <HomeScreen onStart={() => go('library')} />}
      {screen === 'library' && (
        <LibraryScreen
          status={<AnalysisStatus />}
          renderBadges={(item) => <AnalysisBadges item={item} />}
        />
      )}
      <footer className="app-footer">
        <p>Momento runs entirely in your browser. No uploads, no storage, no tracking.</p>
      </footer>
    </div>
  );
}
