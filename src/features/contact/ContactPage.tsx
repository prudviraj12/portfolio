import type { Availability, Contact } from '@/content/schema';
import styles from '@/components/ui/prose.module.css';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageLink } from '@/stage/navigation';

export interface ContactPageProps {
  contact: Contact;
  availability: Availability;
  motto: string;
}

export function ContactPage({ contact, availability, motto }: ContactPageProps) {
  return (
    <>
      <header className={styles.hero}>
        <div>
          <h1>{contact.heading}</h1>
          <p>{contact.introduction}</p>
          <p>
            <a href={`mailto:${contact.email}`}>{contact.email}</a>
          </p>
          <p>
            {availability.label}: {availability.openTo.join(', ')}
          </p>
        </div>
        <StageAnchor id="contact" theme="contact" className={styles.form} />
      </header>
      <div className={styles.body}>
        <p>“{motto}”</p>
        <StageLink href="/">Back home</StageLink>
      </div>
    </>
  );
}
