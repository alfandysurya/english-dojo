# English Dojo

A phone-first app for memorizing IELTS vocabulary, collocations and grammar a little every day. Every item climbs from
New to Mastered by its own review schedule. Personal project for a few invited people.

The published app asks for an email and password and lets in only the emails on a list kept in Supabase. Each account has its own
progress. It is saved on the device first, so studying works offline, and syncs between that account's devices.

## Set up
Node 22.

```sh
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app on this computer, unapproved units included |
| `npm run build` | Builds what gets published, approved units only |
| `npm run build:trial` | Builds the whole app as one page, `dist-trial/index.html`, for looking at it before publishing |
| `npm run e2e` | Walks through the built app in Chromium: lessons, reviews, games, backup, screen sizes, offline. Needs Playwright. `SHOTS=folder` saves screenshots |
| `npm run e2e:account` | The same for signing in, sync, and two people on one device, against a stand-in for Supabase |
| `npm run test:db` | Runs the database script and checks its access rules on a temporary local PostgreSQL. Not as root |
| `npm run tokens` | Applies changes to `tokens/tokens.json` and checks the colours for contrast |
| `npm run content` | Checks the lessons and builds the approved units into `public/content/` |
| `npm run content:drafts` | The same with unapproved units, for trying them on this computer |
| `npm run content:ids` | Records newly approved ids, so none can disappear later |
| `npm test` | Runs the tests |
| `npm run check` | Lessons, types, lint and tests: what every pull request must pass |

## Where things are

| Folder | Holds |
| --- | --- |
| `content/units/` | One JSON file per unit: the source of all lessons |
| `scripts/content/` | The lesson checks and the build |
| `src/domain/` | Rules only: mastery, answer checking, questions, path, streak. Nothing here imports from other `src` folders, and every function is given the time |
| `src/data/` | Progress on the device, backup, sync and the connection to Supabase. The only code that writes progress |
| `supabase/` | The database script, with its access rules, and its test |
| `src/ui/`, `tokens/` | The Hatch design system, kept apart so a new version can be copied over it |
| `src/app/` | The app's frame, its own styles (`app.css`), and parts shared by several screens |
| `src/pages/`, `src/session/`, `src/games/` | The four tabs and item cards; lessons, reviews and placement; the three games |

Every number the rules use is in `src/domain/rules.ts`. The ones marked PROPOSED are not confirmed yet.

## Lessons
A unit is published only when every item in it has `"approved": true`. Item ids never change after that, because progress
is stored under them. The PDFs used to choose items must never be committed: keep them in `private/`, which git ignores.

`content/known.csv` (A1 and A2 words) does not exist yet. Until it does, the check that sentences use only known words is
skipped with a warning.

## Sign-in and sync
`.env.production` holds the Supabase address (`VITE_SUPABASE_URL`) and its public key (`VITE_SUPABASE_KEY`). Both are public by
design: the rules in `supabase/migrations` protect the data. Without them, as in `npm run dev`, there is no sign-in and
progress stays on the device.

To set up a new Supabase project:
1. Run `supabase/migrations/0001_sign_in_and_sync.sql` in its SQL editor.
2. Add each person there, never in this repository: `insert into public.ed_allowed_emails (email) values ('you@example.com');`
   Deleting an email shuts that person out at once.
3. Make each account under Authentication > Users > Add user, with "Auto Confirm User" on. The app has no sign-up and no
   "forgot password": Supabase's own mail service only writes to members of the Supabase organization. New passwords are
   set in Supabase too.
4. Keep "Confirm email" on under Authentication > Sign In / Providers > Email. Without it, someone could register a listed
   email that has no account yet.
5. Put the address and the publishable key in `.env.production`.

When two devices changed the same record, `src/domain/merge.ts` decides. Restoring a backup replaces the progress on all of
that account's devices.

## Design system
`src/ui` is a copy of the Hatch template with two changes: its settings are saved under `english-dojo-ui`, because this app
shares its web address with Nihongo Dojo, and the optional Tailwind file is left out. To bring in a new version, copy its
`src/ui` and `tokens/tokens.json` over these, put the first change back (`KEY` in `src/ui/prefs.ts`), and run
`npm run tokens`. Everything specific to English Dojo is in `src/app/app.css`.

## Publishing
Every merge to `main` publishes the app once this is set up in the repository: Settings > Pages > Source: GitHub Actions,
and a repository variable `PUBLISH` with the value `on`. A new version waits until no lesson, review or game is open.
