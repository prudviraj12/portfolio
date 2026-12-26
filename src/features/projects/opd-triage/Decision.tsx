'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { Project } from '@/content/schema';
import { easeInOutCubic, progressBetween } from '@/lib/math';
import { getProgress, stageLoop, useScrollProgress } from '@/stage/hooks';
import { StageAnchor } from '@/stage/StageAnchor';
import { useStage } from '@/stage/store';
import {
  along,
  DETOURS,
  detourPoints,
  lengths,
  toPath,
  VISIT_ORDER,
  visitPath,
  type VisitKind,
} from './route';
import { signals } from './signals';
import styles from './Decision.module.css';

type Build = Project['build'];

/** Drawn only while the published steps still carry these names. */
const NAMES = { critical: ['Safety rules', 'Nurse review'], unclear: ['Model', 'Nurse review'] } as const;
const LABELS = { critical: 'Critical: the model is not asked', unclear: 'Unclear: no guess' } as const;
/** One paragraph for each kind of visit, in this order. */
const TOLD = ['critical', 'clear', 'unclear'] as const;
/** When each visit sets off. The last one ends up first. */
const LEAVES: Record<VisitKind, number> = { clear: 0, unclear: 0.14, critical: 0.3 };
/** Room between visits that wait behind the last stop. */
const PLACE = 27;

function Mark({ kind }: { kind: VisitKind }) {
  return (
    <svg viewBox="-10 -10 20 20" width="20" height="20" aria-hidden="true" focusable="false">
      <circle r={kind === 'unclear' ? 7 : 8} className={styles[kind]} />
    </svg>
  );
}

/** Three visits run down the line while the page scrolls. Two of them leave it, each for its own reason. */
export function Decision({ build }: { build: Build }) {
  const { flow, body, stack } = build;
  const root = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const calm = useStage((state) => state.motion === 'reduced');
  const at = (name: string): number => flow.findIndex((step) => step.name === name);
  const known =
    flow.length === 5 &&
    (['critical', 'unclear'] as const).every(
      (kind) => at(NAMES[kind][0]) === DETOURS[kind].from && at(NAMES[kind][1]) === DETOURS[kind].to,
    );
  const ways = useRef<Partial<Record<VisitKind, { points: number[]; run: number[] }>>>({});

  const apply = useCallback(
    (progress: number) => {
      for (const kind of VISIT_ORDER) {
        const way = ways.current[kind];
        const mark = list.current?.querySelector<HTMLElement>(`[data-visit="${kind}"]`);
        if (!way || !mark) continue;
        const share = calm ? 1 : easeInOutCubic(progressBetween(progress, LEAVES[kind], LEAVES[kind] + 0.7));
        const [x, y] = along(way.points, way.run, share);
        mark.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        signals.rail.visits[kind] = [x, y, share];
      }
    },
    [calm],
  );
  useScrollProgress('opd-flow', list, { start: 'top 78%', end: 'bottom 74%', onChange: apply });
  useScrollProgress('opd-build', root, { start: 'top bottom', end: 'top 12%' });

  useEffect(() => {
    const node = list.current;
    if (!node || !known) return;
    const measure = (): void => {
      const rail = node.querySelector<HTMLElement>('[data-rail]')!.offsetLeft;
      const stops = [...node.querySelectorAll<HTMLElement>('strong')].map(
        (name) => name.offsetTop + name.offsetHeight / 2,
      );
      const bows = { critical: rail - 12, unclear: rail * 0.46 };
      const rest = stops[4]! + 30;
      VISIT_ORDER.forEach((kind, i) => {
        const points = visitPath(
          kind,
          { x: rail, stops, rest: rest + i * PLACE },
          kind === 'clear' ? 0 : bows[kind],
        );
        ways.current[kind] = { points, run: lengths(points) };
      });
      signals.rail.from = node;
      signals.rail.x = rail;
      signals.rail.stops = stops;
      signals.rail.ways = (['critical', 'unclear'] as const).map((kind) => {
        const { from, to } = DETOURS[kind];
        const points = detourPoints(rail, stops[from]!, stops[to]!, bows[kind]);
        node.querySelector(`[data-way="${kind}"]`)?.setAttribute('d', toPath(points));
        /* Written while the visit is on it, so its length is counted from where the visit set off. */
        const before = stops[from]! - (stops[0]! - 26);
        const when = lengths(points).map((length) => length + before);
        return { kind, line: { from: node, points, when }, total: ways.current[kind]!.run.at(-1)! };
      });
      apply(getProgress('opd-flow'));
      stageLoop.poke();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => {
      observer.disconnect();
      signals.rail.from = null;
    };
  }, [known, apply]);

  return (
    <section ref={root} className={styles.build} aria-labelledby="build">
      <div className={styles.told} data-copy>
        <h2 id="build">
          {build.title.split(/(?<=\.)\s+/).map((sentence) => (
            <span key={sentence}>{sentence} </span>
          ))}
        </h2>
        {known && body.length === TOLD.length ? (
          <ul role="list" className={styles.kinds}>
            {body.map((text, i) => (
              <li key={text} data-kind={TOLD[i]}>
                <Mark kind={TOLD[i]!} />
                <p>{text}</p>
              </li>
            ))}
          </ul>
        ) : (
          body.map((text) => <p key={text}>{text}</p>)
        )}
      </div>

      {flow.length ? (
        <div ref={list} className={styles.flow} data-known={known || undefined} data-route="rail">
          <ol role="list">
            {flow.map((step, i) => (
              <li key={step.name}>
                <i className={styles.stop} aria-hidden="true" />
                <strong>{step.name}</strong>
                <span>{step.detail}</span>
                {known && i === DETOURS.critical.from ? (
                  <em data-kind="critical">{LABELS.critical}</em>
                ) : null}
                {known && i === DETOURS.unclear.from ? <em data-kind="unclear">{LABELS.unclear}</em> : null}
              </li>
            ))}
          </ol>
          <div className={styles.drawing} aria-hidden="true">
            <i data-rail className={styles.rail} />
            {known ? (
              <>
                <svg focusable="false">
                  <path data-way="critical" className={styles.way} data-kind="critical" />
                  <path data-way="unclear" className={styles.way} data-kind="unclear" />
                </svg>
                {VISIT_ORDER.map((kind) => (
                  <div key={kind} data-visit={kind} className={styles.visit}>
                    <Mark kind={kind} />
                    {/* The metal takes this one. It is the drop from the opening, again on its way to the front. */}
                    {kind === 'critical' ? (
                      <StageAnchor
                        id="opd-visit"
                        theme="opd-triage"
                        shape="drop"
                        poster={false}
                        ground={0}
                        className={styles.metal}
                      />
                    ) : null}
                  </div>
                ))}
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      {stack.length ? (
        <dl className={styles.stack} data-copy>
          {stack.map((item) => (
            <div key={item.name}>
              <dt>{item.name}</dt>
              <dd>{item.purpose}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </section>
  );
}
