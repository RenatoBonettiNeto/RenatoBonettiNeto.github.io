import {
  test,
  expect,
  type JSHandle,
  type Locator,
  type Page,
} from '@playwright/test';
import projectData from '../public/data/projects.json' with { type: 'json' };
import educationData from '../public/data/education.json' with { type: 'json' };
import practiceData from '../public/data/practice.json' with { type: 'json' };
import profileData from '../public/data/profile.json' with { type: 'json' };
import skillData from '../public/data/skills.json' with { type: 'json' };
import experienceData from '../public/data/experiences.json' with { type: 'json' };
import { contentSchemas } from '../src/schemas/content';
import type { CompanyExperience } from '../src/types/content';
import { groupByCompany, published } from '../src/utils/content';
import { swarmTiming } from '../src/utils/swarm';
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

/** O ✓ do Contato aparece estático (SVG), sem o canvas dos agentes. */
async function expectStaticCheck(page: Page) {
  const check = page.getByTestId('contact-check');
  await check.scrollIntoViewIfNeeded();
  await expect(check).toBeVisible();
  await expect(check).not.toHaveAttribute('data-live');
  await expect(page.getByTestId('swarm')).toHaveCount(0);
}

/** Os dois botões do inspetor (mobile e desktop) estão no cabeçalho, mas ocultos. */
async function expectHiddenInspectorToggles(page: Page) {
  const toggles = page
    .getByRole('banner')
    .getByRole('button', { name: 'Pausar inspetor', includeHidden: true });
  await expect(toggles).toHaveCount(2);
  for (const toggle of await toggles.all()) await expect(toggle).toBeHidden();
}

async function headerLayoutProblems(page: Page) {
  const banner = page.getByRole('banner');
  const brand = await banner
    .getByRole('link', { name: /Página inicial/ })
    .elementHandle();
  const brandBox = (await brand!.boundingBox())!;
  return banner.evaluate(
    (header, { brand, brandRight }) => {
      const problems: string[] = [];
      // Links e botões visíveis: menu e GitHub no desktop; inspetor e menu no mobile.
      for (const control of header.querySelectorAll('a, button')) {
        if (control === brand || !control.getClientRects().length) continue;
        const box = control.getBoundingClientRect();
        const name =
          control.textContent?.trim() ||
          control.getAttribute('aria-label') ||
          document.getElementById(control.getAttribute('aria-labelledby')!)
            ?.textContent;
        if (box.left < brandRight || box.right > innerWidth)
          problems.push(`"${name}" fora do espaço do header`);
      }
      const walker = document.createTreeWalker(header, NodeFilter.SHOW_TEXT);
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
    },
    { brand, brandRight: brandBox.x + brandBox.width },
  );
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
    'NeoQA Recorder.',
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
  await page
    .getByRole('link', { name: 'Conhecer o projeto NeoQA Recorder' })
    .click();
  await expect(page).toHaveURL(/#\/projects\/qa-recorder$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'NeoQA Recorder.',
  );
  await expect(page).toHaveTitle(/NeoQA Recorder/);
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
    'NeoQA Recorder.',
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

test('link de compartilhamento sem # abre a página do projeto', async ({
  page,
}) => {
  await page.goto('/projects/qa-recorder/');
  await expect(page).toHaveURL(/#\/projects\/qa-recorder$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'NeoQA Recorder.',
  );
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
      // O inspetor da Hero vem no HTML (só CSS); o botão de pausa exige JavaScript.
      await expect(page.getByTestId('inspector')).toHaveCount(2);
      await expectHiddenInspectorToggles(page);
      // O ✓ do Contato também vem pronto; os agentes exigem JavaScript.
      await expectStaticCheck(page);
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
      'NeoQA Recorder.',
    );
  });
});

/** Valor literal no código exibido pelo inspetor. */
type Literal = string | number | boolean | RegExp | { [key: string]: Literal };

/**
 * Lê o código exibido pelo inspetor, como
 * `getByRole('link', { name: /e-mail/ }).filter({ hasText: '@' })`, em uma
 * lista de chamadas com argumentos literais.
 */
function parseCalls(source: string) {
  const pattern =
    /\s*('(?:\\.|[^'\\])*'|\/(?:\\.|[^/\\])+\/[a-z]*|\w+|[(){}:,.])\s*/y;
  const tokens: string[] = [];
  while (pattern.lastIndex < source.length) {
    const match = pattern.exec(source);
    if (!match) throw new Error(`Código inválido no inspetor: ${source}`);
    tokens.push(match[1]);
  }
  let position = 0;
  const next = () => tokens[position++] ?? '';
  const take = (token: string) => {
    if (next() !== token)
      throw new Error(`Esperado "${token}" no código do inspetor: ${source}`);
  };
  function literal(): Literal {
    const token = next();
    if (token === '{') {
      const object: Record<string, Literal> = {};
      while (tokens[position] !== '}') {
        const key = next();
        take(':');
        object[key] = literal();
        if (tokens[position] === ',') position++;
      }
      take('}');
      return object;
    }
    if (token.startsWith("'"))
      return token.slice(1, -1).replace(/\\(.)/g, '$1');
    if (token.startsWith('/')) {
      const end = token.lastIndexOf('/');
      return new RegExp(token.slice(1, end), token.slice(end + 1));
    }
    if (/^\d+$/.test(token)) return Number(token);
    if (token === 'true' || token === 'false') return token === 'true';
    throw new Error(
      `Valor inesperado "${token}" no código do inspetor: ${source}`,
    );
  }
  const calls: { name: string; args: Literal[] }[] = [];
  for (;;) {
    const name = next();
    take('(');
    const args: Literal[] = [];
    while (tokens[position] !== ')') {
      args.push(literal());
      if (tokens[position] === ',') position++;
    }
    take(')');
    calls.push({ name, args });
    if (position === tokens.length) return calls;
    take('.');
  }
}

/** Monta, na página, o locator exibido pelo inspetor. */
function locateFrom(page: Page, source: string) {
  let scope: Page | Locator = page;
  for (const { name, args } of parseCalls(source)) {
    expect(['getByRole', 'filter', 'first'], source).toContain(name);
    const methods = scope as unknown as Record<
      string,
      (...args: Literal[]) => Locator
    >;
    scope = methods[name](...args);
  }
  return scope as Locator;
}

/** Executa sobre o alvo a asserção exibida pelo inspetor. */
async function assertFrom(target: Locator, source: string) {
  const [{ name, args }, ...rest] = parseCalls(source);
  expect(rest, source).toEqual([]);
  expect(
    [
      'toBeVisible',
      'toBeEnabled',
      'toBeInViewport',
      'toHaveAttribute',
      'toContainText',
    ],
    source,
  ).toContain(name);
  const matchers = expect(target, source) as unknown as Record<
    string,
    (...args: Literal[]) => Promise<void>
  >;
  await matchers[name](...args);
}

/**
 * Destaque do inspetor no invólucro do alvo (ou `null`). O alvo é o filho do
 * invólucro ou, como a foto dentro da moldura, um descendente dele.
 */
const inspectorOf = (target: Locator) =>
  target.evaluateHandle((element) =>
    element
      .closest('.inspect-target')
      ?.querySelector(':scope > [data-testid="inspector"]'),
  );

const hasInspector = async (target: Locator) =>
  (await inspectorOf(target)).evaluate((node) => node !== null);

/**
 * Onde o ponteiro toca o ✓ (no vértice), como fração do quadrado, e o raio,
 * também em fração do lado, em que o toque deixa o ✓ vazio.
 */
const swarmTouch = { x: 0.4, y: 0.8, hole: 0.08 };

/**
 * Pixels do canvas dos agentes no Contato: `pass` são verdes (no lugar ou
 * quase), `other` os demais (vermelhos e no caminho), `outside` os verdes fora
 * do quadrado do ✓ e `hole` os de qualquer cor perto do ponto de `swarmTouch`.
 */
const swarmPixels = async (page: Page) =>
  page.getByTestId('swarm').evaluate(
    (node, [slot, touch]) => {
      const canvas = node as HTMLCanvasElement;
      const { data, width } = canvas
        .getContext('2d')!
        .getImageData(0, 0, canvas.width, canvas.height);
      const area = canvas.getBoundingClientRect();
      const box = (slot as Element).getBoundingClientRect();
      const scale = canvas.width / area.width;
      const left = (box.left - area.left) * scale - 2;
      const right = (box.right - area.left) * scale + 2;
      const top = (box.top - area.top) * scale - 2;
      const bottom = (box.bottom - area.top) * scale + 2;
      const touchX = (box.left - area.left + box.width * touch.x) * scale;
      const touchY = (box.top - area.top + box.height * touch.y) * scale;
      const radius = box.width * touch.hole * scale;
      const pixels = { pass: 0, other: 0, outside: 0, hole: 0 };
      for (let index = 0; index < data.length; index += 4) {
        if (data[index + 3] < 40) continue;
        const x = (index / 4) % width;
        const y = Math.floor(index / 4 / width);
        if (Math.hypot(x - touchX, y - touchY) <= radius) pixels.hole++;
        const [red, green, blue] = data.subarray(index, index + 3);
        if (green < red + 60 || green < blue + 60) {
          pixels.other++;
          continue;
        }
        pixels.pass++;
        if (x < left || x > right || y < top || y > bottom) pixels.outside++;
      }
      return pixels;
    },
    [
      await page.getByTestId('contact-check').elementHandle(),
      swarmTouch,
    ] as const,
  );

/** Conta os quadros desenhados no canvas a partir de agora. */
const countDraws = (page: Page) =>
  page.evaluateHandle(() => {
    const counter = { count: 0 };
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      counter.count++;
      return clear.apply(this, args);
    };
    return counter;
  });

/** Indica se o nó ainda está na página (uma nova inspeção recria o destaque). */
const isConnected = (handle: JSHandle) =>
  handle.evaluate((node) => (node as Node | null)?.isConnected ?? false);

test.describe('inspetor e animações da prática', () => {
  const bugCase = published(practiceData.cases).find((item) => item.fix)!;
  const testCase = published(practiceData.cases).find(
    (item) => item.kind === 'test',
  )!;
  const cardOf = (page: Page, title: string) =>
    page
      .locator('#practice')
      .getByRole('article')
      .filter({ has: page.getByRole('heading', { name: title }) });

  const currentCompany = groupByCompany(
    published(contentSchemas.experiences.parse(experienceData)),
  ).find((group) => group.current)!;
  const [mainProject] = published(projectData);
  const [firstSkill] = published(contentSchemas.skills.parse(skillData));
  const photo = contentSchemas.profile.parse(profileData).photo!;
  /** Alvos do inspetor fora da Hero, na ordem em que o visitante os encontra rolando a página. */
  const inspectedTargets = (page: Page) => ({
    photo: page
      .locator('#about')
      .getByRole('img', { name: photo.alt, exact: true }),
    skill: page
      .locator('#skills')
      .getByRole('article', { name: firstSkill.name, exact: true }),
    company: page
      .locator('#experience')
      .getByRole('button', { name: currentCompany.company, exact: true }),
    certificate: page
      .locator('#certifications')
      .getByRole('link', { name: 'Verificar credencial' })
      .first(),
    project: page.getByRole('heading', { name: mainProject.name, exact: true }),
    email: page.locator('#contact').getByRole('link', { name: /e-mail/ }),
  });

  test('inspetor da Hero dura menos de 5 s, some ao final e não bloqueia cliques', async ({
    page,
  }) => {
    await open(page, '/');
    const inspectors = page.getByTestId('inspector');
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

  test('cada destaque do inspetor mostra um locator e uma asserção verdadeiros', async ({
    page,
  }) => {
    await open(page, '/');
    const inspectors = page.getByTestId('inspector');
    await expect(inspectors).toHaveCount(2);
    // Fora da Hero, o destaque aparece quando o alvo chega à tela.
    for (const target of Object.values(inspectedTargets(page))) {
      expect(await hasInspector(target)).toBe(false);
      await target.scrollIntoViewIfNeeded();
      await expect.poll(() => hasInspector(target)).toBe(true);
    }
    await expect(inspectors).toHaveCount(8);

    for (const overlay of await inspectors.all()) {
      const [locatorCode, assertionCode] = (await overlay.textContent())!.split(
        '✓',
      );
      // O locator exibido encontra um único elemento: o contornado pelo destaque.
      const target = locateFrom(page, locatorCode);
      await expect(target, locatorCode).toHaveCount(1);
      const contoured = await overlay.evaluate(
        (node, element) => {
          const wrapper = node.parentElement!;
          if (!wrapper.contains(element)) return false;
          const outer = node.getBoundingClientRect();
          // Parte visível do alvo: a foto ampliada é recortada pela moldura.
          let { left, top, right, bottom } = element!.getBoundingClientRect();
          for (
            let parent = element!.parentElement;
            parent && parent !== wrapper;
            parent = parent.parentElement
          ) {
            if (getComputedStyle(parent).overflow === 'visible') continue;
            const clip = parent.getBoundingClientRect();
            left = Math.max(left, clip.left);
            top = Math.max(top, clip.top);
            right = Math.min(right, clip.right);
            bottom = Math.min(bottom, clip.bottom);
          }
          return (
            outer.left <= left &&
            outer.top <= top &&
            outer.right >= right &&
            outer.bottom >= bottom
          );
        },
        await target.elementHandle(),
      );
      expect(contoured, locatorCode).toBe(true);
      // E a asserção exibida como aprovada passa de fato.
      await target.scrollIntoViewIfNeeded();
      await assertFrom(target, assertionCode);
    }

    // Na menor largura suportada, nenhuma etiqueta sai da tela (nomes longos quebram a linha).
    await page.setViewportSize({ width: 320, height: 640 });
    const outside = await inspectors.evaluateAll((nodes) =>
      nodes.flatMap((node) =>
        [...node.querySelectorAll('.inspector-tags > *')]
          .filter((tag) => {
            const box = tag.getBoundingClientRect();
            return box.width > 0 && (box.left < 0 || box.right > innerWidth);
          })
          .map((tag) => tag.textContent),
      ),
    );
    expect(outside).toEqual([]);
  });

  test('a Hero repete a inspeção enquanto está na tela e recomeça ao voltar ao início', async ({
    page,
  }) => {
    await page.clock.install();
    await open(page, '/');
    const title = page.getByTestId('inspector').first();
    const first = await title.elementHandle();
    await page.clock.fastForward(6_000);
    await expect.poll(() => isConnected(first!)).toBe(false);

    // Fora da tela, a Hero não repete.
    const { email } = inspectedTargets(page);
    await email.scrollIntoViewIfNeeded();
    await expect.poll(() => hasInspector(email)).toBe(true);
    const offscreen = await title.elementHandle();
    await page.clock.fastForward(20_000);
    expect(await isConnected(offscreen!)).toBe(true);

    await page.getByRole('link', { name: 'Voltar ao início' }).click();
    await expect.poll(() => isConnected(offscreen!)).toBe(false);
    await expect(title).toHaveCSS('animation-name', 'inspect');
  });

  test('o menu reinicia a inspeção da seção, mesmo com ela já na tela', async ({
    page,
  }) => {
    await page.clock.install();
    await open(page, '/');
    const { company } = inspectedTargets(page);
    const goToExperience = async () => {
      await openMenu(page);
      await page
        .getByRole('navigation', { name: 'Navegação principal' })
        .getByRole('link', { name: 'Experiência' })
        .click();
    };
    await goToExperience();
    await expect.poll(() => hasInspector(company)).toBe(true);
    await expect(company).toBeInViewport();
    const first = await inspectorOf(company);
    // Depois do destaque anterior (menos de 3 s), o mesmo link toca de novo.
    await page.clock.fastForward(3_000);
    await goToExperience();
    await expect.poll(() => isConnected(first)).toBe(false);
    expect(await hasInspector(company)).toBe(true);
  });

  test('a linha do tempo do cabeçalho acompanha a rolagem e acende a marca de cada seção', async ({
    page,
  }) => {
    await open(page, '/');
    const trace = page.getByRole('banner').getByTestId('trace');
    await expect(trace).toHaveAttribute('aria-hidden', 'true');
    const marks = trace.getByTestId('trace-mark');
    const ids = await menuSectionIds(page);
    await expect(marks).toHaveCount(ids.length);
    const progress = () =>
      trace
        .getByTestId('trace-fill')
        .evaluate((node) => new DOMMatrix(getComputedStyle(node).transform).a);
    const passed = 'rgb(88, 166, 255)';
    const pending = 'rgb(58, 74, 92)';

    // No topo, nada percorrido.
    expect(await progress()).toBeCloseTo(0, 2);
    for (const mark of await marks.all())
      await expect(mark).toHaveCSS('background-color', pending);

    // Pelo menu, até a experiência: acendem as marcas até ela, na ordem do menu.
    await openMenu(page);
    await page
      .getByRole('navigation', { name: 'Navegação principal' })
      .getByRole('link', { name: 'Experiência' })
      .click();
    const current = ids.indexOf('experience');
    for (const [index, id] of ids.entries()) {
      const mark = marks.nth(index);
      await expect(mark).toHaveAttribute('data-section', id);
      await expect(mark, id).toHaveCSS(
        'background-color',
        index <= current ? passed : pending,
      );
    }
    const middle = await progress();
    expect(middle).toBeGreaterThan(0);
    expect(middle).toBeLessThan(1);

    // No fim da página, tudo percorrido.
    await page.evaluate(() =>
      scrollTo(0, document.documentElement.scrollHeight),
    );
    await expect.poll(progress).toBeCloseTo(1, 2);
    for (const mark of await marks.all())
      await expect(mark).toHaveCSS('background-color', passed);
  });

  test('no Contato, os agentes saem do caos, formam o ✓ e param; o ponteiro os espalha e eles voltam', async ({
    page,
    isMobile,
  }) => {
    const chunks: string[] = [];
    page.on('request', (request) => {
      if (/\/swarm-[\w-]+\.js$/.test(request.url())) chunks.push(request.url());
    });
    // Depois do `install`, o relógio da página ainda corre em tempo real; com
    // ele pausado, a simulação só avança com `runFor` (e a semente fica fixa).
    const now = new Date('2026-01-05T12:00:00Z').getTime();
    await page.clock.install({ time: now });
    await open(page, '/');
    await page.clock.pauseAt(now + 60_000);
    const check = page.getByTestId('contact-check');
    const swarm = page.getByTestId('swarm');
    // Longe do Contato, a simulação nem foi baixada; o ✓ estático vem no HTML.
    await expect(check).toBeAttached();
    await expect(swarm).toHaveCount(0);
    expect(chunks).toEqual([]);

    // Ao chegar à seção: agentes espalhados, quase todos vermelhos.
    await page.locator('#contact').scrollIntoViewIfNeeded();
    await expect(swarm).toBeVisible();
    await expect(swarm).toHaveAttribute('aria-hidden', 'true');
    await expect(check).toHaveAttribute('data-swarm', 'moving');
    expect(chunks).toHaveLength(1);
    const start = await swarmPixels(page);
    expect(start.other).toBeGreaterThan(start.pass);

    // Em menos de 5 s, o ✓ verde fica pronto no quadrado e nada mais é desenhado.
    await page.clock.runFor(swarmTiming.limit + 100);
    await expect(check).toHaveAttribute('data-swarm', 'settled');
    const done = await swarmPixels(page);
    expect(done.pass).toBeGreaterThan(1000);
    expect(done).toMatchObject({ other: 0, outside: 0 });
    const draws = await countDraws(page);
    await page.clock.runFor(2_000);
    expect(await draws.evaluate((counter) => counter.count)).toBe(0);

    // O ponteiro (mouse ou toque) espalha os agentes, que voltam ao lugar.
    expect(done.hole).toBeGreaterThan(0);
    await check.scrollIntoViewIfNeeded();
    const box = (await check.boundingBox())!;
    const x = box.x + box.width * swarmTouch.x;
    const y = box.y + box.height * swarmTouch.y;
    if (isMobile) await page.touchscreen.tap(x, y);
    else await page.mouse.move(x, y);
    await expect(check).toHaveAttribute('data-swarm', 'moving');
    await page.clock.runFor(200);
    // Onde o ponteiro tocou, o ✓ fica vazio: os agentes fugiram.
    expect((await swarmPixels(page)).hole).toBe(0);
    if (!isMobile) await page.mouse.move(0, 0);
    await page.clock.runFor(swarmTiming.limit);
    await expect(check).toHaveAttribute('data-swarm', 'settled');
    expect(await swarmPixels(page)).toEqual(done);

    // Pelo menu, de volta ao Contato: o caos e o ✓ de novo.
    await openMenu(page);
    await page
      .getByRole('navigation', { name: 'Navegação principal' })
      .getByRole('link', { name: 'Contato' })
      .click();
    // A rolagem e o aviso da navegação acontecem no quadro seguinte.
    await page.clock.runFor(swarmTiming.step);
    await expect(check).toHaveAttribute('data-swarm', 'moving');
    await page.clock.runFor(swarmTiming.limit + 100);
    await expect(check).toHaveAttribute('data-swarm', 'settled');
    expect(await swarmPixels(page)).toEqual(done);
  });

  test('pausar o inspetor vale para a página toda e fica salvo para a próxima visita', async ({
    page,
  }) => {
    await page.clock.install();
    await open(page, '/');
    const inspectors = page.getByTestId('inspector');
    // O botão fica no cabeçalho fixo: dá para pausar longe do topo da página.
    await page
      .locator('#practice')
      .getByRole('heading', { level: 2 })
      .scrollIntoViewIfNeeded();
    await expect(page.getByRole('heading', { level: 1 })).not.toBeInViewport();
    const pause = page
      .getByRole('banner')
      .getByRole('button', { name: 'Pausar inspetor' });
    await expect(pause).toBeInViewport();
    // Botão só com ícone: o tooltip é o nome e abre inteiro, abaixo do cabeçalho.
    await pause.hover();
    await expect(
      page
        .getByRole('banner')
        .getByRole('tooltip', { name: 'Pausar inspetor' }),
    ).toBeInViewport({ ratio: 1 });
    await pause.click();
    await expect(
      page
        .getByRole('banner')
        .getByRole('button', { name: 'Retomar inspetor' }),
    ).toBeFocused();
    for (const inspector of await inspectors.all())
      await expect(inspector).toHaveCSS('display', 'none');
    const paused = await inspectors.first().elementHandle();
    await page.clock.fastForward(20_000);
    expect(await isConnected(paused!)).toBe(true);
    const { email } = inspectedTargets(page);
    await email.scrollIntoViewIfNeeded();
    await expect(email).toBeInViewport();
    expect(await hasInspector(email)).toBe(false);
    // O ✓ do Contato também fica estático, sem os agentes.
    await expectStaticCheck(page);

    // Na próxima visita, a pausa vale antes mesmo de o React assumir a página.
    const release = await holdContent(page, 'projects');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-inspector', 'off');
    await expect(inspectors).toHaveCount(2);
    for (const inspector of await inspectors.all())
      await expect(inspector).toHaveCSS('display', 'none');
    release();
    await waitForApp(page);
    await page.getByRole('button', { name: 'Retomar inspetor' }).click();
    await expect(
      page.getByRole('button', { name: 'Pausar inspetor' }),
    ).toBeFocused();
    await expect(page.locator('html')).not.toHaveAttribute('data-inspector');
    await expect(inspectors.first()).toHaveCSS('display', 'block');
    await expect(inspectors.first()).toHaveCSS('animation-name', 'inspect');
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
    const chunks: string[] = [];
    page.on('request', (request) => {
      if (/\/swarm-[\w-]+\.js$/.test(request.url())) chunks.push(request.url());
    });
    await open(page, '/');
    const inspectors = page.getByTestId('inspector');
    await expect(inspectors).toHaveCount(2);
    for (const inspector of await inspectors.all()) {
      await expect(inspector).toHaveCSS('animation-name', 'none');
      await expect(inspector).toHaveCSS('visibility', 'hidden');
    }
    // Sem animação, não há botão de pausa, linha do tempo nem destaques ao rolar.
    await expectHiddenInspectorToggles(page);
    await expect(page.getByTestId('trace')).toBeAttached();
    await expect(page.getByTestId('trace')).toBeHidden();
    const { email } = inspectedTargets(page);
    await email.scrollIntoViewIfNeeded();
    await expect(email).toBeInViewport();
    expect(await hasInspector(email)).toBe(false);
    // No Contato, o ✓ já vem pronto: sem agentes nem o download da simulação.
    await expectStaticCheck(page);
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
    // Depois de passar pelo Contato, a simulação continua sem ser baixada.
    await expect(page.getByTestId('swarm')).toHaveCount(0);
    expect(chunks).toEqual([]);
  });
});

test.describe('segurança', () => {
  type Watched = { violations: string[]; injected?: boolean };

  test('a CSP do build não bloqueia o site e barra scripts injetados', async ({
    page,
  }) => {
    const errors = collectErrors(page);
    // Registra violações desde o início do carregamento, antes dos scripts da página.
    await page.addInitScript(() => {
      const watched = window as unknown as Watched;
      watched.violations = [];
      document.addEventListener('securitypolicyviolation', (event) =>
        watched.violations.push(
          `${event.effectiveDirective} ${event.blockedURI}`,
        ),
      );
    });
    const violations = () =>
      page.evaluate(() => (window as unknown as Watched).violations);

    await open(page, '/');
    await expect(
      page.locator('meta[http-equiv="Content-Security-Policy"]'),
    ).toHaveAttribute('content', /script-src 'self' 'sha256-[^']+'(;|$)/);
    // Percorre a Home inteira (imagens, fontes, animações) e um projeto.
    await page.getByRole('contentinfo').scrollIntoViewIfNeeded();
    await page
      .getByRole('link', { name: 'Conhecer o projeto NeoQA Recorder' })
      .click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'NeoQA Recorder.',
    );
    expect(await violations()).toEqual([]);
    expect(errors).toEqual([]);

    // Um script inserido no DOM, como faria um XSS, não executa.
    const ran = await page.evaluate(() => {
      const script = document.createElement('script');
      script.textContent = 'window.injected = true';
      document.head.append(script);
      return (window as unknown as Watched).injected === true;
    });
    expect(ran).toBe(false);
    await expect
      .poll(violations)
      .toContainEqual(expect.stringMatching(/^script-src-elem inline$/));
  });
});
