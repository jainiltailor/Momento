import { useEffect } from 'react';
import { Header } from '../components/Header.tsx';
import { AlbumScreen } from '../features/album/AlbumScreen.tsx';
import { AnalysisBadges, AnalysisStatus } from '../features/analysis/AnalysisStatus.tsx';
import { startAnalysisSync } from '../features/analysis/store.ts';
import { ChooseScreen } from '../features/create/ChooseScreen.tsx';
import { LibraryScreen } from '../features/media/LibraryScreen.tsx';
import { useMedia } from '../features/media/store.ts';
import { useLeaveWarning } from '../features/output/unsaved.ts';
import { PostScreen } from '../features/post/PostScreen.tsx';
import { StoryScreen } from '../features/story/StoryScreen.tsx';
import { HomeScreen } from './HomeScreen.tsx';
import { useScreen } from './screens.ts';
import { startOver } from './session.ts';

export function App() {
  const screen = useScreen((s) => s.screen);
  const go = useScreen((s) => s.go);
  const hasMedia = useMedia((s) => s.items.length > 0);
  const reading = useMedia((s) => s.pending > 0);
  const hasPhotos = useMedia((s) =>
    s.items.some((i) => i.kind === 'image' && i.status === 'ready'),
  );

  useEffect(() => startAnalysisSync(), []);
  useLeaveWarning();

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
      {screen === 'home' && <HomeScreen onStart={() => go(hasMedia ? 'create' : 'library')} />}
      {screen === 'library' && (
        <LibraryScreen
          status={<AnalysisStatus />}
          renderBadges={(item) => <AnalysisBadges item={item} />}
          actions={
            <button
              type="button"
              className="btn btn-primary"
              disabled={reading || !hasPhotos}
              onClick={() => go('create')}
            >
              {reading ? 'Reading files…' : 'Continue'}
            </button>
          }
        />
      )}
      {screen === 'create' && (
        <ChooseScreen onBack={() => go('library')} onChoose={(id) => go(id)} />
      )}
      {screen === 'post' && <PostScreen onBack={() => go('create')} />}
      {screen === 'album' && <AlbumScreen onBack={() => go('create')} />}
      {screen === 'story' && <StoryScreen onBack={() => go('create')} />}
      <footer className="app-footer">
        <p>Momento runs entirely in your browser. No uploads, no storage, no tracking.</p>
      </footer>
    </div>
  );
}
