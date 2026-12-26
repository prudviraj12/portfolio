import { headers } from 'next/headers';
import { absoluteUrl } from '@/lib/site';
import type { Profile, Project } from '@/content/schema';
export async function Structured({
  profile,
  project,
  links,
}: {
  profile: Profile;
  project?: Project;
  links?: string[];
}) {
  const author = {
    '@type': 'Person',
    name: profile.fullName,
    alternateName: profile.displayName,
    url: absoluteUrl('/'),
    sameAs: links,
  };
  const data = {
    '@context': 'https://schema.org',
    ...(project
      ? {
          '@type': 'SoftwareSourceCode',
          author,
          name: project.name,
          description: project.summary,
          url: absoluteUrl('/projects/' + project.slug),
          codeRepository: project.repository.url ?? undefined,
        }
      : author),
  };
  return (
    <script
      type="application/ld+json"
      nonce={(await headers()).get('x-nonce') ?? undefined}
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replaceAll('<', '\\u003c') }}
    />
  );
}
