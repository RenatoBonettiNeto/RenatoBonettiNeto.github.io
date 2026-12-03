import {
  ArrowDown,
  ArrowDownRight,
  ArrowUpRight,
  FileText,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Profile } from '../../types/content';
import { SocialLinks } from '../common/SocialLinks';
import { ExternalLink } from '../common/ExternalLink';

/**
 * Destaque decorativo no estilo do inspetor do Playwright: contorna o alvo,
 * mostra o locator e a asserção aprovada. Toca uma vez, só com CSS (em menos
 * de 5 s); fica oculto com `prefers-reduced-motion`.
 */
function Inspector({
  step,
  locator,
  assertion,
}: {
  step: 1 | 2;
  locator: string;
  assertion: string;
}) {
  return (
    <span
      className={`inspector is-step-${step}`}
      data-testid="hero-inspector"
      aria-hidden="true"
    >
      <span className="inspector-tags">
        <span className="inspector-locator">{locator}</span>
        <span className="inspector-check">✓ {assertion}</span>
      </span>
    </span>
  );
}

export function Hero({
  profile,
  hasProjects,
}: {
  profile: Profile;
  hasProjects: boolean;
}) {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-topline">
        <p className="eyebrow">
          <span className="status-dot" /> Portfólio profissional
        </p>
        <span className="mono hero-index">QA / DEVELOPMENT / QUALITY</span>
      </div>
      <p className="hero-role mono">{profile.role}</p>
      <div className="inspect-target">
        <h1 id="hero-title">
          {profile.name.split(' ').slice(0, -1).join(' ')} <br />
          <span>
            {profile.name.split(' ').at(-1)}
            <span className="hero-dot">.</span>
          </span>
        </h1>
        <Inspector
          step={1}
          locator="getByRole('heading', { level: 1 })"
          assertion="toBeVisible()"
        />
      </div>
      <div className="hero-bottom">
        <div className="hero-copy">
          <p>{profile.intro}</p>
          <div className="hero-actions">
            {hasProjects && (
              <span className="inspect-target">
                <Link className="button button-primary" to="/#projects">
                  Explorar projetos <ArrowUpRight size={19} />
                </Link>
                <Inspector
                  step={2}
                  locator="getByRole('link', { name: 'Explorar projetos' })"
                  assertion="toBeEnabled()"
                />
              </span>
            )}
            {profile.resumeUrl && (
              <ExternalLink
                className="button button-secondary"
                href={profile.resumeUrl}
              >
                <FileText size={17} /> Currículo <ArrowUpRight size={16} />
              </ExternalLink>
            )}
          </div>
        </div>
        <div className="hero-note">
          <ArrowDownRight size={32} strokeWidth={1} aria-hidden="true" />
          <p>
            Um olhar atento aos detalhes.
            <br />
            <span>Do primeiro requisito à última validação.</span>
          </p>
          <SocialLinks profile={profile} />
        </div>
      </div>
      <Link to="/#about" className="scroll-cue mono">
        <ArrowDown size={14} /> Conheça meu trabalho
      </Link>
    </section>
  );
}
