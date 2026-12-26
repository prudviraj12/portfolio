import { storageHolder } from '@/server/db/holder';

/**
 * Runs before every test file that uses Node. Settings from the developer's own shell must not reach a test, and
 * without this `getDb()` would open the real database. `createTestDatabase()` replaces it with one in memory.
 */
const SETTINGS = [
  'NEXT_PHASE',
  'SITE_URL',
  'DATABASE_URL',
  'DATA_DIR',
  'AUTO_MIGRATE',
  'BETTER_AUTH_SECRET',
  'BETTER_AUTH_URL',
  'OWNER_EMAILS',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'ASSET_STORAGE',
  'S3_ENDPOINT',
  'S3_REGION',
  'S3_BUCKET',
  'S3_ACCESS_KEY_ID',
  'S3_SECRET_ACCESS_KEY',
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_USER',
  'SMTP_PASSWORD',
  'SMTP_FROM',
  'CONTACT_NOTIFY_TO',
  'GITHUB_TOKEN',
  'GITHUB_LOGIN',
  'ASSISTANT_API_KEY',
  'ASSISTANT_MODEL',
  'ASSISTANT_DAILY_LIMIT',
  'ANALYTICS',
  'TRUST_PROXY',
];

for (const name of SETTINGS) delete process.env[name];

storageHolder().slot = { state: 'failed', reason: 'This test has no database.', retryAt: Infinity };
