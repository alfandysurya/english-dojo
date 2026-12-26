// Two devices changed the same record. Which one counts, or what the two make together.
import type { ActivityRow, Card, FreezeRow, LessonRow, SyncedTable } from './model';

interface Row { updatedAt: number }
const newer = <T extends Row>(a: T, b: T): T => (b.updatedAt > a.updatedAt ? b : a);

/** Gives the same result whichever device works it out, so both end up with the same record. */
export function merge(table: SyncedTable, a: Row, b: Row): Row {
  switch (table) {
    case 'cards': { // the one reviewed most recently
      const [x, y] = [a, b] as Card[];
      const gap = (y.lastSeenAt ?? 0) - (x.lastSeenAt ?? 0);
      return gap ? (gap > 0 ? y : x) : newer(x, y);
    }
    case 'lessons': { // the earliest finish and the best result
      const [x, y] = [a, b] as LessonRow[];
      const { placed: _, ...row } = newer(x, y);
      return { ...row, finishedAt: Math.min(x.finishedAt, y.finishedAt), accuracy: Math.max(x.accuracy, y.accuracy), perfect: x.perfect || y.perfect, ...(x.placed && y.placed && { placed: true }) } as LessonRow;
    }
    case 'freezes': return (b as FreezeRow).updatedAt < (a as FreezeRow).updatedAt ? b : a; // the first one recorded
    default: return newer(a as ActivityRow, b as ActivityRow);
  }
}
