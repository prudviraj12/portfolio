'use client';
import { useEffect, useRef, useState } from 'react';
import type { Contact, SiteCopy } from '@/content/schema';
import type { Stats, Day } from '@/lib/stats';
import styles from '@/components/ui/prose.module.css';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageMarker } from '@/stage/StageMarker';
import { useScrollProgress, stageLoop } from '@/stage/hooks';
import { useStage } from '@/stage/store';
import { city, level } from './city';
import s from './coding.module.css';
function rotate(angle: number) {
  city.setState({ angle });
  stageLoop.poke();
}
function Calendar({ days, cityView = false }: { days: Day[]; cityView?: boolean }) {
  const [index, setIndex] = useState(days.length - 1);
  const [flat, setFlat] = useState(false);
  const webgl = useStage((s) => s.mode === 'webgl');
  const show = webgl && cityView && !flat;
  const start = useRef(0),
    region = useRef<HTMLDivElement>(null);
  useScrollProgress(cityView ? 'buildings' : 'practice', region, {
    start: 'top bottom',
    end: 'center center',
  });
  useEffect(() => {
    if (cityView && show) {
      city.setState({ days, selected: index });
      return () => {
        city.setState({ days: [] });
      };
    }
  }, [days, index, cityView, show]);
  const max = Math.max(...days.map((d) => d.count)),
    unit = cityView ? 'contributions' : 'submissions';
  const day = days[index] ?? days[0]!;
  return (
    <div data-keys ref={region} className={s.calendar}>
      {webgl && cityView && (
        <button aria-pressed={!flat} onClick={() => setFlat(!flat)}>
          {flat ? 'Show city' : 'Show flat heatmap'}
        </button>
      )}
      {show && (
        <div
          className={s.city}
          tabIndex={0}
          role="group"
          aria-label="Use left and right to rotate the city"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            start.current = e.clientX - city.getState().angle * 180;
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) rotate((e.clientX - start.current) / 180);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault();
              rotate(city.getState().angle + (e.key === 'ArrowLeft' ? -0.1 : 0.1));
            }
          }}
        >
          <StageMarker id="city" className={s.marker} />
        </div>
      )}
      <div className={s.controls}>
        {show && (
          <>
            <button onClick={() => rotate(city.getState().angle - 0.16)}>↶ Left</button>
            <button onClick={() => rotate(0.25)}>Reset</button>
            <button onClick={() => rotate(city.getState().angle + 0.16)}>Right ↷</button>
          </>
        )}
        <output>
          {day.date} · {day.count} {unit}
        </output>
      </div>
      <div className={s.scroll}>
        <div
          className={s.map}
          style={{ gridTemplateColumns: 'repeat(' + Math.ceil(days.length / 7) + ', minmax(14px,1fr))' }}
        >
          {days.map((d, i) => (
            <button
              key={d.date}
              aria-label={d.date + ' · ' + d.count + ' ' + unit}
              title={d.date + ' · ' + d.count}
              aria-pressed={i === index}
              tabIndex={i === index ? 0 : -1}
              onClick={() => setIndex(i)}
              onFocus={() => setIndex(i)}
              style={{
                backgroundColor: 'hsl(187 69% ' + (d.count ? 25 + level(d.count, max) * 50 : 12) + '%)',
              }}
              onKeyDown={(e) => {
                const offset = (
                  {
                    ArrowLeft: -7,
                    ArrowRight: 7,
                    ArrowDown: 1,
                    ArrowUp: -1,
                    Home: -i,
                    End: days.length - i - 1,
                  } as Record<string, number>
                )[e.key];
                if (typeof offset === 'number') {
                  e.preventDefault();
                  (e.currentTarget.parentElement?.children[i + offset] as HTMLElement | undefined)?.focus();
                }
              }}
            />
          ))}
        </div>
      </div>
      <p>
        Dark to bright · 0 to {max} {unit} per day.{' '}
        {show ? 'Taller buildings mean more activity. Gold marks your selection. ' : ''}Use the arrow keys or
        slide through dates.
      </p>
      <input
        type="range"
        aria-label={'Explore ' + unit}
        aria-valuetext={day.date + ' · ' + day.count}
        min="0"
        max={days.length - 1}
        value={index}
        onChange={(e) => setIndex(+e.target.value)}
      />
    </div>
  );
}
function Terminal({ commands }: { commands: Record<string, string> }) {
  const [log, setLog] = useState<string[]>([]);
  const [text, setText] = useState('');
  const names = ['help', 'whoami', 'github', 'leetcode', 'projects', 'skills', 'contact', 'clear'];
  function run(raw: string) {
    const name = raw.trim().toLowerCase();
    const responses: Record<string, string> = {
      ...commands,
      help: names.join(' · '),
      'sudo hire prudvi': 'Permission granted. Send the details to ' + commands.contact,
      sudo: 'Try sudo hire prudvi',
      ping: 'pong · Hyderabad',
      '42': 'As long as I live, there is a possibility.',
    };
    setText('');
    setLog((lines) =>
      name === 'clear'
        ? []
        : [
            ...lines.slice(-4),
            '$ ' +
              raw +
              '\n' +
              (Object.hasOwn(responses, name) ? responses[name] : 'Unknown command. Try help.'),
          ],
    );
  }
  return (
    <section className={s.terminal} data-keys>
      <h2>
        Terminal <small>/ simulation</small>
      </h2>
      <div className={s.controls}>
        {names.map((n) => (
          <button key={n} onClick={() => run(n)}>
            {n}
          </button>
        ))}
      </div>
      <div role="log">
        {log.map((line, i) => (
          <pre key={i}>{line}</pre>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(text);
        }}
      >
        ${' '}
        <input
          aria-label="Terminal command"
          placeholder="Type help"
          autoCapitalize="off"
          value={text}
          maxLength={90}
          onChange={(e) => setText(e.target.value)}
        />
        <button>Run ↵</button>
      </form>
    </section>
  );
}
function source(info: NonNullable<Stats['github'] | Stats['leetcode']>) {
  return (
    <p>
      {info.origin === 'api' ? 'Public GitHub data' : 'Owner export'} ·{' '}
      {info.updated.slice(0, 16).replace('T', ' ')} UTC{' '}
      {info.stale ? '· Saved copy, refresh unavailable' : ''}
    </p>
  );
}
export function CodingPage({
  copy,
  contact,
  stats,
  commands,
}: {
  copy: SiteCopy['coding'];
  contact: Contact;
  stats: Stats;
  commands: Record<string, string>;
}) {
  const [data, setData] = useState(stats);
  const [state, setState] = useState('Checking public activity…');
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/stats', { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        setData(await r.json());
        setState('GitHub statistics unavailable.');
      })
      .catch(() => setState('Refresh unavailable.'));
    return () => controller.abort();
  }, []);
  const git = data.github?.data,
    leet = data.leetcode?.data;
  const link = (id: string) => contact.links.find((l) => l.id === id)?.url;
  return (
    <div className={s.page}>
      <header className={styles.hero}>
        <div>
          <span className="label">Public activity</span>
          <h1>{copy.title}</h1>
          <p>{copy.introduction}</p>
          <div className={s.controls}>
            <a href="#github">GitHub ↓</a>
            <a href="#leetcode">LeetCode ↓</a>
            <a href="#terminal">Terminal ↓</a>
          </div>
        </div>
        <StageAnchor id="coding" theme="coding" className={styles.form} />
      </header>
      <div className={styles.body}>
        <section id="github">
          <h2>GitHub</h2>
          {git && data.github ? (
            <>
              {source(data.github)}
              <p className={s.numbers}>
                {git.repositories} public repositories · {git.stars} stars · {git.followers} followers{' '}
                {git.commits != null && ' · ' + git.commits + ' commits in the calendar period'}
              </p>
              {git.calendar.length ? (
                <Calendar key={git.calendar.length} cityView days={git.calendar} />
              ) : (
                <p>Contribution calendar unavailable. Open the GitHub profile to see activity.</p>
              )}
              <p>Repositories by primary language, excluding unclassified repositories</p>
              <div className={s.languages}>
                {Object.entries(git.languages)
                  .sort((a, b) => b[1] - a[1])
                  .map(([l, n]) => (
                    <span key={l}>
                      {l} <b>{n}</b>
                    </span>
                  ))}
              </div>
            </>
          ) : (
            <p role="status">{state}</p>
          )}
          {link('github') && <a href={link('github')}>GitHub profile ↗</a>}
        </section>
        <section id="leetcode">
          <h2>LeetCode</h2>
          {leet && data.leetcode ? (
            <>
              {source(data.leetcode)}
              <p className={s.numbers}>{leet.total} solved</p>
              <p>
                Easy {leet.easy} · Medium {leet.medium} · Hard {leet.hard}
              </p>
              {leet.streak != null && <p>Streak · {leet.streak} days</p>}
              {leet.rating != null && <p>Contest rating · {leet.rating}</p>}
              {!!leet.badges?.length && <p>Badges · {leet.badges.join(' · ')}</p>}
              {!!leet.calendar?.length && <Calendar days={leet.calendar} />}
            </>
          ) : (
            <p>No saved LeetCode statistics available.</p>
          )}
          {link('leetcode') && <a href={link('leetcode')}>LeetCode profile ↗</a>}
        </section>
        <div id="terminal">
          <Terminal
            commands={{
              ...commands,
              contact: contact.email,
              github: link('github') ?? 'Unavailable',
              leetcode: link('leetcode') ?? 'Unavailable',
            }}
          />
        </div>
      </div>
    </div>
  );
}
