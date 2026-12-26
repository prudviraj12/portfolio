'use client';

import { useEffect, useRef, useState } from 'react';
import type { Project } from '@/content/schema';
import { prefersReducedMotion } from '@/lib/preferences';
import styles from './Flow.module.css';

type Step = Project['build']['flow'][number];

/** Five even columns of 200 units. A station sits 8 units into its column, on the line at 120. */
const station = (index: number): number => index * 200 + 8;

/** Where a visit can leave the main line. Drawn only while the published steps still carry these names. */
const ROUTES = [
  {
    from: 'Safety rules',
    over: 'Model',
    to: 'Nurse review',
    label: 'Critical: the model is not asked',
    kind: 'critical',
    lift: 140,
  },
  { from: 'Model', over: 'Model', to: 'Nurse review', label: 'Unclear: no guess', kind: 'unclear', lift: 62 },
] as const;

/** Three visits, in the order they arrive. The last one ends up first. */
const VISITS = [
  { kind: 'clear', path: 'M-24 120H888', rest: 888, begin: 0, seconds: 3 },
  {
    kind: 'unclear',
    path: `M-24 120H${station(2)}C448 58 568 58 ${station(3)} 120H924`,
    rest: 924,
    begin: 0.55,
    seconds: 3.1,
  },
  {
    kind: 'critical',
    path: `M-24 120H${station(1)}C268 -20 548 -20 ${station(3)} 120H852C872 90 940 90 960 120`,
    rest: 960,
    begin: 1.15,
    seconds: 3.2,
  },
] as const;

function Mark({ kind }: { kind: (typeof VISITS)[number]['kind'] }) {
  return <circle r="7" className={styles[kind]} />;
}

/** How a visit moves through the system, with the two ways past the model. */
export function Flow({ steps }: { steps: Step[] }) {
  const root = useRef<HTMLDivElement>(null);
  const [moving, setMoving] = useState(false);
  const at = (name: string): number => steps.findIndex((step) => step.name === name);
  const routes = ROUTES.filter((route) => at(route.from) >= 0 && at(route.to) > at(route.from));
  const known = routes.length === ROUTES.length && steps.length === 5;

  useEffect(() => {
    const node = root.current;
    if (!node || !known || prefersReducedMotion()) return;
    let visible = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const now = entry?.isIntersecting ?? false;
        if (now === visible) return;
        visible = now;
        if (!now) return;
        setMoving(true);
        /* The markers lose their resting place in the same frame in which they start to travel. */
        requestAnimationFrame(() =>
          node
            .querySelectorAll<SVGAnimateMotionElement>('animateMotion')
            .forEach((motion) => motion.beginElement()),
        );
      },
      { threshold: 0.6 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [known]);

  return (
    <div ref={root} className={styles.flow} data-known={known || undefined}>
      {known ? (
        <svg viewBox="0 0 1000 120" aria-hidden="true" focusable="false">
          <path d="M0 120H1000" className={styles.main} />
          {routes.map((route) => {
            const from = station(at(route.from));
            const to = station(at(route.to));
            const bend = (to - from) * (route.kind === 'critical' ? 0.15 : 0.2);
            return (
              <path
                key={route.kind}
                d={`M${from} 120C${from + bend} ${120 - route.lift} ${to - bend} ${120 - route.lift} ${to} 120`}
                className={styles.route}
                data-kind={route.kind}
              />
            );
          })}
          {VISITS.map((visit) => (
            <g key={visit.kind} transform={moving ? undefined : `translate(${visit.rest} 120)`}>
              <Mark kind={visit.kind} />
              <animateMotion
                path={visit.path}
                begin="indefinite"
                dur={`${visit.seconds + visit.begin}s`}
                keyPoints="0;0;1"
                keyTimes={`0;${(visit.begin / (visit.seconds + visit.begin)).toFixed(3)};1`}
                calcMode="spline"
                keySplines="0 0 1 1;.4 0 .3 1"
                fill="freeze"
              />
            </g>
          ))}
        </svg>
      ) : null}
      <ol role="list">
        {steps.map((step, i) => {
          const route = known ? routes.find((item) => item.from === step.name) : undefined;
          return (
            <li key={step.name} style={{ '--i': i } as React.CSSProperties}>
              <strong>{step.name}</strong>
              <span>{step.detail}</span>
              {route ? <em data-kind={route.kind}>{route.label}</em> : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
