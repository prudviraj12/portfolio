import { seeded } from '@/lib/math';
import styles from './StillNetwork.module.css';

/** Repeats after this many units, so one drawing covers a page of any length. */
const HIGH = 1100;
const WIDE = 1440;

interface Drawing {
  lines: string[];
  dots: { x: number; y: number; r: number }[];
}

/** The same network as in the live scene, drawn once with fixed numbers. */
function draw(seed: number, bodies: number, size: number): Drawing {
  const random = seeded(seed);
  const dots: Drawing['dots'] = [];
  for (let tries = 0; dots.length < bodies && tries < 600; tries++) {
    const x = random() * WIDE;
    const y = random() * HIGH;
    if (dots.some((dot) => Math.hypot(dot.x - x, dot.y - y) < 150)) continue;
    dots.push({ x: Math.round(x), y: Math.round(y), r: Math.round(size * (0.7 + random())) });
  }
  const lines: string[] = [];
  dots.forEach((from, i) => {
    const near = dots
      .map((to, j) => ({ to, j, gap: Math.hypot(to.x - from.x, to.y - from.y) }))
      .filter(({ j }) => j > i)
      .sort((a, b) => a.gap - b.gap)
      .slice(0, 3);
    for (const { to, gap } of near) {
      if (gap > 420) continue;
      const bend = (): number => Math.round((random() - 0.5) * gap * 0.5);
      lines.push(
        `M${from.x} ${from.y}C${Math.round(from.x * 0.66 + to.x * 0.34) + bend()} ${Math.round(from.y * 0.66 + to.y * 0.34) + bend()} ${Math.round(from.x * 0.34 + to.x * 0.66) + bend()} ${Math.round(from.y * 0.34 + to.y * 0.66) + bend()} ${to.x} ${to.y}`,
      );
    }
  });
  return { lines, dots };
}
const FAR = draw(11, 20, 3);
const NEAR = draw(29, 11, 5);

function Sheet({ id, drawing, className }: { id: string; drawing: Drawing; className?: string }) {
  return (
    <svg className={className} width="100%" height="100%" aria-hidden="true" focusable="false">
      <defs>
        <pattern id={id} width={WIDE} height={HIGH} patternUnits="userSpaceOnUse">
          {drawing.lines.map((line) => (
            <path key={line} d={line} fill="none" stroke="currentColor" />
          ))}
          {drawing.dots.map((dot) => (
            <circle key={`${dot.x}-${dot.y}`} cx={dot.x} cy={dot.y} r={dot.r} fill="currentColor" />
          ))}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

/**
 * The place for visitors without live 3D: a light and a far network that stay where they are, and a closer one that
 * moves with the page.
 */
export function StillNetwork() {
  return (
    <div className={styles.still} aria-hidden="true">
      <div className={styles.room}>
        <Sheet id="freelens-far" drawing={FAR} className={styles.far} />
      </div>
      <Sheet id="freelens-near" drawing={NEAR} className={styles.near} />
    </div>
  );
}
