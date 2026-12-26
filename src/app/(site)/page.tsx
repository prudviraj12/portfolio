import { Structured } from '@/components/Structured';
import type { Metadata } from 'next';
import { HomePage } from '@/features/home/HomePage';
import { getContent } from '@/server/content';

export const metadata: Metadata = { alternates: { canonical: '/' } };

export default async function Home() {
  const { profile, copy, contact } = await getContent();
  return (
    <>
      <Structured profile={profile} links={contact.links.map((l) => l.url)} />
      <HomePage profile={profile} copy={copy.home} />
    </>
  );
}
