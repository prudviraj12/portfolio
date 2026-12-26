import { BOTTOM, START_DEPTH } from './drift';
import styles from './DepthRule.module.css';

const METRES = Array.from({ length: Math.round(BOTTOM) + 1 }, (_, i) => i);

/** The scale of the shaft goes on beside the lower half of the page, down to the water. */
export function DepthRule() {
  return (
    <div className={styles.rule} aria-hidden="true">
      {METRES.map((metre) => (
        <span key={metre} style={{ '--share': metre / BOTTOM } as React.CSSProperties}>
          {metre % 2 ? null : `${START_DEPTH + metre} m`}
        </span>
      ))}
    </div>
  );
}
