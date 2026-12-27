# Prudvi

An interactive portfolio for Vancha Prudviraj Reddy. One piece of liquid metal becomes whatever you are about to visit,
and every project has a world of its own.

The site is complete without 3D, without sound and without scripts. 3D, motion and sound are added on top.

## Start it on Windows

You need [Node.js](https://nodejs.org) 22.12 or newer. In PowerShell, inside this folder:

```powershell
npm install
npm run dev
```

Open <http://localhost:3000>. Nothing has to be configured for the public site. A local database is created in `data` on
the first visit.

To see it the way visitors will:

```powershell
npm run build
npm start
```

## Open the dashboard

The dashboard at `/admin` stays closed until you set it up. There is no registration and no default password.

1. Copy the settings file:

   ```powershell
   Copy-Item .env.example .env.local
   ```

2. Make a secret and put it into `.env.local` as `BETTER_AUTH_SECRET`:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

3. Set `OWNER_EMAILS` in the same file to your own address.
4. Stop the site if it is running, then create your account. The password is asked for and never shown:

   ```powershell
   npm run owner:create
   ```

5. Start the site again and sign in at <http://localhost:3000/admin>.

`npm run owner:password` sets a new password and signs you out everywhere. Never commit `.env.local`.

## Change what the site says

Everything you read on the site can be edited in the dashboard, under **Portfolio** and **Personal copy**. Saving makes a draft that only you can see. **Preview**
shows the site with your drafts, **Publish** makes them public. Unpublishing a project or an event removes it.
Unpublishing your profile brings back the original text.

### Add a certificate

1. Open **Files** and upload the image or PDF. It stays private.
2. Open the event under **Events**, attach the file and describe it in the alternative text.
3. Publish the event. Only then can visitors open the file.

### Add LeetCode numbers

LeetCode offers no public interface for them. Enter your numbers under **Statistics**. The page says that they come from
you and when. GitHub numbers are read from the official API every three hours, also without a database.
`npm run stats:snapshot` renews the copy that is shown when GitHub does not answer.

## Optional services

Every setting is explained in `.env.example`. Without them the site says honestly what is missing.

| What                       | Settings                                       | Without it                                           |
| -------------------------- | ---------------------------------------------- | ---------------------------------------------------- |
| Public address             | `SITE_URL`                                     | Links in previews and the sitemap point to localhost |
| PostgreSQL                 | `DATABASE_URL`                                 | A local database in `data`                           |
| Private bucket for uploads | `ASSET_STORAGE=s3` and the `S3_` settings      | Uploads stay in `data/assets`                        |
| Email about new letters    | `SMTP_` settings, `CONTACT_NOTIFY_TO`          | Letters are stored and wait in the dashboard         |
| All GitHub contributions   | `GITHUB_TOKEN`, a token without any permission | The city shows public commits                        |
| Assistant with a model     | `ASSISTANT_API_KEY`, `ASSISTANT_MODEL`         | It finds passages in the published text              |
| Page counts                | `ANALYTICS=on`                                 | Nothing is counted                                   |

**Before you switch on the assistant model:** questions are then sent to the model provider, and the page tells visitors
so. Check whether you need consent where you live. Page counts store a path, a day and a number, nothing about visitors.

## Back up and restore

Stop the site first when you use the local database.

```powershell
npm run backup                                # writes to backups\<time>
npm run restore -- backups\<time>             # into an empty database
npm run restore -- backups\<time> --replace   # replaces what is there, after asking
```

Backups contain letters from visitors. Keep them private. Files in an S3 bucket have to be backed up separately.

## Put it online

The site needs a Node.js server. It cannot be exported as plain files.

- **One server of your own.** Run `npm run build` and `npm start` behind a proxy with HTTPS. Keep the `data` folder on a
  disk that survives restarts and run one process only. Set `TRUST_PROXY=on` if exactly one proxy sets `X-Forwarded-For`.
- **A host without a permanent disk.** Set `DATABASE_URL` to PostgreSQL and `ASSET_STORAGE=s3` to a private bucket.
  Run `npm run db:migrate` and `npm run db:seed` once, and `db:migrate` after every update.

**Vercel** is a host without a permanent disk. `docs/VERCEL.md` lists every setting, what is missing without it and how to
check a release.

In both cases set `SITE_URL` to the public address. Publish through your normal release process: review the changes, run
the checks below, try them on a test address, then release. Large parts of this code were written with AI assistance, so
a person has to review it and a security test has to pass before it is merged or published.

## Checks

```powershell
npm run typecheck
npm run lint
npm run format:check
npm test                 # rules, server and dashboard, about two minutes
```

These need Google Chrome and a running site:

```powershell
npm run e2e:projects                 # plays all six demonstrations, by mouse and by touch
npm run e2e:projects -- ledgerly     # only one of them
npm run e2e:sections                 # card, skills, book, exhibition, terminal
npm run e2e:access                   # accessibility rules on every page
npm run e2e:site                     # home to projects and back, history, sound, previews, offline
npm run e2e:sweep                    # every page in six window sizes
npm run e2e:admin                    # starts its own site with throwaway data
npm run e2e:endurance                # does the site get slower or heavier the longer somebody stays
```

They use <http://localhost:3000>. Set `$env:TEST_URL` for another port. Offline mode is only tested against
`npm start`, because the development server has no service worker. No test sends email or touches your data.

## Pictures

All pictures are made by scripts in this folder and can be made again:

```powershell
node scripts/posters/render.mjs   # stills of the metal and app icons
node scripts/photos/render.mjs    # the ten sample photos
node scripts/xerox/render.mjs     # the printed documents
```

## Where things are

`HANDOFF.md` is the place to continue from. `docs/ARCHITECTURE.md` explains how the parts work together,
`docs/ART_DIRECTION.md` what each page should be, and `BUILD_STATUS.md` what was tested and how. Fonts, data and software
by others are listed on the site under Credits.
