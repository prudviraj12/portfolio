import 'server-only';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { env } from '../env';
import { AppError } from '../http/errors';

export async function fileStore() {
  const config = env.assetStorage;
  if (!config.ready) throw new AppError(503, 'storage-unavailable', 'File storage is not configured.');
  const settings = config.value;
  if (settings.kind === 'local') {
    const path = (key: string) => {
      if (!/^[a-f0-9-]{36}$/.test(key)) throw new AppError(404, 'not-found', 'Unknown file.');
      return join(/* turbopackIgnore: true */ settings.folder, key);
    };
    return {
      async put(key: string, body: Buffer) {
        await mkdir(settings.folder, { recursive: true, mode: 0o700 });
        await writeFile(path(key), body, { flag: 'wx', mode: 0o600 });
      },
      async get(key: string) {
        return readFile(path(key));
      },
      async remove(key: string) {
        await rm(path(key), { force: true });
      },
    };
  }
  const { S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand } =
    await import('@aws-sdk/client-s3');
  const { region, accessKeyId, secretAccessKey, endpoint, bucket: Bucket } = settings;
  const client = new S3Client({
    region,
    credentials: { accessKeyId, secretAccessKey },
    ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
  });
  return {
    async put(Key: string, Body: Buffer) {
      try {
        await client.send(new PutObjectCommand({ Bucket, Key, Body }));
      } finally {
        client.destroy();
      }
    },
    async get(Key: string) {
      try {
        const result = await client.send(new GetObjectCommand({ Bucket, Key }));
        if (!result.Body) throw new AppError(404, 'not-found', 'File is missing.');
        return Buffer.from(await result.Body.transformToByteArray());
      } finally {
        client.destroy();
      }
    },
    async remove(Key: string) {
      try {
        await client.send(new DeleteObjectCommand({ Bucket, Key }));
      } finally {
        client.destroy();
      }
    },
  };
}
