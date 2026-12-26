import type { Severity as Level } from './risk';
import styles from './Severity.module.css';

const SHAPES: Record<Level, string> = {
  low: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
  medium: 'M4 4h16v16H4z',
  high: 'M12 2.500 22.500 21h-21z',
  critical: 'M12 1 23 12 12 23 1 12z',
};

/** A word, a shape and a colour. Never only one of them. */
export function Severity({ level, bare = false }: { level: Level; bare?: boolean }) {
  return (
    <span className={styles.severity} data-level={level}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d={SHAPES[level]} />
      </svg>
      <span className={bare ? 'visually-hidden' : undefined}>{level[0]!.toUpperCase() + level.slice(1)}</span>
    </span>
  );
}
