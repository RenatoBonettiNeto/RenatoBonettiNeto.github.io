import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { prefersReducedMotion } from '../utils/motion';
import { navigationEvent, type NavigationDetail } from '../utils/navigation';

/** Ritmo do inspetor, em milissegundos. */
export const inspectorTiming = {
  /** Espera até o primeiro destaque de uma inspeção. */
  delay: 500,
  /** Intervalo entre destaques da mesma inspeção (na Hero, título e botão). */
  step: 2100,
  /** Duração de um destaque. */
  duration: 2200,
  /** Na Hero, tempo entre o início de duas inspeções seguidas. */
  cycle: 6000,
};

/** Instante em que começa o destaque de ordem `step` (0, 1…). */
export const inspectorDelay = (step: number) =>
  inspectorTiming.delay + step * inspectorTiming.step;

// Mesma chave lida pelo script do <head> em index.html, antes da primeira pintura.
const storageKey = 'inspector';
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** A preferência vale para a página toda, em `html[data-inspector='off']`. */
function isInspectorOn() {
  return document.documentElement.dataset.inspector !== 'off';
}

/**
 * Indica se o inspetor está ligado. No servidor e na hidratação vale "ligado";
 * se a visita anterior o pausou, o React corrige logo depois, sem divergência.
 */
export function useInspectorOn() {
  return useSyncExternalStore(subscribe, isInspectorOn, () => true);
}

/** Liga ou pausa todas as inspeções e guarda a escolha para as próximas visitas. */
export function setInspectorOn(on: boolean) {
  const root = document.documentElement;
  if (on) delete root.dataset.inspector;
  else root.dataset.inspector = 'off';
  try {
    if (on) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, 'off');
  } catch {
    // Sem acesso ao armazenamento, a escolha vale só para esta visita.
  }
  listeners.forEach((listener) => listener());
}

type InspectionOptions = {
  /** Destino que reinicia a inspeção: `''` (topo da Home) ou `#id` da seção. */
  hash: string;
  /** Destaques em sequência na mesma inspeção. */
  steps?: number;
  /** Repete a cada `inspectorTiming.cycle` enquanto o bloco está na tela. */
  loop?: boolean;
  /** Já começa tocando: os destaques vêm no HTML pré-renderizado. */
  initial?: boolean;
};

/**
 * Decide quando um bloco é inspecionado: ao entrar na tela, ao voltar a ela e
 * ao chegar ao destino `hash` pela navegação (menu, logo, "Voltar ao início"),
 * mesmo que o bloco já esteja visível. `run` numera as inspeções (0: nenhuma);
 * cada valor novo recria os destaques e reinicia a animação CSS.
 */
export function useInspection<T extends Element>({
  hash,
  steps = 1,
  loop = false,
  initial = false,
}: InspectionOptions) {
  const ref = useRef<T>(null);
  const [run, setRun] = useState(initial ? 1 : 0);

  useEffect(() => {
    const node = ref.current;
    if (
      !node ||
      typeof IntersectionObserver === 'undefined' ||
      prefersReducedMotion()
    )
      return;
    const length = inspectorDelay(steps - 1) + inspectorTiming.duration;
    let startedAt = initial ? Date.now() : Number.NEGATIVE_INFINITY;
    let visible = false;
    let timer: number | undefined;

    // Agenda a próxima inspeção, um ciclo depois do início da anterior.
    function schedule() {
      window.clearTimeout(timer);
      if (loop && visible && isInspectorOn())
        timer = window.setTimeout(
          play,
          startedAt + inspectorTiming.cycle - Date.now(),
        );
    }

    function play() {
      const now = Date.now();
      // Uma inspeção em andamento não recomeça por cima de si mesma.
      if (
        isInspectorOn() &&
        !prefersReducedMotion() &&
        now - startedAt >= length
      ) {
        startedAt = now;
        setRun((value) => value + 1);
      }
      schedule();
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        const entering = entry.isIntersecting && !visible;
        visible = entry.isIntersecting;
        if (entering) play();
        else schedule();
      },
      // Como nos cards "Na prática": conta quando passa de 80% da altura da tela.
      { rootMargin: '0px 0px -20% 0px' },
    );
    observer.observe(node);

    function onNavigate(event: Event) {
      const { pathname, hash: target } = (
        event as CustomEvent<NavigationDetail>
      ).detail;
      if (pathname === '/' && target === hash) play();
    }
    window.addEventListener(navigationEvent, onNavigate);

    // Retomar reinicia o que está na tela; pausar cancela a próxima repetição.
    const unsubscribe = subscribe(() => (visible ? play() : schedule()));

    return () => {
      observer.disconnect();
      window.removeEventListener(navigationEvent, onNavigate);
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, [hash, steps, loop, initial]);

  return { ref, run };
}
