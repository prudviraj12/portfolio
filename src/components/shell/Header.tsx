'use client';

import { usePathname } from 'next/navigation';
import type { Availability } from '@/content/schema';
import { useSound } from '@/audio/useSound';
import { StageLink } from '@/stage/navigation';
import { Silhouette } from '../Silhouette';
import styles from './Header.module.css';

/** Monogram, a quiet availability line and the sound switch. */
export function Header({ availability }: { availability: Availability }) {
  const pathname = usePathname();
  const sound = useSound();
  return (
    <header className={styles.header}>
      <StageLink
        href="/"
        preview={pathname !== '/'}
        className={styles.mark}
        aria-label="Prudvi, home"
        aria-current={pathname === '/' ? 'page' : undefined}
      >
        <Silhouette shape="pr" size={38} />
      </StageLink>
      <div className={styles.side}>
        <StageLink href="/contact" className={styles.availability} data-status={availability.status}>
          <span className={styles.dot} aria-hidden="true" />
          <span className={styles.long}>{availability.label}</span>
          <span className={styles.short}>{availability.shortLabel}</span>
        </StageLink>
        <button
          type="button"
          className={styles.sound}
          aria-pressed={sound.on}
          onClick={sound.toggle}
          title={sound.on ? 'Turn sound off' : 'Turn sound on'}
        >
          <span className="visually-hidden">Sound</span>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
            <path d="M4 9.500v5h3.200L12 18.500v-13L7.200 9.500H4Z" fill="currentColor" />
            {sound.on ? (
              <path
                d="M15 9.200a4 4 0 0 1 0 5.600M17.600 6.600a7.600 7.600 0 0 1 0 10.800"
                stroke="currentColor"
                strokeWidth="1.800"
                strokeLinecap="round"
                fill="none"
              />
            ) : (
              <path
                d="m15.500 9.500 5 5m0-5-5 5"
                stroke="currentColor"
                strokeWidth="1.800"
                strokeLinecap="round"
                fill="none"
              />
            )}
          </svg>
        </button>
      </div>
    </header>
  );
}
