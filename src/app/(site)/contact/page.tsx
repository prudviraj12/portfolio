import { getDb } from '@/server/db';
import type { Metadata } from 'next';
import { ContactPage } from '@/features/contact/ContactPage';
import { getContent } from '@/server/content';

export async function generateMetadata(): Promise<Metadata> {
  const { availability } = await getContent();
  return {
    title: 'Contact',
    description: `Write to Prudvi. ${availability.label}: ${availability.openTo.join(', ').toLowerCase()}.`,
    alternates: { canonical: '/contact' },
  };
}

export default async function Contact() {
  const { contact, availability, profile } = await getContent();
  return (
    <ContactPage
      enabled={!!(await getDb())}
      contact={contact}
      availability={availability}
      motto={profile.motto}
    />
  );
}
