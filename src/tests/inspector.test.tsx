import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InspectorToggle, quoted } from '../components/common/Inspector';
import { Contact } from '../components/home/Contact';
import { Hero } from '../components/home/Hero';
import {
  About,
  Certifications,
  Experience,
  Skills,
} from '../components/home/ProfessionalSections';
import { Projects } from '../components/home/Projects';
import { inspectorTiming } from '../hooks/useInspection';
import { announceNavigation } from '../utils/navigation';
import { experience, portfolio } from './fixtures';
import { FakeObserver } from './observer';

/** Tempo de uma inspeção com um único destaque. */
const single = inspectorTiming.delay + inspectorTiming.duration;

function renderHome({ hasProjects = true } = {}) {
  render(
    <MemoryRouter>
      {/* Na página, o botão fica no cabeçalho (ver o teste do Header). */}
      <InspectorToggle />
      <Hero profile={portfolio.profile} hasProjects={hasProjects} />
      <Contact profile={portfolio.profile} />
    </MemoryRouter>,
  );
  const hero = screen.getByRole('heading', { level: 1 }).closest('section')!;
  const contact = document.getElementById('contact')!;
  return {
    hero,
    contact,
    heroObserver: FakeObserver.for(hero),
    contactObserver: FakeObserver.for(contact),
    overlays: (section: HTMLElement) =>
      within(section).queryAllByTestId('inspector'),
  };
}

beforeEach(() => {
  FakeObserver.instances = [];
  vi.stubGlobal('IntersectionObserver', FakeObserver);
  vi.useFakeTimers();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  delete document.documentElement.dataset.inspector;
  localStorage.clear();
});

describe('inspetor', () => {
  it('na Hero, é decorativo e não altera o título nem o botão', () => {
    const { hero, overlays } = renderHome();
    expect(overlays(hero)).toHaveLength(2);
    for (const overlay of overlays(hero))
      expect(overlay).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleName(
      `${portfolio.profile.name}.`,
    );
    expect(
      screen.getByRole('link', { name: /Explorar projetos/ }),
    ).toHaveAccessibleName('Explorar projetos');
  });

  it('na Hero sem projetos, inspeciona só o título', () => {
    const { hero, overlays } = renderHome({ hasProjects: false });
    expect(overlays(hero)).toHaveLength(1);
  });

  it('na Hero, repete a inspeção a cada ciclo só enquanto ela está na tela', () => {
    const { hero, heroObserver, overlays } = renderHome();
    heroObserver.show(true);
    const [first] = overlays(hero);
    act(() => vi.advanceTimersByTime(inspectorTiming.cycle - 1));
    expect(overlays(hero)[0]).toBe(first);
    act(() => vi.advanceTimersByTime(1));
    expect(overlays(hero)[0]).not.toBe(first);
    expect(overlays(hero)).toHaveLength(2);

    heroObserver.show(false);
    const [second] = overlays(hero);
    act(() => vi.advanceTimersByTime(inspectorTiming.cycle * 3));
    expect(overlays(hero)[0]).toBe(second);
    // Ao voltar para a Hero, recomeça na hora.
    heroObserver.show(true);
    expect(overlays(hero)[0]).not.toBe(second);
  });

  it('fora da Hero, inspeciona ao chegar à seção e a cada retorno, sem repetir sozinho', () => {
    const { contact, contactObserver, overlays } = renderHome();
    expect(overlays(contact)).toEqual([]);
    contactObserver.show(false);
    expect(overlays(contact)).toEqual([]);
    contactObserver.show(true);
    const [first] = overlays(contact);
    expect(first).toHaveTextContent(
      "getByRole('link', { name: /e-mail/ }).filter({ hasText: '@' })✓ toHaveAttribute('href', /^mailto:/)",
    );
    // Sair e voltar durante o destaque não o reinicia por cima.
    contactObserver.show(false);
    contactObserver.show(true);
    expect(overlays(contact)[0]).toBe(first);

    act(() => vi.advanceTimersByTime(single));
    contactObserver.show(false);
    contactObserver.show(true);
    const [second] = overlays(contact);
    expect(second).not.toBe(first);
    act(() => vi.advanceTimersByTime(inspectorTiming.cycle * 3));
    expect(overlays(contact)[0]).toBe(second);
  });

  it('navegar até a seção reinicia a inspeção, mesmo com ela já na tela', () => {
    const { hero, contact, contactObserver, overlays } = renderHome();
    contactObserver.show(true);
    const [first] = overlays(contact);
    act(() => vi.advanceTimersByTime(single));
    act(() => announceNavigation({ pathname: '/', hash: '#projects' }));
    expect(overlays(contact)[0]).toBe(first);
    act(() => announceNavigation({ pathname: '/', hash: '#contact' }));
    expect(overlays(contact)[0]).not.toBe(first);

    // O logo e "Voltar ao início" levam ao topo: a Hero recomeça.
    const [title] = overlays(hero);
    act(() => vi.advanceTimersByTime(inspectorTiming.cycle));
    act(() => announceNavigation({ pathname: '/', hash: '' }));
    expect(overlays(hero)[0]).not.toBe(title);
  });

  it('o botão pausa todas as inspeções, guarda a escolha e retomar reinicia a Hero', () => {
    const { hero, contact, heroObserver, contactObserver, overlays } =
      renderHome();
    heroObserver.show(true);
    fireEvent.click(screen.getByRole('button', { name: 'Pausar inspetor' }));
    expect(document.documentElement).toHaveAttribute('data-inspector', 'off');
    expect(localStorage.getItem('inspector')).toBe('off');

    const [paused] = overlays(hero);
    act(() => vi.advanceTimersByTime(inspectorTiming.cycle * 3));
    expect(overlays(hero)[0]).toBe(paused);
    contactObserver.show(true);
    expect(overlays(contact)).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Retomar inspetor' }));
    expect(document.documentElement).not.toHaveAttribute('data-inspector');
    expect(localStorage.getItem('inspector')).toBeNull();
    expect(overlays(hero)[0]).not.toBe(paused);
  });

  it('começa pausado quando a visita anterior pausou', () => {
    // O script do <head> aplica a preferência salva antes do React.
    document.documentElement.dataset.inspector = 'off';
    const { contact, contactObserver, overlays } = renderHome();
    expect(
      screen.getByRole('button', { name: 'Retomar inspetor' }),
    ).toBeInTheDocument();
    contactObserver.show(true);
    expect(overlays(contact)).toEqual([]);
  });

  it('com movimento reduzido, não observa nem repete', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduce'),
    }));
    const { hero, contact, overlays } = renderHome();
    expect(FakeObserver.instances).toEqual([]);
    const [first] = overlays(hero);
    act(() => vi.advanceTimersByTime(inspectorTiming.cycle * 3));
    act(() => announceNavigation({ pathname: '/', hash: '#contact' }));
    expect(overlays(hero)[0]).toBe(first);
    expect(overlays(contact)).toEqual([]);
  });

  it('na experiência, destaca só o vínculo atual, com a asserção conforme o estado', () => {
    render(
      <Experience
        experiences={[
          { ...experience, id: 'atual', company: 'Atual' },
          {
            ...experience,
            id: 'antiga',
            company: 'Antiga',
            current: false,
            endDate: '2022-12',
          },
        ]}
      />,
    );
    expect(FakeObserver.instances).toHaveLength(1);
    const toggle = screen.getByRole('button', { name: 'Atual' });
    FakeObserver.for(toggle.parentElement!).show(true);
    const [overlay] = screen.getAllByTestId('inspector');
    expect(overlay.parentElement).toContainElement(toggle);
    expect(overlay).toHaveTextContent(
      "getByRole('button', { name: 'Atual', exact: true })✓ toHaveAttribute('aria-expanded', 'true')",
    );
    fireEvent.click(toggle);
    expect(overlay).toHaveTextContent(
      "toHaveAttribute('aria-expanded', 'false')",
    );
  });

  it('nos projetos, destaca só o primeiro', () => {
    const [project] = portfolio.projects;
    render(
      <MemoryRouter>
        <Projects
          projects={[
            project,
            { ...project, id: 'outro', slug: 'outro', name: 'Outro' },
          ]}
        />
      </MemoryRouter>,
    );
    expect(FakeObserver.instances).toHaveLength(1);
    const heading = screen.getByRole('heading', { name: project.name });
    FakeObserver.for(heading.parentElement!).show(true);
    const [overlay] = screen.getAllByTestId('inspector');
    expect(overlay.parentElement).toContainElement(heading);
    expect(overlay).toHaveTextContent(
      `getByRole('heading', { name: '${project.name}', exact: true })✓ toBeInViewport()`,
    );
  });

  it('no sobre, acha a foto pelo texto alternativo e só inspeciona quando há foto', () => {
    const { profile } = portfolio;
    const { unmount } = render(<About data={portfolio} />);
    const photo = screen.getByRole('img', { name: profile.photo!.alt });
    expect(FakeObserver.instances).toHaveLength(1);
    FakeObserver.for(photo.closest('.inspect-target')!).show(true);
    const [overlay] = screen.getAllByTestId('inspector');
    expect(overlay.parentElement).toContainElement(photo);
    expect(overlay).toHaveTextContent(
      `getByRole('img', { name: '${profile.name}' })✓ toHaveAttribute('loading', 'lazy')`,
    );
    unmount();

    FakeObserver.instances = [];
    render(
      <About data={{ ...portfolio, profile: { ...profile, photo: null } }} />,
    );
    expect(FakeObserver.instances).toEqual([]);
  });

  it('nas competências, destaca só o primeiro card, achado pelo título', () => {
    const [first, second] = portfolio.skills;
    render(<Skills skills={portfolio.skills} />);
    expect(FakeObserver.instances).toHaveLength(1);
    const card = screen.getByRole('article', { name: first.name });
    expect(screen.getByRole('article', { name: second.name })).toBeVisible();
    FakeObserver.for(card.parentElement!).show(true);
    const [overlay] = screen.getAllByTestId('inspector');
    expect(overlay.parentElement).toContainElement(card);
    expect(overlay).toHaveTextContent(
      `getByRole('article', { name: '${first.name}', exact: true })✓ toContainText('${first.items[0]}')`,
    );
  });

  it('nas certificações, destaca só o primeiro link de verificação', () => {
    const credential = {
      id: 'sem-link',
      name: 'Sem verificação',
      issuer: 'Emissor',
      kind: 'certification',
      status: 'completed',
      completionDate: null,
      issueDate: null,
      expiryDate: null,
      credentialId: null,
      verificationUrl: null,
      visible: true,
      order: 1,
    } as const;
    render(
      <Certifications
        certifications={[
          credential,
          {
            ...credential,
            id: 'primeira',
            name: 'Primeira',
            verificationUrl: 'https://example.com/1',
          },
          {
            ...credential,
            id: 'segunda',
            name: 'Segunda',
            verificationUrl: 'https://example.com/2',
          },
        ]}
      />,
    );
    expect(FakeObserver.instances).toHaveLength(1);
    const [first] = screen.getAllByRole('link', {
      name: 'Verificar credencial',
    });
    expect(first).toHaveAttribute('href', 'https://example.com/1');
    FakeObserver.for(first.parentElement!).show(true);
    const [overlay] = screen.getAllByTestId('inspector');
    expect(overlay.parentElement).toContainElement(first);
    expect(overlay).toHaveTextContent(
      "getByRole('link', { name: 'Verificar credencial' }).first()✓ toHaveAttribute('rel', 'noopener noreferrer')",
    );
  });

  it('escreve nomes com aspas como código válido', () => {
    expect(quoted("D'Ávila")).toBe("'D\\'Ávila'");
  });
});
