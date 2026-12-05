import { StrictMode, act } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import profile from '../../public/data/profile.json';
import experiences from '../../public/data/experiences.json';
import education from '../../public/data/education.json';
import certifications from '../../public/data/certifications.json';
import skills from '../../public/data/skills.json';
import practice from '../../public/data/practice.json';
import projects from '../../public/data/projects.json';
import App from '../App';
import { render as prerender } from '../entry-server';
import { parsePortfolio, type ContentFiles } from '../services/content';
import type { PortfolioData } from '../types/content';
import { contentVersion, isHomeHash } from '../utils/content';

const files: ContentFiles = {
  profile,
  experiences,
  education,
  certifications,
  skills,
  practice,
  projects,
};
const data = parsePortfolio(files);

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

/** Coloca no documento o HTML gerado no build, como o navegador o recebe. */
function serverPage() {
  const container = document.createElement('div');
  container.innerHTML = prerender(files).html;
  document.body.append(container);
  return container;
}

async function hydrate(container: HTMLElement, content: PortfolioData) {
  // O `act` do React exige declarar o ambiente de testes (o RTL faz isso nos
  // próprios helpers); sem isso, atualizações após a hidratação geram avisos.
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const recoverable: unknown[] = [];
  await act(async () => {
    root = hydrateRoot(
      container,
      <StrictMode>
        <App initial={{ status: 'ready', data: content }} />
      </StrictMode>,
      { onRecoverableError: (error) => recoverable.push(error) },
    );
  });
  return recoverable;
}

describe('pré-renderização da Home', () => {
  it('gera o conteúdo publicado e a versão dos dados usados', () => {
    const { version } = prerender(files);
    expect(version).toBe(contentVersion(data));
    const page = within(serverPage());
    expect(page.getByRole('heading', { level: 1 })).toHaveTextContent(
      data.profile.name,
    );
    expect(page.queryByText('Carregando portfólio…')).toBeNull();
    for (const project of data.projects)
      expect(
        page.getByRole('heading', { name: project.name }),
      ).toBeInTheDocument();
  });

  it('hidrata sem divergências, sem buscar os JSONs de novo e com interações ativas', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const consoleError = vi.spyOn(console, 'error');
    const container = serverPage();
    const heading = within(container).getByRole('heading', { level: 1 });

    expect(await hydrate(container, data)).toEqual([]);
    expect(consoleError).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    // Hidratar reaproveita os nós do HTML em vez de recriá-los.
    expect(screen.getByRole('heading', { level: 1 })).toBe(heading);

    const bugCase = data.practice.cases.find((item) => item.fix)!;
    const card = screen
      .getByRole('heading', { name: bugCase.title })
      .closest('article')!;
    await userEvent.click(
      within(card).getByRole('button', { name: 'Correção' }),
    );
    expect(within(card).getByRole('status')).toHaveTextContent(
      'correção aplicada',
    );
  });

  it('com o inspetor pausado na visita anterior, hidrata sem divergências e oferece retomar', async () => {
    const consoleError = vi.spyOn(console, 'error');
    // O script do <head> aplica a preferência salva antes da hidratação.
    document.documentElement.dataset.inspector = 'off';
    const container = serverPage();
    // O HTML do build é o mesmo para todos: inspetor ligado. O cabeçalho tem
    // um botão para o mobile e outro para o desktop (o CSS exibe um só).
    expect(
      within(container).getAllByRole('button', { name: 'Pausar inspetor' }),
    ).toHaveLength(2);
    try {
      expect(await hydrate(container, data)).toEqual([]);
      expect(consoleError).not.toHaveBeenCalled();
      expect(
        screen.getAllByRole('button', { name: 'Retomar inspetor' }),
      ).toHaveLength(2);
      expect(
        screen.queryByRole('button', { name: 'Pausar inspetor' }),
      ).not.toBeInTheDocument();
    } finally {
      delete document.documentElement.dataset.inspector;
    }
  });

  it('acusa divergência quando os dados diferem do HTML (controle negativo)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const changed = { ...data, profile: { ...data.profile, name: 'Outro' } };
    expect(contentVersion(changed)).not.toBe(contentVersion(data));
    expect(await hydrate(serverPage(), changed)).not.toEqual([]);
  });
});

describe('decisão entre hidratar e redesenhar', () => {
  it('reconhece as rotas da Home', () => {
    for (const hash of ['', '#', '#/', '#/#practice'])
      expect(isHomeHash(hash), hash).toBe(true);
    for (const hash of ['#/projects/qa-recorder', '#/pagina-desconhecida'])
      expect(isHomeHash(hash), hash).toBe(false);
  });

  it('a versão é estável e muda com qualquer alteração publicada', () => {
    expect(contentVersion(parsePortfolio(files))).toBe(contentVersion(data));
    expect(contentVersion(data)).toMatch(/^[0-9a-f]{8}$/);
    const [project] = data.projects;
    expect(
      contentVersion({
        ...data,
        projects: [{ ...project, summary: `${project.summary} ` }],
      }),
    ).not.toBe(contentVersion(data));
  });
});
