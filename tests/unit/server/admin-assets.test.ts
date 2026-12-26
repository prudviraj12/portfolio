import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { once } from 'node:events';
import sharp from 'sharp';
import { it, expect, vi } from 'vitest';
import { fileStore } from '@/server/assets/storage';
import { validateFile } from '@/server/assets';

it('rejects oversized files, invalid formats, embedded PDF actions and mismatched image MIME', async () => {
  await expect(
    validateFile(new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'size.jpg', { type: 'image/jpeg' })),
  ).rejects.toMatchObject({ status: 413 });
  const png = await sharp({ create: { width: 20, height: 10, channels: 3, background: '#123456' } })
    .png()
    .withMetadata()
    .toBuffer();
  const source = new Uint8Array(png);
  for (const item of [
    new File([source], 'spoof.jpg', { type: 'image/jpeg' }),
    new File(['<svg></svg>'], 'invalid.png', { type: 'image/png' }),
    new File(['%PDF-1.6\n/Root /JavaScript\nstartxref\n0\n%%EOF'], 'invalid.pdf', {
      type: 'application/pdf',
    }),
  ])
    await expect(validateFile(item)).rejects.toMatchObject({ status: 415 });
  const result = await validateFile(new File([source], 'valid.png', { type: 'image/png' }));
  expect(result).toMatchObject({ mime: 'image/png', width: 20, height: 10 });
  expect((await sharp(result.body).metadata()).exif).toBeUndefined();
});

it('keeps local files in their private folder', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'asset-test-'));
  vi.stubEnv('DATA_DIR', folder);
  const key = crypto.randomUUID();
  try {
    const store = await fileStore();
    const bytes = Buffer.from('fixture');
    await store.put(key, bytes);
    expect(await store.get(key)).toEqual(bytes);
    await expect(store.put('../escape', bytes)).rejects.toMatchObject({ status: 404 });
    await store.remove(key);
    await expect(store.get(key)).rejects.toMatchObject({ code: 'ENOENT' });
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

it('uses a configured private S3 endpoint for writes, reads and deletion', async () => {
  const bytes = Buffer.from('asset fixture');
  const key = crypto.randomUUID();
  const requests: string[] = [];
  const storage = createServer(async (req, res) => {
    requests.push(req.method + ' ' + req.url?.split('?')[0]);
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    if (req.method === 'PUT' && !Buffer.concat(chunks).equals(bytes)) res.statusCode = 400;
    res.end(req.method === 'GET' ? bytes : undefined);
  });
  storage.listen(0, '127.0.0.1');
  await once(storage, 'listening');
  try {
    const address = storage.address();
    if (!address || typeof address === 'string') throw Error('No port');
    const settings = {
      ASSET_STORAGE: 's3',
      S3_ENDPOINT: 'http://127.0.0.1:' + address.port,
      S3_BUCKET: 'fixtures',
      S3_REGION: 'us-east-1',
      S3_ACCESS_KEY_ID: crypto.randomUUID(),
      S3_SECRET_ACCESS_KEY: crypto.randomUUID(),
    };
    for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value);
    await (await fileStore()).put(key, bytes);
    expect(await (await fileStore()).get(key)).toEqual(bytes);
    await (await fileStore()).remove(key);
    expect(requests).toEqual(['PUT', 'GET', 'DELETE'].map((method) => method + ' /fixtures/' + key));
  } finally {
    storage.close();
  }
});
