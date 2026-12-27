import { artSource, type Art } from './machine';
import type { Status } from './order';
import styles from './Press.module.css';

const PLACES: Record<Status, number> = { pending: 0, printing: 1, completed: 2, collected: 3, cancelled: -1 };

/** The press as a drawing, for visitors without live 3D. Its sheet stands at the same station as the order. */
export function Press({ art, status }: { art: Art; status: Status | null }) {
  const at = status ? PLACES[status] : 0;
  return (
    <div className={styles.press} aria-hidden="true" data-printed={at > 0 || undefined}>
      <svg viewBox="0 0 1200 360" preserveAspectRatio="xMidYMid meet" focusable="false">
        <g className={styles.fine}>
          <path d="M20 318H1180M150 318v-76M750 318v-52M1050 318v-34M450 40v290M250 206h400" />
        </g>
        <path className={styles.body} d="M330 318v-96a120 120 0 0 1 240 0v96z" />
        <g className={styles.line}>
          <path d="M40 236l220-26M640 212c60 0 60 54 110 54h110M940 284h220" />
          <circle cx="450" cy="222" r="84" />
          <circle cx="450" cy="222" r="26" />
          <circle cx="316" cy="186" r="22" />
          <circle cx="316" cy="234" r="22" />
          <circle cx="584" cy="186" r="22" />
          <circle cx="584" cy="234" r="22" />
        </g>
        <path
          className={styles.web}
          d="M40 232L300 210q50-2 74-40a88 88 0 0 1 152 0q24 38 74 40c80 0 80 52 150 52h110l80 18h220"
        />
        <rect className={styles.lamp} x="418" y="104" width="64" height="16" rx="8" />
      </svg>
      {status === 'cancelled' ? null : (
        <span className={styles.sheet} style={{ '--at': at } as React.CSSProperties}>
          {/* eslint-disable-next-line @next/next/no-img-element -- the same small file as on the glass */}
          <img src={artSource(art)} alt="" width={840} height={1188} loading="lazy" decoding="async" />
        </span>
      )}
    </div>
  );
}
