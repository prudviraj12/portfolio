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

| Path                      | What lives there                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| `src/app/(site)`          | Public routes. Thin server components: read content, set metadata, render a feature         |
| `src/app/admin`           | Private dashboard. Every page calls `requireOwnerPage()` itself                             |
| `src/app/api`             | Route handlers. Public ones and `api/admin/**`                                              |
| `src/content`             | `schema.ts` (Zod, the shape of everything editable) and `seed/` (approved starting content) |
| `src/features/<section>`  | Page components, CSS Modules and section logic                                              |
| `src/scenes/<key>`        | React Three Fiber scene for a route. Default export, loaded only on that route              |
| `src/stage`               | Persistent canvas, liquid metal, navigation, quality control. See "Stage"                   |
| `src/server`              | Server-only code. Every file starts with `import 'server-only'`                             |
| `src/components`          | Shell (dock, header, menu, cursor) and shared UI                                            |
| `src/lib`                 | Small pure helpers usable on both sides                                                     |
| `drizzle`                 | Generated SQL migrations. Never edited by hand after release                                |
| `scripts`                 | Command line tools: migrate, seed, owner account, backup, media rendering                   |
| `tests/unit`, `tests/e2e` | Vitest and Playwright. Fixtures stay in `tests/fixtures`, never in public content           |
| `data`                    | Local database and private uploads. Ignored by git                                          |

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

| Setting               | Result                                                                                         |
| --------------------- | ---------------------------------------------------------------------------------------------- |
| `DATABASE_URL` set    | PostgreSQL through `pg`                                                                        |
| Not set               | PGlite on disk in `DATA_DIR` (default `./data`), one process at a time, migrated on open       |
| Neither can be opened | Storage is **absent**. Public pages use the seed, the contact form offers email, admin refuses |

`next build` never opens the database. One Drizzle schema and one migration folder serve both drivers.

Link previews are drawn by `@/server/preview` for the home page and every project.

Tables: Better Auth's `user`, `session`, `account`, `verification`; `content_entry`, `asset`, `message`,
`rate_limit_bucket`, `external_stat`, `analytics_daily`.

`content_entry` keeps `draft` and `published` as separate JSON columns, a `version` for optimistic locking and a
`deleted_at` tombstone. The seed inserts an entry only when no row with that kind and slug exists, deleted ones
included, so running it again never overwrites or resurrects anything the owner changed.

Unpublishing a collection entry removes it from the public site. Unpublishing a singleton returns that part to the
approved seed text, because the site cannot render without it. The dashboard says so.

## Server modules and their public surface

Other code may import only what is listed here.

| Module                        | Exports                                                                                                   |
| ----------------------------- | --------------------------------------------------------------------------------------------------------- |
| `@/server/db`                 | `getDb()`, `storageStatus()`, `schema`, `type Database`                                                   |
| `@/server/content`            | `getContent()`, `getProject(slug)`                                                                        |
| `@/server/content/repository` | entry CRUD, publish, unpublish, discard, reorder, delete; typed errors                                    |
| `@/server/auth`               | `auth`, `authStatus()`, `getOwner()`, `requireOwnerPage()`                                                |
| `@/server/http`               | `adminRoute()`, `publicRoute()`, `json()`, `problem()`, `readJson()`, `assertSameOrigin()`, `clientKey()` |
| `@/server/rate-limit`         | `consume({ key, limit, windowSeconds })`                                                                  |
| `@/server/assets`             | upload validation, storage adapter, published-file lookup                                                 |
| `@/server/contact`            | `submitMessage()`, `listMessages()`, the `letter` schema                                                  |
| `@/server/stats`              | `readStats()`, `saveStats()`, `removeImport()`                                                            |
| `@/server/assistant`          | `answerLocally()`, `answerWithModel()`                                                                    |

Statistics do not need a database. GitHub's official API is read into the cache that all instances share, a database adds
the last good answer and the owner's own entries, and `src/content/stats/github.json` is the last resort.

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
- `runtime/loop.ts` is the only loop. It renders while something has a reason: `hold(name, true)` for continuous motion,
  `poke(ms)` after input. A scene that stops moving must release its hold. Without a reason no frame is asked for, in a
  background tab nothing runs, and motion for its own sake rests when nobody has touched the page for a while.
- `runtime/scroll.ts` measures scroll regions from the live layout, in scroll events only. ScrollTrigger is not used
  any more, because it kept a second endless loop alive.
- `runtime/governor.ts` adapts resolution, then detail, from measured frame time. It gives back what it took, and every
  place has a level of its own, so one demanding page never dims the others.
- `metal/Elastic.ts` is the body of the metal: it dents under the pointer, leans after it, twists and stretches with
  speed, comes apart and closes again. `grab.ts` lets it be taken and turned with inertia.
- A form can only be blended from a baked volume. When a change of mind comes in the middle of a morph, `Freezer.ts`
  keeps the present state and the new morph starts from there. Volumes are baked once and kept.
- `navigation.tsx` warms up the neighbours of a page while the browser is idle. `StageLink` is a real link that also
  drives the metal. Use it for every internal link.

Static mode (no WebGL2, data saver, low memory, or the visitor's own setting) shows rendered stills from
`public/media/metal` and drawn silhouettes with the same links.

## Building a page

`/projects/opd-triage` is the reference: `src/features/projects/opd-triage` for the page, `src/scenes/opd-triage` for its
scene, `simulation.ts` for rules that can be tested without a browser. What a page should be is in `ART_DIRECTION.md`.

### Page and canvas

The canvas is fixed behind the page. HTML is always in front of it. The page says where things are, the scene draws there.

| Need                                      | Use                                                                                                                        |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| The metal belongs here                    | `<StageAnchor id theme shape? scale? rotation? ground? priority? hidden? poster? className />`. Changing `shape` morphs it |
| A scene draws here, without the metal     | `<StageMarker id className />`                                                                                             |
| A room behind the page                    | `<Backdrop name fragment uniforms scale />`: one full-window picture that knows scroll, pointer and time                   |
| Melt from one room into the next          | `data-part="name"` on the page, `partInView('name', height)` in the scene                                                  |
| Print words of the page on an object      | `printPage(element, ratio)` in `src/stage/print.ts`. Example: `src/scenes/education/paper.ts`                              |
| Read a place in a scene                   | `placeOf(id)`, `readRect(element)`, `useAnchoredGroup(id, group, { fit, scale })`                                          |
| Scroll position of a region, 0 to 1       | Page: `useScrollProgress(name, ref, { start, end, onChange })`. Scene: `getProgress(name)`                                 |
| Code on every rendered frame              | `useStageFrame(({ time, dt, width, height, unitsPerPixel }) => …)`                                                         |
| Keep rendering, or render for a moment    | `useContinuous(reason, on)`, `stageLoop.poke(ms)`                                                                          |
| Compile before drawing                    | `useCompiled(root, version?)`. Keep the object invisible until the flag is true                                            |
| A detailed object replaces the metal      | `useTakeover({ shape, ready, wanted, how })` in `src/stage/takeover.ts`                                                    |
| The metal dissolves with scrolling        | `stage.dissolve = () => 0..1`, and `PEEL_GLSL` to know when each point opens                                               |
| Particles that start on a form            | `useForm(shape)` and `SURFACE_GLSL`. Example: `src/scenes/achievements`                                                    |
| A heartbeat or other swelling             | `stage.pulse = (time) => amount`. Clear it when the scene unmounts                                                         |
| Metal for ordinary meshes                 | `createChromeMaterial({ tint, rough, brushed, dome, mask, glow, doubleSide, transparent })`                                |
| The metal is a tool here, not a sculpture | `<StageAnchor steady />`: no idle motion and no lean towards the pointer. Example: the scanner bar in Ledgerly             |
| The page has a bright background          | `room` in `themes.ts` colours the walls of the studio, `quiet` replaces the grey that would be too weak on it              |
| The scene draws what the page says        | Read the words and their places from the DOM. Example: `src/scenes/ledgerly/paper.ts` prints the receipt of the page       |
| Opaque page areas                         | `data-stage-cover`, or `data-stage-cover="light"` on light ones, so the canvas rests and the dock stays readable           |

The plane `z = 0` matches CSS pixels exactly (`unitsPerPixel`). Scenes that mount before the metal exists must not assume
`stage.director`. Everything a scene creates is disposed when it unmounts, and creating it twice must work, because
React runs effects twice in development.

When the visitor leaves, `stageState().phase` becomes `departing` and the metal is shown again in the same frame. A scene
hides its own objects then. `useTakeover` does this for you.

### Shaders

Direct3D compiles slowly: it inlines every call and unrolls loops with constant bounds. Start loops at a runtime zero
(`for (int i = int(min(uTime, 0.0)); …)`), sample in loops with `textureLod`, call `studio()` once per shader, and always
compile through `useCompiled`. A shader that takes longer than a second to compile has to be split or simplified.

### CSS

- Every selector in a CSS Module needs a local class. A bare `[data-x]` fails the whole build.
- Static mode: `:global(html:is([data-stage='static'], :not([data-stage]))) .thing`.
- Reduced motion: `:global(html[data-motion='reduced']) .thing`. Transitions and animations are already ended globally.
- A page with a light room draws that room in CSS as well, until the live one stands there. Example: `data-live` in
  `src/features/projects/opd-triage`. Dark text must never wait for a shader.
- Light areas set `color-scheme: light` and their own `--ink`, `--quiet`, `--ink-line` and `--focus`.
- Leave `var(--dock-space)` free at the bottom of anything that fills the window, and test 640 pixel high windows. While
  somebody reads on, `useDockAway` takes the dock out of the way. `data-reading` on the document asks for the same.

### React

- Never read `matchMedia`, storage or the window while rendering. Use `useStage((s) => s.motion === 'reduced')` and
  `useMediaQuery(NARROW)`, which agree with the server first and update afterwards.
- Scroll handlers write styles and custom properties directly. They do not set state on every frame.
- Internal links are `StageLink`. Mark widgets that use the arrow keys with `data-keys`, or give them the matching role.
- Pages and scenes are loaded per route: `VIEWS` in `src/features/projects/registry.tsx` and `SCENES` in
  `src/stage/scenes.ts`.

### Pictures

`node scripts/posters/render.mjs` renders posters and app icons from the live metal. Run it after
changing a form or a light. Every other picture has its source or generator in `scripts` and an entry on `/credits`.

## Security headers

`src/proxy.ts` sets a nonce-based Content Security Policy on every document. Inline scripts need the nonce, external
origins are not allowed at all. Anything that would need a wider policy needs a different design.
