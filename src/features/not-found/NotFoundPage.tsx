import type { SiteCopy } from '@/content/schema';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageLink } from '@/stage/navigation';
import styles from './NotFoundPage.module.css';

export function NotFoundPage({ copy }: { copy: SiteCopy['notFound'] }) {
  return (
    <section className={styles.page}>
      <StageAnchor id="lost" theme="lost" className={styles.form} />
      <div className={styles.text}>
        <h1>{copy.title}</h1>
        <p>
          <span className="visually-hidden">Error 404. </span>
          {copy.body}
        </p>
        <p className={styles.actions}>
          <StageLink href="/" preview className={styles.primary}>
            Home
          </StageLink>
          <StageLink href="/projects" preview>
            Projects
          </StageLink>
        </p>
      </div>
    </section>
  );
}
