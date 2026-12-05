import { useEffect, useRef, useState } from 'react';
import { useInspectorOn } from '../../hooks/useInspection';
import { checkMark } from '../../utils/checkMark';
import { prefersReducedMotion } from '../../utils/motion';
import { navigationEvent, type NavigationDetail } from '../../utils/navigation';
import type * as Simulation from '../../utils/swarm';

/**
 * - `waiting`: agentes espalhados, esperando a seção aparecer;
 * - `moving`: procurando o lugar (ou fugindo do ponteiro);
 * - `settled`: o ✓ pronto, sem nenhum quadro sendo desenhado.
 */
type Phase = 'waiting' | 'moving' | 'settled';

const points = checkMark.points
  .map(([x, y]) => `${x * 100},${y * 100}`)
  .join(' ');
const cell = 100 / checkMark.grid;
/** Quanto o empurrão de um toque dura depois de o dedo sair, em ms. */
const touchHold = 300;
const dot = cell * checkMark.dot;

/** O canvas tem desenho 2D? (Sem ele, fica o ✓ estático.) */
function canDraw() {
  try {
    return Boolean(document.createElement('canvas').getContext('2d'));
  } catch {
    return false;
  }
}

/**
 * "Do caos ao ✓": agentes espalhados pelo Contato, vermelhos como bugs, saem
 * do caos e formam um ✓ verde quando a seção aparece. Depois param; o
 * ponteiro os espalha e eles voltam, como num reteste. Decorativo.
 *
 * O ✓ estático (SVG) vem no HTML e fica sem JavaScript, com movimento reduzido
 * ou com o inspetor pausado. A simulação (utils/swarm) só é baixada quando o
 * Contato se aproxima da tela.
 */
export function ContactCheck() {
  const slot = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const simulation = useRef<typeof Simulation>(null);
  const on = useInspectorOn();
  const [loaded, setLoaded] = useState(false);
  const live = loaded && on;

  // Baixa a simulação quando o Contato fica a menos de 600px da tela.
  useEffect(() => {
    const node = slot.current;
    if (
      !node ||
      !on ||
      loaded ||
      typeof IntersectionObserver === 'undefined' ||
      prefersReducedMotion()
    )
      return;
    let cancelled = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        if (!canDraw()) return;
        import('../../utils/swarm')
          .then((module) => {
            if (cancelled) return;
            simulation.current = module;
            setLoaded(true);
          })
          // Sem a simulação, o ✓ estático continua no lugar.
          .catch(() => undefined);
      },
      { rootMargin: '0px 0px 600px 0px' },
    );
    observer.observe(node);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [on, loaded]);

  useEffect(() => {
    const node = slot.current;
    const surface = canvas.current;
    const module = simulation.current;
    const section = node?.closest('section');
    const context = surface?.getContext('2d');
    if (!live || !node || !surface || !module || !section || !context) return;
    const { Swarm, createRandom, drawSwarm, swarmTiming } = module;

    function layout() {
      const area = surface!.getBoundingClientRect();
      const target = node!.getBoundingClientRect();
      const size = Math.min(target.width, target.height);
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      surface!.width = Math.round(area.width * ratio);
      surface!.height = Math.round(area.height * ratio);
      context!.setTransform(ratio, 0, 0, ratio, 0, 0);
      return {
        bounds: { width: area.width, height: area.height },
        box: {
          x: target.left - area.left + (target.width - size) / 2,
          y: target.top - area.top + (target.height - size) / 2,
          size,
        },
      };
    }

    const first = layout();
    const swarm = new Swarm(first.bounds, first.box, createRandom(Date.now()));
    let phase: Phase = 'waiting';
    let visible = false;
    let frame = 0;
    let last = 0;
    let pending = 0;

    function show(next: Phase) {
      phase = next;
      node!.dataset.swarm = next;
    }

    // Passos fixos da simulação a cada quadro; para quando nada se move.
    function tick(time: number) {
      frame = 0;
      pending += Math.min(time - (last || time), 50);
      last = time;
      let moving = true;
      while (moving && pending >= swarmTiming.step) {
        moving = swarm.step(swarmTiming.step);
        pending -= swarmTiming.step;
      }
      drawSwarm(context!, swarm);
      if (!moving) {
        show('settled');
        last = pending = 0;
      } else if (visible) frame = requestAnimationFrame(tick);
      else last = 0;
    }

    function wake() {
      if (!frame && visible && phase === 'moving')
        frame = requestAnimationFrame(tick);
    }

    let lift = 0;

    function point(event: PointerEvent) {
      if (phase === 'waiting') return;
      window.clearTimeout(lift);
      const area = surface!.getBoundingClientRect();
      swarm.disturb({
        x: event.clientX - area.left,
        y: event.clientY - area.top,
      });
      show('moving');
      wake();
    }

    function leave() {
      swarm.disturb(null);
      show('moving');
      wake();
    }

    function release(event: PointerEvent) {
      if (phase === 'waiting') return;
      window.clearTimeout(lift);
      // O mouse continua sobre a seção depois do clique.
      if (event.pointerType === 'mouse') {
        if (event.type !== 'pointerup') leave();
        return;
      }
      // Um toque rápido termina antes do próximo quadro: o empurrão dura um
      // instante depois de o dedo sair, para o toque espalhar os agentes.
      lift = window.setTimeout(leave, touchHold);
    }

    // O menu (ou um link) leva ao Contato: os agentes se espalham e voltam.
    function onNavigate(event: Event) {
      const { pathname, hash } = (event as CustomEvent<NavigationDetail>)
        .detail;
      if (pathname !== '/' || hash !== '#contact' || phase === 'moving') return;
      swarm.scatter();
      show('moving');
      drawSwarm(context!, swarm);
      wake();
    }

    // Começa quando o topo da seção passa de 80% da altura da tela; fora dela, pausa.
    const view = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (!visible) {
          cancelAnimationFrame(frame);
          frame = 0;
          last = 0;
          return;
        }
        if (phase === 'waiting') {
          swarm.elapsed = 0;
          show('moving');
        }
        wake();
      },
      { rootMargin: '0px 0px -20% 0px' },
    );
    view.observe(section);

    const resize =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(() => {
            const next = layout();
            swarm.resize(next.bounds, next.box);
            drawSwarm(context, swarm);
            if (!swarm.settled && phase === 'settled') show('moving');
            wake();
          });
    resize?.observe(section);

    section.addEventListener('pointermove', point, { passive: true });
    section.addEventListener('pointerdown', point, { passive: true });
    section.addEventListener('pointerleave', release);
    section.addEventListener('pointerup', release);
    section.addEventListener('pointercancel', release);
    window.addEventListener(navigationEvent, onNavigate);
    show('waiting');
    drawSwarm(context, swarm);

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(lift);
      view.disconnect();
      resize?.disconnect();
      section.removeEventListener('pointermove', point);
      section.removeEventListener('pointerdown', point);
      section.removeEventListener('pointerleave', release);
      section.removeEventListener('pointerup', release);
      section.removeEventListener('pointercancel', release);
      window.removeEventListener(navigationEvent, onNavigate);
      delete node.dataset.swarm;
    };
  }, [live]);

  return (
    <>
      {live && (
        <canvas
          ref={canvas}
          className="contact-swarm"
          data-testid="swarm"
          aria-hidden="true"
        />
      )}
      <div
        ref={slot}
        className="contact-check"
        data-testid="contact-check"
        data-live={live ? '' : undefined}
        aria-hidden="true"
      >
        <svg viewBox="0 0 100 100" focusable="false">
          <defs>
            <pattern
              id="contact-check-dots"
              width={cell}
              height={cell}
              patternUnits="userSpaceOnUse"
            >
              <rect
                x={(cell - dot) / 2}
                y={(cell - dot) / 2}
                width={dot}
                height={dot}
              />
            </pattern>
          </defs>
          <polyline
            points={points}
            fill="none"
            stroke="url(#contact-check-dots)"
            strokeWidth={checkMark.thickness * 100}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </>
  );
}
