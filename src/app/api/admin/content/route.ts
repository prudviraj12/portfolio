import { z } from 'zod';
import { slugSchema, COLLECTIONS, CONTENT_SCHEMAS } from '@/content/schema';
import { adminRoute, json, readJson } from '@/server/http';
import {
  createEntry,
  saveDraft,
  deleteEntry,
  publish,
  unpublish,
  discardDraft,
  reorder,
} from '@/server/content/repository';

const collection = z.enum(Object.keys(COLLECTIONS) as (keyof typeof COLLECTIONS)[]);
const address = z.object({
  kind: z.enum(Object.keys(CONTENT_SCHEMAS) as (keyof typeof CONTENT_SCHEMAS)[]),
  slug: slugSchema,
  version: z.int().positive(),
});
const mutation = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), kind: collection, data: z.unknown() }),
  z.object({ action: z.literal('order'), kind: collection, slugs: z.array(slugSchema) }),
  address.extend({ action: z.literal('save'), data: z.unknown() }),
  address.extend({ action: z.literal('delete'), repeatSlug: slugSchema }),
  address.extend({ action: z.enum(['publish', 'unpublish', 'discard']) }),
]);
export const POST = adminRoute(async ({ request }) => {
  const input = await readJson(request, mutation, 256_000);
  switch (input.action) {
    case 'create':
      return json(await createEntry(input.kind, input.data));
    case 'order':
      return json(await reorder(input.kind, input.slugs));
    case 'save':
      return json(await saveDraft(input.kind, input.slug, input.data, input.version));
    case 'delete':
      return json(await deleteEntry(input.kind, input.slug, input.repeatSlug, input.version));
    default:
      return json(
        await { publish, unpublish, discard: discardDraft }[input.action](
          input.kind,
          input.slug,
          input.version,
        ),
      );
  }
});
