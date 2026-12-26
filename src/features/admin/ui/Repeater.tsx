'use client';

import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button, IconButton } from './Button';
import { cx } from './cx';
import { DownIcon, ErrorIcon, PlusIcon, UpIcon } from './icons';
import styles from './Repeater.module.css';

export interface RepeaterProps<Item> {
  /** Plural, the heading of the list, for example "Languages". */
  label: string;
  /** Singular and lower case, for buttons and announcements, for example "language". */
  noun: string;
  hint?: ReactNode;
  /** A problem with the list itself. Problems of one entry belong to the field inside it. */
  error?: string | null | undefined;
  items: readonly Item[];
  onChange: (items: Item[]) => void;
  /** Makes a new, empty entry. */
  create: () => Item;
  /** Short name of an entry, for example its title. An empty one falls back to its position. */
  nameOf?: (item: Item) => string;
  /** `line` for one control per entry, `block` for several fields under a heading row. */
  layout?: 'line' | 'block';
  min?: number;
  max?: number;
  /** The control or fields of one entry. Call `update` with the changed entry. */
  renderItem: (item: Item, update: (next: Item) => void, index: number) => ReactNode;
}

interface Keys {
  list: readonly number[];
  next: number;
}

interface Removed<Item> {
  item: Item;
  key: number;
  index: number;
  name: string;
}

/** Entries have no identity of their own, so the list hands out keys that travel with them. */
function fitKeys({ list, next }: Keys, length: number): Keys {
  if (list.length >= length) return { list: list.slice(0, length), next };
  const added = Array.from({ length: length - list.length }, (_, index) => next + index);
  return { list: [...list, ...added], next: next + added.length };
}

function moveWithin<Value>(list: readonly Value[], from: number, to: number): Value[] {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * An ordered list of entries that can be added, removed and moved with ordinary buttons. The focus stays
 * with the entry that moved, and a removed entry can be brought back until the next change of the list.
 */
export function Repeater<Item>({
  label,
  noun,
  hint,
  error,
  items,
  onChange,
  create,
  nameOf,
  layout = 'line',
  min = 0,
  max = Number.POSITIVE_INFINITY,
  renderItem,
}: RepeaterProps<Item>) {
  const id = useId();
  const [keys, setKeys] = useState<Keys>(() => fitKeys({ list: [], next: 0 }, items.length));
  const [removed, setRemoved] = useState<Removed<Item> | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const focusNext = useRef<string | null>(null);

  /* The list was replaced from outside, for example by discarding the draft. */
  if (keys.list.length !== items.length) {
    setKeys(fitKeys(keys, items.length));
    setRemoved(null);
  }

  /* After the change is on the page, the keyboard continues where the owner was. */
  useEffect(() => {
    if (focusNext.current === null) return;
    const target = document.getElementById(focusNext.current);
    focusNext.current = null;
    if (target?.matches('button')) target.focus();
    else target?.querySelector<HTMLElement>('input, textarea, select')?.focus();
  });

  const nameAt = (item: Item, index: number): string => nameOf?.(item).trim() || `${noun} ${index + 1}`;
  const partId = (part: 'entry' | 'up' | 'down' | 'remove', key: number): string => `${id}-${part}-${key}`;
  const undoId = `${id}-undo`;

  const apply = (next: Item[], list: readonly number[], said: string, focus: string): void => {
    setKeys({ list, next: Math.max(keys.next, ...list.map((key) => key + 1)) });
    setRemoved(null);
    setAnnouncement(said);
    focusNext.current = focus;
    onChange(next);
  };

  const add = (): void =>
    apply(
      [...items, create()],
      [...keys.list, keys.next],
      `Added ${noun} ${items.length + 1}`,
      partId('entry', keys.next),
    );

  const move = (index: number, key: number, name: string, step: -1 | 1): void =>
    apply(
      moveWithin(items, index, index + step),
      moveWithin(keys.list, index, index + step),
      `${capital(name)} moved to position ${index + step + 1} of ${items.length}`,
      partId(step < 0 ? 'up' : 'down', key),
    );

  const remove = (item: Item, index: number, key: number, name: string): void => {
    apply(items.toSpliced(index, 1), keys.list.toSpliced(index, 1), `${capital(name)} removed`, undoId);
    setRemoved({ item, key, index, name });
  };

  const undo = ({ item, key, index, name }: Removed<Item>): void =>
    apply(
      items.toSpliced(index, 0, item),
      keys.list.toSpliced(index, 0, key),
      `${capital(name)} is back`,
      partId('remove', key),
    );

  const undoRow = removed && (
    <li className={styles.removed}>
      <span>{capital(removed.name)} removed.</span>
      <Button id={undoId} onClick={() => undo(removed)}>
        Undo
      </Button>
    </li>
  );

  return (
    <fieldset
      className={styles.repeater}
      aria-describedby={cx(hint && `${id}-hint`, error && `${id}-error`) || undefined}
    >
      <legend className={styles.legend}>{label}</legend>
      {hint && (
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      )}
      {(items.length > 0 || removed) && (
        <ol role="list" className={cx(styles.list, styles[layout])}>
          {items.map((item, index) => {
            const key = keys.list[index] ?? -1 - index;
            const name = nameAt(item, index);
            const title = nameOf?.(item).trim();
            const buttons = (
              <div className={styles.buttons}>
                {layout === 'block' && (
                  <span className={styles.name} data-empty={!title || undefined}>
                    {title || `New ${noun}`}
                  </span>
                )}
                <IconButton
                  id={partId('up', key)}
                  label={`Move ${name} up`}
                  icon={<UpIcon />}
                  aria-disabled={index === 0}
                  onClick={() => move(index, key, name, -1)}
                />
                <IconButton
                  id={partId('down', key)}
                  label={`Move ${name} down`}
                  icon={<DownIcon />}
                  aria-disabled={index === items.length - 1}
                  onClick={() => move(index, key, name, 1)}
                />
                {items.length > min && (
                  <Button
                    id={partId('remove', key)}
                    variant="danger"
                    onClick={() => remove(item, index, key, name)}
                  >
                    Remove
                    <span className="visually-hidden"> {name}</span>
                  </Button>
                )}
              </div>
            );
            return (
              <Fragment key={key}>
                {removed?.index === index && undoRow}
                <li>
                  <div
                    id={partId('entry', key)}
                    role="group"
                    aria-label={`${capital(noun)} ${index + 1} of ${items.length}`}
                    className={styles.entry}
                  >
                    {layout === 'block' && buttons}
                    {renderItem(
                      item,
                      (next) => onChange(items.map((current, at) => (at === index ? next : current))),
                      index,
                    )}
                    {layout === 'line' && buttons}
                  </div>
                </li>
              </Fragment>
            );
          })}
          {removed && removed.index >= items.length && undoRow}
        </ol>
      )}
      {error && (
        <p id={`${id}-error`} className={styles.error}>
          <ErrorIcon />
          <span>{error}</span>
        </p>
      )}
      <div className={styles.foot}>
        {items.length < max ? (
          <Button onClick={add}>
            <PlusIcon />
            Add {noun}
          </Button>
        ) : (
          <p>All {max} places are used. Remove one to add another.</p>
        )}
        {Number.isFinite(max) && items.length < max && (
          <p>
            {items.length} of {max}
          </p>
        )}
      </div>
      <p role="status" className="visually-hidden">
        {announcement}
      </p>
    </fieldset>
  );
}
