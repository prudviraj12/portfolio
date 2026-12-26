import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Silhouette } from '@/components/Silhouette';
import { Notice, safeReturnPath } from '@/features/admin/ui';
import { authStatus, getOwner, type AuthRequirement } from '@/server/auth';
import { storageStatus } from '@/server/db';
import { SignInForm } from './SignInForm';
import styles from './sign-in.module.css';

export const metadata: Metadata = { title: 'Sign in' };

/** What each missing piece is, so that the owner can fix it without searching. */
const EXPLAINED: Record<AuthRequirement, string> = {
  BETTER_AUTH_SECRET: 'a long random secret that protects sessions. A short one counts as missing.',
  OWNER_EMAILS: 'the email address that may sign in. Several are separated by commas.',
  storage: 'the database, which holds the owner account.',
};

interface SignInPageProps {
  searchParams: Promise<{ next?: string | string[]; error?: string | string[] }>;
}

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const [{ next, error }, status, owner] = await Promise.all([searchParams, authStatus(), getOwner()]);
  const returnTo = safeReturnPath(next);
  if (owner) redirect(returnTo);
  const noStorage = status.missing.includes('storage') ? (await storageStatus()).reason : null;

  return (
    <div className={styles.column}>
      <header>
        <span className={styles.mark}>
          <Silhouette shape="pr" size={44} />
        </span>
        <h1 className={styles.title}>{status.ready ? 'Sign in' : 'The dashboard is closed'}</h1>
        <p className={styles.lead}>
          {status.ready
            ? 'The dashboard is for the owner of this site.'
            : 'Nobody can sign in until its setup is complete.'}
        </p>
      </header>
      {status.ready ? (
        <>
          <SignInForm
            returnTo={returnTo}
            github={status.githubSignIn}
            initialProblem={
              error === undefined
                ? undefined
                : 'Signing in with GitHub did not work. Only the GitHub account of the owner is let in.'
            }
          />
          <p className={styles.hint}>
            No password yet, or lost it? Set one from the project folder. README.md says how.
          </p>
        </>
      ) : (
        <MissingSetup missing={status.missing} noStorage={noStorage} />
      )}
      {/* A plain link: the public pages belong to a different shell. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" className={styles.home}>
        Back to the site
      </a>
    </div>
  );
}

interface MissingSetupProps {
  missing: readonly AuthRequirement[];
  /** Why there is no storage, when that is part of the problem. */
  noStorage: string | null;
}

function MissingSetup({ missing, noStorage }: MissingSetupProps) {
  return (
    <Notice tone="warning" role="note" title="Still missing">
      <ul className={styles.missing}>
        {missing.map((name) => (
          <li key={name}>
            {name === 'storage' ? 'Storage' : <code>{name}</code>}: {EXPLAINED[name]}
            {name === 'storage' && noStorage && ` ${noStorage}`}
          </li>
        ))}
      </ul>
      <p>README.md in the project folder explains how to set this up. Restart the site afterwards.</p>
    </Notice>
  );
}
