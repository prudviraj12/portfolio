'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Project } from '@/content/schema';
import { playCue } from '@/audio/player';
import { NARROW, useMediaQuery } from '@/lib/useMediaQuery';
import { useScrollProgress } from '@/stage/hooks';
import { StageMarker } from '@/stage/StageMarker';
import { useStage } from '@/stage/store';
import {
  advance,
  cancel,
  canCancel,
  copiesFrom,
  DESKS,
  DOCUMENTS,
  MAX_COPIES,
  placeOrder,
  quote,
  tokenFor,
  type Desk,
  type Ink,
  type Order,
  type SampleDocument,
  type Status,
} from './order';
import { artSource, resetMachine, setMachine, type Art } from './machine';
import { Press } from './Press';
import styles from './PrintDesk.module.css';

const STATIONS: readonly { status: Status; name: string }[] = [
  { status: 'pending', name: 'Pending' },
  { status: 'printing', name: 'Printing' },
  { status: 'completed', name: 'Completed' },
  { status: 'collected', name: 'Collected' },
];
const STORY: Record<Status, string> = {
  pending: 'Waiting in the queue. It can still be cancelled.',
  printing: 'The desk has opened the document. From now on it cannot be cancelled.',
  completed: 'Ready at the counter. Show the stub to collect it.',
  collected: 'Collected. The stub matched the order.',
  cancelled: 'Cancelled while it was still pending. Nothing was printed and nothing is owed.',
};
/** How long the demonstration waits before it moves on by itself. Collecting is left to the visitor. */
const PACE: Partial<Record<Status, number>> = { pending: 6500, printing: 5200 };

const pages = (count: number): string => `${count} ${count === 1 ? 'page' : 'pages'}`;

function Page({ art, alt }: { art: Art; alt: string }) {
  return (
    /* eslint-disable-next-line @next/next/no-img-element -- small pre-compressed files, swapped without a round trip */
    <img
      src={artSource(art)}
      alt={alt}
      width={840}
      height={1188}
      draggable={false}
      loading="lazy"
      decoding="async"
    />
  );
}

/** One choice, as keys of the machine. The chosen one stays down and has its lamp on. */
function Choice<T extends string>({
  legend,
  name,
  value,
  options,
  disabled,
  onChange,
}: {
  legend: string;
  name: string;
  value: T;
  options: readonly { value: T; label: string; detail: string }[];
  disabled: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className={styles.choice} disabled={disabled}>
      <legend>{legend}</legend>
      <div>
        {options.map((option) => (
          <label key={option.value}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span className={styles.key}>
              <span>{option.label}</span> <small>{option.detail}</small>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function PrintDesk({ demo }: { demo: Project['demo'] }) {
  const [document, setDocument] = useState(DOCUMENTS[0]!);
  const [deskId, setDesk] = useState<Desk['id']>('library');
  const [raise, setRaise] = useState(0);
  const [ink, setInk] = useState<Ink>('mono');
  const [copies, setCopies] = useState(2);
  const [order, setOrder] = useState<Order | null>(null);
  const [shown, setShown] = useState<{ now: Art; before: Art }>({
    now: 'record-mono',
    before: 'record-mono',
  });
  const [said, say] = useState('');
  const root = useRef<HTMLElement>(null);
  const counter = useRef<HTMLDivElement>(null);
  const press = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const calm = useStage((state) => state.motion === 'reduced');

  const desks = DESKS.map((entry) => ({
    ...entry,
    rates: { mono: entry.rates.mono + raise, colour: entry.rates.colour + raise },
  }));
  const desk = desks.find((entry) => entry.id === deskId)!;
  const price = quote(document, copies, desk.rates[ink]);
  const busy = order !== null;

  const reprint = (id: SampleDocument['id'], tone: Ink): void => {
    setShown((current) => ({ now: `${id}-${tone}`, before: current.now }));
    playCue('tick');
  };

  /* On phones the sheet has to be down before the words above the glass arrive. */
  const narrow = useMediaQuery(NARROW);
  /* From the beginning of the way to the glass until the sheet lies on it. */
  useScrollProgress('xerox-flight', root, { start: 'top bottom', end: narrow ? 'top 38%' : 'top top' });
  useScrollProgress('xerox-press', press);

  useEffect(() => {
    if (!counter.current) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry!.isIntersecting));
    observer.observe(counter.current);
    return () => observer.disconnect();
  }, []);

  const step = (): void => {
    if (!order) return;
    const next = advance(order);
    setOrder(next);
    playCue(next.status === 'collected' ? 'confirm' : 'page');
    say(`${STATIONS.find((station) => station.status === next.status)?.name}. ${STORY[next.status]}`);
  };
  const latest = useRef(step);
  useEffect(() => {
    latest.current = step;
  });
  /* The desk works at its own pace, but only while somebody is watching and wants motion. */
  const status = order?.status;
  const total = price.pages * price.copies;
  useLayoutEffect(() => {
    setMachine({ art: shown.now, pages: price.pages, total, status: status ?? null });
  }, [shown.now, price.pages, total, status]);
  useEffect(() => resetMachine, []);
  useEffect(() => {
    const wait = status && PACE[status];
    if (!wait || calm || !inView) return;
    const timer = window.setTimeout(() => latest.current(), wait);
    return () => window.clearTimeout(timer);
  }, [status, calm, inView]);

  const place = (): void => {
    const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const next = placeOrder({ document, desk, ink, copies }, tokenFor(day, Math.random));
    setOrder(next);
    playCue('confirm');
    say(`Order placed as ${next.token}. ${STORY.pending}`);
    counter.current?.scrollIntoView({ behavior: calm ? 'instant' : 'smooth', block: 'nearest' });
  };

  const station = STATIONS.findIndex((entry) => entry.status === status);

  return (
    <section ref={root} id="demo" className={styles.demo} aria-labelledby="demo-title">
      <StageMarker id="xerox-seam-desk" className={styles.seam} />
      <header className={styles.head}>
        <h2 id="demo-title">{demo.title}</h2>
        <div>
          <p>{demo.introduction}</p>
          <p className={styles.notice}>{demo.notice}</p>
        </div>
      </header>

      <div className={styles.desk}>
        <figure className={styles.glass}>
          <div className={styles.bed}>
            <StageMarker id="xerox-glass" className={styles.place} />
            <div className={styles.original}>
              <Page art={shown.before} alt="" />
              <div key={shown.now} className={styles.fresh}>
                <Page art={shown.now} alt={document.alt} />
              </div>
              <i key={`${shown.now}-light`} className={styles.light} aria-hidden="true" />
            </div>
          </div>
          <figcaption>
            {document.name}, page 1 of {document.pages}
          </figcaption>
        </figure>

        <div className={styles.console} data-busy={busy || undefined}>
          <p className={styles.sum} aria-live="polite">
            <span className={styles.factors}>
              <span>
                {price.pages} <small>{price.pages === 1 ? 'page' : 'pages'}</small>
              </span>
              <i aria-label="times">×</i>
              <span>
                {price.copies} <small>{price.copies === 1 ? 'copy' : 'copies'}</small>
              </span>
              <i aria-label="times">×</i>
              <span>
                ₹{order?.rate ?? price.rate} <small>per page</small>
              </span>
              <i aria-label="equals">=</i>
            </span>
            <strong>₹{order?.total ?? price.total}</strong>
          </p>
          <Choice
            legend="Document"
            name="xerox-document"
            value={document.id}
            disabled={busy}
            options={DOCUMENTS.map((entry) => ({
              value: entry.id,
              label: entry.name,
              detail: pages(entry.pages),
            }))}
            onChange={(id) => {
              setDocument(DOCUMENTS.find((entry) => entry.id === id)!);
              reprint(id, ink);
            }}
          />
          <Choice
            legend="Print"
            name="xerox-ink"
            value={ink}
            disabled={busy}
            options={[
              { value: 'mono', label: 'Black and white', detail: `₹${desk.rates.mono} per page` },
              { value: 'colour', label: 'Colour', detail: `₹${desk.rates.colour} per page` },
            ]}
            onChange={(tone) => {
              setInk(tone);
              reprint(document.id, tone);
            }}
          />
          <Choice
            legend="Desk"
            name="xerox-desk"
            value={deskId}
            disabled={busy}
            options={desks.map((entry) => ({
              value: entry.id,
              label: entry.name,
              detail: `₹${entry.rates.mono} or ₹${entry.rates.colour}`,
            }))}
            onChange={(id) => {
              setDesk(id);
              playCue('tick');
            }}
          />
          <fieldset className={styles.copies} disabled={busy}>
            <legend>Copies</legend>
            <button
              type="button"
              aria-label="One copy less"
              disabled={copies <= 1}
              onClick={() => setCopies(copiesFrom(copies - 1))}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M5 12h14" />
              </svg>
            </button>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_COPIES}
              aria-label="Number of copies"
              value={copies}
              onChange={(event) => setCopies(copiesFrom(event.target.valueAsNumber))}
            />
            <button
              type="button"
              aria-label="One copy more"
              disabled={copies >= MAX_COPIES}
              onClick={() => setCopies(copiesFrom(copies + 1))}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M5 12h14M12 5v14" />
              </svg>
            </button>
          </fieldset>
          <button type="button" className={styles.start} disabled={busy} onClick={place}>
            {busy ? 'Placed' : 'Place the order'}
          </button>
        </div>
      </div>

      <div ref={counter} className={styles.counter} data-status={status ?? 'none'}>
        <ol role="list" className={styles.line}>
          {STATIONS.map((entry, i) => (
            <li
              key={entry.status}
              data-reached={station >= i || undefined}
              aria-current={station === i ? 'step' : undefined}
            >
              {entry.name}
            </li>
          ))}
        </ol>
        <div ref={press} className={styles.press}>
          <StageMarker id="xerox-press" className={styles.machine} />
          <Press art={shown.now} status={status ?? null} />
        </div>
        <div className={styles.state}>
          {order ? (
            <div className={styles.stub} style={{ '--at': Math.max(station, 0) } as React.CSSProperties}>
              <small>Sample token</small>
              <code>{order.token}</code>
            </div>
          ) : null}
          <div className={styles.story}>
            <p>
              {order ? STORY[order.status] : 'The queue is empty. Place the order to tear off your token.'}
            </p>
            <div className={styles.actions}>
              {order && status !== 'collected' && status !== 'cancelled' ? (
                <button type="button" className={styles.next} onClick={step}>
                  {status === 'pending'
                    ? 'Start printing'
                    : status === 'printing'
                      ? 'Finish printing'
                      : 'Collect at the counter'}
                </button>
              ) : null}
              {order && canCancel(order) ? (
                <button
                  type="button"
                  onClick={() => {
                    setOrder(cancel(order));
                    playCue('undo');
                    say(STORY.cancelled);
                  }}
                >
                  Cancel the order
                </button>
              ) : null}
              {status === 'collected' || status === 'cancelled' ? (
                <button
                  type="button"
                  className={styles.next}
                  onClick={() => {
                    setOrder(null);
                    setRaise(0);
                    say('Ready for a new order.');
                  }}
                >
                  Start a new order
                </button>
              ) : null}
              {order && status !== 'cancelled' ? (
                <button type="button" disabled={raise > 0} onClick={() => setRaise(1)}>
                  {raise ? 'Rates went up by ₹1' : 'Let the desk raise its rates'}
                </button>
              ) : null}
            </div>
            {order && raise ? (
              <p>
                The desk now asks ₹{desk.rates[order.ink]} per page. Your order keeps ₹{order.rate}, the rate
                it was placed at.
              </p>
            ) : null}
          </div>
        </div>
      </div>
      <p className="visually-hidden" role="status">
        {said}
      </p>
    </section>
  );
}
