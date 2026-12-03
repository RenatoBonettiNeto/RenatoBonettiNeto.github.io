import { test, expect, type Page } from '@playwright/test';
import projectData from '../public/data/projects.json' with { type: 'json' };
import educationData from '../public/data/education.json' with { type: 'json' };
import practiceData from '../public/data/practice.json' with { type: 'json' };
import experienceData from '../public/data/experiences.json' with { type: 'json' };
import { contentSchemas } from '../src/schemas/content';
import type { CompanyExperience } from '../src/types/content';
import { groupByCompany, published } from '../src/utils/content';
import experienceExamples from '../docs/examples/experiences.json' with { type: 'json' };
import educationExamples from '../docs/examples/education.json' with { type: 'json' };
import certificationExamples from '../docs/examples/certifications.json' with { type: 'json' };

// A Home chega pronta no HTML (pré-renderizada) antes de o React assumir a
// página; interações só são confiáveis depois do sinal data-app="ready".
async function waitForApp(page: Page) {
  await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
}

async function open(page: Page, url: string) {
  await page.goto(url);
  await waitForApp(page);
}

async function reload(page: Page) {
  await page.reload();
  await waitForApp(page);
}

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

/** Seções da Home listadas no menu principal (links `#/#id`). */
async function menuSectionIds(page: Page) {
  const links = page
    .getByRole('navigation', {
      name: 'Navegação principal',
      includeHidden: true,
    })
    .getByRole('link', { includeHidden: true });
  await expect(links.first()).toBeAttached();
  return links.evaluateAll((links) =>
    links
      .map((link) => link.getAttribute('href')!)
      .filter((href) => href.startsWith('#/#'))
      .map((href) => href.split('#').at(-1)!),
  );
}

/**
 * Segura a resposta de um JSON até `release()`: permite observar a página
 * pré-renderizada antes de o React assumi-la, sem depender de tempo.
 */
async function holdContent(page: Page, name: string, json?: unknown) {
  let release!: () => void;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`**/data/${name}.json`, async (route) => {
    await released;
    await (json === undefined ? route.fallback() : route.fulfill({ json }));
  });
  return release;
}

async function openMenu(page: Page) {
  const toggle = page.getByRole('button', { name: 'Abrir menu' });
  if (await toggle.isVisible()) await toggle.click();
}

async function headerLayoutProblems(page: Page) {
  const navigation = page.getByRole('navigation', {
    name: 'Navegação principal',
  });
  if (!(await navigation.isVisible())) return [];
  const brand = await page
    .getByRole('banner')
    .getByRole('link', { name: /Página inicial/ })
    .boundingBox();
  return navigation.evaluate((nav, brandRight) => {
    const problems: string[] = [];
    for (const link of nav.querySelectorAll('a')) {
      const box = link.getBoundingClientRect();
      if (box.left < brandRight || box.right > innerWidth)
        problems.push(`"${link.textContent}" fora do espaço do header`);
    }
    const walker = document.createTreeWalker(nav, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(node);
      const lines = new Set(
        [...range.getClientRects()].map((rect) => Math.round(rect.top)),
      );
      if (lines.size > 1)
        problems.push(`"${node.textContent}" quebra em ${lines.size} linhas`);
    }
    return problems;
  }, brand!.x + brand!.width);
}

test('ícones sociais exibem descrições no hover e no foco do teclado', async ({
  page,
}) => {
  await open(page, '/');
  const social = page.locator('.hero-note .social-links');
  await expect(social).toBeVisible();
  const tooltip = social.getByRole('tooltip');
  await expect(tooltip).toHaveCount(0);
  for (const [name, description] of [
    ['GitHub', 'Ver meus repositórios no GitHub'],
    ['LinkedIn', 'Ver meu perfil profissional no LinkedIn'],
    ['Enviar e-mail', 'Enviar uma mensagem por e-mail'],
  ]) {
    const link = social.getByRole('link', { name: new RegExp(name) });
    await link.hover();
    await expect(tooltip).toHaveText(description);
    await expect(link).toHaveAccessibleDescription(description);
    await tooltip.hover();
    await expect(tooltip).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tooltip).toHaveCount(0);
    await page.mouse.move(0, 0);
    await page.locator('.hero-actions a').first().focus();
    await link.focus();
    await expect(tooltip).toHaveText(description);
    const bounds = await tooltip.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(
      await page.evaluate(() => innerWidth),
    );
    await page.keyboard.press('Tab');
    await expect(link).not.toBeFocused();
    await page.locator('.hero-actions a').first().focus();
    await expect(tooltip).toHaveCount(0);
  }
  await page.locator('.hero-actions a').first().focus();
  await expect(tooltip).toHaveCount(0);
});

test('header acompanha a seção durante o scroll sem alterar a URL', async ({
  page,
}) => {
  await open(page, '/');
  await expect(page.locator('#about')).toBeAttached();
  const current = page.locator('#main-navigation a[aria-current="location"]');
  const url = page.url();
  await expect(current).toHaveCount(0);
  const sections = await page
    .locator('#main-navigation a[href^="#/#"]')
    .evaluateAll((links) =>
      links.map((link) => link.getAttribute('href')!.split('#').at(-1)!),
    );
  expect(sections).toContain('experience');
  for (const id of sections) {
    await page
      .locator(`#${id}`)
      .evaluate((element) => element.scrollIntoView({ behavior: 'instant' }));
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute('href', `#/#${id}`);
    await expect(page).toHaveURL(url);
  }
  await page.evaluate(() =>
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: 'instant',
    }),
  );
  await expect(current).toHaveAttribute('href', '#/#contact');
  await openMenu(page);
  await expect(current).toBeVisible();
  await expect(current).toHaveCSS('text-decoration-line', 'underline');
  await page
    .getByRole('navigation')
    .getByRole('link', { name: 'Sobre', exact: true })
    .click();
  await expect(current).toHaveAttribute('href', '#/#about');
  await expect(page).toHaveURL(/#\/#about$/);
  await page
    .locator('#experience')
    .evaluate((element) => element.scrollIntoView({ behavior: 'instant' }));
  await expect(current).toHaveAttribute('href', '#/#experience');
  await expect(page).toHaveURL(/#\/#about$/);
  for (const id of [...sections].reverse()) {
    await page
      .locator(`#${id}`)
      .evaluate((element) => element.scrollIntoView({ behavior: 'instant' }));
    await expect(current).toHaveAttribute('href', `#/#${id}`);
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(current).toHaveCount(0);
  await open(page, '/#/projects/qa-recorder');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'QA-Recorder.',
  );
  await expect(current).toHaveCount(0);
  await page.getByRole('link', { name: 'Voltar aos projetos' }).click();
  await expect(current).toHaveAttribute('href', '#/#projects');
  await open(page, '/#/#experience');
  await expect(current).toHaveAttribute('href', '#/#experience');
  await reload(page);
  await expect(current).toHaveAttribute('href', '#/#experience');
  await open(page, '/#/caminho-inexistente');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'fora do roteiro',
  );
  await expect(current).toHaveCount(0);
});

test('home, âncoras, detalhes, atualização e retorno sem erros críticos', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await open(page, '/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Renato Bonetti Neto.',
  );
  await expect(
    page.getByRole('link', { name: 'Explorar projetos' }),
  ).toBeVisible();
  await expect(page.locator('#education')).toHaveCount(
    published(educationData).length ? 1 : 0,
  );
  await openMenu(page);
  await page
    .getByRole('navigation')
    .getByRole('link', { name: 'Competências' })
    .click();
  await expect(page).toHaveURL(/#\/#skills$/);
  await expect(page.locator('#skills')).toBeInViewport();
  await openMenu(page);
  await page
    .getByRole('navigation')
    .getByRole('link', { name: 'Projetos' })
    .click();
  await expect(page.locator('#projects')).toBeInViewport();
  await page.getByRole('link', { name: 'Conhecer o projeto' }).click();
  await expect(page).toHaveURL(/#\/projects\/qa-recorder$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'QA-Recorder.',
  );
  await expect(page).toHaveTitle(/QA-Recorder/);
  await expect(
    page.getByRole('heading', { name: 'Funcionalidades principais' }),
  ).toBeVisible();
  const project = projectData.find((item) => item.slug === 'qa-recorder')!;
  for (const [title, items] of [
    ['Arquitetura e decisões técnicas', project.architecture],
    ['Desafios técnicos', project.challenges],
    ['Estratégia de testes e qualidade', project.testing],
    ['Resultados e benefícios', project.results],
  ] as const) {
    const heading = page.getByRole('heading', { name: title, exact: true });
    await expect(heading).toHaveCount(items.length ? 1 : 0);
    if (items.length) {
      const entries = heading.locator('..').getByRole('listitem');
      await expect(entries).toHaveText(items);
    }
  }
  await reload(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'QA-Recorder.',
  );
  await page.getByRole('link', { name: 'Voltar aos projetos' }).click();
  await expect(page.locator('#projects')).toBeInViewport();
  await openMenu(page);
  await page
    .getByRole('navigation')
    .getByRole('link', { name: 'Contato' })
    .click();
  await expect(page.locator('#contact')).toBeInViewport();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});

test('projeto sem conteúdo opcional oculta seções vazias e links privados', async ({
  page,
}) => {
  const project = {
    ...projectData[0],
    problem: null,
    solution: null,
    features: [],
    architecture: [],
    challenges: [],
    testing: [],
    results: [],
    gallery: [],
    repositoryUrl: null,
    links: [],
  };
  await page.route('**/data/projects.json', (route) =>
    route.fulfill({ json: [project] }),
  );
  await open(page, `/#/projects/${project.slug}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    `${project.name}.`,
  );
  for (const title of [
    'O problema',
    'A solução',
    'Funcionalidades principais',
    'Arquitetura e decisões técnicas',
    'Desafios técnicos',
    'Estratégia de testes e qualidade',
    'Resultados e benefícios',
    'Galeria',
    'Explore o projeto',
  ])
    await expect(
      page.getByRole('heading', { name: title, exact: true }),
    ).toHaveCount(0);
  await expect(page.getByRole('link', { name: /repositório/i })).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: 'Voltar aos projetos' }),
  ).toBeVisible();
});

test('links internos da home têm destinos válidos e não há overflow', async ({
  page,
}) => {
  await open(page, '/');
  await expect(page.locator('#about')).toBeAttached();
  const targets = await page
    .locator('a[href^="#/#"]')
    .evaluateAll((links) =>
      links.map((link) => link.getAttribute('href')!.split('#').at(-1)!),
    );
  expect(targets.length).toBeGreaterThan(0);
  for (const id of targets)
    await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
  for (const width of [320, 390, 768, 801, 901, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `Overflow em ${width}px`,
    ).toBe(true);
    expect(await headerLayoutProblems(page), `Header em ${width}px`).toEqual(
      [],
    );
  }
});

test('âncora direta, página desconhecida e projeto inexistente', async ({
  page,
}) => {
  await open(page, '/#about');
  await expect(page.locator('#about')).toBeInViewport();
  await open(page, '/#/projects/nao-existe');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'fora do roteiro',
  );
  await open(page, '/#/caminho-inexistente');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'fora do roteiro',
  );
  await page.getByRole('link', { name: 'Voltar ao portfólio' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Renato Bonetti',
  );
});

test('âncoras simples abrem todas as seções do menu', async ({ page }) => {
  await open(page, '/');
  const ids = await menuSectionIds(page);
  expect(ids).toContain('practice');
  for (const id of ids) {
    await page.goto('about:blank');
    await open(page, `/#${id}`);
    await expect(page, `Âncora #${id}`).toHaveURL(new RegExp(`/#/#${id}$`));
    await expect(page.locator(`#${id}`)).toBeInViewport();
  }
});

test('navegação por teclado e acessibilidade do menu', async ({ page }) => {
  await open(page, '/');
  await expect(page.locator('#about')).toBeAttached();
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: 'Pular para o conteúdo' }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  const toggle = page.getByRole('button', { name: 'Abrir menu' });
  if (await toggle.isVisible()) {
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('button', { name: 'Fechar menu' }),
    ).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Tab');
    await expect(
      page.getByRole('navigation').getByRole('link', { name: 'Sobre' }),
    ).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  }
});

test('falha de conteúdo permite recuperação sem tela vazia', async ({
  page,
}) => {
  await page.route('**/data/projects.json', (route) =>
    route.fulfill({ status: 503, body: 'Indisponível' }),
  );
  await open(page, '/');
  await expect(page.getByRole('alert')).toContainText('Não foi possível');
  await page.unroute('**/data/projects.json');
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Renato Bonetti',
  );
});

test('novos registros e projetos funcionam apenas com alterações nos JSONs', async ({
  page,
}) => {
  const newProject = {
    ...projectData[0],
    id: 'projeto-teste',
    slug: 'projeto-teste',
    name: 'Projeto de teste',
    order: 0,
  };
  const hiddenProject = {
    ...newProject,
    id: 'projeto-oculto',
    slug: 'projeto-oculto',
    name: 'Projeto oculto',
    visible: false,
  };
  const files = {
    experiences: experienceExamples.map((item) => ({ ...item, visible: true })),
    education: educationExamples.map((item) => ({ ...item, visible: true })),
    certifications: certificationExamples.map((item) => ({
      ...item,
      visible: true,
    })),
    projects: [...projectData, hiddenProject, newProject],
  };
  for (const [name, records] of Object.entries(files)) {
    await page.route(`**/data/${name}.json`, (route) =>
      route.fulfill({ json: records }),
    );
  }
  await open(page, '/');
  for (const id of ['experience', 'education', 'certifications'])
    await expect(page.locator(`#${id}`)).toBeAttached();
  await expect(
    page.getByText('Estudo em andamento', { exact: true }),
  ).toBeAttached();
  await expect(page.locator('.project-card h3').first()).toHaveText(
    'Projeto de teste',
  );
  await expect(
    page.getByRole('heading', { name: 'Projeto oculto' }),
  ).toHaveCount(0);
  await openMenu(page);
  await expect(
    page.getByRole('navigation').getByRole('link', { name: 'Formação' }),
  ).toBeVisible();
  await page
    .getByRole('navigation')
    .getByRole('link', { name: 'Projetos' })
    .click();
  await page
    .getByRole('link', { name: 'Projeto de teste', exact: true })
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Projeto de teste.',
  );
  await reload(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Projeto de teste.',
  );
  await open(page, '/#/projects/projeto-oculto');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'fora do roteiro',
  );
});

test('conteúdo dos cards da seção prática não ultrapassa o card', async ({
  page,
}) => {
  await open(page, '/#/#practice');
  const cards = page.locator('#practice').getByRole('article');
  await expect(cards).toHaveCount(published(practiceData.cases).length);
  for (const width of [390, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await cards.evaluateAll((elements) =>
      elements.flatMap((card) => {
        const limit = card.getBoundingClientRect().bottom;
        const deepest = Math.max(
          ...[...card.querySelectorAll('*')].map(
            (child) => child.getBoundingClientRect().bottom,
          ),
        );
        return deepest - limit > 1
          ? [`${card.querySelector('h3')?.textContent}: ${deepest - limit}px`]
          : [];
      }),
    );
    expect(overflow, `Conteúdo além do card em ${width}px`).toEqual([]);
  }
});

test('seção prática mostra o bug, a correção e o reteste pelo teclado', async ({
  page,
}) => {
  // Fluxo manual isolado do avanço automático das etapas (testado à parte):
  // com movimento reduzido o card não anima e o teste não depende de tempo.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '/#/#practice');
  const section = page.locator('#practice');
  await expect(section).toBeInViewport();
  await expect(
    section
      .getByRole('list', { name: 'Fluxo de trabalho' })
      .getByRole('listitem'),
  ).toHaveCount(practiceData.steps.length);
  const bugCase = published(practiceData.cases).find((item) => item.fix)!;
  const card = section
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: bugCase.title }) });
  const status = card.getByRole('status');
  const stage = (name: string) =>
    card.getByRole('button', { name, exact: true });
  const diff = card.getByRole('figure', { name: 'Diff da correção' });
  const countLines = (type: string) =>
    bugCase.fix!.diff.filter((line) => line.type === type).length;
  await expect(stage('Bug')).toHaveAttribute('aria-pressed', 'true');
  await expect(status).toContainText('bug encontrado');
  await expect(diff).toHaveCount(0);

  await stage('Bug').focus();
  await page.keyboard.press('Tab');
  await expect(stage('Correção')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(stage('Correção')).toHaveAttribute('aria-pressed', 'true');
  await expect(stage('Bug')).toHaveAttribute('aria-pressed', 'false');
  await expect(status).toContainText('correção aplicada');
  await expect(diff.getByRole('insertion')).toHaveCount(countLines('add'));
  await expect(diff.getByRole('deletion')).toHaveCount(countLines('remove'));

  await page.keyboard.press('Tab');
  await expect(stage('Reteste')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(stage('Reteste')).toHaveAttribute('aria-pressed', 'true');
  await expect(status).toContainText('reteste aprovado');
  await expect(diff).toHaveCount(0);
  await expect(
    card.getByText(bugCase.fix!.retest.split('\n').at(-1)!),
  ).toBeVisible();
});

test('experiências agrupadas por empresa: vínculo atual se desdobra na rolagem e as demais abrem pelo teclado', async ({
  page,
}) => {
  const groups = groupByCompany(
    published(contentSchemas.experiences.parse(experienceData)),
  );
  const current = groups.find((group) => group.current)!;
  const collapsed = groups.find((group) => !group.current)!;
  const section = page.locator('#experience');
  const company = (group: CompanyExperience) =>
    section.getByRole('button', { name: group.company, exact: true });
  const roles = (group: CompanyExperience) =>
    section.getByRole('list', { name: `Cargos em ${group.company}` });
  const role = (group: CompanyExperience) =>
    roles(group)
      .getByRole('listitem')
      .filter({
        has: page.getByRole('heading', {
          level: 4,
          name: group.positions[0].position,
          exact: true,
        }),
      });

  await open(page, '/');
  await expect(section).toBeAttached();
  for (const group of groups)
    await expect(company(group)).toHaveAttribute(
      'aria-expanded',
      String(group.current),
    );

  await expect(role(current)).toHaveCSS('opacity', '0');
  await role(current).evaluate((element) =>
    element.scrollIntoView({ block: 'center', behavior: 'instant' }),
  );
  await expect(role(current)).toHaveCSS('opacity', '1');

  await expect(roles(collapsed)).toBeHidden();
  await company(collapsed).focus();
  await page.keyboard.press('Enter');
  await expect(company(collapsed)).toHaveAttribute('aria-expanded', 'true');
  await expect(role(collapsed)).toBeVisible();
  await page.keyboard.press('Space');
  await expect(company(collapsed)).toHaveAttribute('aria-expanded', 'false');
  await expect(roles(collapsed)).toBeHidden();

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(role(current)).toHaveCSS('animation-name', 'none');
  await expect(role(current)).toHaveCSS('opacity', '1');
});

test.describe('Home pré-renderizada', () => {
  test.describe('sem JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('o HTML já traz o conteúdo e todas as seções do menu', async ({
      page,
    }) => {
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'Renato Bonetti Neto.',
      );
      await expect(page.getByText('Carregando portfólio…')).toHaveCount(0);
      const ids = await menuSectionIds(page);
      expect(ids).toContain('practice');
      for (const id of ids)
        await expect(page.locator(`#${id}`), `Seção #${id}`).toBeAttached();
      for (const project of published(projectData))
        await expect(
          page.getByRole('heading', { name: project.name, exact: true }),
        ).toBeAttached();
      // O código dos cards vem completo, sem depender da animação.
      const example = published(practiceData.cases).find((item) => !item.fix)!;
      await expect(page.getByText(example.code.split('\n')[0])).toBeVisible();
      // Os links do HTML usam o formato do HashRouter; `/projects/…` daria 404.
      await expect(
        page.getByRole('link', { name: 'Conhecer o projeto' }).first(),
      ).toHaveAttribute('href', `#/projects/${published(projectData)[0].slug}`);
    });
  });

  test('exibe o conteúdo antes dos dados e hidrata sem erros', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    const release = await holdContent(page, 'projects');
    await page.goto('/');
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toHaveText('Renato Bonetti Neto.');
    await expect(page.locator('html')).not.toHaveAttribute('data-app', 'ready');
    const prerendered = await heading.elementHandle();
    release();
    await waitForApp(page);
    // Hidratar reaproveita os nós do HTML; redesenhar os substituiria.
    expect(await prerendered!.evaluate((node) => node.isConnected)).toBe(true);
    const bugCase = published(practiceData.cases).find((item) => item.fix)!;
    const card = page
      .locator('#practice')
      .getByRole('article')
      .filter({ has: page.getByRole('heading', { name: bugCase.title }) });
    await card.getByRole('button', { name: 'Correção', exact: true }).click();
    await expect(card.getByRole('status')).toContainText('correção aplicada');
    expect(errors).toEqual([]);
  });

  test('com JSON diferente do build, redesenha a Home sem erro de hidratação', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    const [project] = published(projectData);
    const release = await holdContent(
      page,
      'projects',
      projectData.map((item) =>
        item.id === project.id ? { ...item, name: 'Projeto renomeado' } : item,
      ),
    );
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: project.name, exact: true }),
    ).toBeAttached();
    const prerendered = await page
      .getByRole('heading', { level: 1 })
      .elementHandle();
    release();
    await waitForApp(page);
    await expect(
      page.getByRole('heading', { name: 'Projeto renomeado', exact: true }),
    ).toBeAttached();
    await expect(
      page.getByRole('heading', { name: project.name, exact: true }),
    ).toHaveCount(0);
    expect(await prerendered!.evaluate((node) => node.isConnected)).toBe(false);
    expect(errors).toEqual([]);
  });

  test('link direto para um projeto não exibe a Home pré-renderizada', async ({
    page,
  }) => {
    const release = await holdContent(page, 'projects');
    await page.goto('/#/projects/qa-recorder');
    await expect(page.getByRole('status')).toContainText(
      'Carregando portfólio…',
    );
    await expect(page.getByRole('status')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Renato Bonetti Neto.' }),
    ).toHaveCount(0);
    release();
    await waitForApp(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'QA-Recorder.',
    );
  });
});

test.describe('animações da Hero e da prática', () => {
  const bugCase = published(practiceData.cases).find((item) => item.fix)!;
  const testCase = published(practiceData.cases).find(
    (item) => item.kind === 'test',
  )!;
  const cardOf = (page: Page, title: string) =>
    page
      .locator('#practice')
      .getByRole('article')
      .filter({ has: page.getByRole('heading', { name: title }) });

  test('inspetor da Hero dura menos de 5 s, some ao final e não bloqueia cliques', async ({
    page,
  }) => {
    await open(page, '/');
    const inspectors = page.getByTestId('hero-inspector');
    await expect(inspectors).toHaveCount(2);
    const endings = await inspectors.evaluateAll((nodes) =>
      nodes.map((node) => {
        const style = getComputedStyle(node);
        return (
          parseFloat(style.animationDelay) + parseFloat(style.animationDuration)
        );
      }),
    );
    for (const end of endings) expect(end).toBeLessThanOrEqual(5);
    // Congela o destaque do botão no meio da animação e clica através dele.
    const overlay = inspectors.last();
    await overlay.evaluate((node) => {
      const [animation] = node.getAnimations();
      const style = getComputedStyle(node);
      animation.pause();
      animation.currentTime =
        (parseFloat(style.animationDelay) +
          parseFloat(style.animationDuration) / 2) *
        1000;
    });
    await expect(overlay).toHaveCSS('visibility', 'visible');
    await expect(overlay).toHaveCSS('pointer-events', 'none');
    await page.getByRole('link', { name: 'Explorar projetos' }).click();
    await expect(page).toHaveURL(/#\/#projects$/);
    await expect(inspectors.first()).toHaveCSS('visibility', 'hidden');
  });

  test('o card do bug avança sozinho ao entrar na tela e para quando uma etapa é escolhida', async ({
    page,
  }) => {
    await page.clock.install();
    await open(page, '/');
    const card = cardOf(page, bugCase.title);
    const status = card.getByRole('status');
    const stage = (name: string) =>
      card.getByRole('button', { name, exact: true });
    await status.scrollIntoViewIfNeeded();
    await expect(status).toHaveAttribute('aria-live', 'off');
    await expect(stage('Bug')).toHaveAttribute('aria-pressed', 'true');
    // Avança o relógio da página até o próximo passo, sem esperar o tempo real.
    await page.clock.fastForward(10_000);
    await expect(stage('Correção')).toHaveAttribute('aria-pressed', 'true');
    await expect(
      card.getByRole('figure', { name: 'Diff da correção' }),
    ).toBeVisible();
    await page.clock.fastForward(10_000);
    await expect(stage('Reteste')).toHaveAttribute('aria-pressed', 'true');

    await stage('Bug').focus();
    await page.keyboard.press('Enter');
    await expect(stage('Bug')).toHaveAttribute('aria-pressed', 'true');
    await expect(status).not.toHaveAttribute('aria-live', 'off');
    await expect(card.getByText(/^Esperado:/)).toHaveCSS(
      'animation-name',
      'none',
    );
    await page.clock.fastForward(10_000);
    await expect(stage('Bug')).toHaveAttribute('aria-pressed', 'true');
  });

  test('os demais cards esperam fora da tela e digitam o código ao aparecer', async ({
    page,
  }) => {
    await open(page, '/');
    const card = cardOf(page, testCase.title);
    const firstLine = card.getByText(testCase.code.split('\n')[0]);
    const result = card.getByText(testCase.result!.text);
    const width = () =>
      firstLine.evaluate((node) => node.getBoundingClientRect().width);
    // Fora da tela, a digitação espera parada no início: só o cursor ocupa espaço.
    await expect(firstLine).toHaveCSS('animation-play-state', /paused/);
    expect(await width()).toBeLessThanOrEqual(2);
    await expect(result).toHaveCSS('opacity', '0');
    await result.scrollIntoViewIfNeeded();
    await expect(firstLine).toHaveCSS('animation-play-state', /running/);
    // Conclui as animações sem esperar o tempo real.
    await card.evaluate((node) =>
      node
        .getAnimations({ subtree: true })
        .forEach((animation) => animation.finish()),
    );
    expect(await width()).toBeGreaterThan(100);
    await expect(result).toHaveCSS('opacity', '1');
  });

  test('com movimento reduzido, Hero e cards ficam estáticos', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, '/');
    const inspectors = page.getByTestId('hero-inspector');
    await expect(inspectors).toHaveCount(2);
    for (const inspector of await inspectors.all()) {
      await expect(inspector).toHaveCSS('animation-name', 'none');
      await expect(inspector).toHaveCSS('visibility', 'hidden');
    }
    const card = cardOf(page, testCase.title);
    await card.scrollIntoViewIfNeeded();
    const firstLine = card.getByText(testCase.code.split('\n')[0]);
    await expect(firstLine).toBeVisible();
    await expect(firstLine).toHaveCSS('animation-name', 'none');
    await expect(card.getByText(testCase.result!.text)).toHaveCSS(
      'opacity',
      '1',
    );
    await expect(
      cardOf(page, bugCase.title).getByRole('status'),
    ).not.toHaveAttribute('aria-live', 'off');
  });
});
