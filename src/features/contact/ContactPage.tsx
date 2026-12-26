'use client';
import { useEffect, useRef, useState } from 'react';
import type { Availability, Contact } from '@/content/schema';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageLink } from '@/stage/navigation';
import { stageLoop, useScrollProgress } from '@/stage/hooks';
import { useEarth } from './earth';
import s from './contact.module.css';
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', timeStyle: 'medium' });
function Clock() {
  const [time, set] = useState('––:––:––');
  useEffect(() => {
    const tick = () => set(clock.format(new Date()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return <time>{time}</time>;
}
function turn(angle: number) {
  useEarth.setState({ angle });
  stageLoop.poke();
}
export function ContactPage({
  contact,
  availability,
  motto,
  enabled,
}: {
  contact: Contact;
  availability: Availability;
  motto: string;
  enabled: boolean;
}) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [copy, setCopy] = useState('Copy email');
  const key = useRef('');
  const start = useRef(0);
  const letter = useRef<HTMLDivElement>(null);
  const open = useEarth((state) => state.open);
  useEffect(() => () => useEarth.setState({ open: false, angle: 0 }), []);
  useScrollProgress('letter', letter, {
    start: 'top bottom',
    end: 'top 20%',
    onChange: (p) => {
      useEarth.setState({ open: p > 0.19 });
      letter.current?.style.setProperty('--fold', String(1 - p));
    },
  });
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || sent) return;
    setBusy(true);
    setStatus('Saving your letter.');
    try {
      key.current ||= crypto.randomUUID();
      const r = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...Object.fromEntries(new FormData(event.currentTarget)), key: key.current }),
      });
      const data = await r.json();
      if (!r.ok || !data.saved) {
        /* An earlier version of this letter did arrive. What is written now is a new letter. */
        if (data.error?.code === 'changed') key.current = '';
        setStatus(
          data.error?.fields
            ? Object.values(data.error.fields).join(' ')
            : (data.error?.message ?? 'Please retry.'),
        );
        return;
      }
      setStatus(
        (data.duplicate ? 'Already saved. ' : 'Saved in my inbox. ') +
          (data.delivery === 'delivered'
            ? 'Mail server accepted the notification.'
            : 'No email delivery confirmed.'),
      );
      turn(0);
      setSent(true);
      if (window.innerWidth <= 768)
        document.querySelector('[data-stage-anchor=contact]')?.scrollIntoView({ block: 'center' });
    } catch {
      setStatus('Could not confirm receipt. Retry or use email.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={s.page}>
      <div className={s.spread}>
        <div className={s.intro}>
          <h1>{contact.heading}</h1>
          <p>{contact.introduction}</p>
          <div className={s.actions}>
            <a className={s.primary} href="#write">
              Write a letter
            </a>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(contact.email);
                  setCopy('Copied');
                } catch {
                  setCopy('Select the address below');
                }
              }}
            >
              {copy}
            </button>
          </div>
          <a href={'mailto:' + contact.email}>{contact.email}</a>
        </div>
        <div className={s.orbit}>
          <div
            className={s.world}
            onPointerDown={(e) => {
              start.current = e.clientX - useEarth.getState().angle * 100;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (open && e.currentTarget.hasPointerCapture(e.pointerId))
                turn((e.clientX - start.current) / 100);
            }}
          >
            <StageAnchor
              className={s.shape}
              id="contact"
              theme="contact"
              shape={open ? 'globe' : 'envelope'}
              ground={open ? 0 : 1}
            >
              {open && <span className={s.pin}>Hyderabad</span>}
            </StageAnchor>
            {sent && (
              <svg className={s.plane} viewBox="0 0 80 60" aria-hidden>
                <path fill="#ffe7ba" d="M0 5L80 0 22 60 19 28Z" />
                <path fill="#c6904c" d="M19 28L80 0 24 38 22 60Z" />
              </svg>
            )}
          </div>
          <div className={s.location}>
            <span>
              It is <Clock /> in Hyderabad
            </span>
            {open && (
              <div className={s.turn}>
                <button aria-label="Rotate west" onClick={() => turn(useEarth.getState().angle - 0.45)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path d="m14.5 5.5-6.500 6.500 6.500 6.500" />
                  </svg>
                </button>
                <button onClick={() => turn(0)}>Back to Hyderabad</button>
                <button aria-label="Rotate east" onClick={() => turn(useEarth.getState().angle + 0.45)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path d="m9.500 5.500 6.500 6.500-6.500 6.500" />
                  </svg>
                </button>
              </div>
            )}
          </div>
        </div>
        <div id="write" className={s.letter} ref={letter}>
          <h2>{availability.label}</h2>
          <p>{availability.openTo.map((entry, i) => (i ? entry.toLowerCase() : entry)).join(', ')}.</p>
          {enabled ? (
            <form
              className={sent ? s.sent : ''}
              onSubmit={submit}
              onChange={() => {
                key.current = '';
              }}
            >
              <fieldset disabled={sent || busy}>
                <label>
                  Name
                  <input name="name" autoComplete="name" required maxLength={100} />
                </label>
                <label>
                  Email
                  <input name="email" type="email" autoComplete="email" required maxLength={254} />
                </label>
                <label>
                  Purpose
                  <input name="purpose" required maxLength={100} />
                </label>
                <label>
                  Message
                  <textarea name="body" required minLength={5} maxLength={4000} rows={4} />
                </label>
                <input
                  name="website"
                  tabIndex={-1}
                  className="visually-hidden"
                  aria-hidden
                  autoComplete="off"
                />
                <button>{busy ? 'Sending' : status ? 'Try again' : 'Send the letter'}</button>
              </fieldset>
            </form>
          ) : (
            <p>Inbox unavailable. Please use email.</p>
          )}
          <p role="status">{status}</p>
          <div className={s.actions}>
            {contact.links.map((l) => (
              <a href={l.url} key={l.id}>
                {l.label}
              </a>
            ))}
          </div>
        </div>
      </div>
      <footer data-part="morning">
        <h2>“{motto}”</h2>
        <StageLink preview href="/">
          Back home
        </StageLink>
      </footer>
    </div>
  );
}
