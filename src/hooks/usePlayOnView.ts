import { useCallback, useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../utils/motion';

/**
 * - `static`: sem animação (HTML pré-renderizado, sem JavaScript, movimento
 *   reduzido ou após o usuário interagir);
 * - `waiting`: animação preparada e parada no início, fora da tela;
 * - `playing`: o bloco entrou na tela e a animação está rodando.
 */
export type Playback = 'static' | 'waiting' | 'playing';

/**
 * Inicia a animação de um bloco quando ele entra na tela. Começa em `static`,
 * igual ao HTML pré-renderizado, então a hidratação não diverge.
 */
export function usePlayOnView<T extends Element>() {
  const ref = useRef<T>(null);
  const observer = useRef<IntersectionObserver>(null);
  const [playback, setPlayback] = useState<Playback>('static');

  useEffect(() => {
    const node = ref.current;
    if (
      !node ||
      typeof IntersectionObserver === 'undefined' ||
      prefersReducedMotion()
    )
      return;
    const current = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return setPlayback('waiting');
        setPlayback('playing');
        current.disconnect();
      },
      // Começa quando o topo do bloco passa de 80% da altura da tela.
      { rootMargin: '0px 0px -20% 0px' },
    );
    observer.current = current;
    current.observe(node);
    return () => current.disconnect();
  }, []);

  /** Interrompe a animação (por exemplo, quando o usuário escolhe uma etapa). */
  const stop = useCallback(() => {
    observer.current?.disconnect();
    setPlayback('static');
  }, []);

  return { ref, playback, stop };
}
