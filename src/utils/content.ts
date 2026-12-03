import type {
  CompanyExperience,
  Experience,
  PortfolioData,
  SectionLink,
} from '../types/content';

export function published<T extends { visible: boolean; order: number }>(
  records: T[],
): T[] {
  return records
    .filter((record) => record.visible)
    .sort((a, b) => a.order - b.order);
}

export function formatMonth(value?: string | null): string | null {
  if (!value || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  const [year, month] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('pt-BR', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export function formatPeriod(
  start?: string | null,
  end?: string | null,
  current = false,
): string | null {
  const from = formatMonth(start);
  const to = current ? 'Atual' : formatMonth(end);
  return [from, to].filter(Boolean).join(' — ') || null;
}

/** Agrupa cargos pelo texto exato de `company`, na ordem da primeira aparição. */
export function groupByCompany(experiences: Experience[]): CompanyExperience[] {
  const groups = new Map<string, Experience[]>();
  for (const item of experiences)
    groups.set(item.company, [...(groups.get(item.company) ?? []), item]);
  return [...groups].map(([company, positions]) => {
    const current = positions.some((item) => item.current);
    const known = (dates: (string | null | undefined)[]) =>
      dates.filter((date): date is string => !!date).sort();
    return {
      company,
      positions,
      current,
      startDate: known(positions.map((item) => item.startDate))[0] ?? null,
      endDate: current
        ? null
        : (known(positions.map((item) => item.endDate)).at(-1) ?? null),
    };
  });
}

/** Seções da Home na ordem do menu; `label` nulo oculta a seção sem dados. */
const sections: {
  id: string;
  label: (data: PortfolioData) => string | null;
}[] = [
  { id: 'about', label: () => 'Sobre' },
  {
    id: 'skills',
    label: (data) => (data.skills.length ? 'Competências' : null),
  },
  {
    id: 'practice',
    label: (data) => (data.practice.cases.length ? 'Na prática' : null),
  },
  {
    id: 'experience',
    label: (data) => (data.experiences.length ? 'Experiência' : null),
  },
  {
    id: 'education',
    label: (data) => (data.education.length ? 'Formação' : null),
  },
  {
    id: 'certifications',
    label: (data) =>
      data.certifications.length ? learningLabel(data.certifications) : null,
  },
  {
    id: 'projects',
    label: (data) => (data.projects.length ? 'Projetos' : null),
  },
  { id: 'contact', label: () => 'Contato' },
];

const sectionIds = sections.map(({ id }) => id);

export function navigation(data: PortfolioData): SectionLink[] {
  return sections.flatMap(({ id, label }) => {
    const text = label(data);
    return text ? [{ id, label: text }] : [];
  });
}

/** Indica se o hash corresponde à Home (`''`, `#/` ou `#/#secao`), a única rota pré-renderizada. */
export function isHomeHash(hash: string): boolean {
  return hash === '' || hash === '#' || hash === '#/' || hash.startsWith('#/#');
}

/**
 * Impressão digital (FNV-1a) dos dados publicados. O HTML pré-renderizado só é
 * hidratado quando os dados carregados no navegador são os mesmos do build.
 */
export function contentVersion(data: PortfolioData): string {
  const text = JSON.stringify(data);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Converte a âncora simples de uma seção (`#about`) no formato do HashRouter (`#/#about`). */
export function canonicalSectionHash(hash: string): string | null {
  return hash.startsWith('#') && sectionIds.includes(hash.slice(1))
    ? `#/${hash}`
    : null;
}

export function learningLabel(
  records: PortfolioData['certifications'],
): string {
  if (records.length && records.every((item) => item.kind === 'course'))
    return 'Cursos';
  if (records.every((item) => item.kind !== 'course')) return 'Certificações';
  return 'Cursos e certificações';
}

export const sectionPath = (id: string) => `/#${id}`;
