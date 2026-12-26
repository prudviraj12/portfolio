import { climb, LEVELS, STATUS, type Claim, type Status } from './claims';
import styles from './Climb.module.css';

const NAMES: readonly Status[] = ['draft', 'manager', 'finance', 'approved', 'paid'];
const TOP = NAMES.length - 1;

/**
 * The chosen claim as a stepped line. Every entry of its record is one column, every step up is a decision, and a
 * return or a rejection falls back to the start. The table beside it says the same in words.
 */
export function Climb({ claim }: { claim: Claim }) {
  const steps = climb(claim);
  const columns = Math.max(steps.length + 1, 6);
  const y = (level: number): number => 100 - (level / TOP) * 100;
  const last = steps.at(-1)!;
  return (
    <figure className={styles.climb} aria-hidden="true" data-climb={LEVELS[claim.status]}>
      <ol role="list">
        {NAMES.map((name) => (
          <li
            key={name}
            style={{ top: `${y(LEVELS[name])}%` }}
            data-here={LEVELS[name] === LEVELS[claim.status] || undefined}
          >
            {STATUS[name]}
          </li>
        ))}
      </ol>
      <div className={styles.plot}>
        <svg viewBox={`0 0 ${columns} 100`} preserveAspectRatio="none" focusable="false">
          {steps.map((step, i) => {
            const before = steps[i - 1]?.level ?? step.level;
            const d = `M${i} ${y(before)}V${y(step.level)}H${i + 1}`;
            return (
              <g key={i} data-fell={step.level < before || undefined}>
                <path className={styles.glow} d={d} pathLength="1" />
                <path d={d} pathLength="1" />
              </g>
            );
          })}
        </svg>
        <i style={{ left: `${(steps.length / columns) * 100}%`, top: `${y(last.level)}%` }} />
      </div>
    </figure>
  );
}
