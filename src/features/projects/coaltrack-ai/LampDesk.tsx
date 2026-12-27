'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Project } from '@/content/schema';
import { playCue } from '@/audio/player';
import { NARROW, useMediaQuery } from '@/lib/useMediaQuery';
import { stageLoop, useScrollProgress } from '@/stage/hooks';
import { lamp } from './lamp';
import { MineDrawing } from './MineDrawing';
import { mineFor, toWindow, TUNNEL, wholeView } from './mine';
import {
  crossing,
  dustText,
  gasText,
  LIMIT,
  MOST_DUST,
  MOST_GAS,
  ROLES,
  score,
  severityOf,
  START,
  tell,
  type Event,
  type Reading,
  type Role,
} from './risk';
import { Severity } from './Severity';
import styles from './LampDesk.module.css';

/** The visitor's lamp, seven sensors, two readings each, and five people who are told about them. */
export function LampDesk({ demo }: { demo: Project['demo'] }) {
  const narrow = useMediaQuery(NARROW);
  const mine = useMemo(() => mineFor(narrow), [narrow]);
  const [readings, setReadings] = useState<Record<string, Reading>>(START);
  const [selected, setSelected] = useState('seam');
  const [role, setRole] = useState<Role>('Mine worker');
  const [events, setEvents] = useState<Event[]>([]);
  const place = useRef<HTMLDivElement>(null);
  const section = useRef<HTMLElement>(null);
  const count = useRef(0);
  const ids = useId();

  const area = mine.areas.find((entry) => entry.id === selected)!;
  const reading = readings[selected]!;
  const value = score(reading);
  const over = value > LIMIT;

  /* The buttons stand in the rock. */
  const arrange = useCallback(() => {
    const box = place.current;
    if (!box) return;
    const { clientWidth: width, clientHeight: height } = box;
    const view = wholeView(mine, { left: 0, top: 0, width, height }, width, height);
    for (const node of box.querySelectorAll<HTMLElement>('[data-area]')) {
      const entry = mine.areas.find((candidate) => candidate.id === node.dataset.area)!;
      const at = toWindow(view, entry.x, mine.levels[entry.level]!.depth - TUNNEL, width, height);
      /* A label near the edge moves inwards, its sensor stays where it is. */
      node.style.left = `${Math.min(at.x - 14, width - node.offsetWidth - 4).toFixed(1)}px`;
      node.style.top = `${at.y.toFixed(1)}px`;
    }
    stageLoop.poke();
  }, [mine]);
  useEffect(() => {
    if (!place.current) return;
    const observer = new ResizeObserver(arrange);
    observer.observe(place.current);
    return () => observer.disconnect();
  }, [arrange]);

  /* Once the desk is read, the camera goes into the lowest level. The labels stay behind. */
  const enter = useCallback((value: number) => {
    const box = place.current;
    if (!box) return;
    box.style.setProperty('--into', value.toFixed(3));
    box.inert = value > 0.25;
  }, []);
  useScrollProgress('coal-enter', section, { start: 'bottom bottom', end: 'bottom 12%', onChange: enter });

  useEffect(() => {
    lamp.zones = mine.areas.map((entry) => ({
      heat: score(readings[entry.id]!) / 100,
      dust: readings[entry.id]!.dust / MOST_DUST,
      selected: entry.id === selected,
    }));
    stageLoop.poke(500);
  }, [mine, readings, selected]);
  useEffect(
    () => () => {
      lamp.aim = null;
      lamp.zones = [];
    },
    [],
  );

  const change = (next: Partial<Reading>): void => {
    const after = { ...reading, ...next };
    const event = crossing(area.name, reading, after);
    setReadings({ ...readings, [selected]: after });
    if (event) {
      setEvents((list) => [{ ...event, id: ++count.current }, ...list].slice(0, 6));
      playCue(event.over ? 'refuse' : 'confirm');
    }
  };

  return (
    <section ref={section} id="demo" className={styles.demo} aria-labelledby="demo-title" data-stand="desk">
      <div className={styles.panel} data-quiet data-said="1">
        <h2 id="demo-title">{demo.title}</h2>
        <p>{demo.introduction}</p>
        <p className={styles.notice}>{demo.notice}</p>

        <div className={styles.area}>
          <h3 id={`${ids}-area`}>
            {area.name}
            <small>
              {mine.levels[area.level]!.name}, {mine.levels[area.level]!.depth} m
            </small>
          </h3>
          <p className={styles.score}>
            <strong>{value}</strong>
            <span>
              Risk score of 100
              <Severity level={severityOf(value)} />
            </span>
          </p>
          <label htmlFor={`${ids}-gas`}>
            Gas <output htmlFor={`${ids}-gas`}>{gasText(reading.gas)}</output>
          </label>
          <input
            id={`${ids}-gas`}
            type="range"
            min={0}
            max={MOST_GAS}
            step={0.1}
            value={reading.gas}
            aria-valuetext={`${gasText(reading.gas)}, risk score ${value}`}
            style={{ '--value': `${(reading.gas / MOST_GAS) * 100}%` } as React.CSSProperties}
            onChange={(event) => change({ gas: event.target.valueAsNumber })}
          />
          <label htmlFor={`${ids}-dust`}>
            Dust, PM10 <output htmlFor={`${ids}-dust`}>{dustText(reading.dust)}</output>
          </label>
          <input
            id={`${ids}-dust`}
            type="range"
            min={0}
            max={MOST_DUST}
            step={10}
            value={reading.dust}
            aria-valuetext={`${dustText(reading.dust)}, risk score ${value}`}
            style={{ '--value': `${(reading.dust / MOST_DUST) * 100}%` } as React.CSSProperties}
            onChange={(event) => change({ dust: event.target.valueAsNumber })}
          />
        </div>

        <fieldset className={styles.roles}>
          <legend>Who is told what</legend>
          {ROLES.map((entry) => (
            <label key={entry}>
              <input type="radio" name="coal-role" checked={role === entry} onChange={() => setRole(entry)} />
              <span>{entry}</span>
            </label>
          ))}
        </fieldset>
        <p className={styles.message} role="status" data-over={over || undefined}>
          {over ? <strong>Limit exceeded. </strong> : null}
          {tell(role, area.name, reading)}
        </p>

        <div className={styles.log}>
          <h3>Log</h3>
          {events.length ? (
            <ol role="list">
              {events.map((event) => (
                <li key={event.id} data-over={event.over || undefined}>
                  {event.text}
                </li>
              ))}
            </ol>
          ) : (
            <p>No limit was crossed yet. Raise a reading above {LIMIT}.</p>
          )}
          <button
            type="button"
            onClick={() => {
              setReadings(START);
              setEvents([]);
              setSelected('seam');
              setRole('Mine worker');
            }}
          >
            Reset the mine
          </button>
        </div>
      </div>

      <div className={styles.window}>
        <div
          ref={place}
          className={styles.mine}
          data-mine
          role="group"
          aria-label="Sensors in the invented mine"
        >
          <MineDrawing mine={mine} zones={mine.areas.map((entry) => score(readings[entry.id]!))} />
          <p className={styles.sign}>Simulation</p>
          {mine.areas.map((entry) => {
            const level = severityOf(score(readings[entry.id]!));
            return (
              <button
                key={entry.id}
                type="button"
                data-area={entry.id}
                data-over={score(readings[entry.id]!) > LIMIT || undefined}
                aria-pressed={selected === entry.id}
                onClick={(event) => {
                  setSelected(entry.id);
                  lamp.aim = event.currentTarget;
                  playCue('tick');
                  stageLoop.poke(900);
                }}
                onFocus={(event) => {
                  if (event.currentTarget.matches(':focus-visible')) lamp.aim = event.currentTarget;
                  stageLoop.poke(900);
                }}
              >
                <Severity level={level} bare />
                {entry.name}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
