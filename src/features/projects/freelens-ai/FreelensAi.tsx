'use client';
import { useState } from 'react';
import type { ProjectViewProps } from '../registry';
import { Opening, Story } from '../shared/Story';
import ui from '../shared/Story.module.css';
import { briefs, recall } from './memory';
import s from './Memory.module.css';
const sources = ['Project brief', 'Handoff', 'Approval'];
function Workspace() {
  const [agency, switchAgency] = useState(0);
  const [question, ask] = useState(0);
  const [saved, save] = useState([false, false]);
  const [pending, wait] = useState(false);
  const { docs, ids, answer, missing } = recall(agency, question, saved[agency]!);
  return (
    <div className={s.space}>
      <div className={ui.row}>
        {['Atlas', 'Ink'].map((name, i) => (
          <button
            key={name}
            aria-pressed={agency === i}
            onClick={() => {
              switchAgency(i);
              wait(false);
            }}
          >
            {name} agency
          </button>
        ))}
        <button
          onClick={() => {
            switchAgency(0);
            ask(0);
            save([false, false]);
            wait(false);
          }}
        >
          Reset memory
        </button>
      </div>
      <div className={s.network}>
        <div className={s.briefs}>
          {briefs.map((brief, i) => (
            <button
              key={brief}
              aria-pressed={question === i}
              onClick={() => {
                ask(i);
                wait(false);
              }}
            >
              {brief}
            </button>
          ))}
        </div>
        <svg viewBox="0 0 300 300" preserveAspectRatio="none" aria-hidden="true">
          {briefs.map((brief, i) => (
            <g key={brief}>
              <path
                data-lit={question === i}
                d={'M0 ' + (50 + i * 100) + ' C85 ' + (50 + i * 100) + ' 70 150 150 150'}
              />
              <path
                data-lit={ids.includes(i) && !pending}
                d={'M150 150 C230 150 215 ' + (50 + i * 100) + ' 300 ' + (50 + i * 100)}
              />
            </g>
          ))}
          <circle cx="150" cy="150" r="35" />
          <circle cx="150" cy="150" r="22" />
          <circle cx="150" cy="150" r="10" />
        </svg>
        <div className={s.docs}>
          {sources.map((name, i) => (
            <div key={name} tabIndex={-1} id={'source-' + i} data-lit={ids.includes(i) && !pending}>
              <small>
                0{i + 1} / {name}
              </small>
              <p>{docs[i] ?? 'No entry yet'}</p>
            </div>
          ))}
        </div>
      </div>
      <div className={s.answer} aria-live="polite">
        <small>Example answer · {agency === 0 ? 'Atlas' : 'Ink'}</small>
        <p key={agency + '-' + question + '-' + pending}>
          {pending ? 'New fact saved. Ask the brief again to recall it.' : answer}
        </p>
        {!pending &&
          ids.map((i) => (
            <a key={i} href={'#source-' + i}>
              [0{i + 1}] {sources[i]}
            </a>
          ))}
        {pending ? (
          <button onClick={() => wait(false)}>Ask again</button>
        ) : (
          !ids.length && (
            <button
              onClick={() => {
                save(saved.map((v, i) => agency === i || v));
                wait(true);
              }}
            >
              Retain fact · {missing}
            </button>
          )
        )}
      </div>
    </div>
  );
}
export default function FreelensAi({ project }: ProjectViewProps) {
  return (
    <>
      <Opening
        project={project}
        exit={
          <div className={s.strands} aria-hidden>
            {sources.map((name, i) => (
              <div key={name}>
                <i />0{i + 1} / {name}
              </div>
            ))}
          </div>
        }
      />
      <Story
        project={project}
        diagram={
          <div className={s.banks}>
            <div>
              PostgreSQL · Membership<div>Hindsight · Agency memory</div>
            </div>
            <span>Object storage · Planned uploads</span>
          </div>
        }
      >
        <Workspace />
      </Story>
    </>
  );
}
