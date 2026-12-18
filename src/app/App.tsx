import { Header } from '../components/Header.tsx';
import { HomeScreen } from './HomeScreen.tsx';
import { useScreen } from './screens.ts';

export function App() {
  const screen = useScreen((s) => s.screen);
  const go = useScreen((s) => s.go);

  return (
    <div className="app">
      <Header onHome={() => go('home')} />
      {screen === 'home' && <HomeScreen />}
      <footer className="app-footer">
        <p>Momento runs entirely in your browser. No uploads, no storage, no tracking.</p>
      </footer>
    </div>
  );
}
