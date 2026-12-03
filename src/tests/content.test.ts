import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  certificationSchema,
  contentSchemas,
  educationSchema,
  experienceSchema,
  practiceCaseSchema,
  profileSchema,
} from '../schemas/content';
import {
  canonicalSectionHash,
  formatMonth,
  formatPeriod,
  groupByCompany,
  navigation,
  published,
} from '../utils/content';
import { completePortfolio, experience, portfolio } from './fixtures';

describe('publicação e ordenação', () => {
  it('ordena por order, remove invisíveis e preserva a entrada', () => {
    const records = [
      { ...experience, id: 'later', order: 3 },
      { ...experience, id: 'hidden', visible: false, order: 0 },
      { ...experience, id: 'first', order: 1 },
    ];
    expect(published(records).map((record) => record.id)).toEqual([
      'first',
      'later',
    ]);
    expect(records[0].id).toBe('later');
  });
  it('mantém a ordem original quando order é igual', () => {
    expect(
      published([
        { ...experience, id: 'a' },
        { ...experience, id: 'b' },
      ]).map((item) => item.id),
    ).toEqual(['a', 'b']);
  });
});
describe('âncoras das seções', () => {
  it('normaliza a âncora simples de todas as seções do menu', () => {
    const ids = navigation(completePortfolio).map(({ id }) => id);
    expect(ids).toContain('practice');
    for (const id of ids)
      expect(canonicalSectionHash(`#${id}`)).toBe(`#/#${id}`);
  });
  it('mantém rotas, a forma canônica e âncoras desconhecidas', () => {
    for (const hash of [
      '',
      '#',
      '#/',
      '#/#about',
      '#/projects/qa-recorder',
      '#inexistente',
      '#About',
    ])
      expect(canonicalSectionHash(hash)).toBeNull();
  });
});
describe('agrupamento de experiências', () => {
  const role = (id: string, company: string, extra: object = {}) =>
    experienceSchema.parse({
      ...experience,
      current: false,
      endDate: null,
      id,
      company,
      ...extra,
    });
  it('agrupa por empresa na ordem da primeira aparição, sem reordenar cargos', () => {
    const groups = groupByCompany([
      role('a-atual', 'A', { startDate: '2025-09', current: true }),
      role('b-unico', 'B', { startDate: '2026-04', endDate: '2026-06' }),
      role('a-antigo', 'A', { startDate: '2024-06', endDate: '2025-09' }),
    ]);
    expect(groups.map((group) => group.company)).toEqual(['A', 'B']);
    expect(groups[0].positions.map((item) => item.id)).toEqual([
      'a-atual',
      'a-antigo',
    ]);
  });
  it('calcula o período total e o vínculo atual da empresa', () => {
    const [current, past, undated] = groupByCompany([
      role('a1', 'A', { startDate: '2024-06', endDate: '2025-09' }),
      role('a2', 'A', { startDate: '2025-09', current: true }),
      role('b1', 'B', { startDate: '2023-01', endDate: '2024-04' }),
      role('b2', 'B', { startDate: '2024-04', endDate: '2024-07' }),
      role('c1', 'C', { startDate: null }),
    ]);
    expect(current).toMatchObject({
      startDate: '2024-06',
      endDate: null,
      current: true,
    });
    expect(past).toMatchObject({
      startDate: '2023-01',
      endDate: '2024-07',
      current: false,
    });
    expect(undated).toMatchObject({ startDate: null, endDate: null });
  });
});
describe('datas', () => {
  it('formata mês sem deslocamento de fuso e aceita datas ausentes', () => {
    expect(formatMonth('2024-01')).toBe('jan. de 2024');
    expect(formatMonth(null)).toBeNull();
    expect(formatMonth('2024-13')).toBeNull();
    expect(formatPeriod(null, null)).toBeNull();
    expect(formatPeriod(null, null, true)).toBe('Atual');
    expect(formatPeriod('2024-01', null, true)).toBe('jan. de 2024 — Atual');
  });
  it('rejeita meses e intervalos inválidos', () => {
    expect(
      experienceSchema.safeParse({ ...experience, startDate: '2024-13' })
        .success,
    ).toBe(false);
    expect(
      experienceSchema.safeParse({
        ...experience,
        current: true,
        endDate: '2025-01',
      }).success,
    ).toBe(false);
    expect(
      experienceSchema.safeParse({
        ...experience,
        current: false,
        endDate: '2023-01',
      }).success,
    ).toBe(false);
    expect(
      educationSchema.safeParse({
        id: 'curso',
        course: 'Exemplo',
        institution: 'Exemplo',
        status: 'completed',
        startDate: '2025-01',
        endDate: '2024-01',
      }).success,
    ).toBe(false);
  });
});
describe('esquemas', () => {
  it.each(Object.entries(contentSchemas))(
    'valida o JSON real de %s',
    (name, schema) => {
      const json = JSON.parse(readFileSync(`public/data/${name}.json`, 'utf8'));
      expect(schema.safeParse(json).success).toBe(true);
    },
  );
  it('permite dados opcionais ausentes e define defaults', () => {
    const result = experienceSchema.parse({
      ...experience,
      technologies: undefined,
      startDate: null,
      endDate: null,
    });
    expect(result.technologies).toEqual([]);
    expect(
      profileSchema.safeParse({
        ...portfolio.profile,
        linkedinUrl: undefined,
        resumeUrl: null,
        email: null,
      }).success,
    ).toBe(true);
  });
  it('exige campos, URLs seguras e slugs únicos', () => {
    expect(
      experienceSchema.safeParse({ ...experience, company: '' }).success,
    ).toBe(false);
    expect(
      profileSchema.safeParse({
        ...portfolio.profile,
        githubUrl: 'javascript:alert(1)',
      }).success,
    ).toBe(false);
    expect(
      profileSchema.safeParse({
        ...portfolio.profile,
        resumeUrl: '//exemplo.com/cv.pdf',
      }).success,
    ).toBe(false);
    expect(
      profileSchema.safeParse({
        ...portfolio.profile,
        resumeUrl: '/assets/../cv.pdf',
      }).success,
    ).toBe(false);
    expect(
      contentSchemas.experiences.safeParse([experience, experience]).success,
    ).toBe(false);
    expect(
      contentSchemas.projects.safeParse([
        portfolio.projects[0],
        { ...portfolio.projects[0], id: 'outro-id' },
      ]).success,
    ).toBe(false);
  });
  it('não trata estudos em andamento como credenciais obtidas', () => {
    const study = {
      id: 'estudo',
      name: 'Curso exemplo',
      issuer: 'Emissor exemplo',
      status: 'in-progress',
    };
    expect(certificationSchema.safeParse(study).success).toBe(true);
    expect(
      certificationSchema.safeParse({ ...study, credentialId: 'ABC' }).success,
    ).toBe(false);
    expect(
      certificationSchema.safeParse({ ...study, issueDate: '2025-01' }).success,
    ).toBe(false);
    expect(
      certificationSchema.safeParse({
        ...study,
        kind: 'course',
        completionDate: '2025-01',
      }).success,
    ).toBe(false);
    expect(
      certificationSchema.safeParse({
        ...study,
        status: 'completed',
        issueDate: '2025-02',
        expiryDate: '2024-01',
      }).success,
    ).toBe(false);
  });
});
describe('casos práticos', () => {
  const example = {
    id: 'caso-exemplo',
    kind: 'test',
    title: 'Caso de exemplo',
    description: 'Descrição de exemplo.',
    file: 'exemplo.spec.ts',
    code: "test('exemplo', async () => {});",
  };
  const fix = {
    diff: [{ type: 'add', text: 'linha nova' }],
    retest: '1 passed',
  };
  it('aceita correção apenas em casos do tipo bug', () => {
    expect(practiceCaseSchema.safeParse(example).success).toBe(true);
    expect(practiceCaseSchema.safeParse({ ...example, fix }).success).toBe(
      false,
    );
    expect(
      practiceCaseSchema.safeParse({ ...example, kind: 'bug', fix }).success,
    ).toBe(true);
  });
  it('exige ao menos uma linha alterada no diff da correção', () => {
    expect(
      practiceCaseSchema.safeParse({
        ...example,
        kind: 'bug',
        fix: { ...fix, diff: [{ type: 'context', text: 'sem alteração' }] },
      }).success,
    ).toBe(false);
  });
  it('rejeita casos com id duplicado', () => {
    expect(
      contentSchemas.practice.safeParse({ cases: [example, example] }).success,
    ).toBe(false);
  });
});
