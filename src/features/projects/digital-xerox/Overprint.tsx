'use client';

import { useState } from 'react';
import { DESKS, DOCUMENTS, placeOrder, race } from './order';
import styles from './Learned.module.css';

const PENDING = placeOrder({ document: DOCUMENTS[0]!, desk: DESKS[0]!, ink: 'mono', copies: 1 }, 'sample');

/** Two inks printed over each other. Where they meet, only one of them can win. */
export function Overprint() {
  const [first, setFirst] = useState<'student' | 'desk' | null>(null);
  const status = first ? race(PENDING, first).status : null;
  return (
    <div className={`${styles.proof} ${styles.race}`} data-first={first ?? undefined}>
      <i className={styles.bar} aria-hidden="true" />
      <div className={styles.inks} aria-hidden="true">
        <span>Cancel</span>
        <span>Print</span>
      </div>
      <div className={styles.starts}>
        <button type="button" aria-pressed={first === 'student'} onClick={() => setFirst('student')}>
          The student is first
        </button>
        <button type="button" aria-pressed={first === 'desk'} onClick={() => setFirst('desk')}>
          The desk is first
        </button>
      </div>
      <p role="status">
        {status === 'cancelled'
          ? 'The order is cancelled. The desk is told that it is no longer pending.'
          : status === 'printing'
            ? 'The order is printing. The student is told that it can no longer be cancelled.'
            : 'Both press their button in the same second.'}
      </p>
    </div>
  );
}
