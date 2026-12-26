// @vitest-environment jsdom
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminShell, type AdminShellProps } from '@/features/admin/shell/AdminShell';
import { currentEntry, NAVIGATION } from '@/features/admin/shell/places';
import { SESSION_ENDED_EVENT, useUnsavedChanges } from '@/features/admin/ui';

const router = vi.hoisted(() => ({ pathname: '/admin', push: vi.fn(), redirect: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => router.pathname,
  useRouter: () => ({ push: router.push }),
  redirect: router.redirect,
}));

/** Like the real one, it never returns. */
class Redirected extends Error {}

const OWNER = { email: 'owner@example.test' };
const TEN_MINUTES = 10 * 60_000;

const send = vi.fn<typeof fetch>();
const assign = vi.fn();
const media = new EventTarget() as EventTarget & { matches: boolean };
let root: Root;
let page: HTMLElement;

const answer = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal(
    'fetch',
    send.mockReset().mockImplementation(async () => answer({ ok: true })),
  );
  vi.stubGlobal('matchMedia', () => media);
  vi.stubGlobal('location', {
    href: 'http://localhost:3000/admin',
    origin: 'http://localhost:3000',
    pathname: '/admin',
    search: '',
    assign: assign.mockReset(),
  });
  media.matches = false;
  router.pathname = '/admin';
  router.push.mockReset();
  router.redirect.mockReset().mockImplementation((to: string) => {
    throw new Redirected(to);
  });
  /* The parts of the modal dialog that jsdom does not have. */
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '');
    this.querySelector<HTMLElement>('button')?.focus();
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
  Element.prototype.scrollIntoView = vi.fn();
  page = document.body.appendChild(document.createElement('div'));
  root = createRoot(page);
});

afterEach(() => {
  act(() => root.unmount());
  page.remove();
  vi.useRealTimers();
});

async function show(props: Partial<AdminShellProps> = {}): Promise<void> {
  await act(async () =>
    root.render(
      <AdminShell owner={OWNER} {...props}>
        {props.children ?? 'Page'}
      </AdminShell>,
    ),
  );
}

/** A page with text the server does not have yet. */
function Editing({ children }: { children?: ReactNode }) {
  useUnsavedChanges(true);
  return <p>Text in progress {children}</p>;
}

const sidebar = (): Element => page.querySelectorAll('nav')[1]!;
const links = (within: Element): HTMLAnchorElement[] => [...within.querySelectorAll('a')];
const openDialogs = (): HTMLDialogElement[] => [...page.querySelectorAll<HTMLDialogElement>('dialog[open]')];

function linkTo(href: string): HTMLAnchorElement {
  const link = sidebar().querySelector<HTMLAnchorElement>(`a[href="${href}"]`);
  if (!link) throw new Error(`No link to ${href}`);
  return link;
}

/** What assistive technology reads as the name of a button. */
function nameOf(element: Element): string {
  const spoken = element.cloneNode(true) as Element;
  for (const hidden of spoken.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return spoken.textContent.trim();
}

/** The last one, because the menu comes before the sidebar in the page. */
function button(name: string, within: Element = page): HTMLButtonElement {
  const match = [...within.querySelectorAll('button')].findLast((candidate) => nameOf(candidate) === name);
  if (!match) throw new Error(`No button named "${name}"`);
  return match;
}

/** Clicks, and tells whether a link was allowed to do its work. */
const press = (element: Element, init: MouseEventInit = {}): Promise<{ followed: boolean }> =>
  act(async () => {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, ...init });
    let followed = false;
    /* jsdom cannot open pages, so the click ends at the link, before the link acts on it. */
    const arrive = (): void => {
      followed = !event.defaultPrevented;
      event.preventDefault();
    };
    if (element instanceof HTMLAnchorElement) element.addEventListener('click', arrive, { once: true });
    element.dispatchEvent(event);
    return { followed };
  });

describe('who sees the frame', () => {
  it('shows only the page on the sign-in page, whoever asks', async () => {
    router.pathname = '/admin/sign-in';
    for (const owner of [null, OWNER]) {
      await show({ owner, children: 'Sign in here' });
      expect(page.querySelectorAll('nav, header, button')).toHaveLength(0);
      expect(page.querySelector('main#main')?.textContent).toBe('Sign in here');
    }
    expect(router.redirect).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('sends everybody else to the sign-in page before anything of the frame exists', async () => {
    router.pathname = '/admin/messages';
    await expect(show({ owner: null })).rejects.toThrow(Redirected);
    expect(router.redirect).toHaveBeenCalledWith('/admin/sign-in');
    expect(page.innerHTML).toBe('');
  });

  it('treats an address that only starts like the sign-in page as private', async () => {
    router.pathname = '/admin/sign-in/anything';
    await expect(show({ owner: null })).rejects.toThrow(Redirected);
  });
});

describe('the frame', () => {
  it('leads to every place in the dashboard', async () => {
    await show();
    const places = [
      ['Overview', '/admin'],
      ['Inbox', '/admin/messages'],
      ['Projects', '/admin/content/project'],
      ['Skills', '/admin/content/skill-cluster'],
      ['Events', '/admin/content/event'],
      ['Education', '/admin/content/education/main'],
      ['Files', '/admin/assets'],
      ['About me', '/admin/content/profile/main'],
      ['Page text', '/admin/content/copy/main'],
      ['Contact details', '/admin/content/contact/main'],
      ['Availability', '/admin/content/availability/main'],
      ['Statistics', '/admin/stats'],
      ['Visits', '/admin/analytics'],
    ];
    const navigations = [...page.querySelectorAll('nav')];
    expect(navigations).toHaveLength(2);
    for (const navigation of navigations) {
      expect(links(navigation).map((link) => [link.textContent, link.getAttribute('href')])).toEqual(places);
    }
  });

  it('has a skip link to the one main area', async () => {
    await show({ children: 'The page itself' });
    expect(page.querySelector('a')?.getAttribute('href')).toBe('#main');
    expect(page.querySelectorAll('main')).toHaveLength(1);
    expect(page.querySelector('#main')?.textContent).toBe('The page itself');
  });

  it('says who is signed in and opens the public site beside the dashboard', async () => {
    await show();
    expect(page.textContent).toContain('Signed in as owner@example.test');
    const site = links(page).filter((link) => link.getAttribute('href') === '/');
    expect(site).toHaveLength(2);
    for (const link of site) {
      expect(link.target).toBe('_blank');
      expect(link.textContent).toBe('View site (opens in a new tab)');
    }
  });

  it('marks the current page, and the list an entry was opened from', async () => {
    router.pathname = '/admin/content/project';
    await show();
    const marked = () =>
      links(sidebar())
        .filter((link) => link.hasAttribute('aria-current'))
        .map((link) => [link.textContent, link.getAttribute('aria-current')]);
    expect(marked()).toEqual([['Projects', 'page']]);

    router.pathname = '/admin/content/project/opd-triage';
    await show();
    expect(marked()).toEqual([['Projects', 'true']]);
  });

  it('counts unread messages in words, and stays quiet when there are none or nobody knows', async () => {
    await show({ unreadMessages: 3 });
    expect(linkTo('/admin/messages').textContent).toBe('Inbox3 unread');
    expect(links(page).map((link) => link.textContent)).toContain('3 unread');
    for (const unreadMessages of [0, undefined]) {
      await show({ unreadMessages });
      expect(page.textContent).not.toContain('unread');
    }
  });

  it('moves the keyboard to the new page after a link, but not when the dashboard opens', async () => {
    await show();
    expect(document.activeElement).toBe(document.body);
    router.pathname = '/admin/stats';
    await show();
    expect(document.activeElement?.id).toBe('main');
  });
});

describe('the menu on small windows', () => {
  it('opens as a dialog and closes with its button', async () => {
    await show();
    await press(button('Menu'));
    const [menu] = openDialogs();
    expect(menu?.getAttribute('aria-label')).toBe('Dashboard menu');
    expect(button('Menu').getAttribute('aria-expanded')).toBe('true');
    await press(button('Close'));
    expect(openDialogs()).toHaveLength(0);
    expect(button('Menu').getAttribute('aria-expanded')).toBe('false');
  });

  it('closes when the window becomes wide enough for the sidebar', async () => {
    await show();
    await press(button('Menu'));
    media.matches = true;
    act(() => void media.dispatchEvent(new Event('change')));
    expect(openDialogs()).toHaveLength(0);
  });

  it('is closed again on the next page', async () => {
    await show();
    await press(button('Menu'));
    router.pathname = '/admin/assets';
    await show();
    expect(openDialogs()).toHaveLength(0);
  });
});

describe('unsaved text', () => {
  const question = (): HTMLDialogElement | undefined =>
    openDialogs().find((dialog) => dialog.textContent.includes('Leave without saving?'));

  it('lets every link through while nothing is unsaved', async () => {
    await show();
    expect(await press(linkTo('/admin/stats'))).toEqual({ followed: true });
    expect(question()).toBeUndefined();
  });

  it('asks before a link replaces the page, and stays when told to', async () => {
    await show({ children: <Editing /> });
    expect(await press(linkTo('/admin/stats'))).toEqual({ followed: false });
    const dialog = question();
    if (!dialog) throw new Error('Nothing was asked');
    await press(button('Stay on this page', dialog));
    expect(question()).toBeUndefined();
    expect(router.push).not.toHaveBeenCalled();
    expect(page.textContent).toContain('Text in progress');
  });

  it('goes where the link pointed once the owner agrees', async () => {
    await show({ children: <Editing /> });
    await press(linkTo('/admin/content/event'));
    await press(button('Discard and leave', question()));
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/admin/content/event');
  });

  it('does not ask when the page stays open anyway', async () => {
    await show({ children: <Editing /> });
    expect(await press(linkTo('/admin/stats'), { ctrlKey: true })).toEqual({ followed: true });
    expect(await press(linkTo('/admin'))).toEqual({ followed: true });
    for (const link of links(page).filter((candidate) => candidate.target === '_blank')) {
      expect(await press(link)).toEqual({ followed: true });
    }
    expect(question()).toBeUndefined();
  });

  it('closes the menu when a link in it was stopped, so the page behind is there again', async () => {
    await show({ children: <Editing /> });
    await press(button('Menu'));
    const [menu] = openDialogs();
    const events = menu?.querySelector('a[href="/admin/content/event"]');
    if (!menu || !events) throw new Error('The menu is not open');
    await press(events);
    expect(menu.open).toBe(false);
    expect(question()).toBeDefined();
  });
});

describe('the session', () => {
  const asked = (): string[] => send.mock.calls.map(([url]) => String(url));

  function lookAtTab(visible: boolean): Promise<void> {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(visible ? 'visible' : 'hidden');
    return act(async () => void document.dispatchEvent(new Event('visibilitychange')));
  }

  it('is renewed when the dashboard opens and after a longer pause, not all the time', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await show();
    expect(asked()).toEqual(['/api/admin/session']);
    vi.setSystemTime(Date.now() + TEN_MINUTES - 1_000);
    await lookAtTab(true);
    expect(asked()).toHaveLength(1);
    vi.setSystemTime(Date.now() + 2_000);
    await lookAtTab(false);
    expect(asked()).toHaveLength(1);
    await lookAtTab(true);
    expect(asked()).toHaveLength(2);
  });

  it('leads to the sign-in page once it is over', async () => {
    send.mockImplementation(async () =>
      answer({ error: { code: 'signed-out', message: 'Sign in to continue.' } }, 401),
    );
    await show();
    expect(assign).toHaveBeenCalledExactlyOnceWith('/admin/sign-in');
  });

  it('keeps the page and explains when there is unsaved text', async () => {
    await show({ children: <Editing /> });
    await act(async () => void window.dispatchEvent(new Event(SESSION_ENDED_EVENT)));
    const [dialog] = openDialogs();
    expect(dialog?.textContent).toContain('What you typed is still on this page');
    const signIn = dialog?.querySelector('a');
    expect(signIn?.getAttribute('href')).toBe('/admin/sign-in');
    expect(signIn?.target).toBe('_blank');
    expect(assign).not.toHaveBeenCalled();
  });

  it('ignores other problems, because they show up where they matter', async () => {
    send.mockImplementation(async () => answer({ error: { code: 'server-error', message: 'x' } }, 500));
    await show();
    expect(assign).not.toHaveBeenCalled();
    expect(openDialogs()).toHaveLength(0);
    expect(page.querySelector('[role="alert"]')?.textContent).toBe('');
  });
});

describe('signing out', () => {
  const signOuts = () => send.mock.calls.filter(([url]) => String(url) === '/api/auth/sign-out');

  it('ends the session and then loads the sign-in page', async () => {
    await show();
    await press(button('Sign out'));
    expect(signOuts()).toHaveLength(1);
    expect(signOuts()[0]?.[1]?.method).toBe('POST');
    expect(assign).toHaveBeenCalledExactlyOnceWith('/admin/sign-in');
  });

  it('says so when it did not work, and stays', async () => {
    send.mockImplementation(async (url) =>
      String(url).endsWith('/sign-out')
        ? answer({ error: { code: 'storage-unavailable', message: 'x' } }, 503)
        : answer({ ok: true }),
    );
    await show();
    await press(button('Sign out'));
    expect(page.querySelector('[role="alert"]')?.textContent).toContain('you are still signed in');
    expect(assign).not.toHaveBeenCalled();
    expect(button('Sign out').getAttribute('aria-disabled')).toBeNull();
  });

  it('asks first when text would be lost', async () => {
    await show({ children: <Editing /> });
    await press(button('Sign out'));
    expect(signOuts()).toHaveLength(0);
    await press(button('Discard and sign out'));
    expect(signOuts()).toHaveLength(1);
    expect(assign).toHaveBeenCalledExactlyOnceWith('/admin/sign-in');
  });
});

describe('places', () => {
  it('never marks the overview for pages below /admin', () => {
    expect(currentEntry('/admin')?.label).toBe('Overview');
    expect(currentEntry('/admin/content/profile/main')?.label).toBe('About me');
    expect(currentEntry('/admin/messages/42')?.label).toBe('Inbox');
    expect(currentEntry('/admin/unknown')).toBeUndefined();
    expect(currentEntry('/admin/statistics')).toBeUndefined();
  });

  it('has no address twice', () => {
    const addresses = NAVIGATION.flatMap((group) => group.entries.map((entry) => entry.href));
    expect(new Set(addresses).size).toBe(addresses.length);
  });
});
