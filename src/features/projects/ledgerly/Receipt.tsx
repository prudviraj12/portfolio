import { rupees, type Sample } from './claims';
import styles from './Receipt.module.css';

const money = (value: number): string =>
  value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export type Field = 'merchant' | 'date' | 'invoice' | 'category' | 'tax' | 'total';

/**
 * A till receipt. Everything marked `data-ink` is one line of print: with live 3D the scene reads its position and
 * draws the same words on a sheet of real paper, and these words only stay for reading aloud and for selecting.
 */
export function Receipt({ sample, id, fields }: { sample: Sample; id: string; fields?: ReadonlySet<Field> }) {
  const mark = (field: Field) => ({ 'data-field': field, 'data-read': fields?.has(field) || undefined });
  return (
    <div className={styles.receipt} data-receipt={id} data-print={sample.id}>
      <div className={styles.head}>
        <p {...mark('merchant')}>
          <strong data-ink>{sample.merchant}</strong>
        </p>
        <p>
          <span data-ink>{sample.place}</span>
        </p>
        <p className={styles.sample}>
          <span data-ink>Sample receipt</span>
        </p>
      </div>
      <div className={styles.meta}>
        <p {...mark('date')}>
          <span data-ink>Date</span>
          <span data-ink>{sample.date}</span>
        </p>
        <p {...mark('invoice')}>
          <span data-ink>Invoice</span>
          <span data-ink>{sample.invoice}</span>
        </p>
      </div>
      <div className={styles.items} {...mark('category')}>
        {sample.lines.map((line) => (
          <p key={line.text}>
            <span data-ink>{line.text}</span>
            <span data-ink>{line.amount}</span>
          </p>
        ))}
      </div>
      <div className={styles.sums}>
        <p {...mark('tax')}>
          <span data-ink>Tax included</span>
          <span data-ink>{money(sample.tax)}</span>
        </p>
        <p className={styles.total} {...mark('total')}>
          <strong data-ink>Total</strong>
          <strong data-ink>{rupees(sample.total)}</strong>
        </p>
      </div>
      <div className={styles.foot}>
        <p>
          <span data-ink>Thank you</span>
        </p>
        <svg viewBox="0 0 120 26" preserveAspectRatio="none" aria-hidden="true" focusable="false" data-bars>
          {BARS.map(([x, w]) => (
            <rect key={x} x={x} width={w} height="26" />
          ))}
        </svg>
      </div>
    </div>
  );
}

/** Decorative bars. They encode nothing. */
const BARS: readonly (readonly [number, number])[] = (() => {
  const bars: [number, number][] = [];
  let x = 0;
  for (let i = 0; x < 118; i++) {
    const width = [1, 2, 1, 3, 1, 1, 2][(i * 5) % 7]!;
    bars.push([x, width]);
    x += width + [1, 2, 1, 1, 3][(i * 3) % 5]!;
  }
  return bars;
})();
