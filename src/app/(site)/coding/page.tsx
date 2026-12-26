import type { Metadata } from 'next';
import { CodingPage } from '@/features/coding/CodingPage';
import { getContent } from '@/server/content';

export const metadata: Metadata = {
  title: 'Coding',
  description: 'Public GitHub activity as a city you can walk through, LeetCode progress, and a small terminal.',
  alternates: { canonical: '/coding' },
};

export default async function Coding() {
  const { copy, contact } = await getContent();
  return <CodingPage copy={copy.coding} contact={contact} />;
}
