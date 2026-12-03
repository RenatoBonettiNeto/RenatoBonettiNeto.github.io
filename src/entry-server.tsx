import { StrictMode, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { createPath, Router, type Navigator } from 'react-router-dom';
import App from './App';
import {
  contentFiles,
  parsePortfolio,
  type ContentFiles,
} from './services/content';
import { contentVersion } from './utils/content';

export { contentFiles };

// Mesma regra de href do HashRouter (`#` + caminho, sem <base>): os links do
// HTML pré-renderizado precisam ser idênticos aos do cliente, porque a
// hidratação não corrige atributos e `/projects/…` daria 404 no GitHub Pages.
const hashNavigator: Navigator = {
  createHref: (to) => `#${typeof to === 'string' ? to : createPath(to)}`,
  go: () => {},
  push: () => {},
  replace: () => {},
};

/** Roteador estático da Home; renderiza um único `<Router>`, como o HashRouter. */
function HomeRouter({ children }: { children?: ReactNode }) {
  return (
    <Router location="/" navigator={hashNavigator} static>
      {children}
    </Router>
  );
}

/** Gera o HTML da Home com os dados publicados e a versão usada para decidir a hidratação. */
export function render(files: ContentFiles) {
  const data = parsePortfolio(files);
  return {
    version: contentVersion(data),
    html: renderToString(
      <StrictMode>
        <App initial={{ status: 'ready', data }} Router={HomeRouter} />
      </StrictMode>,
    ),
  };
}
