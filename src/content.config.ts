import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const source = (folder: string) => glob({ pattern: '**/[^_]*.md', base: `./src/content/${folder}` });
/** `draft: true` keeps an entry out of the built site. It still shows, marked, while you run `npm run dev`. */
const draft = z.boolean().default(false);
const links = z.array(z.object({
  label: z.string(),
  url: z.url({ protocol: /^https$/ }),
  /** Set to false while a page is private. The site then says so instead of linking to an error page. */
  public: z.boolean().default(true),
})).default([]);

export const projectStatus = ['Concept', 'In development', 'Experimental', 'Under validation', 'In revision', 'Complete', 'Published', 'Archived'] as const;
export const publicationStatus = ['Published', 'Accepted', 'Submitted', 'In revision', 'Preprint', 'Dataset', 'In preparation'] as const;
export const areas = ['biology', 'sensing', 'machine-learning', 'computational-biology', 'reproducibility'] as const;

const projects = defineCollection({
  loader: source('projects'),
  schema: z.object({
    title: z.string(),
    /** Short name for lists and the page title. */
    name: z.string(),
    summary: z.string(),
    question: z.string(),
    status: z.enum(projectStatus),
    statusNote: z.string(),
    period: z.string(),
    role: z.string(),
    data: z.string(),
    tools: z.array(z.string()),
    areas: z.array(z.enum(areas)),
    links,
    /** Figure shown under the title. Names are in src/components/figures/index.ts. */
    figure: z.string().optional(),
    /** Figures shown after a section, keyed by the section heading, for example { Findings: splits }. */
    sectionFigures: z.record(z.string(), z.string()).default({}),
    order: z.number(),
    draft,
  }),
});

const publications = defineCollection({
  loader: source('publications'),
  schema: z.object({
    title: z.string(),
    authors: z.array(z.string()),
    status: z.enum(publicationStatus),
    /** Journal, conference or archive. Leave out until it is certain. */
    venue: z.string().optional(),
    year: z.number(),
    doi: z.string().optional(),
    links,
    project: reference('projects').optional(),
    draft,
  }),
});

const notes = defineCollection({
  loader: source('notes'),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    summary: z.string(),
    project: reference('projects').optional(),
    draft,
  }),
});

export const collections = { projects, publications, notes };
