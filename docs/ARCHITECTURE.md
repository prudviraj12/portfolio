# Architecture

This is the working contract for anyone changing the code. The creative brief is the authority on what the site
does; this file explains where things live and which rules every part follows.

## Principles

1. **HTML first.** Every page is server-rendered and complete without scripts. 3D, sound and motion are additions.
2. **One owner per concern.** Stage state lives in `src/stage`, content rules in `src/content`, access control in
   `src/server/auth`. Nothing else re-implements them.
3. **Honest states.** Missing data, missing storage and missing configuration each have their own visible state.
   Nothing invents a number, a success message or a certificate.
4. **Deny by default.** Private routes refuse access unless everything needed to authorise the owner is configured.

## Folders

| Path | What lives there |
| --- | --- |
| `src/app/(site)` | Public routes. Thin server components: read content, set metadata, render a feature |
| `src/app/admin` | Private dashboard. Every page calls `requireOwnerPage()` itself |
| `src/app/api` | Route handlers. Public ones and `api/admin/**` |
| `src/content` | `schema.ts` (Zod, the shape of everything editable) and `seed/` (approved starting content) |
| `src/features/<section>` | Page components, CSS Modules and section logic |
| `src/scenes/<key>` | React Three Fiber scene for a route. Default export, loaded only on that route |
| `src/stage` | Persistent canvas, liquid metal, navigation, quality control. See "Stage" |
| `src/server` | Server-only code. Every file starts with `import 'server-only'` |
| `src/components` | Shell (dock, header, menu, cursor) and shared UI |
| `src/lib` | Small pure helpers usable on both sides |
| `drizzle` | Generated SQL migrations. Never edited by hand after release |
| `scripts` | Command line tools: migrate, seed, owner account, backup, media rendering |
| `tests/unit`, `tests/e2e` | Vitest and Playwright. Fixtures stay in `tests/fixtures`, never in public content |
| `data` | Local database and private uploads. Ignored by git |

Conventions: TypeScript strict with `noUncheckedIndexedAccess`, CSS Modules, no Tailwind, no new dependencies without
a reason written in the pull request. Prettier (110 columns) and ESLint must pass with zero warnings. Comments say why,
not what. Interface text is sentence case, plain and specific.

## Content model

`src/content/schema.ts` defines two groups:

- **Singletons** (`profile`, `availability`, `contact`, `education`, `copy`): exactly one entry, slug `main`.
- **Collections** (`project`, `skill-cluster`, `event`): many entries, ordered by `position`.

`SiteContent` is everything a public page may use. Pages call `getContent()` from `@/server/content`; they never touch
the database. It returns published content, or drafts when the signed-in owner has turned on Next's Draft Mode.

### Storage

`src/server/db` chooses a driver:

| Setting | Result |
| --- | --- |
| `DATABASE_URL` set | PostgreSQL through `pg` |
| Not set | PGlite on disk in `DATA_DIR` (default `./data`), one process at a time, migrated on open |
| Neither can be opened | Storage is **absent**. Public pages use the seed, the contact form offers email, admin refuses |

`next build` never opens the database. One Drizzle schema and one migration folder serve both drivers.

Tables: Better Auth's `user`, `session`, `account`, `verification`; `content_entry`, `asset`, `message`,
`rate_limit_bucket`, `external_stat`, `analytics_daily`.

`content_entry` keeps `draft` and `published` as separate JSON columns, a `version` for optimistic locking and a
`deleted_at` tombstone. The seed inserts an entry only when no row with that kind and slug exists, deleted ones
included, so running it again never overwrites or resurrects anything the owner changed.

Unpublishing a collection entry removes it from the public site. Unpublishing a singleton returns that part to the
approved seed text, because the site cannot render without it. The dashboard says so.

## Server modules and their public surface

Other code may import only what is listed here.

| Module | Exports |
| --- | --- |
| `@/server/db` | `getDb()`, `storageStatus()`, `schema`, `type Database` |
| `@/server/content` | `getContent()`, `getProject(slug)` |
| `@/server/content/repository` | entry CRUD, publish, unpublish, discard, reorder, delete; typed errors |
| `@/server/auth` | `auth`, `authStatus()`, `getOwner()`, `requireOwnerPage()` |
| `@/server/http` | `adminRoute()`, `publicRoute()`, `json()`, `problem()`, `readJson()`, `assertSameOrigin()`, `clientKey()` |
| `@/server/rate-limit` | `consume({ key, limit, windowSeconds })` |
| `@/server/assets` | upload validation, storage adapter, published-file lookup |
| `@/server/contact` | `submitMessage()`, `contactCapabilities()`, inbox queries |
| `@/server/stats` | `getGithubStats()`, `getLeetcodeStats()`, refresh and import |
| `@/server/assistant` | `answerLocally()`, `answerWithModel()`, `assistantCapabilities()` |
| `@/server/analytics` | `recordView()`, `analyticsSummary()` |

### HTTP rules

- JSON in, JSON out. Errors are `{ "error": { "code": string, "message": string, "fields"?: Record<string, string> } }`.
- Every `api/admin/**` handler is created with `adminRoute()`, which checks configuration, session, owner allowlist and,
  for anything but GET, same origin. There is no second way in.
- Request bodies are size-limited before parsing and validated with Zod.
- Admin and personal responses carry `Cache-Control: private, no-store`.
- Client addresses are only used as a keyed hash with a daily rotating salt, inside rate limit keys. Never logged.

## Stage

One canvas lives in the layout and survives navigation.

- `store.ts` holds discrete state: mode (`pending`, `webgl`, `static`), quality tier, route, destination, phase, preview.
- `runtime/stage.ts` is the only place that starts transitions. Every command sets a target and returns, so hover, click,
  second click and back can arrive in any order. The newest instruction wins and nothing queues.
- `metal/` is the signature object: signed distance functions baked to small 3D textures, blended through a droplet and
  raymarched. Interrupting a change freezes the current blend into a texture and continues from it.
- `StageAnchor` is an ordinary element that says "the metal belongs here, this big". Layout decides composition at every
  breakpoint and the canvas follows.
- `scenes.ts` maps a route to its scene module. Scenes read page state through small stores and draw around the metal.
- `runtime/loop.ts` renders only while something has a reason: `hold(name, true)` for continuous motion, `poke(ms)` after
  input. A scene that stops moving must release its hold.
- `runtime/governor.ts` adapts resolution, then detail, from measured frame time.
- `StageLink` is a real link that also drives the metal. Use it for every internal link.

Static mode (no WebGL2, data saver, low memory, or the visitor's own setting) shows rendered stills from
`public/media/metal` and drawn silhouettes with the same links.

## Security headers

`src/proxy.ts` sets a nonce-based Content Security Policy on every document. Inline scripts need the nonce, external
origins are not allowed at all. Anything that would need a wider policy needs a different design.
