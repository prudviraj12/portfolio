'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import type { Contact } from '@/content/schema';
import { useSound } from '@/audio/useSound';
import { setPreference, usePreferences } from '@/lib/preferences';
import { StageLink } from '@/stage/navigation';
import { stage } from '@/stage/runtime/stage';
import { setStage, useStage } from '@/stage/store';
import { STAGE_THEMES } from '@/stage/themes';
import { Silhouette } from '../Silhouette';
import styles from './Menu.module.css';
import { SECTIONS, sectionOf } from './sections';

function Switch({
  label,
  detail,
  checked,
  onChange,
}: {
  label: string;
  detail: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={styles.switch}
      onClick={() => onChange(!checked)}
    >
      <span>
        <span className={styles.switchLabel}>{label}</span>
        <span className={styles.switchDetail}>{detail}</span>
      </span>
      <span className={styles.track} aria-hidden="true">
        <span className={styles.knob} />
      </span>
    </button>
  );
}

/** Every section, every switch. A native dialog, so focus and Escape behave as expected. */
export function Menu({ open, onClose, contact }: { open: boolean; onClose: () => void; contact: Contact }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const active = sectionOf(pathname);
  const preferences = usePreferences();
  const sound = useSound();
  const staticReason = useStage((state) => state.staticReason);
  const reduced = useStage((state) => state.motion === 'reduced');

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) {
      node.showModal();
      setStage({ overlayOpen: true });
    }
    if (!open && node.open) node.close();
  }, [open]);

  useEffect(() => {
    onClose();
    // Close when the route changes, whatever caused it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return (
    <dialog
      ref={dialog}
      className={styles.menu}
      aria-label="All sections and settings"
      onClose={() => {
        setStage({ overlayOpen: false });
        stage.preview(null);
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current?.close();
      }}
    >
      <div className={styles.sheet}>
        <div className={styles.top}>
          <p className="label">All sections</p>
          <button type="button" className={styles.close} onClick={() => dialog.current?.close()}>
            Close
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
              <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <nav aria-label="All sections">
          <ul role="list" className={styles.sections}>
            {SECTIONS.map((section) => (
              <li key={section.key}>
                <StageLink
                  href={section.href}
                  preview
                  className={styles.section}
                  aria-current={active?.key === section.key ? 'page' : undefined}
                  style={{ '--item-light': STAGE_THEMES[section.key].accent } as React.CSSProperties}
                  onClick={() => {
                    if (section.href === pathname) dialog.current?.close();
                  }}
                >
                  <Silhouette shape={STAGE_THEMES[section.key].shape} className={styles.icon} size={30} />
                  <span className={styles.sectionName}>{section.name}</span>
                  <span className={styles.sectionHint}>{section.hint}</span>
                </StageLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className={styles.bottom}>
          <section aria-labelledby="menu-settings" className={styles.settings}>
            <h2 id="menu-settings" className="label">
              Settings
            </h2>
            <button
              type="button"
              className={styles.close}
              onClick={() => {
                dialog.current?.close();
                window.dispatchEvent(new Event('pr:ask'));
              }}
            >
              Ask about Prudvi ?
            </button>
            <Switch
              label="Sound"
              detail={sound.on ? 'On' : 'Off'}
              checked={sound.on}
              onChange={sound.toggle}
            />
            <Switch
              label="Motion"
              detail={reduced ? 'Reduced' : 'Full'}
              checked={!reduced}
              onChange={(on) => setPreference('motion', on ? 'full' : 'reduced')}
            />
            <Switch
              label="Live 3D"
              detail={
                staticReason === 'no-webgl'
                  ? 'Not available on this device'
                  : preferences.scenes === 'on'
                    ? 'On'
                    : 'Still images'
              }
              checked={preferences.scenes === 'on' && staticReason !== 'no-webgl'}
              onChange={(on) => {
                setPreference('scenes', on ? 'on' : 'off');
                window.location.reload();
              }}
            />
          </section>
          <section aria-labelledby="menu-links" className={styles.links}>
            <h2 id="menu-links" className="label">
              Elsewhere
            </h2>
            <ul role="list">
              {contact.links.map((link) => (
                <li key={link.id}>
                  <a href={link.url} rel="me noopener" target="_blank">
                    {link.label}
                    <span className="visually-hidden"> (opens in a new tab)</span>
                  </a>
                </li>
              ))}
              <li>
                <StageLink href="/privacy">Privacy</StageLink>
              </li>
              <li>
                <StageLink href="/credits">Credits</StageLink>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </dialog>
  );
}
