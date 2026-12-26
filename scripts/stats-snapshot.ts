import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { format, resolveConfig } from 'prettier';
import { packGithub, unpackGithub } from '@/content/stats';
import { env } from '@/server/env';
import { readGithub } from '@/server/stats';
import { run, ScriptError } from './lib/run';

const FILE = path.resolve('src/content/stats/github.json');

/**
 * Reads the public GitHub numbers from the official API and writes them into the repository. The Coding page shows
 * them, with their date, when GitHub cannot be reached and nothing newer is saved. Works without a token.
 */
void run(async () => {
  const reading = await readGithub().catch(() => {
    throw new ScriptError(
      'GitHub did not send everything, so the snapshot was not changed. Try again later.',
    );
  });
  const { login, ...rest } = packGithub(env.githubLogin, reading.updated, reading.data);
  const text = JSON.stringify({ login, ...rest });
  if (!unpackGithub(JSON.parse(text), env.githubLogin))
    throw new ScriptError('The snapshot would be damaged.');

  await writeFile(FILE, await format(text, { ...(await resolveConfig(FILE)), filepath: FILE }));
  const { repositories, commits, counts, calendar } = reading.data;
  console.log(`Saved the public numbers of ${login}, read on ${reading.updated}.`);
  console.log(`${repositories} repositories, ${commits ?? 0} commits, ${calendar.length} days of ${counts}.`);
  console.log(`They are in ${path.relative(process.cwd(), FILE)} (${(await readFile(FILE)).length} bytes).`);
});
