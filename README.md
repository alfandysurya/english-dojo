# English Dojo

A phone-first app for memorizing IELTS vocabulary, collocations and grammar a little every day. Every item climbs from
New to Mastered by its own review schedule. Personal project, one learner.

It works without an account. Progress stays on one device, with a backup file in Settings. Sign-in and sync between
devices follow later.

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
| `src/data/` | Progress on the device and backup. The only code that writes progress |
| `src/ui/`, `tokens/` | The Hatch design system, kept apart so a new version can be copied over it |
| `src/app/` | The app's frame, its own styles (`app.css`), and parts shared by several screens |
| `src/pages/`, `src/session/`, `src/games/` | The four tabs and item cards; lessons, reviews and placement; the three games |

Every number the rules use is in `src/domain/rules.ts`. The ones marked PROPOSED are not confirmed yet.

## Lessons
A unit is published only when every item in it has `"approved": true`. Item ids never change after that, because progress
is stored under them. The PDFs used to choose items must never be committed: keep them in `private/`, which git ignores.

`content/known.csv` (A1 and A2 words) does not exist yet. Until it does, the check that sentences use only known words is
skipped with a warning.

## Design system
`src/ui` is a copy of the Hatch template with two changes: its settings are saved under `english-dojo-ui`, because this app
shares its web address with Nihongo Dojo, and the optional Tailwind file is left out. To bring in a new version, copy its
`src/ui` and `tokens/tokens.json` over these, put the first change back (`KEY` in `src/ui/prefs.ts`), and run
`npm run tokens`. Everything specific to English Dojo is in `src/app/app.css`.

## Publishing
Every merge to `main` publishes the app once this is set up in the repository: Settings > Pages > Source: GitHub Actions,
and a repository variable `PUBLISH` with the value `on`. A new version waits until no lesson, review or game is open.
