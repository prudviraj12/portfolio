import 'server-only';
import { draftMode } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';
import { cache } from 'react';
import type { Project, SiteContent } from '@/content/schema';
import { getDraftContent, getPublishedContent } from './published';

/**
 * Whether this request may see unpublished text. Draft Mode is only a cookie, so it counts for nothing unless the
 * request also carries the session of the owner. Any doubt means no.
 */
export async function maySeeDrafts(): Promise<boolean> {
  try {
    if (!(await draftMode()).isEnabled) return false;
    /* Loaded here, so that ordinary visits never load the sign-in library. */
    const { getOwner } = await import('../auth');
    return (await getOwner()) !== null;
  } catch (error) {
    unstable_rethrow(error);
    return false;
  }
}

/**
 * Everything public pages may show. One call per request, shared by the layout, the page and metadata. Never
 * throws because of storage: without a working database it returns the last good copy or the approved seed text.
 */
export const getContent = cache(async (): Promise<SiteContent> =>
  (await maySeeDrafts()) ? getDraftContent() : getPublishedContent(),
);

export async function getProject(
  slug: string,
): Promise<{ project: Project; index: number; projects: Project[] } | null> {
  const { projects } = await getContent();
  const index = projects.findIndex((candidate) => candidate.slug === slug);
  const project = projects[index];
  return project === undefined ? null : { project, index, projects };
}
