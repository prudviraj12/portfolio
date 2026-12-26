import type { Contact, SiteCopy } from '@/content/schema';
import styles from '@/components/ui/prose.module.css';
import { StageAnchor } from '@/stage/StageAnchor';

export function CodingPage({ copy, contact }: { copy: SiteCopy['coding']; contact: Contact }) {
  return (
    <>
      <header className={styles.hero}>
        <div>
          <h1>{copy.title}</h1>
          <p>{copy.introduction}</p>
          {contact.links
            .filter((link) => link.id !== 'linkedin')
            .map((link) => (
              <p key={link.id}>
                <a href={link.url} rel="me noopener" target="_blank">
                  {link.label}: {link.handle}
                </a>
              </p>
            ))}
        </div>
        <StageAnchor id="coding" theme="coding" className={styles.form} />
      </header>
    </>
  );
}
