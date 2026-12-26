'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useLayoutEffect, useRef } from 'react';
import { Silhouette } from '@/components/Silhouette';
import { StageLink } from '@/stage/navigation';
import { STAGE_THEMES } from '@/stage/themes';
import styles from './Dock.module.css';
import { SECTIONS, sectionOf } from './sections';
import { useDockAway } from './useDockAway';

/** Floating glass dock. Every item is a real link with a visible name. */
export function Dock({ onOpenMenu, menuOpen }: { onOpenMenu: () => void; menuOpen: boolean }) {
  const pathname = usePathname();
  const active = sectionOf(pathname);
  const dock = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const lens = useRef<HTMLLIElement>(null);
  const pointed = useRef<HTMLElement | null>(null);
  useDockAway(dock, pathname);

  /*
   * The lens slides under whatever is hovered or focused and rests on the current section. Its place is written
   * straight to the element: hovering must answer within a frame, so it does not wait for React to render.
   */
  const place = useCallback(() => {
    const glass = lens.current;
    const target =
      pointed.current ??
      list.current?.querySelector<HTMLElement>('[aria-current]')?.closest<HTMLElement>('li') ??
      null;
    if (!glass) return;
    const width = target?.offsetWidth ?? 0;
    glass.style.opacity = width ? '1' : '0';
    if (!target || !width) return;
    glass.style.transform = `translateX(${target.offsetLeft}px)`;
    glass.style.width = `${width}px`;
  }, []);

  useLayoutEffect(() => {
    pointed.current = null;
    place();
    const observer = new ResizeObserver(place);
    if (list.current) observer.observe(list.current);
    return () => observer.disconnect();
  }, [pathname, place]);

  const point = (element: HTMLElement | null): void => {
    pointed.current = element?.closest('li') ?? null;
    place();
  };

  return (
    <nav ref={dock} className={styles.dock} aria-label="Main" data-dock>
      <div className={`${styles.glass} glass`}>
        <ul role="list" ref={list} className={styles.items} onPointerLeave={() => point(null)}>
          <li ref={lens} className={styles.lens} aria-hidden="true" role="presentation" />
          {SECTIONS.map((section) => {
            const current = active?.key === section.key;
            return (
              <li
                key={section.key}
                className={section.compact ? styles.item : `${styles.item} ${styles.wide}`}
              >
                <StageLink
                  href={section.href}
                  preview
                  className={styles.link}
                  aria-current={current ? (pathname === section.href ? 'page' : 'true') : undefined}
                  onPointerEnter={(event) => event.pointerType !== 'touch' && point(event.currentTarget)}
                  onFocus={(event) =>
                    event.currentTarget.matches(':focus-visible') && point(event.currentTarget)
                  }
                  onBlur={() => point(null)}
                  style={{ '--item-light': STAGE_THEMES[section.key].accent } as React.CSSProperties}
                >
                  <Silhouette shape={STAGE_THEMES[section.key].shape} className={styles.icon} size={22} />
                  <span className={styles.name}>{section.name}</span>
                </StageLink>
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          className={styles.menu}
          onClick={onOpenMenu}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          data-menu-button
        >
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
            <path d="M4 8.5h16M4 15.500h16" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" />
          </svg>
          <span className={styles.name}>Menu</span>
        </button>
      </div>
    </nav>
  );
}
