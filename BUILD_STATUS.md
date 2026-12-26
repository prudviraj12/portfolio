# Build status

Resume point for any session. The full approved brief is `Prudvi-Portfolio-Claude.md` (never served publicly).
Architecture contract: `docs/ARCHITECTURE.md`. Art direction contract: `docs/ART_DIRECTION.md`.

Status words used here: **working** (seen working in the running app), **locally tested** (automated or fixture test
passed on this machine), **untested**, **awaiting configuration** (needs an owner credential or file).

In progress on main from 9c48a87. Clean handoff. Tasks below track verification. Five custom projects and four sections in parallel with admin, contact, coding and shell.

## How to resume

1. Read this file, then `docs/ARCHITECTURE.md`, then the brief section for the milestone you are on.
2. `npm install` if `node_modules` is missing, then `npm run dev`.
3. Continue from the first unchecked line below. Update this file after each milestone.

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
- [x] Achievements (gold dust prototype works in `src/scenes/achievements`): trophy, particle timeline, exhibition, certificate dialogs
- [x] Education: hardcover book, bending pages, Next and Previous, countdown when dated
- [x] Coding: contribution city, legend, focusable calendar, 2D heatmap, LeetCode, terminal
- [x] Contact: envelope to Earth, Hyderabad marker, IST clock, form, paper plane

Chrome checked all six demos and section controls. City uses an intercepted calendar only in tests. The exact graduation date and actual certificates are still pending.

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

Isolated PGlite + Chrome passed admin round trip, asset revocation, inbox and contact. Loopback SMTP, model and S3 mocks and GitHub downtime tests passed. External providers and live PostgreSQL require configuration.

## Milestone 5. Supporting features

- [ ] Sound: synthesised, silent by default, remembered, fades, pauses in background
- [ ] Easter eggs: football game, secret terminal replies, Konami, developer overlay, metal playground
- [ ] SEO: titles, descriptions, canonicals, sitemap, robots, JSON-LD, Open Graph images, favicon
- [ ] Animated 404 with Home and Projects links
- [ ] Aggregate analytics with off switch
- [ ] PWA: manifest, icons, offline shell and notice, update handling

## Milestone 6. Verification

- [ ] Format, lint, types, unit, build, browser tests
- [ ] Viewports 360x800, 390x844, 768x1024, 1440x900, 1920x1080
- [ ] Touch, mouse, keyboard, reduced motion, slow network, no WebGL, history, interrupted transitions, project switching
- [ ] Measured performance with conditions stated

## Milestone 7. Handover

- [ ] README with PowerShell setup, tests, owner account, certificates, content, providers, backups, deployment
- [ ] Preview left running, summary delivered

## Missing inputs from the owner

- Certificate image or PDF files for each event.
- Finathon date.
- Exact expected graduation date (year 2029 is shown until then).
- Production domain, so canonical URLs can be absolute to it.
- Optional: GitHub token, LeetCode export, SMTP credentials, assistant API key, storage bucket.

## Test results

Development build on an i5-12450HX with an RTX 3050 and Chrome, headless with the GPU. Laboratory numbers, not field data.

| When   | What                                                           | Result                                                         |
| ------ | -------------------------------------------------------------- | -------------------------------------------------------------- |
| 26 Dec | Types and lint for public code                                 | pass                                                           |
| 26 Dec | Cold compile of the metal shader                               | 812 ms, off the main thread                                    |
| 26 Dec | Frame gaps while travelling home, cube, OPD and back           | median 13.8 to 13.9 ms, worst 55 to 194 ms (development build) |
| 26 Dec | Hydration under reduced motion, `/` and `/projects/opd-triage` | no mismatch                                                    |
