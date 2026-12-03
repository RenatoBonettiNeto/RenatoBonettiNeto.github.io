import type { z } from 'zod';
import type {
  contentSchemas,
  experienceSchema,
  practiceCaseSchema,
  projectSchema,
  profileSchema,
} from '../schemas/content';

export type PortfolioData = {
  [K in keyof typeof contentSchemas]: z.infer<(typeof contentSchemas)[K]>;
};
export type Project = z.infer<typeof projectSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type PracticeCase = z.infer<typeof practiceCaseSchema>;
export type Experience = z.infer<typeof experienceSchema>;
export type CompanyExperience = {
  company: string;
  positions: Experience[];
  startDate: string | null;
  endDate: string | null;
  current: boolean;
};
export type SectionLink = { id: string; label: string };
