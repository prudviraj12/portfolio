import Link from 'next/link';
import type { ReactNode } from 'react';
import { cx, StatusBadge } from '../ui';
import { ErrorIcon, InfoIcon, SuccessIcon } from '../ui/icons';
import type { FactState, OverviewFact, OverviewLink } from './overview';
import styles from './OverviewFacts.module.css';

const SIGNS: Record<FactState, () => ReactNode> = {
  good: SuccessIcon,
  waiting: InfoIcon,
  broken: ErrorIcon,
};

/** The answers from `getOverview()`, one below the other, each with the links that deal with it. */
export function OverviewFacts({ facts }: { facts: readonly OverviewFact[] }) {
  return (
    <ul role="list" className={styles.facts}>
      {facts.map((fact) => (
        <Fact key={fact.id} {...fact} />
      ))}
    </ul>
  );
}

function Fact({ title, state, summary, links }: OverviewFact) {
  const Sign = SIGNS[state];
  return (
    <li className={cx(styles.fact, styles[state])}>
      <span className={styles.sign}>
        <Sign />
      </span>
      <h2 className={styles.title}>{title}</h2>
      <div className={styles.answer}>
        <p>{summary}</p>
        {links.length > 0 && (
          <ul role="list" aria-label={title} className={styles.links}>
            {links.map((link) => (
              <Place key={link.href} {...link} />
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

function Place({ href, label, detail, status }: OverviewLink) {
  return (
    <li className={styles.place}>
      <Link href={href} prefetch={false} className={styles.link}>
        {label}
      </Link>
      {detail && <span className={styles.detail}>{detail}</span>}
      {status && <StatusBadge status={status} className={styles.status} />}
    </li>
  );
}
