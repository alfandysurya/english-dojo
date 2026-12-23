# English Dojo

A phone-first app for memorizing IELTS vocabulary, collocations and grammar a little every day. Every item climbs from
New to Mastered by its own review schedule. Personal project, one learner.

**Not usable yet:** the rules, lesson data and on-device progress are here. The screens come next, then publishing.
Sign-in and sync between devices follow later. Until then progress stays on one device, with a backup file.

## Set up
Node 22.

```sh
npm install
npm run check
```

| Command | What it does |
| --- | --- |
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

Every number the rules use is in `src/domain/rules.ts`. The ones marked PROPOSED are not confirmed yet.

## Lessons
A unit is published only when every item in it has `"approved": true`. Item ids never change after that, because progress
is stored under them. The PDFs used to choose items must never be committed: keep them in `private/`, which git ignores.

`content/known.csv` (A1 and A2 words) does not exist yet. Until it does, the check that sentences use only known words is
skipped with a warning.
