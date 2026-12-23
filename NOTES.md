# Where the build stands (23 Dec 2026)

Paused at Alfandy's request until the reusable design system is ready. Build every screen on it.

Written, but NOT yet type-checked, tested or run:
- `package.json` and lock file (React 19, Vite 8, Tailwind 4, Dexie 4, zod 4, supabase-js 2, Inter bundled), TypeScript settings.
- `src/domain/`: records (`model.ts`), all rule numbers with the unconfirmed ones marked PROPOSED (`rules.ts`), study days, seeded shuffle, mastery (`mastery.ts`).
- `content/units/`: a copy of the two draft units. The source is the lesson-content folder. All are `approved: false`.

Not started: answer checking, session builder, storage, sync, database script, content build, every screen, games, tests.
`package.json` already names scripts for files that don't exist yet.

Choices made here:
- A due date is a local date string, not a moment, so clock and time zone changes can't move it.
- The content build leaves out unapproved items. `content:drafts` includes them, for trying the app only.
- Unit titles come from the unit id, because the draft records have no title.
- The spec says units are YAML. The drafts are JSON in the same format, so the build should read JSON.
- Lesson answers are saved together when the lesson ends. Review answers are saved one by one.
