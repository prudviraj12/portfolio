import type { Metadata } from 'next';
import { AchievementsPage } from '@/features/achievements/AchievementsPage';
import { getContent } from '@/server/content';

export async function generateMetadata(): Promise<Metadata> {
  const { events } = await getContent();
  return {
    title: 'Achievements',
    description: `Events Prudvi took part in: ${events.map((event) => event.title).join(', ')}.`,
    alternates: { canonical: '/achievements' },
  };
}

export default async function Achievements() {
  const { events, copy, projects } = await getContent();
  const names = Object.fromEntries(projects.map((project) => [project.slug, project.name]));
  return <AchievementsPage events={events} copy={copy.achievements} projectNames={names} />;
}
