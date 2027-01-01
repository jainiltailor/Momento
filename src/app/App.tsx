import { Suspense, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from '../components/ErrorBoundary.tsx';
import { Header } from '../components/Header.tsx';
import { AnalysisBadges, AnalysisStatus } from '../features/analysis/AnalysisStatus.tsx';
import { startAnalysisSync } from '../features/analysis/store.ts';
import { ChooseScreen } from '../features/create/ChooseScreen.tsx';
import { isIosBrowser, useInstall } from './install.ts';
import { ModuleTabs } from '../features/create/ModuleTabs.tsx';
import { LibraryScreen } from '../features/media/LibraryScreen.tsx';
import { useMedia } from '../features/media/store.ts';
import { useLeaveWarning } from '../features/output/unsaved.ts';
import { useCrop } from '../features/crop/store.ts';
import { HomeScreen } from './HomeScreen.tsx';
import { connectHistory } from './history.ts';
import { lazyScreen, renewScreens } from './lazyScreen.ts';
import { useScreen } from './screens.ts';
import { startOver } from './session.ts';
import { Toasts } from './Toasts.tsx';

// The output modules are loaded on first use, keeping the first load small.
const PostScreen = lazyScreen(() =>
  import('../features/post/PostScreen.tsx').then((m) => m.PostScreen),
);
const AlbumScreen = lazyScreen(() =>
  import('../features/album/AlbumScreen.tsx').then((m) => m.AlbumScreen),
);
const ImageScreen = lazyScreen(() =>
  import('../features/image/ImageScreen.tsx').then((m) => m.ImageScreen),
);
const StampsScreen = lazyScreen(() =>
  import('../features/stamps/StampsScreen.tsx').then((m) => m.StampsScreen),
);
const JournalScreen = lazyScreen(() =>
  import('../features/journal/JournalScreen.tsx').then((m) => m.JournalScreen),
);
const CropDialog = lazyScreen(() =>
  import('../features/crop/CropDialog.tsx').then((m) => m.CropDialog),
);
const StoryScreen = lazyScreen(() =>
  import('../features/story/StoryScreen.tsx').then((m) => m.StoryScreen),
);

/**
 * Shown when the browser offers to install Momento as an app (Android,
 * desktop Chrome and Edge). iPhones have no install prompt, so there the
 * button explains Share > Add to Home Screen.
 */
function InstallButton() {
  const { prompt, installed, install } = useInstall();
  const [ios] = useState(isIosBrowser);
  const dialog = useRef<HTMLDialogElement>(null);
  if (installed) return null;
  if (prompt)
    return (
      <button
        type="button"
        className="btn btn-sm btn-ghost"
        onClick={() => void install()}
        title="Opens in its own window and works offline after the first use"
      >
        Install app
      </button>
    );
  if (!ios) return null;
  return (
    <>
      <button
        type="button"
        className="btn btn-sm btn-ghost"
        onClick={() => dialog.current?.showModal()}
      >
        Add to Home Screen
      </button>
      <dialog ref={dialog} className="ios-install card" aria-labelledby="ios-install-title">
        <h2 id="ios-install-title">Add Momento to your Home Screen</h2>
        <ol>
          <li>
            In Safari, tap the <strong>Share</strong> button (the square with an arrow, at the
            bottom or top of the screen).
          </li>
          <li>
            Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
          </li>
          <li>Open Momento from its new icon: it fills the screen and works offline.</li>
        </ol>
        <p className="muted">In Chrome on iPhone, the Share button is in the address bar.</p>
        <button type="button" className="btn btn-primary" onClick={() => dialog.current?.close()}>
          Got it
        </button>
      </dialog>
    </>
  );
}

export function App() {
  const screen = useScreen((s) => s.screen);
  const go = useScreen((s) => s.go);
  const hasMedia = useMedia((s) => s.items.length > 0);
  const cropping = useCrop((s) => s.ids.length > 0);
  const reading = useMedia((s) => s.pending > 0);
  const hasPhotos = useMedia((s) =>
    s.items.some((i) => i.kind === 'image' && i.status === 'ready'),
  );
  const mainRef = useRef<HTMLDivElement>(null);
  const firstScreen = useRef(true);

  useEffect(() => startAnalysisSync(), []);
  useEffect(() => connectHistory(), []);
  useLeaveWarning();

  // Move focus to the new screen's heading, so keyboard and screen reader users start at the top.
  useEffect(() => {
    if (firstScreen.current) {
      firstScreen.current = false;
      return;
    }
    // Lazy screens may render a moment later.
    const id = window.setTimeout(() => {
      const heading = mainRef.current?.querySelector<HTMLElement>('h1');
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, [screen]);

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
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header
        onHome={() => go('home')}
        right={
          <>
            <InstallButton />
            {hasMedia && (
              <button type="button" className="btn btn-sm" onClick={confirmStartOver}>
                Start over
              </button>
            )}
          </>
        }
      />
      <div id="main" ref={mainRef} className="app-main">
        {(screen === 'create' ||
          screen === 'post' ||
          screen === 'album' ||
          screen === 'story' ||
          screen === 'image' ||
          screen === 'stamps' ||
          screen === 'journal') && <ModuleTabs current={screen} onGo={go} />}
        <ErrorBoundary
          key={screen}
          onReset={() => go(hasMedia ? 'create' : 'home')}
          onRetry={renewScreens}
        >
          <Suspense fallback={<main className="screen muted">Loading…</main>}>
            {screen === 'home' && (
              <HomeScreen onStart={() => go(hasMedia ? 'create' : 'library')} />
            )}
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
            {screen === 'image' && <ImageScreen onBack={() => go('create')} />}
            {screen === 'stamps' && <StampsScreen onBack={() => go('create')} />}
            {screen === 'journal' && <JournalScreen onBack={() => go('create')} />}
          </Suspense>
        </ErrorBoundary>
      </div>
      {cropping && (
        <Suspense fallback={null}>
          <CropDialog />
        </Suspense>
      )}
      <Toasts />
      <footer className="app-footer">
        <p>Your photos stay in your browser: never uploaded, never stored. No tracking.</p>
      </footer>
    </div>
  );
}
