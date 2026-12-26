import type { Metadata } from 'next';
import { HomePage } from '@/features/home/HomePage';
import { getContent } from '@/server/content';

export const metadata: Metadata = { alternates: { canonical: '/' } };

export default async function Home() {
  const { profile, copy } = await getContent();
  return <HomePage profile={profile} copy={copy.home} />;
}
