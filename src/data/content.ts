import { getCollection, type CollectionEntry } from 'astro:content';

/** Drafts are only listed while developing. */
const visible = (entry: { data: { draft: boolean } }) => import.meta.env.DEV || !entry.data.draft;

export const getProjects = async () => (await getCollection('projects', visible)).sort((a, b) => a.data.order - b.data.order);
export const getNotes = async () => (await getCollection('notes', visible)).sort((a, b) => b.data.date.getTime() - a.data.date.getTime() || a.id.localeCompare(b.id));
export const getPublications = async () => (await getCollection('publications', visible)).sort((a, b) => b.data.year - a.data.year);

export type Project = CollectionEntry<'projects'>;
export type Note = CollectionEntry<'notes'>;
export type Publication = CollectionEntry<'publications'>;

export const longDate = (date: Date) => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
