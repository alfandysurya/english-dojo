// The learner's records, kept up to date for every screen.
import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Store } from '../data/store';
import type { Content } from '../domain/content';
import { itemStage, orderDue } from '../domain/mastery';
import { cardId, type ActivityRow, type Card, type SettingsRow, type Stage } from '../domain/model';
import { goalDates, lessonHold, path, streak, xpOn, type PathLesson } from '../domain/progress';
import { studyDate } from '../domain/time';

export const AppContext = createContext<{ content: Content; store: Store } | null>(null);
export function useApp() {
  const app = useContext(AppContext);
  if (!app) throw new Error('useApp needs AppContext');
  return app;
}

export interface Study {
  now: number;
  settings: SettingsRow;
  cards: ReadonlyMap<string, Card>;
  activity: ActivityRow[];
  /** Due cards of items that are still in the lessons, most overdue first. */
  due: Card[];
  path: PathLesson[];
  next: PathLesson | undefined;
  /** Why the next lesson should wait, or null. */
  hold: 'reviews' | 'pace' | null;
  xpToday: number;
  streak: number;
  /** Ids of the items already studied, in the lessons' order. */
  studied: string[];
  stage: (itemId: string) => Stage;
}
const StudyContext = createContext<Study | null>(null);
export function useStudy(): Study {
  const s = useContext(StudyContext);
  if (!s) throw new Error('useStudy needs StudyProvider');
  return s;
}

/** The time, refreshed when the app comes back to the front and at midnight. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => { if (!document.hidden) setNow(Date.now()); };
    const id = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, []);
  return now;
}

export function StudyProvider({ children }: { children: ReactNode }) {
  const { content, store } = useApp();
  const now = useNow();
  const today = studyDate(now);
  // A new day may need a streak freeze, and drops answers older than 90 days.
  useEffect(() => { store.openDay(Date.now()).catch(() => {}); }, [store, today]);
  const rows = useLiveQuery(async () => {
    const [settings, cards, activity, lessons, freezes] = await Promise.all([
      store.settings(), store.cards(), store.db.activity.toArray(), store.db.lessons.toArray(), store.db.freezes.toArray()]);
    return { settings, cards, activity, done: new Set(lessons.map((l) => l.id)), frozen: new Set(freezes.map((f) => f.date)) };
  }, [store]);

  const study = useMemo<Study | null>(() => {
    if (!rows) return null;
    const { settings, cards, activity } = rows;
    const steps = path(content, settings.band, rows.done);
    const next = steps.find((l) => l.state === 'next');
    const due = orderDue([...cards.values()].filter((c) => content.items.has(c.itemId)), now);
    const newItems = next ? next.unit.lessons[next.index].newItems.filter((id) => !cards.has(cardId(id, 'recognize'))).length : 0;
    return {
      now, settings, cards, activity, due, path: steps, next,
      hold: lessonHold({ due: due.length, newItems, pace: settings.pace, activity, now }),
      xpToday: xpOn(activity, today),
      streak: streak(goalDates(activity), rows.frozen, today),
      studied: [...content.items.keys()].filter((id) => cards.has(cardId(id, 'recognize'))),
      stage: (id) => itemStage(cards.get(cardId(id, 'recognize')), cards.get(cardId(id, 'recall'))),
    };
  }, [rows, content, now, today]);
  return study && <StudyContext value={study}>{children}</StudyContext>;
}
