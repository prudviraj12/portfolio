'use client';
import Link from 'next/link';
import { useEffect, useState, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { stageLoop } from '@/stage/runtime/loop';
import { stageState } from '@/stage/store';
import { StageLink } from '@/stage/navigation';
import dynamic from 'next/dynamic';
import s from './Extras.module.css';
const Playground = dynamic(() => import('./Play').then((m) => m.Playground));
const Football = dynamic(() => import('./Play').then((m) => m.Football));
type Panel = 'ask' | 'football' | 'metal';
function Ask({ hosted }: { hosted: boolean }) {
  const [question, setQuestion] = useState('');
  const [mode, setMode] = useState(false);
  const [status, setStatus] = useState('');
  const [docs, setDocs] = useState<{ title: string; text: string; href: string }[]>([]);
  const [busy, setBusy] = useState(false);
  async function search(question: string) {
    setQuestion(question);
    setStatus('Searching…');
    setDocs([]);
    setBusy(true);
    try {
      const result = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, hosted: mode }),
      });
      const data = await result.json();
      if (!result.ok) {
        setStatus(data.error.message);
        return;
      }
      setDocs(data.docs);
      setStatus(data.docs.length ? data.mode : 'No answer found in published content.');
    } catch {
      setStatus('Search unavailable. Try again when connected.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h2>Ask about Prudvi</h2>
      <p>This finder searches the published text of this site.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void search(question);
        }}
      >
        <input
          type="search"
          aria-label="Question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          required
          maxLength={250}
          placeholder="What does Prudvi build?"
        />
        <button disabled={busy}>Ask</button>
      </form>
      {hosted && (
        <label>
          <input type="checkbox" checked={mode} onChange={(e) => setMode(e.target.checked)} /> Send my
          question and matching public text to Anthropic to select excerpts. Leave out personal details.
        </label>
      )}
      {['Python', 'Projects', 'Contact'].map((q) => (
        <button key={q} disabled={busy} onClick={() => search(q)}>
          {q}
        </button>
      ))}
      <p role="status">{status}</p>
      {docs.map((d) => (
        <article key={d.href + d.title}>
          <StageLink href={d.href}>{d.title}</StageLink>
          <p>{d.text}</p>
        </article>
      ))}
    </>
  );
}
function Stats() {
  const [info, set] = useState('');
  useEffect(() => {
    let n = stageLoop.rendered,
      start = performance.now();
    const id = setInterval(() => {
      const { mode, tier } = stageState();
      set(
        mode +
          ' / ' +
          tier +
          ' / ' +
          Math.round(((stageLoop.rendered - n) * 1000) / (performance.now() - start)) +
          ' frames/s',
      );
      start = performance.now();
      n = stageLoop.rendered;
    }, 1000);
    return () => clearInterval(id);
  }, []);
  return <output className={s.stats}>{info}</output>;
}
export function Extras({
  analytics,
  hosted,
  preview,
}: {
  analytics: boolean;
  hosted: boolean;
  preview: boolean;
}) {
  const path = usePathname();
  const counted = useRef('');
  const [debug, setDebug] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [offline, setOffline] = useState(false);
  const [update, setUpdate] = useState<ServiceWorker | null>(null);
  useEffect(() => {
    dialog.current?.close();
    if (counted.current === path) return;
    counted.current = path;
    if (analytics && !preview && navigator.doNotTrack !== '1')
      void fetch('/api/views', {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(path),
      }).catch(() => {});
  }, [path, analytics, preview]);
  useEffect(() => {
    let sequence = '';
    const ask = () => setPanel('ask'),
      game = () => setPanel('football');
    function key(e: KeyboardEvent) {
      if (
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.repeat ||
        !(e.target instanceof Element) ||
        e.target.closest('input,textarea,select,[contenteditable],dialog,[data-keys]')
      )
        return;
      sequence = (sequence + e.key.toLowerCase()).slice(-100);
      if (sequence.endsWith('arrowuparrowuparrowdownarrowdownarrowleftarrowrightarrowleftarrowrightba'))
        game();
      if (sequence.endsWith('render')) setDebug((d) => !d);
      if (sequence.endsWith('metal')) setPanel('metal');
    }
    const sync = () => setOffline(!navigator.onLine);
    queueMicrotask(sync);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    window.addEventListener('pr:ask', ask);
    window.addEventListener('pr:football', game);
    window.addEventListener('keydown', key);
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      void navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          if (reg.waiting) setUpdate(reg.waiting);
          reg.onupdatefound = () => {
            const worker = reg.installing;
            if (worker)
              worker.onstatechange = () => {
                if (worker.state === 'installed' && navigator.serviceWorker.controller) setUpdate(worker);
              };
          };
        })
        .catch(() => {});
    }
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
      window.removeEventListener('pr:ask', ask);
      window.removeEventListener('pr:football', game);
      window.removeEventListener('keydown', key);
    };
  }, []);
  useEffect(() => {
    if (panel) dialog.current?.showModal();
  }, [panel]);
  return (
    <>
      {debug && <Stats />}
      {(preview || offline || update) && (
        <aside className={s.notice}>
          {offline ? (
            'You are offline. Saved pages still work.'
          ) : preview ? (
            <Link href="/admin">Draft preview. Back to the dashboard</Link>
          ) : (
            <button
              onClick={() => {
                navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
                  once: true,
                });
                update?.postMessage('activate');
              }}
            >
              A new version is ready. Reload
            </button>
          )}
        </aside>
      )}
      <dialog
        ref={dialog}
        data-keys
        className={s.sheet}
        aria-label={panel ?? 'Tools'}
        onClose={() => setPanel(null)}
      >
        <button className={s.close} onClick={() => dialog.current?.close()}>
          Close ×
        </button>
        {panel === 'metal' && <Playground />}
        {panel === 'football' && <Football />}
        {panel === 'ask' && <Ask hosted={hosted} />}
      </dialog>
    </>
  );
}
