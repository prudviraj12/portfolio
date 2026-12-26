import { cx } from './cx';
import styles from './StatusBadge.module.css';

/**
 * - `published`: visitors see exactly what is stored.
 * - `changed`: visitors see an older version; a newer draft is waiting.
 * - `draft`: only exists as a draft, visitors see nothing of it.
 * - `unpublished`: a part every page needs, taken back. Visitors see the site's original text instead.
 */
export type PublishState = 'published' | 'changed' | 'draft' | 'unpublished';

export const PUBLISH_WORDS: Record<PublishState, string> = {
  published: 'Published',
  changed: 'Unpublished changes',
  draft: 'Draft',
  unpublished: 'Not published',
};

/** The state of a stored entry. `singleton` is for the parts that exist exactly once, such as the profile. */
export function publishState(
  entry: { draft: unknown; published: unknown },
  { singleton = false }: { singleton?: boolean } = {},
): PublishState {
  if (entry.published === null) return singleton ? 'unpublished' : 'draft';
  return entry.draft === null ? 'published' : 'changed';
}

/** Where an entry stands, in words. The sign next to it repeats the same by shape. */
export function StatusBadge({ status, className }: { status: PublishState; className?: string }) {
  return (
    <span className={cx(styles.badge, styles[status], className)}>
      <span className={styles.sign} aria-hidden="true" />
      {PUBLISH_WORDS[status]}
    </span>
  );
}
