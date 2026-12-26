# Handoff

Read this first if you are taking over. Last update: 26 December 2026, 21:30 IST.

## The vision

An interactive 3D portfolio for Vancha Prudviraj Reddy (Prudvi). One continuous piece of polished liquid metal becomes
the thing you are about to visit, and on each page it becomes something you can use. It has to feel extraordinary, not
like a template. Every project has its own composition, palette, motion and environment.

- `Prudvi-Portfolio-Claude.md` is the approved brief and the authority.
- `docs/ART_DIRECTION.md` says what each page is. If two pages would look alike with the colours removed, one is wrong.
- `docs/ARCHITECTURE.md` is the technical contract: stage, scenes, shader rules, CSS rules, server modules.
- `BUILD_STATUS.md` has the milestones and every measured result.
- `README.md` is for the owner: setup, dashboard, services, backups, deployment, checks.

## Status

All seven milestones of the brief are implemented and tested on this computer. Nothing is committed since `3e0beb8`:
**the work of the last session is in the working tree and waits for the owner to review and commit it.**

| Page or part        | What it does now                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------------------- |
| Home, projects cube | Metal intro, morphing previews, cube that opens into six faces                                             |
| OPD Triage          | Heartbeat opens into a queue, nurse confirms fictional patients                                            |
| Gallery Organizer   | The visitor goes into the phone. Before and after slider, sorting table, archive check with a damaged file |
| Freelens AI         | The core opens like a flower, threads of light reach documents. Two agencies with separate memories        |
| Ledgerly            | The coin becomes a scanner bar that lights a real receipt. Claim with roles, returns and overrides         |
| CoalTrack AI        | The helmet passes overhead, the lamp is the visitor's. Computed mine with seven sensors and five roles     |
| Digital Xerox       | Cobalt poster, the metal is photocopied and unfolds into an order form. Print desk with queue and token    |
| About               | Card that flips and unfolds, photos that sort themselves, connections that light up, a real kick           |
| Skills              | Six liquid bodies with 22 skills, Python largest. Graph and list hold the same information                 |
| Achievements        | Trophy turns to gold dust that writes the timeline. No certificate is shown until the owner attaches one   |
| Education           | Cloth-bound book with bending pages, readable as text                                                      |
| Coding              | A city with one building per day from public commits, calendar, languages, LeetCode, terminal              |
| Contact             | Envelope, Earth, letter. The paper plane flies only after the letter is stored                             |
| Dashboard, services | Reviewed independently. Drafts, files, inbox, statistics, assistant, page counts, PWA                      |

## Open, in this order

1. **Owner:** review and commit. AI-generated code needs human review and a security test before it is merged.
2. **Owner:** certificates, Finathon date, graduation date, LeetCode numbers, production domain, optional keys.
3. Test with real services once there are keys: PostgreSQL, S3, SMTP over TLS, hosted model, GitHub token, HTTPS behind
   a proxy. All of them have only been tested against local stand-ins.
4. Test on real phones and in Firefox and Safari. Only Chrome with emulated phones was available.
5. Ideas, not defects: a copy link button on projects, a hosted preview for reviewers.

## Decisions worth knowing

- HTML first. The canvas is fixed behind the page, HTML is always in front and complete without scripts.
- The metal is a raymarched distance field baked to small 3D textures. Do not replace it with meshes.
- Only `src/stage/runtime/stage.ts` starts transitions. The newest instruction wins, nothing queues.
- Scenes read the page and not the other way round: places, words and states come from the DOM or a tiny store.
- Rules of every demonstration live in a module without React and have unit tests in `tests/unit/pages`.
- Direct3D compiles shaders slowly. Follow "Shaders" in `docs/ARCHITECTURE.md` or the page freezes for seconds.
- CSS Modules and tokens only. No Tailwind, no component library, no smooth-scroll library.
- All copy comes from `src/content/seed` and can be edited in `/admin`. The seed never overwrites the owner's edits.
- Statistics come only from GitHub's official API or from the owner. Without a token the city counts public commits.
- Nothing may be invented: no results, clients, dates, certificates or statistics. Demonstrations say what they are.

## What changed in the last session

- New: `src/features/projects/{gallery-organizer,freelens-ai,ledgerly,coaltrack-ai,digital-xerox}` and their scenes,
  `src/features/{about,skills,coding}` and their scenes, `src/scenes/education`, `src/server/preview.tsx`,
  `scripts/{photos,xerox}`, `tests/unit/pages`, `tests/e2e/access.mjs`.
- Changed: Contact, Achievements, Education, menu, theme fields `room` and `quiet`, anchor option `steady`.
- Removed because nothing used them: the shared template `Story` with `useOpening`, `src/server/calendar.ts`,
  `public/media/og`.
- Server: 12 defects fixed with tests, listed in `BUILD_STATUS.md`.

## Known limits

- `next build` with `NEXT_DIST_DIR=.next-admin` reformats `tsconfig.json`. Copy it first and put it back.
- The development server warns about preloaded CSS of the 404 page. It comes from Next.js and is harmless.
- `gallery_manager` is not public, so Gallery Organizer has no source link.
- With `TRUST_PROXY` off all visitors share one rate limit, also for signing in. Set it when one proxy is in front.
- Offline mode exists only in production builds.
- CoalTrack runs at about 48 frames per second on integrated Intel graphics while riding, the other seven
  measured pages at 60 or more.
  The quality governor lowers its resolution if that lasts. `src/scenes/coaltrack-ai/rock.ts` is the place to save time.

## Commands

See "Checks" in `README.md`. In short: `npm run typecheck`, `lint`, `format:check`, `test`, `build`, then
`e2e:projects`, `e2e:sections`, `e2e:access`, `e2e:site`, `e2e:sweep`, `e2e:admin`.

## Instructions for the next agent

1. Run `git status` and `git log --oneline -5`. Never reset, stash or discard. Never force-push. Commit only if the owner
   asks.
2. Read the brief section, then the page in `docs/ART_DIRECTION.md`, then `docs/ARCHITECTURE.md`, "Building a page".
3. Look at the page in a real browser with a GPU before and after a change: 1440x900, 390x844, reduced motion, and with
   `?stage=static`.
4. Run types, lint, formatting and the tests of the part you changed. Update this file and `BUILD_STATUS.md`.
5. Do not claim a check that you did not run.
