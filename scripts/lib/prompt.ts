import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { ScriptError } from './run';

export interface Terminal {
  input: NodeJS.ReadableStream & { isTTY?: boolean };
  output: NodeJS.WritableStream;
}

const standard: Terminal = { input: process.stdin, output: process.stdout };

const cancelled = () => new ScriptError('Cancelled. Nothing was changed.');
const cannotHide = () =>
  new ScriptError(
    'This window cannot hide what you type, so nothing was read. Use PowerShell or the Command Prompt, or pipe the password in and add --stdin.',
  );

async function ask(
  question: string,
  input: Terminal['input'],
  output: NodeJS.WritableStream,
): Promise<string> {
  /* In terminal mode readline turns the echo of the terminal off and draws every key on `output` itself. */
  const reader = createInterface({ input, output, terminal: input.isTTY === true, historySize: 0 });
  try {
    return await new Promise<string>((resolve, reject) => {
      const cancel = () => reject(cancelled());
      reader.once('SIGINT', cancel);
      reader.once('close', cancel);
      reader.question(question).then(resolve, cancel);
    });
  } finally {
    reader.close();
  }
}

/** Asks for one line. It may also be piped in. */
export const askLine = (question: string, { input, output }: Terminal = standard): Promise<string> =>
  ask(question, input, output);

/** Asks for one line without showing anything that is typed, not even its length. */
export async function askHidden(question: string, { input, output }: Terminal = standard): Promise<string> {
  if (input.isTTY !== true) throw cannotHide();
  const nowhere = new Writable({ write: (_chunk, _encoding, done) => done() });
  output.write(question);
  try {
    return await ask('', input, nowhere);
  } finally {
    output.write('\n');
  }
}

/** How long a pipe may stay silent before it looks like a person waiting for a question. */
const SILENCE_MS = 2_000;

/**
 * Reads what another program pipes in, without the line break at the end. Some terminals, such as older versions
 * of Git Bash, look like a pipe although a person is typing. Nothing arrives there by itself, so unless the
 * caller is sure about the pipe, it stops before anybody types a password in plain sight.
 */
export async function readPiped(
  { isCertain }: { isCertain: boolean },
  input: NodeJS.ReadableStream = process.stdin,
): Promise<string> {
  const chunks: Buffer[] = [];
  await new Promise<void>((resolve, reject) => {
    const giveUp = () => {
      input.pause();
      reject(cannotHide());
    };
    const timer = isCertain ? undefined : setTimeout(giveUp, SILENCE_MS);
    input.on('data', (chunk: Buffer | string) => {
      clearTimeout(timer);
      chunks.push(Buffer.from(chunk));
    });
    input.once('end', () => {
      clearTimeout(timer);
      resolve();
    });
    input.once('error', reject);
  });
  return Buffer.concat(chunks)
    .toString('utf8')
    .replace(/\r?\n$/, '');
}
