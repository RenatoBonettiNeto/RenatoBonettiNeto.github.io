import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import './styles/index.css';
import App from './App';
import { canonicalSectionHash } from './utils/content';

// Accept the brief's plain anchors as well as HashRouter's canonical /#/#section.
const sectionHash = canonicalSectionHash(window.location.hash);
if (sectionHash)
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}${window.location.search}${sectionHash}`,
  );
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
