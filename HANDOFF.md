# Handoff

Read this first if you are taking over. Last update: 27 December 2026.

## The vision

An interactive 3D portfolio for Vancha Prudviraj Reddy (Prudvi). One continuous piece of polished liquid metal becomes
the thing you are about to visit, and on each page it becomes something you can use. It has to feel extraordinary, not
like a template. Every project has its own composition, palette, motion and environment.

- `Prudvi-Portfolio-Claude.md` is the approved brief and the authority. `spec/spec2` is the second round of requests.
- `docs/ART_DIRECTION.md` says what each page is. If two pages would look alike with the colours removed, one is wrong.
- `docs/ARCHITECTURE.md` is the technical contract: stage, scenes, shader rules, CSS rules, server modules.
- `BUILD_STATUS.md` has the milestones and every measured result.
- `README.md` is for the owner: setup, dashboard, services, backups, deployment, checks. `docs/VERCEL.md` is about Vercel.

## Status

All seven milestones of the brief and all eight phases of `spec/spec2` are implemented and tested on this computer.
The second round is on `main` since 27 December 2026. Commit `e3c4689` holds an unfinished state of it with three type
errors and cannot be built. The commit after it can.

| Page or part        | What it does now                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------------------- |
| Home                | Metal that dents, leans, twists, comes apart and closes again. It can be taken and turned                  |
| Projects            | "Selected Work.", six metal tiles that light the wall in their colour, a cube that opens into six faces    |
| OPD Triage          | Heartbeat opens into a hospital hall and a queue, nurse confirms fictional patients                        |
| Gallery Organizer   | The visitor goes into the phone. Before and after slider, sorting table, archive check with a damaged file |
| Freelens AI         | The core opens like a flower, threads of light reach documents. Two agencies with separate memories        |
| Ledgerly            | A hall of paper piles. The coin becomes a scanner bar that lights a real receipt. Claim with roles         |
| CoalTrack AI        | The helmet passes overhead, the lamp is the visitor's. A mine to ride into, then a tunnel under the text   |
| Digital Xerox       | Cobalt poster, the metal is photocopied and unfolds into an order form. A press prints the visitor's order |
| About               | Card that flips and unfolds, photos that sort themselves, connections that light up, a real kick           |
| Skills              | Six liquid bodies with 22 skills, Python largest. Graph and list hold the same information                 |
| Achievements        | Trophy turns to gold dust that writes the timeline. No certificate is shown until the owner attaches one   |
| Education           | Hardcover book in real geometry. Pages are turned by the corner, by swipe, by button or by key             |
| Coding              | A window at night, a city with one building per day, calendar, languages, LeetCode, terminal with keyboard |
| Contact             | Envelope, Earth, letter. The paper plane flies only after the letter is stored                             |
| Dashboard, services | Drafts, files, inbox, statistics, assistant, page counts, PWA                                              |

## Open, in this order

1. **Owner:** AI-generated code needs human review and a security test. Do both for the second round before it is released.
2. **Owner:** Deployment Protection on Vercel covers the production address, so signed-out visitors see a sign-in page.
   The settings the site needs there are in `docs/VERCEL.md`.
3. **Owner:** certificates, Finathon date, graduation date, LeetCode numbers, production domain, optional keys.
4. Test with real services once there are keys: PostgreSQL, S3, SMTP over TLS, hosted model, GitHub token, HTTPS behind
   a proxy. All of them have only been tested against local stand-ins.
5. Test on real phones and in Firefox and Safari. Only Chrome with emulated phones was available.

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

## What changed for `spec/spec2`

- Engine: one loop that sleeps, own scroll measurement instead of ScrollTrigger, no leaked shader programs, morphs that
  continue from the present state, a governor that gives quality back, elastic metal. Files: `src/stage`.
- Rooms: `src/stage/Backdrop.tsx` and one picture per page in `src/scenes`.
- New: `src/scenes/education/{binding,paper}.ts` and `src/features/education/{volume,useHand}.ts` (the book),
  `src/scenes/coding/{Evening,Keyboard}.tsx`, `src/features/projects/ledgerly/Hall.tsx`,
  `src/features/projects/digital-xerox/Learned.tsx`, `src/stage/print.ts`, `docs/VERCEL.md`, `tests/e2e/endurance.mjs`.
- Statistics no longer need a database: `src/server/stats.ts`.
- The dock leaves while somebody reads on: `src/components/shell/useDockAway.ts`.
- Found on the way, both fixed with a test: leaving OPD Triage at the wrong moment could end in an endless loop
  (`src/features/projects/opd-triage/route.ts`), and a page of the book that was held still and let go was thrown over
  (`src/features/education/leaves.ts`).

## Known limits

- `next build` with `NEXT_DIST_DIR=.next-admin` reformats `tsconfig.json`. Copy it first and put it back.
- The development server warns about preloaded CSS of the 404 page. It comes from Next.js and is harmless.
- `gallery_manager` is not public, so Gallery Organizer has no source link.
- With `TRUST_PROXY` off all visitors share one rate limit, also for signing in. Set it when one proxy is in front.
- Offline mode exists only in production builds.
- The first visit to a page compiles its shaders. On a cold start the room can appear one to two seconds after the words.
- While somebody scrolls through a page for the very first time, Chrome compiles its own programs for gradients and
  masks. That can take single frames of 100 to 330 ms. It keeps them, so it does not happen again. Showing samples of
  every kind at the start was tried: it removed half of them and cost half a second instead.
- LeetCode has no official public API and its terms do not allow automated reading. The owner enters the numbers.

## Commands

See "Checks" in `README.md`. In short: `npm run typecheck`, `lint`, `format:check`, `test`, `build`, then
`e2e:projects`, `e2e:sections`, `e2e:access`, `e2e:site`, `e2e:sweep`, `e2e:admin`, `e2e:endurance`.

## Instructions for the next agent

1. Run `git status` and `git log --oneline -5`. Never reset, stash or discard. Never force-push. Commit only if the owner
   asks.
2. Read the brief section, then the page in `docs/ART_DIRECTION.md`, then `docs/ARCHITECTURE.md`, "Building a page".
3. Look at the page in a real browser with a GPU before and after a change: 1440x900, 390x844, reduced motion, and with
   `?stage=static`.
4. Run types, lint, formatting and the tests of the part you changed. Update this file and `BUILD_STATUS.md`.
5. Do not claim a check that you did not run.
