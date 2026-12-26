import type { Project } from '@/content/schema';
import styles from './ProjectLinks.module.css';

/** The way into the demonstration and, when it is public, the source. */
export function ProjectLinks({
  project,
  demo = false,
  className,
}: {
  project: Project;
  demo?: boolean;
  className?: string;
}) {
  if (!demo && !project.repository.url) return null;
  return (
    <p className={className ? `${styles.links} ${className}` : styles.links}>
      {demo ? (
        <a href="#demo" className={styles.demo}>
          Try the simulation
        </a>
      ) : null}
      {project.repository.url ? (
        <a href={project.repository.url} target="_blank" rel="noopener" className={styles.source}>
          Source on GitHub
          <span className="visually-hidden"> (opens in a new tab)</span>
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
            <path
              d="M8 6h10v10M17.500 6.500 6 18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.200"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </a>
      ) : null}
    </p>
  );
}
