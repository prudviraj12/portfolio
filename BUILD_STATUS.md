# Build status

Resume point for any session. The full approved brief is `Prudvi-Portfolio-Claude.md` (never served publicly).
Architecture contract: `docs/ARCHITECTURE.md`. Art direction contract: `docs/ART_DIRECTION.md`.

Status words used here: **working** (seen working in the running app), **locally tested** (automated or fixture test
passed on this machine), **untested**, **awaiting configuration** (needs an owner credential or file).

All milestones are implemented. The last session's work is in the working tree and waits for review and a commit.

## How to resume

1. Read this file, then `docs/ARCHITECTURE.md`, then the brief section for the milestone you are on.
2. `npm install` if `node_modules` is missing, then `npm run dev`.
3. Read `HANDOFF.md` for what is open. Update this file after each milestone.

## Decisions made

| Topic           | Decision                                                                                                                                                            | Why                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Framework       | Next.js 16.5 App Router, React 19.3, TypeScript 6.0 strict                                                                                                          | TypeScript 7 is not supported by typescript-eslint yet |
| Styling         | CSS Modules and global tokens                                                                                                                                       | Every project needs its own visual grammar             |
| 3D              | Three.js 0.188, React Three Fiber 9.8, GSAP 3.15 with ScrollTrigger, no smooth-scroll library                                                                       | Native scroll first                                    |
| Signature metal | Raymarched implicit surface. Each silhouette is a GLSL distance function baked to a small 3D texture, so any two forms blend, interrupt and reverse without popping | The brief asks for a shared implicit surface           |
| Database        | Drizzle ORM. PGlite on disk locally, PostgreSQL in production, one migration set                                                                                    | One SQL dialect for both                               |
| Assets          | Local private folder adapter, S3-compatible adapter for production                                                                                                  |                                                        |
| Auth            | Better Auth, email and password with sign-up disabled, owner allowlist, optional GitHub sign-in                                                                     | Maintained library, no public registration             |
| Git             | Local commits on main                                                                                                                                               | Left to the owner                                      |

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

## Missing inputs from the owner

- Certificate image or PDF files for each event.
- Finathon date.
- Exact expected graduation date (year 2029 is shown until then).
- Production domain, so canonical URLs can be absolute to it.
- Optional: GitHub token, LeetCode export, SMTP credentials, assistant API key, storage bucket.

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

Not measured: interaction delay (INP) in the field, real phones, Firefox, Safari, screen readers, real external services.
