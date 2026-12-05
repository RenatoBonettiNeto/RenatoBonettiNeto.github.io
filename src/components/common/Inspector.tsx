import type { CSSProperties, ReactNode, Ref } from 'react';
import { Pause, Play } from 'lucide-react';
import {
  inspectorDelay,
  inspectorTiming,
  setInspectorOn,
  useInspection,
  useInspectorOn,
} from '../../hooks/useInspection';
import { Tooltip } from './Tooltip';

/** Texto entre aspas simples, como no código de um teste. */
export const quoted = (text: string) => `'${text.replace(/[\\']/g, '\\$&')}'`;

type Inspection = {
  /** Locator do Playwright que encontra exatamente o alvo destacado. */
  locator: string;
  /** Asserção verdadeira sobre o alvo, exibida como aprovada. */
  assertion: string;
};

/**
 * Destaque decorativo no estilo do inspetor do Playwright: contorna o alvo e
 * mostra o locator e a asserção aprovada. A animação é só CSS e dura menos de
 * 5 s; o destaque fica ao lado do alvo, com `aria-hidden` e sem bloquear
 * cliques, e some com `prefers-reduced-motion`.
 */
export function InspectTarget({
  run,
  step = 0,
  block = false,
  ref,
  locator,
  assertion,
  children,
}: Inspection & {
  /** Número da inspeção (0: nenhuma ainda); cada valor novo reinicia o destaque. */
  run: number;
  /** Ordem do destaque dentro da inspeção. */
  step?: number;
  /** Alvo de bloco, como um título; por padrão, em linha (botão, link). */
  block?: boolean;
  ref?: Ref<HTMLElement>;
  children: ReactNode;
}) {
  const content = (
    <>
      {children}
      {run > 0 && (
        <span
          key={run}
          className="inspector"
          data-testid="inspector"
          aria-hidden="true"
          style={
            {
              '--inspect-delay': `${inspectorDelay(step)}ms`,
              '--inspect-duration': `${inspectorTiming.duration}ms`,
            } as CSSProperties
          }
        >
          <span className="inspector-tags">
            <span className="inspector-locator">{locator}</span>
            <span className="inspector-check">✓ {assertion}</span>
          </span>
        </span>
      )}
    </>
  );
  return block ? (
    <div ref={ref as Ref<HTMLDivElement>} className="inspect-target">
      {content}
    </div>
  ) : (
    <span ref={ref as Ref<HTMLSpanElement>} className="inspect-target">
      {content}
    </span>
  );
}

/** Alvo com inspeção própria: toca ao entrar na tela e ao navegar até `hash`. */
export function Inspected({
  hash,
  block,
  locator,
  assertion,
  children,
}: Inspection & { hash: string; block?: boolean; children: ReactNode }) {
  const { ref, run } = useInspection<HTMLElement>({ hash });
  return (
    <InspectTarget
      ref={ref}
      run={run}
      block={block}
      locator={locator}
      assertion={assertion}
    >
      {children}
    </InspectTarget>
  );
}

/**
 * Pausa ou retoma todas as inspeções; a escolha fica salva no navegador.
 * Botão só com ícone: o nome ("Pausar inspetor" ou "Retomar inspetor") é o
 * texto do tooltip, exibido no hover e no foco.
 */
export function InspectorToggle({ className }: { className?: string }) {
  const on = useInspectorOn();
  const Icon = on ? Pause : Play;
  return (
    <span className={['inspector-toggle', className].filter(Boolean).join(' ')}>
      <Tooltip text={on ? 'Pausar inspetor' : 'Retomar inspetor'} labels>
        <button type="button" onClick={() => setInspectorOn(!on)}>
          <Icon size={17} aria-hidden="true" />
        </button>
      </Tooltip>
    </span>
  );
}
