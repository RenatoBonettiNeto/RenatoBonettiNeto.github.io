import {
  Fragment,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
} from 'react';
import {
  Braces,
  Bug,
  CircleCheck,
  Database,
  Send,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { PortfolioData, PracticeCase } from '../../types/content';
import { usePlayOnView, type Playback } from '../../hooks/usePlayOnView';
import {
  staggerLines,
  terminalTiming,
  typeCommand,
  typeLines,
  type TypedLine,
} from '../../utils/terminal';
import { Section } from '../common/Section';

type Stage = 'bug' | 'fix' | 'retest';
type Fix = NonNullable<PracticeCase['fix']>;

const stages: { id: Stage; label: string; icon: LucideIcon; status: string }[] =
  [
    { id: 'bug', label: 'Bug', icon: Bug, status: '✗ bug encontrado' },
    {
      id: 'fix',
      label: 'Correção',
      icon: Wrench,
      status: '● correção aplicada',
    },
    {
      id: 'retest',
      label: 'Reteste',
      icon: CircleCheck,
      status: '✓ reteste aprovado',
    },
  ];
const kindIcons: Record<PracticeCase['kind'], LucideIcon> = {
  bug: Bug,
  test: Braces,
  sql: Database,
  api: Send,
};
const resultSymbols = { passed: '✓', failed: '✗', info: '›' } as const;
const diffPrefixes = { add: '+ ', remove: '- ', context: '  ' } as const;

export function Practice({ practice }: Pick<PortfolioData, 'practice'>) {
  if (!practice.cases.length) return null;
  return (
    <Section
      id="practice"
      eyebrow="03 / Na prática"
      title="Como eu trabalho, em exemplos."
    >
      {practice.steps.length > 0 && (
        <ol className="practice-steps" aria-label="Fluxo de trabalho">
          {practice.steps.map((step, index) => (
            <li key={step.title}>
              <span className="mono">0{index + 1}</span>
              <strong>{step.title}</strong>
              <p>{step.description}</p>
            </li>
          ))}
        </ol>
      )}
      <div className="practice-grid">
        {practice.cases.map((item, index) =>
          item.fix ? (
            <BugCase key={item.id} item={item} fix={item.fix} />
          ) : (
            <ExampleCase
              key={item.id}
              item={item}
              // Cards lado a lado começam em sequência, da esquerda para a direita.
              delay={
                (practice.cases.slice(0, index).filter((entry) => !entry.fix)
                  .length %
                  3) *
                350
              }
            />
          ),
        )}
      </div>
      {practice.note && <p className="practice-note">{practice.note}</p>}
    </Section>
  );
}

/** Instante (e demais tempos) de uma animação, como variáveis CSS. */
function timing(at: number, extra: Record<string, string | number> = {}) {
  return { '--at': `${at}ms`, ...extra } as CSSProperties;
}

/** `data-play` só existe enquanto há animação; sem ele, o card é estático. */
function playAttribute(playback: Playback) {
  return playback === 'static' ? undefined : playback;
}

const outcomeClasses: Record<string, string> = {
  '✓': ' is-passed',
  '✗': ' is-failed',
};

function Typed({ line }: { line: TypedLine }) {
  const outcome = outcomeClasses[line.text.trimStart()[0]] ?? '';
  return (
    <span
      className={`typed${outcome}`}
      style={timing(line.at, {
        '--chars': line.text.length,
        '--typing': `${line.typing}ms`,
      })}
    >
      {line.text}
    </span>
  );
}

/** Linhas digitadas; o texto resultante é idêntico ao original. */
function TypedLines({ lines }: { lines: TypedLine[] }) {
  return lines.map((line, index) => (
    <Fragment key={index}>
      {index > 0 && '\n'}
      {line.text && <Typed line={line} />}
    </Fragment>
  ));
}

function Command({ line }: { line: TypedLine }) {
  return (
    <span className="terminal-command">
      <span className="terminal-prompt" aria-hidden="true">
        {'$ '}
      </span>
      <Typed line={line} />
    </span>
  );
}

function WindowBar({ file }: { file: string }) {
  return (
    <div className="window-bar">
      <span />
      <span />
      <span />
      <span className="mono">{file}</span>
    </div>
  );
}

function CardHeading({ item }: { item: PracticeCase }) {
  const Icon = kindIcons[item.kind];
  return (
    <>
      <div className="card-top">
        <Icon size={22} strokeWidth={1.5} aria-hidden="true" />
      </div>
      <h3>{item.title}</h3>
      <p>{item.description}</p>
    </>
  );
}

function ExampleCase({ item, delay }: { item: PracticeCase; delay: number }) {
  const { ref, playback } = usePlayOnView<HTMLDivElement>();
  const script = useMemo(
    () => typeLines(item.code, { start: 250 + delay }),
    [item.code, delay],
  );
  return (
    <article className="practice-card" data-play={playAttribute(playback)}>
      <CardHeading item={item} />
      <div className="code-window" ref={ref}>
        <WindowBar file={item.file} />
        <pre>
          <code>
            <TypedLines lines={script.lines} />
          </code>
        </pre>
        {item.result && (
          <p className={`code-result is-${item.result.status}`}>
            {playback !== 'static' && (
              <span className="result-running" aria-hidden="true">
                › executando…
              </span>
            )}
            <span
              className="reveal"
              style={timing(script.end + terminalTiming.afterCommand)}
            >
              {resultSymbols[item.result.status]} {item.result.text}
            </span>
          </p>
        )}
      </div>
    </article>
  );
}

/** Tempos de cada etapa do card do bug: relatório, diff e reteste. */
function bugTimeline(code: string, fix: Fix) {
  const report = typeLines(code, { budget: 2400 });
  const diffCommand = typeCommand('git diff');
  const diff = staggerLines(fix.diff.length, diffCommand.end);
  const retestCommand = typeCommand('npx playwright test');
  const retest = typeLines(fix.retest, {
    start: retestCommand.end,
    budget: 1400,
  });
  return {
    report: report.lines,
    diffCommand: diffCommand.line,
    diff: diff.times,
    retestCommand: retestCommand.line,
    retest: retest.lines,
    duration: { bug: report.end, fix: diff.end, retest: retest.end },
  };
}

function BugCase({ item, fix }: { item: PracticeCase; fix: Fix }) {
  const [stage, setStage] = useState<Stage>('bug');
  const { ref, playback, stop } = usePlayOnView<HTMLDivElement>();
  const timeline = useMemo(() => bugTimeline(item.code, fix), [item.code, fix]);
  const current = stages.find(({ id }) => id === stage)!;

  // Enquanto anima, avança sozinho para a próxima etapa após um tempo de leitura.
  useEffect(() => {
    if (playback !== 'playing') return;
    const next = stages[stages.findIndex(({ id }) => id === stage) + 1];
    if (!next) return;
    const timer = window.setTimeout(
      () => setStage(next.id),
      timeline.duration[stage] + terminalTiming.hold,
    );
    return () => window.clearTimeout(timer);
  }, [playback, stage, timeline]);

  return (
    <article
      className={`practice-card practice-card-featured is-${stage}`}
      data-play={playAttribute(playback)}
    >
      <div className="practice-featured-copy">
        <CardHeading item={item} />
        <div
          className="stage-switch"
          role="group"
          aria-label="Etapas do defeito"
        >
          {stages.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={stage === id}
              onClick={() => {
                stop();
                setStage(id);
              }}
            >
              <Icon size={15} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      </div>
      <div className="code-window" ref={ref}>
        <WindowBar file={item.file} />
        <div className="stage-panel" key={stage}>
          {stage === 'bug' && (
            <pre>
              <code>
                <TypedLines lines={timeline.report} />
              </code>
            </pre>
          )}
          {stage === 'fix' && (
            <figure aria-label="Diff da correção">
              <pre className="diff">
                <code>
                  <span className="diff-line is-command">
                    <Command line={timeline.diffCommand} />
                    {'\n'}
                  </span>
                  {fix.diff.map((line, index) => {
                    const Line =
                      line.type === 'add'
                        ? 'ins'
                        : line.type === 'remove'
                          ? 'del'
                          : 'span';
                    return (
                      <Line
                        key={index}
                        className={`diff-line is-${line.type} reveal`}
                        style={timing(timeline.diff[index])}
                      >
                        <span aria-hidden="true">
                          {diffPrefixes[line.type]}
                        </span>
                        {line.text}
                        {'\n'}
                      </Line>
                    );
                  })}
                </code>
              </pre>
            </figure>
          )}
          {stage === 'retest' && (
            <pre>
              <code>
                <Command line={timeline.retestCommand} />
                {'\n'}
                <TypedLines lines={timeline.retest} />
              </code>
            </pre>
          )}
        </div>
        {/* Durante a animação automática, as trocas de etapa não são anunciadas. */}
        <p
          className={`code-result is-${stage}`}
          role="status"
          aria-live={playback === 'playing' ? 'off' : undefined}
        >
          {current.status}
        </p>
      </div>
    </article>
  );
}
