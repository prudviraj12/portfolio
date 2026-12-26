import type { Metadata } from 'next';
import styles from '@/components/ui/prose.module.css';
import { getContent } from '@/server/content';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'What this site stores, what it counts, and how to turn it off.',
  alternates: { canonical: '/privacy' },
};

export default async function Privacy() {
  const { contact } = await getContent();
  return (
    <div className={styles.page}>
      <h1>Privacy</h1>
      <p>This site has no advertising, no third-party trackers and no accounts for visitors.</p>

      <h2>On your device</h2>
      <p>
        Your browser remembers your own settings: sound, motion, live 3D, whether you have seen the opening animation, and which project
        you looked at last. These stay on your device. Clearing site data removes them.
      </p>

      <h2>If you write to me</h2>
      <p>
        The contact form sends your name, email address, purpose and message to this site, where I read them. They are used to reply to you
        and for nothing else. Write to <a href={`mailto:${contact.email}`}>{contact.email}</a> if you want a message deleted.
      </p>
    </div>
  );
}
