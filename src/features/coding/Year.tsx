'use client';

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Day } from '@/lib/stats';
import { playCue } from '@/audio/player';
import { stageLoop, useScrollProgress } from '@/stage/hooks';
import { StageMarker } from '@/stage/StageMarker';
import { useStage } from '@/stage/store';
import { city, level, longDate, MONTHS, plan } from './city';
import styles from './Year.module.css';

const amount = (count: number, unit: string): string =>
  count ? `${count} ${count === 1 ? unit : `${unit}s`}` : `No ${unit}s`;

/** Two views of the same days: a city that can be turned, and a calendar that can be read. */
export function Year({
  days,
  unit,
  city: withCity = false,
}: {
  days: readonly Day[];
  unit: string;
  city?: boolean;
}) {
  const [selected, setSelected] = useState(() => {
    for (let i = days.length - 1; i >= 0; i--) if (days[i]!.count) return i;
    return days.length - 1;
  });
  const root = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; angle: number; moved: boolean } | null>(null);
  const live = useStage((state) => state.mode === 'webgl') && withCity;
  const max = Math.max(...days.map((day) => day.count), 1);
  const day = days[selected]!;
  const first = new Date(`${days[0]!.date}T00:00:00Z`).getUTCDay();
  const weeks = Math.ceil((days.length + first) / 7);

  useScrollProgress(withCity ? 'coding-city' : 'coding-practice', root, { start: 'top 82%', end: 'top 4%' });
  useEffect(() => {
    if (!live) return;
    city.setState({ days });
    return () => city.setState({ days: [], angle: -0.42 });
  }, [days, live]);
  useEffect(() => {
    if (!live) return;
    city.setState({ selected });
    stageLoop.poke(500);
  }, [selected, live]);

  const choose = useCallback((index: number) => {
    setSelected(index);
    playCue('tick');
  }, []);
  const turn = (by: number): void => {
    city.setState((state) => ({ angle: state.angle + by }));
    stageLoop.poke(900);
  };

  const onDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return;
    drag.current = { x: event.clientX, angle: city.getState().angle, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onMove = (event: PointerEvent<HTMLDivElement>): void => {
    const grip = drag.current;
    if (!grip) return;
    const dx = event.clientX - grip.x;
    if (Math.abs(dx) > 5) grip.moved = true;
    if (!grip.moved) return;
    city.setState({ angle: grip.angle + dx / 260 });
    stageLoop.poke(400);
  };
  const onUp = (event: PointerEvent<HTMLDivElement>): void => {
    const grip = drag.current;
    drag.current = null;
    if (event.type !== 'pointerup' || !grip || grip.moved) return;
    const found = plan.pick?.(event.clientX, event.clientY);
    if (found !== null && found !== undefined) choose(found);
  };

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
    setSelected(target);
    grid.current?.querySelector<HTMLElement>(`[data-day="${target}"]`)?.focus();
  };

  return (
    <div ref={root} className={styles.year} data-city={withCity || undefined}>
      {withCity ? (
        <div className={styles.view}>
          <StageMarker id="city" className={styles.marker} />
          <div
            className={styles.touch}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          />
          <p className={styles.reading} aria-live="polite">
            <strong>{amount(day.count, unit)}</strong>
            {longDate(day.date)}
          </p>
          <div className={styles.turn} role="group" aria-label="Turn the city">
            {(
              [
                [-0.5, 'Turn left', 'M9.500 5.500 4 11l5.500 5.500M4.500 11H15a5 5 0 0 1 0 10h-3'],
                [0.5, 'Turn right', 'M14.500 5.500 20 11l-5.500 5.500M19.500 11H9a5 5 0 0 0 0 10h3'],
              ] as const
            ).map(([by, label, path]) => (
              <button key={label} type="button" aria-label={label} onClick={() => turn(by)}>
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d={path} />
                </svg>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className={styles.plain} aria-live="polite">
          <strong>{amount(day.count, unit)}</strong> {longDate(day.date)}
        </p>
      )}

      <div className={styles.calendar}>
        <div className={styles.scroll}>
          <div
            className={styles.months}
            style={{ '--weeks': weeks } as React.CSSProperties}
            aria-hidden="true"
          >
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
            aria-label={`${unit[0]!.toUpperCase()}${unit.slice(1)}s for every day`}
          >
            {/* One row for assistive technology, seven for the eye. */}
            <div role="row" className={styles.row} style={{ '--weeks': weeks } as React.CSSProperties}>
              {days.map((entry, i) => (
                <button
                  key={entry.date}
                  type="button"
                  role="gridcell"
                  data-day={i}
                  aria-label={`${longDate(entry.date)}: ${amount(entry.count, unit)}`}
                  aria-selected={i === selected}
                  tabIndex={i === selected ? 0 : -1}
                  style={
                    {
                      gridRow: i === 0 ? first + 1 : undefined,
                      '--level': entry.count ? (0.28 + 0.72 * level(entry.count, max)).toFixed(2) : 0,
                    } as React.CSSProperties
                  }
                  onClick={() => choose(i)}
                  onKeyDown={(event) => onKey(event, i)}
                />
              ))}
            </div>
          </div>
        </div>
        <p className={styles.legend}>
          {withCity ? 'One building and one square for each day. ' : 'One square for each day. '}
          <span>
            0 <i style={{ '--level': 0 } as React.CSSProperties} />
            {[0.25, 0.5, 0.75, 1].map((step) => (
              <i key={step} style={{ '--level': 0.28 + 0.72 * Math.sqrt(step) } as React.CSSProperties} />
            ))}{' '}
            {max}
          </span>
        </p>
      </div>
    </div>
  );
}
