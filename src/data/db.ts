// Progress on this device. Its name starts with english-dojo because Nihongo Dojo shares the same web address.
import Dexie, { type DexieOptions, type EntityTable, type Table } from 'dexie';
import type { ActivityRow, AnswerRow, Card, FreezeRow, LessonRow, SettingsRow, SyncedTable } from '../domain/model';

/** One row per device. It never leaves the device. */
export interface LocalRow { id: 'local'; device: string }

export class DojoDb extends Dexie {
  cards!: EntityTable<Card, 'id'>;
  lessons!: EntityTable<LessonRow, 'id'>;
  answers!: EntityTable<AnswerRow, 'id'>;
  activity!: EntityTable<ActivityRow, 'id'>;
  freezes!: EntityTable<FreezeRow, 'week'>;
  settings!: EntityTable<SettingsRow, 'id'>;
  local!: EntityTable<LocalRow, 'id'>;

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
  }
}

/** The tables that hold progress: a backup covers these, and sync will later. */
export const PROGRESS_TABLES: SyncedTable[] = ['cards', 'lessons', 'answers', 'activity', 'freezes', 'settings'];
export const progressTables = (db: DojoDb): Table[] => PROGRESS_TABLES.map((t) => db.table(t));
