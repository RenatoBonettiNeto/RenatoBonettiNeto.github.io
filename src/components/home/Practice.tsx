import { useState } from 'react';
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
        {practice.cases.map((item) =>
          item.fix ? (
            <BugCase key={item.id} item={item} fix={item.fix} />
          ) : (
            <ExampleCase key={item.id} item={item} />
          ),
        )}
      </div>
      {practice.note && <p className="practice-note">{practice.note}</p>}
    </Section>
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

function ExampleCase({ item }: { item: PracticeCase }) {
  return (
    <article className="practice-card">
      <CardHeading item={item} />
      <div className="code-window">
        <WindowBar file={item.file} />
        <pre>
          <code>{item.code}</code>
        </pre>
        {item.result && (
          <p className={`code-result is-${item.result.status}`}>
            {resultSymbols[item.result.status]} {item.result.text}
          </p>
        )}
      </div>
    </article>
  );
}

function BugCase({ item, fix }: { item: PracticeCase; fix: Fix }) {
  const [stage, setStage] = useState<Stage>('bug');
  const current = stages.find(({ id }) => id === stage)!;
  return (
    <article className={`practice-card practice-card-featured is-${stage}`}>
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
              onClick={() => setStage(id)}
            >
              <Icon size={15} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      </div>
      <div className="code-window">
        <WindowBar file={item.file} />
        <div className="stage-panel" key={stage}>
          {stage === 'bug' && (
            <pre>
              <code>{item.code}</code>
            </pre>
          )}
          {stage === 'fix' && (
            <figure aria-label="Diff da correção">
              <pre className="diff">
                <code>
                  {fix.diff.map((line, index) => {
                    const Line =
                      line.type === 'add'
                        ? 'ins'
                        : line.type === 'remove'
                          ? 'del'
                          : 'span';
                    return (
                      <Line key={index} className={`diff-line is-${line.type}`}>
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
              <code>{fix.retest}</code>
            </pre>
          )}
        </div>
        <p className={`code-result is-${stage}`} role="status">
          {current.status}
        </p>
      </div>
    </article>
  );
}
