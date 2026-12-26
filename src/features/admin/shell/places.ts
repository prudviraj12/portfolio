import { ADMIN_HOME } from '../ui/paths';

export interface NavigationEntry {
  href: string;
  label: string;
}

export interface NavigationGroup {
  /** Null for the two places that are opened most. */
  label: string | null;
  entries: readonly NavigationEntry[];
}

export const INBOX_PATH = '/admin/messages';

/** Every place in the dashboard. The wide sidebar and the menu on a phone show the same list. */
export const NAVIGATION: readonly NavigationGroup[] = [
  {
    label: null,
    entries: [
      { href: ADMIN_HOME, label: 'Overview' },
      { href: INBOX_PATH, label: 'Inbox' },
    ],
  },
  {
    label: 'Portfolio',
    entries: [
      { href: '/admin/content/project', label: 'Projects' },
      { href: '/admin/content/skill-cluster', label: 'Skills' },
      { href: '/admin/content/event', label: 'Events' },
      { href: '/admin/content/education/main', label: 'Education' },
      { href: '/admin/assets', label: 'Files' },
    ],
  },
  {
    label: 'Personal copy',
    entries: [
      { href: '/admin/content/profile/main', label: 'About me' },
      { href: '/admin/content/copy/main', label: 'Page text' },
      { href: '/admin/content/contact/main', label: 'Contact details' },
      { href: '/admin/content/availability/main', label: 'Availability' },
    ],
  },
  {
    label: 'Figures',
    entries: [
      { href: '/admin/stats', label: 'Statistics' },
      { href: '/admin/analytics', label: 'Visits' },
    ],
  },
];

/** The entry a page belongs to: itself, or the list it was opened from. */
export function currentEntry(pathname: string): NavigationEntry | undefined {
  const entries = NAVIGATION.flatMap((group) => group.entries);
  return (
    entries.find((entry) => entry.href === pathname) ??
    entries.find((entry) => entry.href !== ADMIN_HOME && pathname.startsWith(`${entry.href}/`))
  );
}
