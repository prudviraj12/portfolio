import { PassThrough } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { askHidden, askLine, readPiped } from '../../../scripts/lib/prompt';

/** A terminal somebody types into, one key at a time, with a record of everything the screen shows. */
function pretendTerminal() {
  const input = Object.assign(new PassThrough(), { isTTY: true, setRawMode: vi.fn() });
  const output = new PassThrough();
  let screen = '';
  output.on('data', (chunk: Buffer) => (screen += chunk.toString('utf8')));
  const type = async (keys: string) => {
    for (const key of keys) {
      input.write(key);
      await new Promise((resolve) => setImmediate(resolve));
    }
  };
  return { terminal: { input, output }, type, shown: () => screen, setRawMode: input.setRawMode };
}

describe('typing a password', () => {
  it('shows the question and nothing that is typed', async () => {
    const { terminal, type, shown, setRawMode } = pretendTerminal();
    const answer = askHidden('Password: ', terminal);
    await type('correct horse\r');
    expect(await answer).toBe('correct horse');
    expect(shown()).toBe('Password: \n');
    expect(setRawMode).toHaveBeenCalledWith(true);
    expect(setRawMode).toHaveBeenLastCalledWith(false);
  });

  it('understands the backspace key', async () => {
    const { terminal, type, shown } = pretendTerminal();
    const answer = askHidden('Password: ', terminal);
    await type('abcx\u007fd\r');
    expect(await answer).toBe('abcd');
    expect(shown()).toBe('Password: \n');
  });

  it('can be cancelled with Ctrl+C', async () => {
    const { terminal, type } = pretendTerminal();
    const answer = askHidden('Password: ', terminal);
    const outcome = expect(answer).rejects.toThrow('Cancelled. Nothing was changed.');
    await type('abc\u0003');
    await outcome;
  });

  it('refuses a window that would show the password', async () => {
    const terminal = { input: new PassThrough(), output: new PassThrough() };
    await expect(askHidden('Password: ', terminal)).rejects.toThrow('cannot hide what you type');
  });
});

describe('piping a password in', () => {
  it.each([
    ['secret\n', 'secret'],
    ['secret\r\n', 'secret'],
    [' spaces stay \n', ' spaces stay '],
    ['', ''],
  ])('reads %j', async (sent, expected) => {
    const input = new PassThrough();
    input.end(sent);
    expect(await readPiped({ isCertain: false }, input)).toBe(expected);
  });

  it('gives up when nobody pipes anything, unless told to wait', async () => {
    vi.useFakeTimers();
    const silent = expect(readPiped({ isCertain: false }, new PassThrough())).rejects.toThrow('cannot hide');
    await vi.advanceTimersByTimeAsync(2_100);
    await silent;

    const late = new PassThrough();
    const answer = readPiped({ isCertain: true }, late);
    await vi.advanceTimersByTimeAsync(60_000);
    vi.useRealTimers();
    late.end('secret');
    expect(await answer).toBe('secret');
  });
});

it('asks for a confirmation in plain sight', async () => {
  const { terminal, type, shown } = pretendTerminal();
  const answer = askLine('Type replace to go on: ', terminal);
  await type('replace\r');
  expect(await answer).toBe('replace');
  expect(shown()).toContain('replace');
});
