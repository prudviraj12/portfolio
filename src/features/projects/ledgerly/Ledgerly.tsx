'use client';
import { useState, useRef } from 'react';
import { useScrollProgress } from '@/stage/hooks';
import type { ProjectViewProps } from '../registry';
import { Opening, Story } from '../shared/Story';
import ui from '../shared/Story.module.css';
import s from './Ledger.module.css';
import { actions, advance, check, samples, type Status } from './claims';

function Scan() {
  const [choice, select] = useState(0);
  const [status, change] = useState<Status>('new');
  const [log, write] = useState<string[]>([]);
  const [reason, note] = useState('');
  const root = useRef<HTMLDivElement>(null);
  useScrollProgress('receipt', root, {
    start: 'top 82%',
    end: 'top 5%',
    onChange(progress) {
      root.current?.style.setProperty('--scan', String(progress));
    },
  });
  const sample = samples[choice]!;
  const reset = (i: number) => {
    select(i);
    change('new');
    write([]);
    note('');
  };
  const fields = [sample.ref, sample.vendor, sample.expense, '₹' + sample.total];
  return (
    <div>
      <div className={ui.row}>
        {['Clean', 'Over limit', 'Duplicate'].map((label, i) => (
          <button key={label} aria-pressed={choice === i} onClick={() => reset(i)}>
            {label}
          </button>
        ))}
        <button onClick={() => reset(choice)}>Reset</button>
      </div>
      <div className={s.desk} ref={root} data-scanned={status !== 'new'}>
        <div className={s.receipt} key={choice}>
          <small>Sample receipt</small>
          <strong>{sample.vendor}</strong>
          {fields.map((field) => (
            <p key={field}>{field}</p>
          ))}
          <i />
        </div>
        <div className={s.book}>
          <h3>Claim register</h3>
          {['Receipt', 'Merchant', 'Category', 'Amount'].map((label, i) => (
            <p key={label}>
              {label}
              <span style={{ opacity: 'clamp(0,(var(--progress) - ' + (0.32 + i * 0.14) + ') * 15, 1)' }}>
                {fields[i]}
              </span>
            </p>
          ))}
          <div role="status">
            {log.map((entry, i) => (
              <div key={entry}>
                <small>0{i + 1} / </small>
                {entry}
              </div>
            ))}
            {status === 'paid' && <strong className={s.paid}>₹{sample.total} · Payment recorded</strong>}
            {status === 'denied' && <strong>Claim closed without payment</strong>}
          </div>
          {status === 'rejected' && (
            <label>
              Finance override reason
              <input value={reason} onChange={(e) => note(e.target.value)} maxLength={140} />
            </label>
          )}
          <div className={ui.row}>
            {actions[status].map((action) => (
              <button
                key={action}
                disabled={action === 'Override rejection' && !reason.trim()}
                onClick={() => {
                  const next = advance(status, action, reason);
                  if (next === status) return;
                  change(next);
                  write([
                    ...log,
                    action === 'Scan receipt'
                      ? check(choice)
                      : action === 'Override rejection'
                        ? 'Finance override · ' + reason
                        : action,
                  ]);
                }}
              >
                {action}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
export default function Ledgerly({ project }: ProjectViewProps) {
  return (
    <>
      <Opening project={project}>
        <div className={s.slip} aria-hidden>
          <small>Claim register</small>
          <div>Sample receipt</div>
          <p>South Line</p>
          <p>Rail</p>
          <strong>₹460</strong>
        </div>
      </Opening>
      <Story project={project}>
        <Scan />
      </Story>
    </>
  );
}
