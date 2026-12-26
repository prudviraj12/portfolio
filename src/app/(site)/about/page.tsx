import type { Metadata } from 'next';
import { AboutPage } from '@/features/about/AboutPage';
import { getContent } from '@/server/content';

export async function generateMetadata(): Promise<Metadata> {
  const { profile } = await getContent();
  return {
    title: 'About',
    description: `${profile.fullName}, known as ${profile.displayName}. ${profile.degreeShort} student and developer in ${profile.city}. Speaks ${profile.languages.join(', ')}.`,
    alternates: { canonical: '/about' },
  };
}

export default async function About() {
  const { profile, availability } = await getContent();
  return <AboutPage profile={profile} availability={availability} />;
}
