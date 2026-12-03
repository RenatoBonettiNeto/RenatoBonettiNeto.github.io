import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import './styles/index.css';
import App from './App';
import type { ContentState } from './hooks/usePortfolio';
import { loadPortfolio } from './services/content';
import {
  canonicalSectionHash,
  contentVersion,
  isHomeHash,
} from './utils/content';

// Accept the brief's plain anchors as well as HashRouter's canonical /#/#section.
const sectionHash = canonicalSectionHash(window.location.hash);
if (sectionHash)
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}${window.location.search}${sectionHash}`,
  );

const container = document.getElementById('root')!;
// Presente apenas no build: versão dos dados usados para pré-renderizar a Home.
const prerendered = container.dataset.contentVersion;

function renderFromScratch(initial?: ContentState) {
  container.replaceChildren();
  delete document.documentElement.dataset.route;
  createRoot(container).render(
    <StrictMode>
      <App initial={initial} />
    </StrictMode>,
  );
}

if (!prerendered || !isHomeHash(window.location.hash)) renderFromScratch();
else
  // O HTML pronto continua visível enquanto os JSONs carregam (carga atômica).
  loadPortfolio().then(
    (data) => {
      const initial = { status: 'ready', data } as const;
      if (
        contentVersion(data) === prerendered &&
        isHomeHash(window.location.hash)
      )
        hydrateRoot(
          container,
          <StrictMode>
            <App initial={initial} />
          </StrictMode>,
        );
      // Dados diferentes do build, ou a rota mudou durante a carga.
      else renderFromScratch(initial);
    },
    (error: unknown) => {
      console.error('Falha ao carregar o portfólio.', error);
      renderFromScratch({ status: 'error' });
    },
  );
