// Progress on this device. Its name starts with english-dojo because Nihongo Dojo shares the same web address.
import Dexie, { type DexieOptions, type EntityTable, type Table, type Transaction } from 'dexie';
import type { ActivityRow, AnswerRow, Card, FreezeRow, LessonRow, SettingsRow, SyncedTable } from '../domain/model';

/** One row per device. It never leaves the device. */
export interface LocalRow {
  id: 'local';
  device: string;
  /** The account this progress belongs to. Missing until someone signs in. */
  owner?: string;
  /** How far this device has fetched, and in which generation: restoring a backup starts a new one. */
  cursor?: number;
  generation?: number;
  /** A backup was restored here and has not reached the server yet. */
  restored?: boolean;
  syncedAt?: number;
}
/** A record that changed here and has not been sent yet. `rev` tells whether it changed again while it was on its way. */
export interface OutboxRow { table: SyncedTable; key: string; at: number; rev: string }

export class DojoDb extends Dexie {
  cards!: EntityTable<Card, 'id'>;
  lessons!: EntityTable<LessonRow, 'id'>;
  answers!: EntityTable<AnswerRow, 'id'>;
  activity!: EntityTable<ActivityRow, 'id'>;
  freezes!: EntityTable<FreezeRow, 'week'>;
  settings!: EntityTable<SettingsRow, 'id'>;
  local!: EntityTable<LocalRow, 'id'>;
  outbox!: Table<OutboxRow, [SyncedTable, string]>;

  constructor(name = 'english-dojo', options?: DexieOptions) {
    super(name, options);
    // Changing this layout needs a new version number with an upgrade step. Never edit a version that shipped.
    this.version(1).stores({
      cards: 'id, itemId, due',
      lessons: 'id',
      answers: 'id, cardId, at',
      activity: 'id, date',
      freezes: 'week',
      settings: 'id',
      local: 'id',
    });
    // Progress from before there was sync still has to be sent, all of it.
    this.version(2).stores({ outbox: '[table+key]' }).upgrade((tx) => markAll(this, tx));
  }
}

/** Marks everything saved here as not sent yet. */
export async function markAll(db: DojoDb, tx: Pick<Transaction, 'table'> = db): Promise<void> {
  for (const table of PROGRESS_TABLES) {
    const rows = await tx.table(table).toArray();
    await tx.table('outbox').bulkPut(rows.map((r): OutboxRow => ({ table, key: keyOf(table, r), at: r.updatedAt, rev: crypto.randomUUID() })));
  }
}
export const keyOf = (table: SyncedTable, row: { id?: string; week?: string }): string => (table === 'freezes' ? row.week! : row.id!);

/** The tables that hold progress: a backup and sync cover these. */
export const PROGRESS_TABLES: SyncedTable[] = ['cards', 'lessons', 'answers', 'activity', 'freezes', 'settings'];
export const progressTables = (db: DojoDb): Table[] => PROGRESS_TABLES.map((t) => db.table(t));

/** This device's own row, made on first use. */
export async function localRow(db: DojoDb): Promise<LocalRow> {
  const row = await db.local.get('local');
  if (row) return row;
  const made: LocalRow = { id: 'local', device: crypto.randomUUID().slice(0, 8) };
  await db.local.put(made);
  return made;
}

/** Opens this account's progress. The first account to sign in on a device takes over what is already there; any other gets its own. */
export async function openFor(owner: string, name = 'english-dojo'): Promise<DojoDb> {
  const main = new DojoDb(name);
  const mine = await main.transaction('rw', main.local, async () => {
    const local = await localRow(main);
    if (!local.owner) await main.local.put({ ...local, owner });
    return !local.owner || local.owner === owner;
  });
  if (mine) return main;
  main.close();
  const own = new DojoDb(`${name}-${owner}`);
  await own.transaction('rw', own.local, async () => { await own.local.put({ ...(await localRow(own)), owner }); });
  return own;
}
