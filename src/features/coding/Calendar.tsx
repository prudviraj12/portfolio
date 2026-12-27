'use client';

import { memo, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import type { Day } from '@/lib/stats';
import { amount, busiestDay, columnOf, level, longDate, MONTHS, monthsOf, shortDate, weeksOf } from './city';
import styles from './Calendar.module.css';

const vars = (values: Record<string, string | number>): CSSProperties => values as CSSProperties;
/** Quiet days stay visible next to very busy ones. */
const shade = (count: number, max: number): number => (count ? 0.26 + 0.74 * level(count, max) : 0);

/** A year of squares with a tower for every week above them. Every day can be reached with the arrow keys. */
export const Calendar = memo(function Calendar({
  days,
  unit,
  note,
  selected,
  onChoose,
  onHover,
}: {
  days: readonly Day[];
  unit: string;
  note: string;
  selected: number;
  onChoose: (index: number) => void;
  onHover?: (index: number | null) => void;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const [week, setWeek] = useState<number | null>(null);
  const { weeks, months, first, max, tallest, busiest } = useMemo(() => {
    const weeks = weeksOf(days);
    return {
      weeks,
      months: monthsOf(days),
      first: new Date(`${days[0]!.date}T00:00:00Z`).getUTCDay(),
      max: Math.max(...days.map((day) => day.count), 1),
      tallest: Math.max(...weeks.map((entry) => entry.count), 1),
      busiest: busiestDay(days),
    };
  }, [days]);
  const plural = `${unit}s`;
  const title = plural[0]!.toUpperCase() + plural.slice(1);

  const onKey = (event: KeyboardEvent<HTMLButtonElement>, i: number): void => {
    const steps: Record<string, number> = {
      ArrowLeft: i - 7,
      ArrowRight: i + 7,
      ArrowUp: i - 1,
      ArrowDown: i + 1,
      Home: 0,
      End: days.length - 1,
    };
    const next = steps[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = Math.min(days.length - 1, Math.max(0, next));
    onChoose(target);
    grid.current?.querySelector<HTMLElement>(`[data-day="${target}"]`)?.focus();
  };
  const pointed = week === null ? null : weeks[week];

  return (
    <div className={styles.calendar} style={vars({ '--weeks': weeks.length })}>
      <div className={styles.scroll}>
        <div className={styles.year}>
          <div
            className={styles.towers}
            aria-hidden="true"
            onPointerMove={({ currentTarget, clientX }) => {
              const { left, width } = currentTarget.getBoundingClientRect();
              const column = Math.floor(((clientX - left) / width) * weeks.length);
              setWeek(weeks[column] ? column : null);
            }}
            onPointerLeave={() => setWeek(null)}
          >
            {weeks.map(({ from, count }, i) => (
              <i
                key={from}
                data-lit={count > 0 || undefined}
                data-over={i === week || undefined}
                style={vars({ '--high': (count / tallest).toFixed(3) })}
              />
            ))}
            {pointed ? (
              <p
                className={styles.week}
                data-late={week! > weeks.length * 0.75 || undefined}
                style={vars({ '--at': (week! + 0.5) / weeks.length })}
              >
                <strong>{amount(pointed.count, unit)}</strong> {shortDate(pointed.from)} to{' '}
                {shortDate(pointed.to)}
              </p>
            ) : null}
          </div>
          <div className={styles.months} aria-hidden="true">
            {days.map((entry, i) =>
              entry.date.endsWith('-01') ? (
                <span key={entry.date} style={{ gridColumn: Math.floor((i + first) / 7) + 1 }}>
                  {MONTHS[Number(entry.date.slice(5, 7)) - 1]!.slice(0, 3)}
                </span>
              ) : null,
            )}
          </div>
          <div
            ref={grid}
            className={styles.grid}
            role="grid"
            aria-label={`${title} for every day`}
            onPointerOver={({ target }) => {
              const { day } = (target as HTMLElement).dataset;
              onHover?.(day === undefined ? null : Number(day));
            }}
            onPointerLeave={() => onHover?.(null)}
          >
            {/* One row for assistive technology, seven for the eye. */}
            <div role="row" className={styles.row}>
              {days.map((entry, i) => (
                <button
                  key={entry.date}
                  type="button"
                  role="gridcell"
                  data-day={i}
                  aria-label={`${longDate(entry.date)}: ${amount(entry.count, unit)}`}
                  aria-selected={i === selected}
                  tabIndex={i === selected ? 0 : -1}
                  style={{
                    ...vars({ '--level': shade(entry.count, max).toFixed(2) }),
                    gridRow: i === 0 ? first + 1 : undefined,
                  }}
                  onClick={() => onChoose(i)}
                  onKeyDown={(event) => onKey(event, i)}
                />
              ))}
            </div>
            {/* Slides from one chosen day to the next. */}
            <span
              className={styles.ring}
              aria-hidden="true"
              style={vars({ '--column': columnOf(days, selected), '--line': (selected + first) % 7 })}
            />
          </div>
        </div>
      </div>
      <div className={styles.legend}>
        <p>{note}</p>
        {busiest === null ? null : (
          <button type="button" className={styles.busiest} onClick={() => onChoose(busiest)}>
            Busiest day: {amount(days[busiest]!.count, unit)} on {shortDate(days[busiest]!.date)}
          </button>
        )}
        <p className={styles.scale}>
          0
          <span aria-hidden="true">
            {[0, 0.25, 0.5, 0.75, 1].map((step) => (
              <i key={step} style={vars({ '--level': shade(step, 1) })} />
            ))}
          </span>
          {max} <span className="visually-hidden">{plural} on one day</span>
        </p>
      </div>
      <table className="visually-hidden">
        <caption>{title} per month</caption>
        <tbody>
          {months.map(({ month, count }) => (
            <tr key={month}>
              <th scope="row">{month}</th>
              <td>{count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
});

/** The same place in the page while nothing is known: all squares are there, none of them is lit. */
export function EmptyCalendar({ waiting }: { waiting: boolean }) {
  return (
    <div
      className={styles.calendar}
      data-waiting={waiting || undefined}
      style={vars({ '--weeks': 53 })}
      aria-hidden="true"
    >
      <div className={styles.scroll}>
        <div className={styles.year}>
          <div className={styles.towers} />
          <div className={styles.months} />
          <div className={styles.row}>
            {Array.from({ length: 371 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
        </div>
      </div>
      <div className={styles.legend} />
    </div>
  );
}
