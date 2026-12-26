import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DELETE, POST } from '@/app/api/admin/assets/route';
import { GET } from '@/app/api/assets/[id]/route';
import { validateFile } from '@/server/assets';
import { createEntry, publish, unpublish } from '@/server/content/repository';
import { asset } from '@/server/db/schema';
import { configureAuth, signIn } from '../../helpers/auth';
import { createTestDatabase, type TestDatabase } from '../../helpers/db';
import { apiRequest, routeContext, TEST_ORIGIN } from '../../helpers/http';

/* Outside a request there is no `headers()`. These tests are about visitors, who have no session. */
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));

let database: TestDatabase;
let folder: string;
let cookie: string;

beforeAll(async () => {
  database = await createTestDatabase();
});
afterAll(() => database.close());
beforeEach(async () => {
  await database.empty();
  folder = await mkdtemp(join(tmpdir(), 'asset-access-'));
  vi.stubEnv('DATA_DIR', folder);
  configureAuth();
  cookie = await signIn(database.db);
});
afterEach(() => rm(folder, { recursive: true, force: true, maxRetries: 5 }));

async function upload(name = 'fixture.png'): Promise<string> {
  const image = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#123456' } })
    .png()
    .toBuffer();
  const form = new FormData();
  form.set('file', new File([new Uint8Array(image)], name, { type: 'image/png' }));
  form.set('alt', 'Fixture');
  const body = new Response(form);
  const request = apiRequest('/api/admin/assets', {
    method: 'POST',
    cookie,
    headers: { 'content-type': body.headers.get('content-type') },
  });
  const answer = await POST(
    new (request.constructor as typeof Request)(request.url, {
      method: 'POST',
      headers: request.headers,
      body: await body.arrayBuffer(),
    }) as typeof request,
    routeContext(),
  );
  expect(answer.status).toBe(200);
  return ((await answer.json()) as { id: string }).id;
}

const eventWith = (assetId: string) => ({
  slug: 'fixture-event',
  title: 'Fixture',
  subtitle: null,
  startDate: null,
  endDate: null,
  venue: null,
  organisers: [],
  summary: 'Fixture',
  colours: ['#111111', '#222222'],
  project: null,
  certificates: [{ assetId, alt: 'Fixture' }],
});

const read = (id: string, headers = {}) =>
  GET(apiRequest(`/api/assets/${id}`, { headers }), routeContext({ id }));
const remove = (id: string) =>
  DELETE(
    apiRequest('/api/admin/assets', {
      method: 'DELETE',
      cookie,
      body: { id },
      headers: { origin: TEST_ORIGIN },
    }),
    routeContext(),
  );

describe('a private file', () => {
  it('is public only while a published event shows it', async () => {
    const id = await upload();
    expect((await read(id)).status).toBe(404);
    const { entry } = await createEntry('event', eventWith(id));
    expect((await read(id)).status).toBe(404);
    const shown = await publish('event', entry.slug, entry.version);
    const answer = await read(id);
    expect(answer.status).toBe(200);
    expect(answer.headers.get('cache-control')).toBe('private, no-store');
    expect(answer.headers.get('x-content-type-options')).toBe('nosniff');
    await unpublish('event', entry.slug, shown.entry.version);
    expect((await read(id)).status).toBe(404);
  });

  it('is never handed to the image optimizer, which would keep a public copy for hours', async () => {
    const id = await upload();
    const { entry } = await createEntry('event', eventWith(id));
    await publish('event', entry.slug, entry.version);
    /* Next.js asks for local pictures with a request that has no headers at all. */
    expect((await read(id, { host: null, 'sec-fetch-site': null })).status).toBe(404);
  });

  it('stays in the library when its stored bytes cannot be deleted, so that the owner can try again', async () => {
    const id = await upload();
    const [key] = await readdir(join(folder, 'assets'));
    const stored = join(folder, 'assets', key ?? '');
    await rm(stored);
    await mkdir(stored);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect((await remove(id)).status).toBe(500);
    expect(await database.db.$count(asset)).toBe(1);
    await rm(stored, { recursive: true });
    expect((await remove(id)).status).toBe(200);
    expect(await database.db.$count(asset)).toBe(0);
  });
});

describe('a PDF', () => {
  const pdf = (middle: string | Buffer, catalog = '<< /Type /Catalog >>') =>
    new File(
      [
        new Uint8Array(
          Buffer.concat([
            Buffer.from(`%PDF-1.7\n1 0 obj\n${catalog}\nendobj\n`),
            Buffer.from(middle),
            Buffer.from('\ntrailer\n<< /Root 1 0 R >>\nstartxref\n9\n%%EOF\n'),
          ]),
        ),
      ],
      'certificate.pdf',
      { type: 'application/pdf' },
    );
  const stream = (dictionary: string, bytes: Buffer) =>
    Buffer.concat([
      Buffer.from(`2 0 obj\n<< ${dictionary} /Length ${bytes.length} >>\nstream\n`),
      bytes,
      Buffer.from('\nendstream\nendobj'),
    ]);
  const refused = { status: 415 };

  it('is accepted when the bytes of a scanned picture happen to spell a forbidden name', async () => {
    const scan = stream(
      '/Subtype /Image /Filter /DCTDecode',
      Buffer.from('\xff\xd8 /Js!/xfa /JS ', 'latin1'),
    );
    await expect(validateFile(pdf(scan))).resolves.toMatchObject({ mime: 'application/pdf' });
  });

  it('is refused when it hides an action behind an escaped name', async () => {
    await expect(validateFile(pdf('', '<< /Open#41ction 3 0 R >>'))).rejects.toMatchObject(refused);
    await expect(validateFile(pdf('', '<< /S /J#61vaScript >>'))).rejects.toMatchObject(refused);
  });

  it('is refused when it hides an action in a compressed list of objects', async () => {
    const objects = deflateSync(Buffer.from('3 0 << /S /JavaScript /J#53 (app.alert\\(1\\)) >>'));
    const hidden = stream('/Type /ObjStm /N 1 /First 4 /Filter /FlateDecode', objects);
    await expect(validateFile(pdf(hidden))).rejects.toMatchObject(refused);
    const harmless = stream(
      '/Type /ObjStm /N 1 /First 4 /Filter /FlateDecode',
      deflateSync(Buffer.from('3 0 << /Type /Font >>')),
    );
    await expect(validateFile(pdf(harmless))).resolves.toMatchObject({ mime: 'application/pdf' });
  });
});
