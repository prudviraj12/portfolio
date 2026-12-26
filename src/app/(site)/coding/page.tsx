import { readStats } from '@/server/stats';
import type { Metadata } from 'next';
import { CodingPage } from '@/features/coding/CodingPage';
import { getContent } from '@/server/content';

export const metadata: Metadata = {
  title: 'Coding',
  description:
    'Public GitHub activity as a city you can walk through, LeetCode progress, and a small terminal.',
  alternates: { canonical: '/coding' },
};

export default async function Coding() {
  const { copy, contact, projects, skills, profile } = await getContent();
  return (
    <CodingPage
      stats={await readStats().catch(() => ({ github: null, leetcode: null }))}
      commands={{
        whoami: profile.fullName + ' ? ' + profile.introduction,
        projects: projects.map((p) => p.name).join(' ? '),
        skills: skills.flatMap((c) => c.items.map((i) => i.name)).join(' ? '),
      }}
      copy={copy.coding}
      contact={contact}
    />
  );
}
