import { parseArgs } from 'node:util';
import { ownerExists, passwordProblem, setOwnerPassword } from '@/server/auth/accounts';
import { isOwnerEmail, MIN_PASSWORD_LENGTH, MIN_SECRET_LENGTH } from '@/server/auth/policy';
import { env } from '@/server/env';
import { withDatabase } from './lib/database';
import { askHidden, readPiped } from './lib/prompt';
import { run, ScriptError } from './lib/run';

const USAGE = [
  'npm run owner:create                          create the account for the address in OWNER_EMAILS',
  'npm run owner:password                        replace its password and sign it out everywhere',
  '',
  '  -- --email you@example.com                  needed when OWNER_EMAILS lists several addresses',
  '  -- --name "Your name"                       shown in the dashboard, only used when creating',
  '  -- --stdin                                  read the password from another program',
  '',
  'The password is asked for. It is never an argument, because other programs and the history of the terminal',
  'can see arguments.',
].join('\n');

interface Options {
  mode: 'create' | 'password';
  email: string | undefined;
  name: string | undefined;
  isPiped: boolean;
}

function readOptions(): Options {
  try {
    const { values, positionals } = parseArgs({
      options: {
        email: { type: 'string' },
        name: { type: 'string' },
        stdin: { type: 'boolean', default: false },
      },
      allowPositionals: true,
    });
    const [mode, ...rest] = positionals;
    if ((mode === 'create' || mode === 'password') && rest.length === 0) {
      return { mode, email: values.email, name: values.name, isPiped: values.stdin };
    }
  } catch {
    /* An unknown option. The usage below answers that, without repeating what was typed. */
  }
  throw new ScriptError(USAGE);
}

function chooseEmail(given: string | undefined): string {
  const owners = env.ownerEmails;
  if (owners.length === 0) {
    throw new ScriptError('OWNER_EMAILS is empty. Put your address there first, for example in .env.local.');
  }
  if (given !== undefined) {
    if (isOwnerEmail(given)) return given;
    throw new ScriptError(
      'This address is not in OWNER_EMAILS, so it could not use the dashboard. Add it there first.',
    );
  }
  const [only] = owners;
  if (only === undefined || owners.length > 1) {
    throw new ScriptError(
      'OWNER_EMAILS lists several addresses. Say which one with -- --email you@example.com.',
    );
  }
  return only;
}

async function readPassword(isPiped: boolean): Promise<string> {
  if (isPiped || !process.stdin.isTTY) {
    const password = await readPiped({ isCertain: isPiped });
    if (password === '') throw new ScriptError('No password arrived, so nothing was changed.');
    return password;
  }
  const password = await askHidden(`Password with at least ${MIN_PASSWORD_LENGTH} characters (not shown): `);
  const problem = passwordProblem(password);
  if (problem !== null) throw new ScriptError(`${problem} Nothing was changed.`);
  if ((await askHidden('The same password again: ')) !== password) {
    throw new ScriptError('The two passwords are different. Nothing was changed.');
  }
  return password;
}

void run(async () => {
  const { mode, email: given, name, isPiped } = readOptions();
  const email = chooseEmail(given);

  await withDatabase(async ({ db }) => {
    const exists = await ownerExists(db, email);
    if (mode === 'create' && exists) {
      throw new ScriptError(
        `${email} already has an account. To replace the password run npm run owner:password.`,
      );
    }
    if (mode === 'password' && !exists) {
      throw new ScriptError(`${email} has no account yet. Create it with npm run owner:create.`);
    }
    const password = await readPassword(isPiped);
    const result = await setOwnerPassword(
      db,
      name === undefined ? { email, password } : { email, password, name },
    );
    console.log(
      result === 'created'
        ? `Created the account for ${email}. Sign in at ${env.siteUrl}/admin/sign-in.`
        : `Replaced the password of ${email} and signed it out everywhere.`,
    );
  });

  if ((env.authSecret?.length ?? 0) < MIN_SECRET_LENGTH) {
    console.warn(
      `Signing in will not work yet: BETTER_AUTH_SECRET needs at least ${MIN_SECRET_LENGTH} characters.`,
    );
  }
});
