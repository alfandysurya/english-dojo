// Keeps this device and the server in step. The device always works from its own copy; this only carries changes.
//
// Fetch first, then send. The server refuses rows from a device that has not seen everything yet (see
// supabase/migrations), so merging happens in one place only: here.
import { merge } from '../domain/merge';
import type { SyncedTable } from '../domain/model';
import { localRow, markAll, PROGRESS_TABLES, progressTables, type DojoDb, type LocalRow } from './db';

export interface RemoteRow { tbl: SyncedTable; key: string; /** null: deleted */ data: { updatedAt: number } | null; updated_at: number }
/** What the server can do. The real one is in supabase.ts. */
export interface Remote {
  pull(after: number): Promise<{ generation: number; rows: (RemoteRow & { seq: number })[] }>;
  push(rows: RemoteRow[], last: number, generation: number): Promise<{ behind: true } | { behind: false; seq: number }>;
  startGeneration(): Promise<number>;
}

const BATCH = 500;
const everything = (db: DojoDb) => [...progressTables(db), db.local, db.outbox];
/** A backup was restored while a sync was running. The sync starts over, because the backup replaces everything. */
class Restored extends Error {}
const stopIfRestored = async (db: DojoDb) => { if ((await localRow(db)).restored) throw new Restored(); };
const patch = async (db: DojoDb, p: Partial<LocalRow>) => { await db.local.put({ ...(await localRow(db)), ...p }); };

async function receive(db: DojoDb, rows: (RemoteRow & { seq: number })[]): Promise<void> {
  await db.transaction('rw', everything(db), async () => {
    await stopIfRestored(db);
    for (const { tbl, key, data, updated_at } of rows) {
      if (!PROGRESS_TABLES.includes(tbl)) continue; // from a newer version of the app
      const table = db.table(tbl);
      const mark = await db.outbox.get([tbl, key]);
      const mine = mark && await table.get(key);
      if (mark && data && mine) {
        const both = merge(tbl, mine, data);
        await table.put(both); // stays marked: the server needs the result too
      } else if (!mark || updated_at > mark.at) { // nothing of ours, or one side deleted it: the later one counts
        await (data ? table.put(data) : table.delete(key));
        if (mark) await db.outbox.delete([tbl, key]);
      }
    }
    await patch(db, { cursor: rows.at(-1)!.seq });
  });
}

async function fetchAll(db: DojoDb, remote: Remote): Promise<void> {
  for (;;) {
    const { cursor = 0, generation = 0 } = await localRow(db);
    const page = await remote.pull(cursor);
    if (page.generation !== generation) {
      await db.transaction('rw', everything(db), async () => {
        await stopIfRestored(db);
        // Higher: a backup was restored on another device, and replaces everything here.
        // Lower: the server lost its copy, so this device sends everything again.
        if (page.generation > generation) for (const t of [...progressTables(db), db.outbox]) await t.clear();
        else await markAll(db);
        await patch(db, { generation: page.generation, cursor: 0 });
      });
    } else if (page.rows.length) await receive(db, page.rows);
    else return;
  }
}

/** One full sync. Throws when the server can't be reached or refuses; nothing is lost then. */
export async function syncOnce(db: DojoDb, remote: Remote, now: () => number): Promise<void> {
  try { await run(db, remote, now); } catch (e) {
    if (!(e instanceof Restored)) throw e;
    await run(db, remote, now);
  }
}
async function run(db: DojoDb, remote: Remote, now: () => number): Promise<void> {
  if ((await localRow(db)).restored) {
    const generation = await remote.startGeneration();
    await patch(db, { generation, cursor: 0, restored: false });
  }
  await fetchAll(db, remote);
  for (let tries = 0; ;) {
    const marks = await db.outbox.limit(BATCH).toArray();
    if (!marks.length) break;
    const { cursor = 0, generation = 0 } = await localRow(db);
    const rows = await Promise.all(marks.map(async (m): Promise<RemoteRow> => {
      const data = (await db.table(m.table).get(m.key)) ?? null;
      return { tbl: m.table, key: m.key, data, updated_at: data?.updatedAt ?? m.at };
    }));
    const saved = await remote.push(rows, cursor, generation);
    if (saved.behind) {
      if (++tries > 5) throw new Error('Another device keeps saving at the same time');
      await fetchAll(db, remote);
      continue;
    }
    await db.transaction('rw', db.local, db.outbox, async () => {
      await stopIfRestored(db);
      for (const m of marks) if ((await db.outbox.get([m.table, m.key]))?.rev === m.rev) await db.outbox.delete([m.table, m.key]);
      await patch(db, { cursor: saved.seq });
    });
  }
  await patch(db, { syncedAt: now() });
}
