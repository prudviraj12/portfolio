import 'server-only';
import { randomUUID } from 'node:crypto';
import { readFileSync, rmSync } from 'node:fs';
import { mkdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { hostname } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { errorCode } from './errors';

/**
 * PGlite does not notice when two processes open the same folder, and that damages the database. This lock file
 * makes the second one stop. The holder touches the file every few seconds, so a file left behind by a crash or
 * a replaced container goes quiet and can be taken over, even when its process number has been reused.
 */

const BEAT_MS = 4_000;
const QUIET_AFTER_MS = 20_000;

interface Holder {
  id: string;
  pid: number;
  host: string;
}

export interface FolderLock {
  release(): Promise<void>;
}

export class FolderInUseError extends Error {
  override name = 'FolderInUseError';
  constructor(readonly pid: number | null) {
    super('Another process is using this folder.');
  }
}

/** Locks held by this process. Kept on globalThis so that a hot reload cannot forget one. */
const heldHere: Set<string> = ((globalThis as Record<symbol, unknown>)[
  Symbol.for('portfolio.folder-locks')
] ??= new Set<string>()) as Set<string>;

export const lockFileFor = (folder: string): string =>
  `${path.resolve(/* turbopackIgnore: true */ folder)}.lock`;

/** Null when the text is not a lock written by this module. Throws when it is not JSON at all. */
function parseHolder(text: string): Holder | null {
  const value: unknown = JSON.parse(text);
  if (typeof value !== 'object' || value === null) return null;
  const { id, pid, host } = value as Partial<Holder>;
  return typeof id === 'string' && typeof pid === 'number' && typeof host === 'string'
    ? { id, pid, host }
    : null;
}

async function readHolder(file: string): Promise<Holder | null> {
  try {
    return parseHolder(await readFile(file, 'utf8'));
  } catch {
    return null;
  }
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    /* EPERM means the process exists but belongs to somebody else. */
    return errorCode(error) === 'EPERM';
  }
}

async function lastBeat(file: string): Promise<number> {
  try {
    return (await stat(file)).mtimeMs;
  } catch {
    return 0;
  }
}

async function isAbandoned(file: string, holder: Holder): Promise<boolean> {
  if (holder.host === hostname()) {
    if (holder.pid === process.pid) return !heldHere.has(file);
    if (!isRunning(holder.pid)) return true;
  }
  const beat = await lastBeat(file);
  if (Date.now() - beat < QUIET_AFTER_MS) return false;
  /* The computer may have just woken up. Give a living holder time for one more beat. */
  await delay(BEAT_MS * 1.5);
  return (await lastBeat(file)) === beat;
}

async function create(file: string, holder: Holder): Promise<boolean> {
  try {
    await writeFile(file, JSON.stringify(holder), { flag: 'wx' });
    return true;
  } catch (error) {
    if (errorCode(error) === 'EEXIST') return false;
    throw error;
  }
}

function hold(file: string, id: string): FolderLock {
  heldHere.add(file);
  const beat = setInterval(() => {
    const now = new Date();
    utimes(file, now, now).catch(() => undefined);
  }, BEAT_MS);
  beat.unref();

  /* The process is ending, so this can neither wait nor fail. */
  const removeOnExit = () => {
    try {
      if (parseHolder(readFileSync(file, 'utf8'))?.id === id) rmSync(file, { force: true });
    } catch {
      /* The file is gone already, or the next process will recognise it as abandoned. */
    }
  };
  process.once('exit', removeOnExit);

  return {
    async release() {
      if (!heldHere.delete(file)) return;
      clearInterval(beat);
      process.off('exit', removeOnExit);
      if ((await readHolder(file))?.id === id) await rm(file, { force: true });
    },
  };
}

/** Reserves a database folder for this process, or throws `FolderInUseError`. */
export async function lockFolder(folder: string): Promise<FolderLock> {
  const file = lockFileFor(folder);
  await mkdir(path.dirname(file), { recursive: true });
  const self: Holder = { id: randomUUID(), pid: process.pid, host: hostname() };

  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (await create(file, self)) {
      if (attempt === 0) return hold(file, self.id);
      /* Two processes may have cleared the same leftover file. The one whose file survives has the lock. */
      await delay(100);
      if ((await readHolder(file))?.id === self.id) return hold(file, self.id);
      break;
    }
    const holder = await readHolder(file);
    if (holder && !(await isAbandoned(file, holder))) throw new FolderInUseError(holder.pid);
    if (!holder && Date.now() - (await lastBeat(file)) < QUIET_AFTER_MS) {
      /* Unreadable but fresh: another process is writing it at this moment. */
      await delay(250);
      if (await readHolder(file)) continue;
    }
    await rm(file, { force: true });
  }
  throw new FolderInUseError((await readHolder(file))?.pid ?? null);
}
