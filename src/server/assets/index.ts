import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import sharp from 'sharp';
import { z } from 'zod';
import { asset, contentEntry } from '../db/schema';
import { getDb } from '../db';
import { StorageAbsentError } from '../content/errors';
import { AppError } from '../http/errors';
import { getOwner } from '../auth';
import { fileStore } from './storage';

const maxFile = 8 * 1024 * 1024;
const invalid = () =>
  new AppError(415, 'unsupported-type', 'Choose a valid JPEG, PNG, WebP or simple, unencrypted PDF.');
const missing = () => new AppError(404, 'not-found', 'File is unavailable.');
const oversized = () => new AppError(413, 'too-large', 'Choose a file up to 8 MiB.');
async function requireDb() {
  const db = await getDb();
  if (!db) throw new StorageAbsentError();
  return db;
}

async function boundedForm(request: Request) {
  const limit = maxFile + 16384;
  if (Number(request.headers.get('content-length')) > limit) throw oversized();
  const reader = request.body?.getReader();
  const type = request.headers.get('content-type');
  if (!reader || !type?.startsWith('multipart/form-data;')) throw invalid();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw oversized();
    }
    chunks.push(chunk.value);
  }
  try {
    return await new Response(Buffer.concat(chunks), { headers: { 'Content-Type': type } }).formData();
  } catch {
    throw invalid();
  }
}

/**
 * Names that start an action, carry another file or lock the content. A script needs /JavaScript, so its short
 * companion /JS is not listed: three bytes turn up by chance in every other large scan.
 */
const FORBIDDEN_IN_PDF = /\/(?:JavaScript|OpenAction|Launch|Encrypt|EmbeddedFiles?|XFA|RichMedia)\b/;

/** In a PDF name `#41` is another way to write `A`. */
const plainNames = (text: string): string =>
  text.replace(/#([0-9a-f]{2})/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)));

/** Since PDF 1.5 objects may sit in compressed lists, where a search through the file does not see them. */
function compressedObjects(pdf: string): string {
  const lists: string[] = [];
  for (const { index, 0: keyword } of pdf.matchAll(/(?<!end)stream\r?\n/g)) {
    const dictionary = pdf.slice(Math.max(0, pdf.lastIndexOf('endobj', index)), index);
    if (!plainNames(dictionary).includes('/ObjStm')) continue;
    const start = index + keyword.length;
    const bytes = Buffer.from(pdf.slice(start, pdf.indexOf('endstream', start)), 'latin1');
    /* Throws for any other compression. What cannot be checked is refused. */
    lists.push(inflateSync(bytes, { maxOutputLength: 4 * maxFile }).toString('latin1'));
  }
  return lists.join('\n');
}

function isSimplePdf(source: Buffer): boolean {
  const pdf = source.toString('latin1');
  if (!/^%PDF-[12]\.\d/.test(pdf) || !/startxref\s+\d+\s+%%EOF\s*$/.test(pdf) || !pdf.includes('/Root'))
    return false;
  try {
    return !FORBIDDEN_IN_PDF.test(plainNames(pdf + '\n' + compressedObjects(pdf)));
  } catch {
    return false;
  }
}

/** Check decoded format, pixel count and declared media type, then strip private EXIF and trailing bytes. */
export async function validateFile(file: File) {
  if (file.size > maxFile) throw oversized();
  if (!file.size) throw invalid();
  const source = Buffer.from(await file.arrayBuffer());
  if (file.type === 'application/pdf') {
    if (!isSimplePdf(source)) throw invalid();
    return { body: source, mime: file.type, width: null, height: null };
  }
  try {
    const decoder = sharp(source, { limitInputPixels: 24_000_000, failOn: 'warning' });
    const { format, pages } = await decoder.metadata();
    if (!['jpeg', 'png', 'webp'].includes(format) || file.type !== 'image/' + format || (pages ?? 1) > 1)
      throw invalid();
    const { data, info } = await decoder.rotate().toBuffer({ resolveWithObject: true });
    if (data.length > maxFile) throw oversized();
    return { body: data, mime: file.type, width: info.width, height: info.height };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw invalid();
  }
}

const fields = {
  id: asset.id,
  filename: asset.filename,
  bytes: asset.bytes,
  alt: asset.alt,
  mime: asset.mime,
  createdAt: asset.createdAt,
};
export async function listFiles() {
  return (await requireDb()).select(fields).from(asset).orderBy(desc(asset.createdAt));
}
export async function upload(request: Request) {
  const form = await boundedForm(request);
  const file = form.get('file');
  const alt = z.string().trim().min(1).max(240).safeParse(form.get('alt'));
  if (!(file instanceof File)) throw invalid();
  if (!alt.success) throw new AppError(422, 'invalid', 'Describe the file in up to 240 characters.');
  const { body, ...meta } = await validateFile(file);
  const db = await requireDb();
  const storage = await fileStore();
  const storageKey = randomUUID();
  const filename = file.name.replace(/[^\p{L}\p{N} ._()-]/gu, '_').slice(0, 140) || 'Certificate';
  await storage.put(storageKey, body);
  try {
    const [saved] = await db
      .insert(asset)
      .values({
        ...meta,
        filename,
        storageKey,
        alt: alt.data,
        kind: 'certificate',
        sha256: createHash('sha256').update(body).digest('hex'),
        bytes: body.length,
      })
      .returning(fields);
    return saved;
  } catch (error) {
    await (await fileStore()).remove(storageKey);
    throw error;
  }
}

export async function deleteFile(id: string) {
  const db = await requireDb();
  const storage = await fileStore();
  await db.transaction(async (tx) => {
    const [row] = await tx.select().from(asset).where(eq(asset.id, id)).for('update');
    if (!row) throw missing();
    const contains = JSON.stringify({ certificates: [{ assetId: id }] });
    const [used] = await tx
      .select({ slug: contentEntry.slug })
      .from(contentEntry)
      .where(
        and(
          eq(contentEntry.kind, 'event'),
          isNull(contentEntry.deletedAt),
          sql`(${contentEntry.draft} @> ${contains}::jsonb or ${contentEntry.published} @> ${contains}::jsonb)`,
        ),
      )
      .limit(1);
    if (used)
      throw new AppError(
        409,
        'conflict',
        'Remove the file from the draft and published versions of ' + used.slug + ' first.',
      );
    await tx.delete(asset).where(eq(asset.id, id));
    /* Before the row is gone for good: if this fails, the file stays in the library and can be deleted again.
       The other way round a private file would be left behind without anybody knowing. */
    await storage.remove(row.storageKey);
  });
}

export async function readFileResponse(id: string, request: Request) {
  if (!z.uuid().safeParse(id).success) throw missing();
  /* The image optimizer of Next.js asks without any headers and keeps a public copy for hours. A certificate that
     is withdrawn would stay visible at /_next/image. Every browser names the host. */
  if (!request.headers.has('host')) throw missing();
  const db = await requireDb();
  // Check the current publication directly so withdrawing a file revokes access without waiting for content cache expiry.
  const contains = JSON.stringify({ certificates: [{ assetId: id }] });
  const [publicEvent] = await db
    .select({ id: contentEntry.id })
    .from(contentEntry)
    .where(
      and(
        eq(contentEntry.kind, 'event'),
        isNull(contentEntry.deletedAt),
        sql`${contentEntry.published} @> ${contains}::jsonb`,
      ),
    )
    .limit(1);
  if (!publicEvent && !(await getOwner())) throw missing();
  const [row] = await db.select().from(asset).where(eq(asset.id, id));
  if (!row) throw missing();
  const headers = {
    'Content-Type': row.mime,
    'Content-Length': String(row.bytes),
    'Content-Disposition': "inline; filename*=UTF-8''" + encodeURIComponent(row.filename),
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex',
    'Content-Security-Policy': "sandbox; default-src 'none'; frame-ancestors 'none'",
  };
  if (request.method === 'HEAD') return new Response(null, { headers });
  const bytes = await (await fileStore()).get(row.storageKey);
  if (createHash('sha256').update(bytes).digest('hex') !== row.sha256) throw missing();
  return new Response(new Uint8Array(bytes), { headers });
}
