'use client';

import { useEffect } from 'react';
import styles from '@/features/not-found/NotFoundPage.module.css';

export default function SiteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <section className={styles.page}>
      <div className={styles.text}>
        <h1>This page could not load.</h1>
        <p>Something went wrong on my side. Trying again usually helps.</p>
        <p className={styles.actions}>
          <button type="button" className={styles.primary} onClick={reset}>
            Try again
          </button>
          {/* A full page load on purpose: the client router may be what failed. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/">Home</a>
        </p>
      </div>
    </section>
  );
}
