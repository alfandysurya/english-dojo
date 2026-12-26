// Export all progress to one JSON file, and restore it. A file with any bad part changes nothing.
import { z } from 'zod';
import { localRow, markAll, PROGRESS_TABLES, progressTables, type DojoDb } from './db';

const n = z.number().finite();
const int = z.number().int().min(0);
const date = z.string().regex(/^\d{4}-\d\d-\d\d$/);
const stage = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);
const card = z.strictObject({
  id: z.string(), itemId: z.string(), skill: z.enum(['recognize', 'recall']), stage, points: int.max(400), due: date,
  lapses: int, right: int, wrong: int, lastSeenAt: n.nullable(), lastDelta: n, lastShield: z.boolean(), lastSentence: z.string().optional(),
  extraDate: date.optional(), extraToday: int.optional(), updatedAt: n,
}).refine((c) => c.id === `${c.itemId}#${c.skill}`, 'the card id does not match its item')
  .refine((c) => (c.stage < 2 ? c.points < 100 : c.stage === 4 ? c.points >= 300 : Math.floor(c.points / 100) === c.stage - 1), 'the points do not match the stage');

const file = z.strictObject({
  app: z.literal('english-dojo'),
  version: z.literal(1),
  exportedAt: z.string(),
  tables: z.strictObject({
    cards: z.array(card),
    lessons: z.array(z.strictObject({ id: z.string(), finishedAt: n, accuracy: n.min(0).max(1), perfect: z.boolean(), placed: z.boolean().optional(), updatedAt: n })),
    answers: z.array(z.strictObject({
      id: z.string(), cardId: z.string(), at: n, mode: z.enum(['review', 'lesson', 'game']), right: z.boolean(), typed: z.string(), sentence: z.string().optional(),
      stageBefore: stage, delta: n, ms: n, disputed: z.boolean().optional(), updatedAt: n,
    })),
    activity: z.array(z.strictObject({
      id: z.string(), date, device: z.string(), lessonXp: int, gameXp: int, reviewsRight: int, reviewsDone: int, newItems: int, studyMs: n.min(0), goal: int, updatedAt: n,
    })),
    freezes: z.array(z.strictObject({ week: z.string(), date, updatedAt: n })),
    settings: z.array(z.strictObject({
      id: z.literal('me'), band: n.min(4).max(9), examDate: date.nullable(), pace: int, dailyGoal: int, accent: z.enum(['british', 'american']),
      placement: z.enum(['open', 'done']), bestMatch: n.nullable(), updatedAt: n,
    })).max(1),
  }),
});
export type BackupFile = z.infer<typeof file>;

export async function exportBackup(db: DojoDb, now: number): Promise<string> {
  const tables = await db.transaction('r', progressTables(db), async () =>
    Object.fromEntries(await Promise.all(PROGRESS_TABLES.map(async (t) => [t, await db.table(t).toArray()]))));
  return JSON.stringify({ app: 'english-dojo', version: 1, exportedAt: new Date(now).toISOString(), tables });
}

/** Reads and checks a file without changing anything, so the screen can say what it holds before replacing progress. */
export function readBackup(text: string): BackupFile {
  let json: unknown;
  try { json = JSON.parse(text); } catch { throw new Error('This file is not a backup: it could not be read.'); }
  if ((json as { app?: unknown } | null)?.app !== 'english-dojo') throw new Error('This file is not an English Dojo backup.');
  const r = file.safeParse(json);
  if (!r.success) throw new Error(`This backup is damaged at ${r.error.issues[0].path.join(' > ')}. Nothing was changed.`);
  return r.data;
}

export async function restoreBackup(db: DojoDb, backup: BackupFile): Promise<void> {
  await db.transaction('rw', [...progressTables(db), db.local, db.outbox], async () => {
    for (const t of PROGRESS_TABLES) {
      await db.table(t).clear();
      await db.table(t).bulkAdd(backup.tables[t]);
    }
    // The next sync puts this on the server in place of what is there.
    await db.outbox.clear();
    await markAll(db);
    await db.local.put({ ...(await localRow(db)), restored: true });
  });
}
