import type { CSSProperties } from 'react';
import styles from './Hall.module.css';

/** Heights of the piles, in percent of the tallest one, from the left. */
const PILES = [34, 58, 22, 71, 46, 90, 40, 63, 28, 78, 52, 100, 36, 67];

/** The hall as a drawing, for visitors without live 3D: a ruled ledger as a floor and piles of receipts on it. */
export function Hall() {
  return (
    <div className={styles.hall} aria-hidden="true">
      <div className={styles.piles}>
        {PILES.map((height, i) => (
          <i key={i} style={{ '--height': `${height}%` } as CSSProperties} />
        ))}
      </div>
      <div className={styles.floor} />
    </div>
  );
}
