// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SignInPage from '@/app/admin/sign-in/page';
import { SignInForm, type SignInFormProps } from '@/app/admin/sign-in/SignInForm';
import type { AuthStatus, Owner } from '@/server/auth';

const server = vi.hoisted(() => ({
  status: { ready: true, missing: [], githubSignIn: false } as AuthStatus,
  owner: null as Owner | null,
  storageReason: null as string | null,
}));
vi.mock('@/server/auth', () => ({
  authStatus: async () => server.status,
  getOwner: async () => server.owner,
}));
vi.mock('@/server/db', () => ({
  storageStatus: async () => ({ available: false, driver: 'pglite', reason: server.storageReason }),
}));

/** Like the real one, it never returns. */
class Redirected extends Error {}
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Redirected(to);
  },
}));

const send = vi.fn<typeof fetch>();
const assign = vi.fn();

const answer = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const refuse = (status: number, message: string, fields?: Record<string, string>): Response =>
  answer({ error: { code: 'x', message, fields } }, status);

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('fetch', send.mockReset());
  vi.stubGlobal('location', { pathname: '/admin/sign-in', search: '', assign: assign.mockReset() });
});

describe('the form', () => {
  let root: Root;
  let page: HTMLElement;

  beforeEach(() => {
    page = document.body.appendChild(document.createElement('div'));
    root = createRoot(page);
  });
  afterEach(() => {
    act(() => root.unmount());
    page.remove();
  });

  const show = (props: Partial<SignInFormProps> = {}): void =>
    act(() => root.render(<SignInForm returnTo="/admin/messages" github={false} {...props} />));

  function find<Type extends HTMLElement>(selector: string): Type {
    const element = page.querySelector<Type>(selector);
    if (!element) throw new Error(`Nothing matches ${selector}`);
    return element;
  }
  const email = () => find<HTMLInputElement>('input[name="email"]');
  const password = () => find<HTMLInputElement>('input[name="password"]');
  const submit = () => find<HTMLButtonElement>('button[type="submit"]');
  const github = () =>
    [...page.querySelectorAll('button')].find((button) =>
      button.textContent.includes('Continue with GitHub'),
    );

  /** The text a control is described by, as assistive technology would read it. */
  const describedAs = (control: HTMLElement): string =>
    (control.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .filter(Boolean)
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' ');

  async function signIn(as: string, secret: string): Promise<void> {
    email().value = as;
    password().value = secret;
    await act(async () => find<HTMLFormElement>('form').requestSubmit());
  }

  it('can be filled in by a password manager', () => {
    show();
    expect(email()).toMatchObject({ type: 'email', autocomplete: 'username' });
    expect(password()).toMatchObject({ type: 'password', autocomplete: 'current-password' });
    for (const input of [email(), password()]) expect(input.labels).toHaveLength(1);
    expect(submit().disabled).toBe(false);
  });

  it('cannot leak the password into the address before it is ready', () => {
    const html = document.createElement('div');
    html.innerHTML = renderToString(<SignInForm returnTo="/admin" github={false} />);
    expect(html.querySelector('form')?.getAttribute('method')).toBe('post');
    expect(html.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
  });

  it('names empty fields and goes to the first one, without asking the server', async () => {
    show();
    await signIn('  ', '');
    expect(describedAs(email())).toContain('Enter your email address.');
    expect(describedAs(password())).toContain('Enter your password.');
    expect(email().getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(email());
    expect(send).not.toHaveBeenCalled();
  });

  it('sends exactly what was typed and opens the page the owner came from', async () => {
    show();
    send.mockResolvedValue(answer({ ok: true }));
    await signIn(' owner@example.test ', ' a phrase with spaces ');
    expect(send).toHaveBeenCalledOnce();
    const [url, init] = send.mock.calls[0] ?? [];
    expect(url).toBe('/api/auth/sign-in/email');
    expect(JSON.parse(String(init?.body))).toEqual({
      email: 'owner@example.test',
      password: ' a phrase with spaces ',
    });
    expect(assign).toHaveBeenCalledExactlyOnceWith('/admin/messages');
    /* The next page is loading. A second attempt now would only confuse. */
    expect(submit().getAttribute('aria-disabled')).toBe('true');
  });

  it('shows the reason of the server word for word, keeps the text and returns to the password', async () => {
    show();
    send.mockResolvedValue(refuse(401, 'The email address or the password is not right.'));
    await signIn('owner@example.test', 'wrong');
    expect(find('[role="alert"]').textContent).toBe('Error: The email address or the password is not right.');
    expect(email().value).toBe('owner@example.test');
    expect(password().value).toBe('wrong');
    expect(document.activeElement).toBe(password());
    expect(submit().getAttribute('aria-disabled')).toBeNull();
    expect(assign).not.toHaveBeenCalled();
  });

  it('puts a problem with one field next to that field', async () => {
    show();
    send.mockResolvedValue(refuse(422, 'Some fields need attention.', { email: 'Enter an email address.' }));
    await signIn('owner', 'something');
    expect(describedAs(email())).toContain('Enter an email address.');
    expect(document.activeElement).toBe(email());
    expect(page.querySelector('[role="alert"]')).toBeNull();
  });

  it('says so when there is no answer', async () => {
    show();
    send.mockRejectedValue(new TypeError('Failed to fetch'));
    await signIn('owner@example.test', 'something');
    expect(find('[role="alert"]').textContent).toContain('The server did not answer.');
    expect(send).toHaveBeenCalledOnce();
  });

  it('ignores a second press while the first one is under way', async () => {
    show();
    let finish: (response: Response) => void = () => undefined;
    send.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    await signIn('owner@example.test', 'something');
    await signIn('owner@example.test', 'something');
    expect(send).toHaveBeenCalledOnce();
    expect(submit().textContent).toContain('Signing in');
    await act(async () => finish(answer({ ok: true })));
    expect(assign).toHaveBeenCalledOnce();
  });

  it('offers GitHub only when it is set up', () => {
    show();
    expect(github()).toBeUndefined();
    show({ github: true });
    expect(github()).toBeDefined();
  });

  it('goes to the GitHub address from the server, and to no other site', async () => {
    show({ github: true });
    const press = () => act(async () => github()?.click());

    send.mockResolvedValue(answer({ url: 'https://github.com.example.test/login' }));
    await press();
    expect(assign).not.toHaveBeenCalled();
    expect(find('[role="alert"]').textContent).toContain('does not understand');

    send.mockResolvedValue(answer({ url: 'https://github.com/login/oauth/authorize?state=1' }));
    await press();
    expect(send).toHaveBeenLastCalledWith(
      '/api/auth/sign-in/social',
      expect.objectContaining({ method: 'POST', body: '{"provider":"github"}' }),
    );
    expect(assign).toHaveBeenCalledExactlyOnceWith('https://github.com/login/oauth/authorize?state=1');
  });
});

describe('the page', () => {
  beforeEach(() => {
    server.status = { ready: true, missing: [], githubSignIn: false };
    server.owner = null;
    server.storageReason = null;
  });

  /** The page as the server sends it. */
  async function open(query: Record<string, string> = {}): Promise<Element> {
    const element = document.createElement('div');
    element.innerHTML = renderToStaticMarkup(await SignInPage({ searchParams: Promise.resolve(query) }));
    return element;
  }

  it('shows the form when everything is set up', async () => {
    const page = await open();
    expect(page.querySelector('h1')?.textContent).toBe('Sign in');
    expect(page.querySelectorAll('form')).toHaveLength(1);
    expect(page.textContent).toContain('README.md');
    expect(page.textContent).not.toContain('GitHub');
  });

  it('stays closed and names what is missing until the setup is complete', async () => {
    server.status = {
      ready: false,
      missing: ['BETTER_AUTH_SECRET', 'OWNER_EMAILS', 'storage'],
      githubSignIn: false,
    };
    server.storageReason = 'The folder in DATA_DIR cannot be written.';
    const page = await open();
    expect(page.querySelector('h1')?.textContent).toBe('The dashboard is closed');
    expect(page.querySelectorAll('form, input, button')).toHaveLength(0);
    expect([...page.querySelectorAll('code')].map((name) => name.textContent)).toEqual([
      'BETTER_AUTH_SECRET',
      'OWNER_EMAILS',
    ]);
    expect(page.textContent).toContain('The folder in DATA_DIR cannot be written.');
    expect(page.textContent).toContain('README.md');
  });

  it('takes a signed-in owner straight to the page they wanted, but never out of the dashboard', async () => {
    server.owner = { id: '1', email: 'owner@example.test', name: 'Owner' };
    await expect(open({ next: '/admin/content/project/ledgerly' })).rejects.toThrow(
      '/admin/content/project/ledgerly',
    );
    for (const next of ['https://example.test/admin', '//example.test', '/admin/sign-in', '/projects']) {
      await expect(open({ next })).rejects.toThrow(/^\/admin$/);
    }
  });

  it('explains a failed GitHub sign-in without repeating what is in the address', async () => {
    const page = await open({ error: 'injected words' });
    expect(page.querySelector('[role="alert"]')?.textContent).toContain(
      'Signing in with GitHub did not work.',
    );
    expect(page.innerHTML).not.toContain('injected');
  });
});
