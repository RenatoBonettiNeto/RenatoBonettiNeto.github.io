import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, onTestFinished } from 'vitest';
import { Home } from '../pages/Home';
import { Header } from '../components/layout/Header';
import {
  Certifications,
  Education,
  Experience,
} from '../components/home/ProfessionalSections';
import { Practice } from '../components/home/Practice';
import { portfolio, completePortfolio, experience } from './fixtures';
import { formatMonth } from '../utils/content';

it('renderiza informações carregadas e oculta seções e links não configurados', () => {
  render(
    <MemoryRouter>
      <Home
        data={{
          ...portfolio,
          profile: {
            ...portfolio.profile,
            linkedinUrl: null,
            resumeUrl: null,
            email: null,
          },
        }}
      />
    </MemoryRouter>,
  );
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
    portfolio.profile.name,
  );
  for (const id of ['about', 'skills', 'practice', 'projects', 'contact'])
    expect(document.getElementById(id)).toBeInTheDocument();
  for (const id of ['education', 'experience', 'certifications'])
    expect(document.getElementById(id)).not.toBeInTheDocument();
  expect(
    screen.queryByRole('link', { name: /currículo/i }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole('link', { name: /linkedin/i }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole('link', { name: /conhecer o projeto neoqa recorder/i }),
  ).toHaveAttribute('href', '/projects/qa-recorder');
});
it('renderiza experiência, formação e distinção entre estudo e certificação', () => {
  render(
    <MemoryRouter>
      <Experience experiences={[experience]} />
      <Education
        education={[
          {
            id: 'curso',
            course: 'Curso de exemplo',
            institution: 'Instituição de exemplo',
            status: 'completed',
            visible: true,
            order: 1,
          },
        ]}
      />
      <Certifications
        certifications={[
          {
            id: 'estudo',
            name: 'Estudo exemplo',
            issuer: 'Emissor exemplo',
            status: 'in-progress',
            visible: true,
            order: 1,
          },
          {
            id: 'certificado',
            name: 'Certificado exemplo',
            issuer: 'Emissor exemplo',
            status: 'completed',
            visible: true,
            order: 2,
            issueDate: '2025-01',
            credentialId: 'EXEMPLO',
            verificationUrl: 'https://example.com/verify',
          },
          {
            id: 'curso-concluido',
            name: 'Curso concluído exemplo',
            issuer: 'Emissor exemplo',
            kind: 'course',
            status: 'completed',
            visible: true,
            order: 3,
            completionDate: '2025-02',
          },
        ]}
      />
    </MemoryRouter>,
  );
  expect(screen.getByRole('heading', { name: 'QA' })).toBeInTheDocument();
  expect(screen.getByText('Vínculo atual')).toBeInTheDocument();
  expect(
    screen.getByRole('heading', { name: 'Curso de exemplo' }),
  ).toBeInTheDocument();
  expect(screen.getByText('Estudo em andamento')).toBeInTheDocument();
  expect(screen.getByText('Concluída')).toBeInTheDocument();
  expect(
    screen.getByText('Curso concluído', { exact: true }),
  ).toBeInTheDocument();
  expect(screen.getByText('Conclusão: fev. de 2025')).toBeInTheDocument();
  expect(
    screen.getByRole('link', { name: /verificar credencial/i }),
  ).toHaveAttribute('rel', 'noopener noreferrer');
});
it('abre o menu, navega, fecha e devolve o foco ao pressionar Escape', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <Header data={portfolio} />
    </MemoryRouter>,
  );
  await user.click(screen.getByRole('button', { name: 'Abrir menu' }));
  expect(screen.getByRole('button', { name: 'Fechar menu' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await user.keyboard('{Escape}');
  expect(screen.getByRole('button', { name: 'Abrir menu' })).toHaveFocus();
  await user.click(screen.getByRole('button', { name: 'Abrir menu' }));
  await user.click(
    within(screen.getByRole('navigation')).getByRole('link', { name: 'Sobre' }),
  );
  expect(screen.getByRole('button', { name: 'Abrir menu' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
});

it('na Home, o cabeçalho pausa o inspetor ao lado do menu (mobile) e à direita do GitHub (desktop)', async () => {
  onTestFinished(() => {
    delete document.documentElement.dataset.inspector;
    localStorage.clear();
  });
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <Header data={portfolio} />
    </MemoryRouter>,
  );
  const nav = screen.getByRole('navigation');
  // Um botão por tamanho de tela (o CSS exibe um só), na ordem visual.
  const [mobile, desktop] = screen.getAllByRole('button', {
    name: 'Pausar inspetor',
  });
  expect(nav).not.toContainElement(mobile);
  expect(
    mobile.compareDocumentPosition(
      screen.getByRole('button', { name: 'Abrir menu' }),
    ),
  ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(nav).toContainElement(desktop);
  expect(
    within(nav)
      .getByRole('link', { name: /GitHub/ })
      .compareDocumentPosition(desktop),
  ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

  // A escolha é uma só: pausar em um atualiza o outro.
  await user.click(desktop);
  expect(document.documentElement).toHaveAttribute('data-inspector', 'off');
  expect(mobile).toHaveAccessibleName('Retomar inspetor');
  expect(desktop).toHaveAccessibleName('Retomar inspetor');
  // A linha do tempo da rolagem é decorativa (as marcas dependem do layout real; ver E2E).
  expect(screen.getByTestId('trace')).toHaveAttribute('aria-hidden', 'true');
});

it('fora da Home, o cabeçalho não tem o botão do inspetor nem a linha do tempo', () => {
  render(
    <MemoryRouter initialEntries={[`/projects/${portfolio.projects[0].slug}`]}>
      <Header data={portfolio} />
    </MemoryRouter>,
  );
  expect(
    screen.queryByRole('button', { name: /inspetor/ }),
  ).not.toBeInTheDocument();
  expect(screen.queryByTestId('trace')).not.toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'Abrir menu' }),
  ).toBeInTheDocument();
});

it('apresenta o currículo carregado com cursos, previsão de formação e contatos corretos', () => {
  render(
    <MemoryRouter>
      <Home data={completePortfolio} />
    </MemoryRouter>,
  );
  expect(
    screen.getByRole('heading', {
      name: 'Analista de Qualidade de Software (QA)',
    }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('heading', {
      name: 'Bacharelado em Sistemas de Informação',
    }),
  ).toBeInTheDocument();
  expect(
    screen.getByText('out. de 2026 — abr. de 2028 (previsão)'),
  ).toBeInTheDocument();
  const learning = within(
    screen.getByRole('region', { name: 'Aprender. Aplicar. Evoluir.' }),
  );
  const cards = learning.getAllByRole('article');
  expect(cards).toHaveLength(completePortfolio.certifications.length);
  completePortfolio.certifications.forEach((item, index) => {
    const card = within(cards[index]);
    expect(card.getByRole('heading', { name: item.name })).toBeInTheDocument();
    expect(card.getByText(item.issuer)).toBeInTheDocument();
    expect(
      card.getByText(
        item.status !== 'completed'
          ? 'Estudo em andamento'
          : item.kind === 'course'
            ? 'Curso concluído'
            : 'Concluída',
        { exact: true },
      ),
    ).toBeInTheDocument();
    for (const [label, date] of [
      ['Conclusão', item.completionDate],
      ['Emissão', item.issueDate],
      ['Validade', item.expiryDate],
    ]) {
      if (date)
        expect(
          card.getByText(`${label}: ${formatMonth(date)}`),
        ).toBeInTheDocument();
      else
        expect(
          card.queryByText(new RegExp(`^${label}:`)),
        ).not.toBeInTheDocument();
    }
    if (item.credentialId)
      expect(
        card.getByText(`Credencial: ${item.credentialId}`),
      ).toBeInTheDocument();
    const verification = card.queryByRole('link', {
      name: /verificar credencial/i,
    });
    if (item.verificationUrl) {
      expect(verification).toHaveAttribute('href', item.verificationUrl);
      expect(verification).toHaveAttribute('rel', 'noopener noreferrer');
    } else expect(verification).not.toBeInTheDocument();
  });
  for (const link of screen.getAllByRole('link', { name: /LinkedIn/ }))
    expect(link).toHaveAttribute('href', completePortfolio.profile.linkedinUrl);
  for (const link of screen.getAllByRole('link', { name: /Enviar e-mail/ }))
    expect(link).toHaveAttribute(
      'href',
      `mailto:${completePortfolio.profile.email}`,
    );
});

it('alterna o caso de bug entre defeito, correção e reteste', async () => {
  const user = userEvent.setup();
  render(<Practice practice={portfolio.practice} />);
  const bugCase = portfolio.practice.cases.find((item) => item.fix)!;
  const card = within(
    screen.getByRole('heading', { name: bugCase.title }).closest('article')!,
  );
  const status = card.getByRole('status');
  const button = (name: string) => card.getByRole('button', { name });
  expect(button('Bug')).toHaveAttribute('aria-pressed', 'true');
  expect(status).toHaveTextContent('bug encontrado');
  expect(card.getByText(/Esperado:/)).toBeInTheDocument();
  await user.click(button('Correção'));
  expect(button('Correção')).toHaveAttribute('aria-pressed', 'true');
  expect(button('Bug')).toHaveAttribute('aria-pressed', 'false');
  expect(status).toHaveTextContent('correção aplicada');
  const diff = within(card.getByRole('figure', { name: 'Diff da correção' }));
  const rendered = (role: 'insertion' | 'deletion') =>
    diff.queryAllByRole(role).map((element) => element.textContent);
  const expected = (type: 'add' | 'remove', prefix: string) =>
    bugCase
      .fix!.diff.filter((line) => line.type === type)
      .map((line) => `${prefix}${line.text}\n`);
  expect(rendered('insertion')).toEqual(expected('add', '+ '));
  expect(rendered('deletion')).toEqual(expected('remove', '- '));
  await user.click(button('Reteste'));
  expect(status).toHaveTextContent('reteste aprovado');
  expect(card.getByText(/passed/)).toBeInTheDocument();
});

it('oculta a seção prática quando não há casos publicados', () => {
  render(<Practice practice={{ ...portfolio.practice, cases: [] }} />);
  expect(document.getElementById('practice')).not.toBeInTheDocument();
});

it('agrupa experiências por empresa com o vínculo atual aberto e as demais expansíveis', async () => {
  const user = userEvent.setup();
  const past = { current: false, startDate: '2020-01', endDate: '2022-12' };
  render(
    <Experience
      experiences={[
        { ...experience, id: 'atual', company: 'Atual', position: 'QA' },
        {
          ...experience,
          ...past,
          id: 'atual-suporte',
          company: 'Atual',
          position: 'Suporte',
          startDate: '2023-01',
        },
        {
          ...experience,
          ...past,
          id: 'antiga',
          company: 'Antiga',
          position: 'Estágio',
        },
      ]}
    />,
  );
  const company = (name: string) => screen.getByRole('button', { name });
  const panel = (name: string) =>
    document.getElementById(company(name).getAttribute('aria-controls')!);
  const role = (name: string) =>
    screen.queryByRole('heading', { level: 4, name });

  expect(company('Atual')).toHaveAttribute('aria-expanded', 'true');
  expect(panel('Atual')).toBeVisible();
  expect(role('QA')).toBeInTheDocument();
  expect(role('Suporte')).toBeInTheDocument();
  expect(screen.getByText('jan. de 2023 — Atual')).toBeInTheDocument();

  expect(company('Antiga')).toHaveAttribute('aria-expanded', 'false');
  expect(panel('Antiga')).not.toBeVisible();
  expect(role('Estágio')).not.toBeInTheDocument();
  expect(screen.getByText('Estágio', { selector: 'p' })).toBeVisible();

  await user.click(company('Antiga'));
  expect(company('Antiga')).toHaveAttribute('aria-expanded', 'true');
  expect(panel('Antiga')).toBeVisible();
  expect(role('Estágio')).toBeInTheDocument();

  await user.click(company('Atual'));
  expect(company('Atual')).toHaveAttribute('aria-expanded', 'false');
  expect(role('QA')).not.toBeInTheDocument();
});
