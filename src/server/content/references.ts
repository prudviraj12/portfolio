import 'server-only';
import type { ContentKind, ContentOf, SiteContent } from '@/content/schema';

/**
 * Entries point at each other by slug: a skill names the projects it was used in, an event names its project.
 * A link to nowhere never blocks saving, because the owner may be about to create the other side. The editor
 * gets a warning, and visitors never see the broken link.
 */

export interface ReferenceWarning {
  /** Field that holds the reference, such as `items.0.projects.1`. */
  path: string;
  /** What kind of thing is missing, and which one. */
  to: 'project' | 'skill' | 'file';
  target: string;
  message: string;
}

/** What exists right now. Projects map to whether visitors can see them. */
export interface KnownTargets {
  projects: ReadonlyMap<string, boolean>;
  skills: ReadonlySet<string>;
  assets: ReadonlySet<string>;
}

type Finder<K extends ContentKind> = (data: ContentOf<K>, known: KnownTargets) => ReferenceWarning[];

function projectWarning(path: string, slug: string | null, known: KnownTargets): ReferenceWarning[] {
  if (slug === null) return [];
  const isPublished = known.projects.get(slug);
  if (isPublished === true) return [];
  const message =
    isPublished === false
      ? `The project "${slug}" is not published, so visitors will not see this link.`
      : `There is no project called "${slug}", so visitors will not see this link.`;
  return [{ path, to: 'project', target: slug, message }];
}

const finders: { [K in ContentKind]?: Finder<K> } = {
  education: (data, known) =>
    data.chapters.flatMap((chapter, c) =>
      chapter.topics.flatMap((topic, t) =>
        projectWarning(`chapters.${c}.topics.${t}.project`, topic.project, known),
      ),
    ),
  'skill-cluster': (data, known) => {
    const skills = new Set([...known.skills, ...data.items.map((item) => item.id)]);
    return data.items.flatMap((item, i) => [
      ...item.projects.flatMap((slug, p) => projectWarning(`items.${i}.projects.${p}`, slug, known)),
      ...item.related.flatMap((id, r) =>
        skills.has(id)
          ? []
          : [
              {
                path: `items.${i}.related.${r}`,
                to: 'skill' as const,
                target: id,
                message: `There is no skill with the id "${id}".`,
              },
            ],
      ),
    ]);
  },
  event: (data, known) => [
    ...projectWarning('project', data.project, known),
    ...data.certificates.flatMap((certificate, c) =>
      known.assets.has(certificate.assetId)
        ? []
        : [
            {
              path: `certificates.${c}.assetId`,
              to: 'file' as const,
              target: certificate.assetId,
              message: 'This certificate file no longer exists.',
            },
          ],
    ),
  ],
};

export function findBrokenReferences<K extends ContentKind>(
  kind: K,
  data: ContentOf<K>,
  known: KnownTargets,
): ReferenceWarning[] {
  const find = finders[kind] as Finder<K> | undefined;
  return find?.(data, known) ?? [];
}

/** Drops links to projects and skills that are not part of this content, so no page shows a dead link. */
export function withoutBrokenReferences(content: SiteContent): SiteContent {
  const projects = new Set(content.projects.map((project) => project.slug));
  const skills = new Set(content.skills.flatMap((cluster) => cluster.items.map((item) => item.id)));
  const existing = (slug: string | null) => (slug !== null && projects.has(slug) ? slug : null);
  return {
    ...content,
    education: {
      ...content.education,
      chapters: content.education.chapters.map((chapter) => ({
        ...chapter,
        topics: chapter.topics.map((topic) => ({ ...topic, project: existing(topic.project) })),
      })),
    },
    skills: content.skills.map((cluster) => ({
      ...cluster,
      items: cluster.items.map((item) => ({
        ...item,
        projects: item.projects.filter((slug) => projects.has(slug)),
        related: item.related.filter((id) => skills.has(id)),
      })),
    })),
    events: content.events.map((event) => ({ ...event, project: existing(event.project) })),
  };
}
