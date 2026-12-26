import { Fragment } from 'react';
import type { Profile, SiteCopy } from '@/content/schema';
import { Silhouette } from '@/components/Silhouette';
import { SECTIONS } from '@/components/shell/sections';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageLink } from '@/stage/navigation';
import { STAGE_THEMES } from '@/stage/themes';
import styles from './HomePage.module.css';
import { SkipIntro } from './SkipIntro';

/** One composition: who I am, what I build and the way to the work. The metal takes the remaining space. */
export function HomePage({ profile, copy }: { profile: Profile; copy: SiteCopy['home'] }) {
  return (
    <section className={styles.home} aria-labelledby="home-title">
      <div className={styles.intro}>
        <h1 id="home-title" className={styles.greeting}>
          {profile.greeting}
        </h1>
        <p className={styles.fullName}>{profile.fullName}</p>
        <p className={styles.roles}>
          {profile.roles.map((role, i) => (
            <Fragment key={role}>
              {i > 0 ? ' ' : null}
              <span className={styles.role}>
                {role}
                {i < profile.roles.length - 1 ? ' ·' : null}
              </span>
            </Fragment>
          ))}
        </p>
      </div>

      <div className={styles.sculpture}>
        <StageAnchor id="home" theme="home" className={styles.anchor} grab />
        <SkipIntro />
      </div>

      <div className={styles.actions}>
        <StageLink href={copy.actionHref} preview className={styles.primary}>
          {copy.action}
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
            <path
              d="M4 12h15m-6-6.500L19.500 12 13 18.500"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.200"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </StageLink>
      </div>

      {/* Shown when live 3D is off: every form as a drawing, with the same links. */}
      <nav className={styles.forms} aria-label="Sections, as drawings" data-static-only>
        <ul role="list">
          {SECTIONS.filter((section) => section.key !== 'home').map((section) => (
            <li key={section.key}>
              <StageLink
                href={section.href}
                style={{ '--item-light': STAGE_THEMES[section.key].accent } as React.CSSProperties}
              >
                <Silhouette shape={STAGE_THEMES[section.key].shape} size={34} />
                {section.name}
              </StageLink>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  );
}
