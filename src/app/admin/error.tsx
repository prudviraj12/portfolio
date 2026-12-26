'use client';

import { AdminPage, ADMIN_HOME, Button, ButtonLink } from '@/features/admin/ui';
import styles from './admin.module.css';

interface AdminErrorProps {
  /** In production Next.js replaces the message, so only the reference is of any use here. */
  error: unknown;
  retry: () => void;
}

const referenceOf = (error: unknown): string | null =>
  error instanceof Error && 'digest' in error && typeof error.digest === 'string' ? error.digest : null;

/** Shown inside the frame when a dashboard page fails, so the way to all other pages stays open. */
export default function AdminError({ error, retry }: AdminErrorProps) {
  const reference = referenceOf(error);
  return (
    <AdminPage title="This page could not be shown" lead="Something went wrong while it was being prepared.">
      <div className={styles.actions}>
        <Button variant="primary" onClick={() => retry()}>
          Try again
        </Button>
        <ButtonLink href={ADMIN_HOME}>Go to the overview</ButtonLink>
      </div>
      {reference && (
        <p className={styles.reference}>
          The server log has the details under the reference <code>{reference}</code>.
        </p>
      )}
    </AdminPage>
  );
}
