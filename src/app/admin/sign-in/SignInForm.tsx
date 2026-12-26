'use client';

import { useRef, useState, useSyncExternalStore, type SubmitEvent } from 'react';
import {
  ApiError,
  authApi,
  Button,
  describeError,
  Field,
  Notice,
  PasswordInput,
  TextInput,
} from '@/features/admin/ui';
import styles from './sign-in.module.css';

export interface SignInFormProps {
  /** A page of the dashboard. Already checked by the server. */
  returnTo: string;
  /** Whether the GitHub button would work. */
  github: boolean;
  /** Set after coming back from GitHub without being let in. */
  initialProblem?: string | undefined;
}

type FieldName = 'email' | 'password';
type FieldProblems = Partial<Record<FieldName, string>>;

const nothingToWatch = () => () => undefined;
/** False in the HTML from the server, true once this page can handle the form itself. */
const useReady = (): boolean =>
  useSyncExternalStore(
    nothingToWatch,
    () => true,
    () => false,
  );

function textOf(data: FormData, name: FieldName): string {
  const value = data.get(name);
  return typeof value === 'string' ? value : '';
}

function readGithubAddress(answer: unknown): string {
  const url = typeof answer === 'object' && answer !== null && 'url' in answer ? answer.url : null;
  if (typeof url === 'string' && url.startsWith('https://github.com/')) return url;
  throw new TypeError('The answer has no GitHub address.');
}

/**
 * The fields belong to the browser until the form is sent, so that password managers and text typed before the
 * page was ready both work. The server words its refusals so that they never tell which addresses exist, and
 * they are shown unchanged.
 */
export function SignInForm({ returnTo, github, initialProblem }: SignInFormProps) {
  const ready = useReady();
  const form = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState<'password' | 'github' | null>(null);
  const [fields, setFields] = useState<FieldProblems>({});
  const [problem, setProblem] = useState(initialProblem);

  const focus = (name: FieldName): void => {
    form.current?.querySelector<HTMLInputElement>(`[name="${name}"]`)?.focus();
  };

  /** On success the button stays busy until the next page replaces this one. */
  const attempt = async (way: 'password' | 'github', run: () => Promise<string>): Promise<void> => {
    if (busy) return;
    setBusy(way);
    setProblem(undefined);
    try {
      /* A full page load, so that nothing from before the sign-in is reused. */
      window.location.assign(await run());
    } catch (error) {
      const { email, password }: FieldProblems = error instanceof ApiError ? error.fields : {};
      setFields({ email, password });
      if (!email && !password) setProblem(describeError(error));
      setBusy(null);
      if (way === 'password') focus(email ? 'email' : 'password');
    }
  };

  const onSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = textOf(data, 'email').trim();
    const password = textOf(data, 'password');
    const gaps: FieldProblems = {
      email: email ? undefined : 'Enter your email address.',
      password: password ? undefined : 'Enter your password.',
    };
    setFields(gaps);
    if (gaps.email || gaps.password) {
      focus(gaps.email ? 'email' : 'password');
      return;
    }
    void attempt('password', async () => {
      await authApi.post('/sign-in/email', { email, password });
      return returnTo;
    });
  };

  return (
    <>
      {/* `post`, so that a form sent without scripts can never put the password into the address bar. */}
      <form ref={form} className={styles.form} method="post" noValidate onSubmit={onSubmit}>
        <Field label="Email" error={fields.email}>
          <TextInput
            name="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
        </Field>
        <Field label="Password" error={fields.password}>
          <PasswordInput name="password" autoComplete="current-password" />
        </Field>
        {/* Next to the field that gets the focus, so it is in view above a phone's keyboard. */}
        {problem && <Notice tone="error">{problem}</Notice>}
        <Button
          type="submit"
          variant="primary"
          wide
          className={styles.submit}
          disabled={!ready}
          busy={busy === 'password'}
          busyLabel="Signing in"
        >
          Sign in
        </Button>
      </form>
      {github && (
        <>
          <p className={styles.or}>or</p>
          <Button
            wide
            busy={busy === 'github'}
            busyLabel="Opening GitHub"
            onClick={() => {
              void attempt('github', () =>
                authApi.post('/sign-in/social', { provider: 'github' }, { parse: readGithubAddress }),
              );
            }}
          >
            Continue with GitHub
          </Button>
        </>
      )}
      <noscript>
        <p>Signing in needs JavaScript. Turn it on for this site and reload the page.</p>
      </noscript>
    </>
  );
}
