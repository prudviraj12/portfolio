# Build status

Resume point for any session. The full approved brief is `Prudvi-Portfolio-Claude.md` (never served publicly).
Architecture contract: `docs/ARCHITECTURE.md`. Art direction contract: `docs/ART_DIRECTION.md`.

Status words used here: **working** (seen working in the running app), **locally tested** (automated or fixture test
passed on this machine), **untested**, **awaiting configuration** (needs an owner credential or file).

All milestones and the second round (`spec/spec2`) are implemented and on `main` since 27 December 2026.

## How to resume

1. Read this file, then `docs/ARCHITECTURE.md`, then the brief section for the milestone you are on.
2. `npm install` if `node_modules` is missing, then `npm run dev`.
3. Read `HANDOFF.md` for what is open. Update this file after each milestone.

## Decisions made

| Topic           | Decision                                                                                                                                                            | Why                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Framework       | Next.js 16.5 App Router, React 19.3, TypeScript 6.0 strict                                                                                                          | TypeScript 7 is not supported by typescript-eslint yet        |
| Styling         | CSS Modules and global tokens                                                                                                                                       | Every project needs its own visual grammar                    |
| 3D              | Three.js 0.188, React Three Fiber 9.8, GSAP 3.15. Own scroll measurement instead of ScrollTrigger, no smooth-scroll library                                         | Native scroll first. ScrollTrigger kept a second loop running |
| Signature metal | Raymarched implicit surface. Each silhouette is a GLSL distance function baked to a small 3D texture, so any two forms blend, interrupt and reverse without popping | The brief asks for a shared implicit surface                  |
| Database        | Drizzle ORM. PGlite on disk locally, PostgreSQL in production, one migration set                                                                                    | One SQL dialect for both                                      |
| Assets          | Local private folder adapter, S3-compatible adapter for production                                                                                                  |                                                               |
| Auth            | Better Auth, email and password with sign-up disabled, owner allowlist, optional GitHub sign-in                                                                     | Maintained library, no public registration                    |
| Statistics      | GitHub's official API with the shared cache of Next.js, a database only if there is one. LeetCode numbers come from the owner                                       | The terms of LeetCode do not allow automated reading          |
| Git             | Local commits on main                                                                                                                                               | Left to the owner                                             |

## Verified external facts

- 2026-12-26: public without signing in: `OPD_triage`, `Freelens-AI`, `enterprise_expence_validation`,
  `coal_mine_monitoring_system`, `digital_Xerox_-Ordering-_system`.
- 2026-12-26: `gallery_manager` answers 404 when signed out, so no source link is shown for Gallery Organizer.

## Milestone 1. Foundation

- [x] Routes: `/`, `/about`, `/projects`, `/projects/[slug]` x6, `/skills`, `/achievements`, `/education`, `/coding`, `/contact`
- [x] Typed seed content (Zod schemas, data-driven copy, themes and animation settings)
- [x] Responsive HTML that works before and without the canvas
- [x] Design tokens, local fonts with licence, glass controls
- [x] Dock, full menu, header (PR monogram, availability, audio toggle), skip link, focus handling
- [x] No-WebGL and low-power path: rendered stills, original SVG silhouettes, equivalent links. Try it with `?stage=static`
- [x] Every direct URL answers 200, unknown ones 404 (link crawl repeats in milestone 6)

## Milestone 2. Visual prototype

- [x] Metal engine: baked volumes, morph, liquid bridge, interruption, reversal (cold shader compile 0.8 s, off the main thread)
- [x] First visit intro: droplets, PR, idle sculpture within 2.5 s, skippable, never replayed
- [x] Hover and focus preview (350 to 550 ms), route transition (650 to 950 ms), touch single tap
- [x] Path home, cube, OPD, cube, home, with selection restored on return
- [x] Screenshots and motion pass inspected, mobile fit checked from 360x640 to 1920x1080 (emulated)

## Milestone 3. Projects and sections

- [x] OPD Triage Assistant (working; unit tests for `simulation.ts` passed)
- [x] Gallery Organizer
- [x] Freelens AI / HindsightOps
- [x] Ledgerly
- [x] CoalTrack AI
- [x] Digital Xerox
- [x] About: identity card with Flip, unfold into scroll lines, story, football, motto
- [x] Skills: neural graph, six clusters, list view with identical information
- [x] Achievements: trophy, particle timeline, exhibition, certificate dialogs
- [x] Education: hardcover book, bending pages, Next and Previous, countdown when dated
- [x] Coding: contribution city, legend, focusable calendar, 2D heatmap, LeetCode, terminal
- [x] Contact: envelope to Earth, Hyderabad marker, IST clock, form, paper plane

Every project has its own composition, scene, rules module and unit tests. The shared template is gone. Actual
certificates and the exact graduation date are still pending.

## Milestone 4. Services

- [x] Database, migrations, repeatable seed that never overwrites owner edits
- [x] Admin: auth, allowlist, per-request authorization, deny when unconfigured
- [x] Admin editing: projects, skill relationships, education, events, certificates, copy, contact, availability, assets
- [x] Draft, preview, publish, unpublish, delete confirmation
- [x] Inbox: read, archive, delete
- [x] Asset validation, private storage, S3 adapter
- [x] Contact: validation, rate limit, spam and duplicate protection, retry, saved versus delivered
- [x] GitHub and LeetCode statistics with cache, last update, rate limit handling
- [x] Assistant: local question finder, optional model mode with citations, limits and disclosure

Isolated PGlite and Chrome passed the dashboard round trip, file withdrawal, inbox and contact. SMTP, model and S3 were
tested against local stand-ins. External providers and a live PostgreSQL need the owner's configuration.

An independent review on 26 December fixed twelve defects, each with a test: withdrawn certificates stayed reachable through
the image optimizer, the contribution calendar was scraped instead of read from the official API, hosted answers were cut
off, the PDF check refused valid scans and missed hidden actions, failed deletions orphaned private files, deleted text
stayed in backups, prefetched pages had no security policy, the offline page lost its style in production, cached artwork
never updated, a NUL character caused a server error, visitors saw raw validator messages, and backups contained sessions.

## Milestone 5. Supporting features

- [x] Sound: synthesised, silent by default, remembered, fades, pauses in background
- [x] Easter eggs: football game, secret terminal replies, Konami, developer overlay, metal playground
- [x] SEO: titles, descriptions, canonicals, sitemap, robots, JSON-LD, Open Graph images, favicon
- [x] Animated 404 with Home and Projects links
- [x] Aggregate analytics with off switch
- [x] PWA: manifest, icons, offline shell and notice, update handling

## Milestone 6. Verification

- [x] Format, lint, types, unit, build, browser tests
- [x] Viewports 360x800, 390x844, 768x1024, 1440x900, 1920x1080
- [x] Touch, mouse, keyboard, reduced motion, slow network, no WebGL, history, interrupted transitions, project switching
- [x] Measured performance with conditions stated

## Milestone 7. Handover

- [x] README with PowerShell setup, tests, owner account, certificates, content, providers, backups, deployment
- [x] Preview left running, summary delivered

## Second round. `spec/spec2`

**Phase 1. Performance** (locally tested)

- [x] Causes found by measuring the old build, listed below, each one removed at its source
- [x] One loop for the whole site. It sleeps when nothing moves and stops in a background tab
- [x] Quality governor that measures frame times, lowers the resolution first and gives everything back
- [x] Programs, textures, buffers and listeners stay constant over 420 page changes

**Phase 2. Home** (working)

- [x] Metal that dents under the pointer, leans, twists, stretches, comes apart on a double click and closes again
- [x] Taken and turned with the mouse or a finger, spins on, comes to rest
- [x] Morphs of 250 to 400 ms that continue from the present shape. Nothing queues

**Phase 3. Projects** (working)

- [x] "Selected Work." and "Ideas I've turned into working software." in the seed and as defaults of the dashboard
- [x] Metal tiles with depth and pull, light on the wall in the colour of the selected project, the cube that opens

**Phase 4. Environments** (working)

- [x] Six rooms that change while scrolling, one per project, and one for every other page. See `docs/ART_DIRECTION.md`
- [x] The dock leaves while somebody reads on

**Phase 5. Book** (working)

- [x] Real geometry: boards, spine, paper that bends, both sides printed, shadows, corners that lift
- [x] Turned by corner, swipe, button or key, at any moment, also while other pages are still in the air
- [x] Without movement or without live 3D it is a plain, readable spread

**Phase 6. Coding** (working, on Vercel **awaiting configuration**)

- [x] Statistics without a database. Cause of the error messages and all settings: `docs/VERCEL.md`
- [x] City, calendar, languages, totals, date of the numbers. One quiet sentence where a number is missing

**Phase 7. Refinement** (working)

- [x] Pages reviewed in pictures between 1920x1080 and 360x800. Project pages, Projects and Education also without live 3D

**Phase 8. Testing** (locally tested)

- [x] See "Before and after" and the test results of 27 December

### What made the site slower and slower

1. About 30 shader programs were left behind by every tour through the site.
2. Interrupting a morph rebuilt the shape in about 80 separate draws.
3. ScrollTrigger kept a second endless loop alive, and the clock of GSAP never slept.
4. The quality governor lowered the quality and never fully gave it back. Each step also baked all shapes again.
5. Home was drawn at the full rate of the screen while nobody touched it.
6. Hovering the dock animated its padding, so the browser laid out the page in every frame.
7. The first interrupted morph waited 130 to 190 ms for the graphics driver.
8. Leaving OPD Triage at the wrong moment could end in an endless loop.

### Before and after

Production builds of commit `e711b53` (before) and of the second round (after), 27 December, Chrome, 1440x900, 144 Hz.
The same script for both: `tests/e2e/endurance.mjs`, three tours with 14 page changes each. Frame times in milliseconds.

| What                                             | Before, RTX 3050    | After, RTX 3050   | Before, Intel UHD | After, Intel UHD  |
| ------------------------------------------------ | ------------------- | ----------------- | ----------------- | ----------------- |
| Shader programs after tour 1, 2, 3               | 37, 67, 97          | 83, 83, 83        | 33, 63, 93        | 83, 83, 83        |
| Script memory after tour 1, 2, 3, in MB          | 12.1, 12.7, 13.3    | 14.6, 15.3, 15.9  | 12.0, 12.7, 13.3  | 14.4, 15.2, 15.7  |
| Document nodes / listeners                       | 2983 / 645          | 1529 / 653        | 2983 / 645        | 1529 / 653        |
| Textures, their memory / buffers                 | 31, 8.5 MB / 16     | 33, 8.5 MB / 20   | 29, 8.5 MB / 16   | 33, 8.5 MB / 20   |
| Home at rest, drawn frames: median / 95%         | 7.0 / 7.5           | 13.9 / 14.8       | 15.9 / 18.4       | 13.9 / 26.8       |
| Home at rest, animation callbacks per second     | 293                 | 144               | 288               | 123               |
| Home at rest, processor time of graphics process | 65 to 75% of a core | 41 to 45%         | 33 to 44%         | 46 to 51%         |
| Rushing over the dock: median / 95% / worst      | 7.3 / 16.1 / 42.8   | 6.9 / 10.9 / 21.6 | 21.5 / 42.9 / 145 | 19.0 / 40.6 / 123 |
| Rushing over the dock, draw calls per second     | 3773                | 902               | 2455              | 474               |
| Draw calls in a background tab, errors           | 0, 0                | 0, 0              | 0, 0              | 0, 0              |

How to read it:

- 83 programs is every page prepared once. The number no longer grows. 30 tours, 420 page changes, at least 30 visits to
  every section: programs, textures, buffers, nodes and listeners the same in tour 30 as in tour 2. Script memory went
  14.6, 15.4, then levelled off: 17.7 after 14 tours, 18.2 after 30. A comparison of heap snapshots showed code that the
  browser had compiled, and no detached elements that add up.
- At rest Home is now paced on purpose: about 72 even frames per second on this 144 Hz screen instead of all 144. As soon
  as somebody touches it, it runs at the full rate.
- Intel graphics gained little while rushing over the dock, and at rest one frame in twenty is late there. The processor
  time is higher than before, because Home draws more: a floor with reflections and metal that gives way.
- The first interrupted morph took 130 to 190 ms. Now no frame takes longer than 40 ms at that moment.

Scrolling through a whole page in six seconds, eleven pages, first visit with an empty browser profile:

|                      | Before, RTX 3050 | After, RTX 3050 | Before, Intel UHD     | After, Intel UHD      |
| -------------------- | ---------------- | --------------- | --------------------- | --------------------- |
| Median, all pages    | 6.9 to 7.0       | 6.9 to 7.0      | 13.9 to 19.7          | 13.9 to 15.1          |
| 95%, all pages       | 7.3 to 8.2       | 7.7 to 8.7      | 14.4 to 36.6          | 14.6 to 30.4          |
| Slowest page         | none stands out  | none stands out | CoalTrack 19.7 / 36.6 | CoalTrack 14.4 / 30.4 |
| Longest single frame | 199              | 334             | 118                   | 182                   |

The new pages draw a room over their whole length. The old ones drew nothing on large parts, for example 149 frames
instead of 386 on OPD Triage. The longest single frames come from Chrome itself: it compiles its own drawing programs when
it first meets a kind of gradient or mask. It keeps them, so on the third start with the same profile there was no frame
over 40 ms on the four pages that were checked.

## Missing inputs from the owner

- Certificate image or PDF files for each event.
- Finathon date.
- Exact expected graduation date (year 2029 is shown until then).
- LeetCode numbers, typed into the dashboard. They cannot be read automatically.
- Production domain, so canonical URLs can be absolute to it.
- Settings on Vercel, see `docs/VERCEL.md`.
- Optional: GitHub token, SMTP credentials, assistant API key, storage bucket.

## Test results

Intel i5-12450HX with Intel UHD graphics and an RTX 3050, Windows 11, Chrome, headless with the GPU. Laboratory numbers on
one computer, not field data. Phones and tablets were emulated.

| When   | What                                                                                                | Result                                                                                  |
| ------ | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 26 Dec | Types, lint, formatting                                                                             | pass                                                                                    |
| 26 Dec | Unit tests                                                                                          | 397 of 397                                                                              |
| 26 Dec | Production build                                                                                    | pass                                                                                    |
| 26 Dec | Home, production build, 1440x900                                                                    | largest paint 0.76 s, layout shift 0                                                    |
| 26 Dec | Scrolling through home, five projects, Skills and Coding, production build, **Intel UHD**, 1440x900 | median frame 14 ms, 95% under 27 ms. CoalTrack is the exception: 21 ms, 95% under 31 ms |
| 26 Dec | Ride through the mine, development build, dedicated graphics, 1440x900 and 390x844                  | median frame 13.9 ms, worst 35 ms                                                       |
| 26 Dec | Threads of Freelens AI while asking and opening, development build                                  | median frame 7 to 13.5 ms, worst 35 ms                                                  |
| 26 Dec | Twelve project switches in a row, memory after each round                                           | 12.7 MB, then 13.2 MB of script memory                                                  |
| 26 Dec | Every page at 360x800, 390x844, 768x1024, 1440x900, 1920x1080                                       | 80 of 80 without overflow or errors                                                     |
| 26 Dec | Six demonstrations, mouse with motion and touch with reduced motion                                 | 12 of 12                                                                                |
| 26 Dec | Section interactions, 360x800 and 1440x900                                                          | pass                                                                                    |
| 26 Dec | axe, WCAG 2.2 A and AA, 17 pages on desktop and phone                                               | no violations. Two misjudged places are excluded, see test                              |
| 26 Dec | History, interrupted travel, no WebGL, slow scripts, offline, 404                                   | pass                                                                                    |
| 26 Dec | Dashboard: denied requests, drafts, publish, files, inbox                                           | pass                                                                                    |
| 26 Dec | Sound                                                                                               | silent and not even loaded by default, peaks below -9 dB                                |
| 26 Dec | Migrate, seed, backup, restore commands on throwaway data                                           | pass                                                                                    |
| 27 Dec | Types, lint, formatting, production build                                                           | pass, no warnings                                                                       |
| 27 Dec | Unit tests                                                                                          | 498 of 498                                                                              |
| 27 Dec | Every page at 360x800, 390x844, 768x1024, 1366x768, 1440x900, 1920x1080                             | pass, no overflow or errors                                                             |
| 27 Dec | Six demonstrations, mouse with motion and touch with reduced motion                                 | 12 of 12                                                                                |
| 27 Dec | Section interactions with the book, 360x800 and 1440x900                                            | pass, also three at the same time                                                       |
| 27 Dec | axe, WCAG 2.2 A and AA, 17 pages and the open book, desktop and phone                               | no violations                                                                           |
| 27 Dec | History, interrupted travel, no WebGL, slow scripts, offline, 404                                   | pass. Largest paint 0.10 s from this computer, layout shift 0                           |
| 27 Dec | Dashboard: denied requests, drafts, publish, files, inbox                                           | pass                                                                                    |
| 27 Dec | Book: 12 fast rounds of opening and closing, swipes at 390x844                                      | pass, pictures reviewed                                                                 |
| 27 Dec | 420 page changes, fast icon switching, background tab and back                                      | no growth, no errors, see "Before and after"                                            |

Not measured: interaction delay (INP) in the field, real phones, Firefox, Safari, screen readers, real external services.

Known limits are in `HANDOFF.md`.
