import { useEffect, useState } from 'react';
import { loadPortfolio } from '../services/content';
import type { PortfolioData } from '../types/content';

export type ContentState =
  | { status: 'loading' }
  | { status: 'ready'; data: PortfolioData }
  | { status: 'error' };

/** `initial` informa um resultado já obtido (pré-renderização), evitando nova busca na primeira tentativa. */
export function usePortfolio(attempt: number, initial?: ContentState) {
  const [state, setState] = useState<ContentState>(
    initial ?? { status: 'loading' },
  );
  useEffect(() => {
    if (initial && attempt === 0) return;
    const controller = new AbortController();
    loadPortfolio(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ status: 'ready', data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error('Falha ao carregar o portfólio.', error);
          setState({ status: 'error' });
        }
      });
    return () => controller.abort();
  }, [attempt, initial]);
  return state;
}
