'use client';

import { useEffect, useRef, type PointerEvent } from 'react';
import type { Day } from '@/lib/stats';
import { stageLoop } from '@/stage/hooks';
import { useStage } from '@/stage/store';
import { amount, city, longDate, plan, REST_ANGLE } from './city';
import styles from './GitHub.module.css';

const TURNS = [
  [-0.5, 'Turn left', 'M9.500 5.500 4 11l5.500 5.500M4.500 11H15a5 5 0 0 1 0 10h-3'],
  [0.5, 'Turn right', 'M14.500 5.500 20 11l-5.500 5.500M19.500 11H9a5 5 0 0 0 0 10h3'],
] as const;

/** Says which day the light falls on. The scene hangs it over the building, without a scene it is a line of text. */
function Tag({ days, unit, selected }: { days: readonly Day[]; unit: string; selected: number }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const hovered = city((state) => state.hovered);
  const day = days[hovered ?? selected] ?? days[selected]!;
  useEffect(() => {
    plan.tag = ref.current;
    return () => {
      plan.tag = null;
    };
  }, []);
  return (
    <p
      ref={ref}
      className={styles.tag}
      data-hovered={(hovered !== null && hovered !== selected) || undefined}
    >
      <strong>{amount(day.count, unit)}</strong> {longDate(day.date)}
    </p>
  );
}

/** Hands on the city: point at a building to read it, press to keep it, drag to turn everything. */
export function CityControls({
  days,
  unit,
  selected,
  onChoose,
}: {
  days: readonly Day[];
  unit: string;
  selected: number;
  onChoose: (index: number) => void;
}) {
  const live = useStage((state) => state.mode === 'webgl');
  const drag = useRef<{ x: number; angle: number; moved: boolean } | null>(null);

  useEffect(() => {
    if (!live) return;
    city.setState({ days });
    return () => city.setState({ days: [], angle: REST_ANGLE, hovered: null });
  }, [days, live]);
  useEffect(() => {
    city.setState({ selected });
    stageLoop.poke(900);
  }, [selected]);

  const under = (event: PointerEvent): number | null => plan.pick?.(event.clientX, event.clientY) ?? null;
  const point = (event: PointerEvent<HTMLDivElement>): void => {
    /* A finger covers what it points at, so it only chooses. */
    if (event.pointerType === 'touch') return;
    const hovered = under(event);
    event.currentTarget.dataset.over = hovered === null ? 'street' : 'building';
    if (hovered !== city.getState().hovered) city.setState({ hovered });
  };
  const onDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return;
    drag.current = { x: event.clientX, angle: city.getState().angle, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onMove = (event: PointerEvent<HTMLDivElement>): void => {
    const grip = drag.current;
    if (!grip) return point(event);
    const dx = event.clientX - grip.x;
    if (Math.abs(dx) > 5) grip.moved = true;
    if (!grip.moved) return;
    city.setState({ angle: grip.angle + dx / 260, hovered: null });
    stageLoop.poke(400);
  };
  const onUp = (event: PointerEvent<HTMLDivElement>): void => {
    const grip = drag.current;
    drag.current = null;
    if (event.type !== 'pointerup' || !grip || grip.moved) return;
    const found = under(event);
    if (found !== null) onChoose(found);
  };

  return (
    <>
      <div
        className={styles.touch}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={() => city.setState({ hovered: null })}
      />
      <Tag days={days} unit={unit} selected={selected} />
      {/* What was chosen by pressing a building is only seen, so it is also said. */}
      <p className="visually-hidden" aria-live="polite">
        {`${amount(days[selected]!.count, unit)}, ${longDate(days[selected]!.date)}`}
      </p>
      <div className={styles.turn} role="group" aria-label="Turn the city">
        {TURNS.map(([by, label, path]) => (
          <button
            key={label}
            type="button"
            aria-label={label}
            onClick={() => {
              city.setState((state) => ({ angle: state.angle + by }));
              stageLoop.poke(900);
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d={path} />
            </svg>
          </button>
        ))}
      </div>
    </>
  );
}
