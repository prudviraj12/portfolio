import type { RouteKey } from '@/stage/themes';

export interface Section {
  key: RouteKey;
  href: string;
  name: string;
  hint: string;
  /** Shown in the compact dock on phones. Everything is always in the menu. */
  compact?: boolean;
}

export const SECTIONS: readonly Section[] = [
  { key: 'home', href: '/', name: 'Home', hint: 'Start here', compact: true },
  { key: 'about', href: '/about', name: 'About', hint: 'Who I am and what drives me' },
  { key: 'projects', href: '/projects', name: 'Projects', hint: 'Six things I have built', compact: true },
  { key: 'skills', href: '/skills', name: 'Skills', hint: 'What I work with, and where I used it' },
  { key: 'achievements', href: '/achievements', name: 'Achievements', hint: 'Hackathons and events' },
  { key: 'education', href: '/education', name: 'Education', hint: 'What I am studying' },
  { key: 'coding', href: '/coding', name: 'Coding', hint: 'GitHub, LeetCode and a terminal' },
  { key: 'contact', href: '/contact', name: 'Contact', hint: 'Say hello', compact: true },
];

export function sectionOf(pathname: string): Section | undefined {
  if (pathname === '/') return SECTIONS[0];
  return SECTIONS.find(
    (section) =>
      section.href !== '/' && (pathname === section.href || pathname.startsWith(`${section.href}/`)),
  );
}
