import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import { setupInstall } from './app/install.ts';
import { installMemoryShedding } from './lib/memory.ts';

setupInstall();
installMemoryShedding();
import '@fontsource-variable/inter';
import '@fontsource-variable/fraunces';
import './styles.css';
import './theme.css';
import './responsive.css';

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root is missing from index.html');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
