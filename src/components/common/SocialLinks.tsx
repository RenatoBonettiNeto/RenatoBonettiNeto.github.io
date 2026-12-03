import { ArrowUpRight, GitFork, BriefcaseBusiness, Mail } from 'lucide-react';
import type { Profile } from '../../types/content';
import { ExternalLink } from './ExternalLink';
import { Tooltip } from './Tooltip';
import { Inspected } from './Inspector';

export function SocialLinks({
  profile,
  labeled = false,
  inspectEmail = false,
}: {
  profile: Profile;
  labeled?: boolean;
  /** Destaca o link de e-mail com o inspetor (só na versão com rótulos, que mostra o endereço). */
  inspectEmail?: boolean;
}) {
  const email = profile.email && (
    <Tooltip text="Enviar uma mensagem por e-mail" disabled={labeled}>
      <a
        href={`mailto:${profile.email}`}
        aria-label={`Enviar e-mail para ${profile.email}`}
      >
        <Mail size={19} />
        {labeled && (
          <>
            {profile.email}
            <ArrowUpRight size={16} />
          </>
        )}
      </a>
    </Tooltip>
  );
  return (
    <div className={`social-links ${labeled ? 'social-labeled' : ''}`}>
      {profile.githubUrl && (
        <Tooltip text="Ver meus repositórios no GitHub" disabled={labeled}>
          <ExternalLink
            href={profile.githubUrl}
            aria-label="GitHub (abre em nova aba)"
          >
            <GitFork size={19} />
            {labeled && (
              <>
                GitHub
                <ArrowUpRight size={16} />
              </>
            )}
          </ExternalLink>
        </Tooltip>
      )}
      {profile.linkedinUrl && (
        <Tooltip
          text="Ver meu perfil profissional no LinkedIn"
          disabled={labeled}
        >
          <ExternalLink
            href={profile.linkedinUrl}
            aria-label="LinkedIn (abre em nova aba)"
          >
            <BriefcaseBusiness size={19} />
            {labeled && (
              <>
                LinkedIn
                <ArrowUpRight size={16} />
              </>
            )}
          </ExternalLink>
        </Tooltip>
      )}
      {email &&
        (inspectEmail && labeled ? (
          // Há outros links de e-mail só com ícone (Hero e rodapé); este mostra o endereço.
          <Inspected
            hash="#contact"
            locator="getByRole('link', { name: /e-mail/ }).filter({ hasText: '@' })"
            assertion="toHaveAttribute('href', /^mailto:/)"
          >
            {email}
          </Inspected>
        ) : (
          email
        ))}
    </div>
  );
}
