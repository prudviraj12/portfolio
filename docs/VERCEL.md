# Running this site on Vercel

What the site needs on Vercel, what each missing setting costs, and how to check the result. This file names settings
only. Values belong in Vercel under Project, Settings, Environment Variables, never in the repository.

## Why the Coding page was broken

Vercel gives a function a read-only file system, apart from a temporary folder. Without `DATABASE_URL` the site keeps
its database in `./data`, which cannot be written there. The old statistics code treated a missing database as the end
of the road: it returned before it asked GitHub, so the page had no numbers at all and showed large error messages.

The statistics no longer depend on a database:

1. GitHub's official API is read on the server, without a token if there is none.
2. The answer stays in the shared cache of Next.js for three hours and is refreshed behind the visitor's back.
3. When GitHub does not answer, the last good copy is shown with its own date.
4. The copy in `src/content/stats/github.json` is the last resort. `npm run stats:snapshot` renews it before a release.

LeetCode has no official public API, and its terms do not allow automated reading. The site therefore never reads it.
The numbers appear once they are entered in the dashboard under Statistics, or in `src/content/stats/leetcode.json`.
Until then the page says so in one sentence and links to the profile.

## Settings

"Required" means that the feature stays off without it. The public pages work with none of these.

| Setting                                                                                       | Needed for                                   | Without it                                                                  |
| --------------------------------------------------------------------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------- |
| `SITE_URL`                                                                                    | Links in previews, sitemap, sign-in          | They point to `http://localhost:3000`. **Set this one first.**              |
| `DATABASE_URL`                                                                                | Contact inbox, dashboard, edits, page counts | The contact form offers an email link instead, and the dashboard stays shut |
| `AUTO_MIGRATE`                                                                                | Tables on the first start                    | Run `npm run db:migrate` against the database yourself                      |
| `BETTER_AUTH_SECRET`, `OWNER_EMAILS`                                                          | Signing in to the dashboard                  | Nobody can sign in                                                          |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`                                                    | Signing in with GitHub                       | The other way to sign in still works                                        |
| `ASSET_STORAGE` = `s3`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`  | Uploading certificates                       | Uploads fail, because local files do not last on Vercel                     |
| `S3_ENDPOINT`                                                                                 | A provider other than Amazon                 | Amazon S3 is used                                                           |
| `TRUST_PROXY` = `on`                                                                          | Rate limits for each visitor                 | All visitors share one limit. Vercel is the single proxy, so `on` is right  |
| `SMTP_HOST`, `SMTP_FROM`, `CONTACT_NOTIFY_TO` (and `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`) | An email for each new message                | Messages are only stored                                                    |
| `GITHUB_TOKEN`                                                                                | All contributions instead of public commits  | Public commits are counted, and the page says that                          |
| `GITHUB_LOGIN`                                                                                | Another GitHub account                       | `prudviraj12`                                                               |
| `ASSISTANT_API_KEY`, `ASSISTANT_MODEL`, `ASSISTANT_DAILY_LIMIT`                               | Answers from a language model                | The assistant answers from the text of the site                             |
| `ANALYTICS` = `on`                                                                            | Counting page views, needs the database      | Nothing is counted                                                          |

`DATA_DIR` is for a server of your own and has no use on Vercel.

Notes on safety:

- Give the database user rights on this one database only. Use the pooled address of the provider, because every
  function opens its own connection.
- Give the S3 key rights on this one bucket only, and keep the bucket private.
- Create `GITHUB_TOKEN` without any permissions. It is only there for the rate limit and the contribution calendar.
- Use other secrets for Preview than for Production, and mark them as sensitive.

## The smallest useful setup

`SITE_URL`, `DATABASE_URL`, `AUTO_MIGRATE`, `BETTER_AUTH_SECRET`, `OWNER_EMAILS` and `TRUST_PROXY`. With these the public
site, the contact inbox and the dashboard work. Email, uploads, analytics and the assistant can follow one by one.

## Who can open the site

Deployment Protection decides that. While Vercel Authentication covers the production address, signed-out visitors are
sent to a Vercel sign-in page and never see the site. Check Project, Settings, Deployment Protection.

## Checking a release

Use a preview deployment and the usual review before anything goes to production.

1. `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass on the branch.
2. `/coding` shows numbers with a date. `/api/stats` answers with status 200 and a `github` entry that is not `null`.
3. `/contact` with a database: a test message arrives in the dashboard. Without: the form offers the email link.
4. `/admin` asks for a sign-in, and an address that is not in `OWNER_EMAILS` is refused.
5. The overview of the dashboard lists what still needs attention.

## What cannot work there

- Files written by the site do not last. Everything that has to last goes to the database or to S3.
- The limits against abuse live in the database when there is one. Without it each function counts for itself.
