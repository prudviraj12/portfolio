'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Silhouette } from '@/components/Silhouette';
import { StageLink } from '@/stage/navigation';
import { STAGE_THEMES } from '@/stage/themes';
import styles from './Dock.module.css';
import { SECTIONS, sectionOf } from './sections';

/** Floating glass dock. Every item is a real link with a visible name. */
export function Dock({ onOpenMenu, menuOpen }: { onOpenMenu: () => void; menuOpen: boolean }) {
  const pathname = usePathname();
  const active = sectionOf(pathname);
  const list = useRef<HTMLUListElement>(null);
  const [lens, setLens] = useState<{ x: number; width: number; visible: boolean }>({
    x: 0,
    width: 0,
    visible: false,
  });
  const pointed = useRef<HTMLElement | null>(null);

  /* The lens slides under whatever is hovered or focused and rests on the current section. */
  const place = useCallback(() => {
    const root = list.current;
    if (!root) return;
    const target = pointed.current ?? root.querySelector<HTMLElement>('[aria-current]');
    if (!target || target.offsetParent === null) {
      setLens((value) => (value.visible ? { ...value, visible: false } : value));
      return;
    }
    const box = target.getBoundingClientRect();
    const base = root.getBoundingClientRect();
    const next = { x: Math.round(box.left - base.left), width: Math.round(box.width), visible: true };
    setLens((value) => (value.x === next.x && value.width === next.width && value.visible ? value : next));
  }, []);

  useLayoutEffect(() => {
    pointed.current = null;
    place();
    const observer = new ResizeObserver(place);
    if (list.current) observer.observe(list.current);
    return () => observer.disconnect();
  }, [pathname, place]);

  const point = (element: HTMLElement | null): void => {
    pointed.current = element;
    place();
  };

  return (
    <nav className={styles.dock} aria-label="Main" data-dock>
      <div className={`${styles.glass} glass`}>
        <ul role="list" ref={list} className={styles.items} onPointerLeave={() => point(null)}>
          <li
            className={styles.lens}
            aria-hidden="true"
            role="presentation"
            style={{ transform: `translateX(${lens.x}px)`, width: lens.width, opacity: lens.visible ? 1 : 0 }}
          />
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
