import { contentSchemas } from '../schemas/content';
import { published } from '../utils/content';
import type { PortfolioData } from '../types/content';
import type { z } from 'zod';

export const contentFiles = [
  'profile',
  'experiences',
  'education',
  'certifications',
  'skills',
  'practice',
  'projects',
] as const;
export type ContentFiles = Record<(typeof contentFiles)[number], unknown>;

function parse<T>(name: string, schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success)
    throw new Error(
      `Conteúdo inválido em ${name}.json: ${parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')}`,
    );
  return parsed.data;
}

/** Valida os arquivos e publica apenas os registros visíveis, em ordem. Usado no navegador e na pré-renderização. */
export function parsePortfolio(files: ContentFiles): PortfolioData {
  const practice = parse('practice', contentSchemas.practice, files.practice);
  return {
    profile: parse('profile', contentSchemas.profile, files.profile),
    experiences: published(
      parse('experiences', contentSchemas.experiences, files.experiences),
    ),
    education: published(
      parse('education', contentSchemas.education, files.education),
    ),
    certifications: published(
      parse(
        'certifications',
        contentSchemas.certifications,
        files.certifications,
      ),
    ),
    skills: published(parse('skills', contentSchemas.skills, files.skills)),
    practice: { ...practice, cases: published(practice.cases) },
    projects: published(
      parse('projects', contentSchemas.projects, files.projects),
    ),
  };
}

async function fetchFile(name: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${name}.json`, {
    signal,
  });
  if (!response.ok)
    throw new Error(
      `Não foi possível carregar ${name}.json (HTTP ${response.status}).`,
    );
  return response.json();
}

export async function loadPortfolio(
  signal?: AbortSignal,
): Promise<PortfolioData> {
  const values = await Promise.all(
    contentFiles.map((name) => fetchFile(name, signal)),
  );
  return parsePortfolio(
    Object.fromEntries(
      contentFiles.map((name, index) => [name, values[index]]),
    ) as ContentFiles,
  );
}
