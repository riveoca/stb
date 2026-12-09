import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { startOverlay } from './platform/overlay';

const root = document.getElementById('root');
if (root === null) throw new Error('#root missing from index.html');
document.body.style.margin = '0';
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
void startOverlay();
