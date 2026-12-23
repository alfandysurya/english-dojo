// The only code that writes progress. Every change is one transaction: all of it is saved, or none.
import { DEFAULT_SETTINGS, type ActivityRow, type AnswerMode, type AnswerRow, type Card, type LessonRow, type SettingsRow } from '../domain/model';
import { orderDue, practise, rate, review, settlePair, startCard, type Rating } from '../domain/mastery';
import { dayToFreeze, goalDates, placedCards } from '../domain/progress';
import type { Rng } from '../domain/rng';
import { RULES } from '../domain/rules';
import { addDays, studyDate } from '../domain/time';
import { progressTables, type DojoDb } from './db';

const KEEP_ANSWERS_DAYS = 90;
/** A phone left open on a question is not study time. */
const MAX_ANSWER_MS = 60_000;

export interface Given { cardId: string; right: boolean; typed: string; sentence?: string; ms: number }
/** What a review answer did, kept by the screen so a rating or "My answer was right" can follow it. */
export interface Reviewed { before: Card; after: Card; answerId: string; right: boolean; otherBefore?: Card; /** The card after a rating, when there was one. */ rated?: Card }
export interface LessonResult { lessonId: string; newItems: string[]; answers: Given[]; /** Share right at the first try. */ accuracy: number }
type Counts = Partial<Pick<ActivityRow, 'lessonXp' | 'gameXp' | 'reviewsRight' | 'reviewsDone' | 'newItems' | 'studyMs'>>;

export type Store = ReturnType<typeof createStore>;

export function createStore(db: DojoDb) {
  const write = <T,>(fn: () => Promise<T>): Promise<T> => db.transaction('rw', [...progressTables(db), db.local], fn);

  async function device(): Promise<string> {
    const row = await db.local.get('local');
    if (row) return row.device;
    const id = crypto.randomUUID().slice(0, 8);
    await db.local.put({ id: 'local', device: id });
    return id;
  }
  const settings = async (): Promise<SettingsRow> => ({ ...DEFAULT_SETTINGS, ...(await db.settings.get('me')) });

  async function count(now: number, add: Counts): Promise<void> {
    const date = studyDate(now);
    const dev = await device();
    const id = `${date}|${dev}`;
    const row: ActivityRow = (await db.activity.get(id))
      ?? { id, date, device: dev, lessonXp: 0, gameXp: 0, reviewsRight: 0, reviewsDone: 0, newItems: 0, studyMs: 0, goal: 0, updatedAt: now };
    for (const [k, v] of Object.entries(add) as [keyof Counts, number][]) row[k] += v;
    await db.activity.put({ ...row, goal: (await settings()).dailyGoal, updatedAt: now });
  }

  async function log(mode: AnswerMode, g: Given, before: Card, after: Card, now: number): Promise<string> {
    const row: AnswerRow = {
      id: crypto.randomUUID(), cardId: g.cardId, at: now, mode, right: g.right, typed: g.typed, sentence: g.sentence,
      stageBefore: before.stage, delta: after.points - before.points, ms: Math.min(g.ms, MAX_ANSWER_MS), updatedAt: now,
    };
    await db.answers.put(row);
    return row.id;
  }

  /** Lessons and games: a few points on a started card. Never a stage, never a date. */
  async function practiseAll(mode: AnswerMode, answers: Given[], now: number): Promise<void> {
    for (const g of answers) {
      const before = await db.cards.get(g.cardId);
      if (!before) continue; // Recall hasn't opened yet
      const after = practise(before, g.right, now);
      if (after !== before) await db.cards.put(after);
      await log(mode, g, before, after, now);
    }
  }
  const time = (answers: Given[]) => answers.reduce((n, a) => n + Math.min(a.ms, MAX_ANSWER_MS), 0);
  const sibling = (c: Card) => `${c.itemId}#${c.skill === 'recall' ? 'recognize' : 'recall'}`;

  async function saveReview(after: Card, right: boolean, now: number): Promise<void> {
    await db.cards.put(after);
    const change = settlePair(after, await db.cards.get(sibling(after)), right, now);
    if (change) await db.cards.put(change);
  }
  /** Puts the item's other skill back as it was, before a review answer is worked out again. */
  async function undoSibling(r: Reviewed): Promise<void> {
    if (r.otherBefore) await db.cards.put(r.otherBefore);
    else await db.cards.delete(sibling(r.before));
  }

  return {
    db,
    settings,
    cards: async (): Promise<Map<string, Card>> => new Map((await db.cards.toArray()).map((c) => [c.id, c])),
    dueCards: async (now: number, limit: number = RULES.reviewRound): Promise<Card[]> => orderDue(await db.cards.where('due').belowOrEqual(studyDate(now)).toArray(), now, limit),
    dueCount: (now: number): Promise<number> => db.cards.where('due').belowOrEqual(studyDate(now)).count(),
    lastAnswers: async (cardId: string, n = 6): Promise<AnswerRow[]> => (await db.answers.where('cardId').equals(cardId).sortBy('at')).reverse().slice(0, n),

    saveSettings: (patch: Partial<Omit<SettingsRow, 'id' | 'updatedAt'>>, now: number) => write(async () => {
      await db.settings.put({ ...(await settings()), ...patch, updatedAt: now });
    }),

    /** One review answer: card, answer log, the day's activity and the item's other skill. */
    reviewAnswer: (g: Given, now: number, rng?: Rng): Promise<Reviewed> => write(async () => {
      const before = await db.cards.get(g.cardId);
      if (!before) throw new Error(`No card ${g.cardId}`);
      const otherBefore = await db.cards.get(sibling(before));
      const after = review(before, g.right, now, rng, g.sentence);
      await saveReview(after, g.right, now);
      const answerId = await log('review', g, before, after, now);
      await count(now, { reviewsDone: 1, reviewsRight: g.right ? 1 : 0, studyMs: time([g]) });
      return { before, after, answerId, right: g.right, otherBefore };
    }),

    /** The optional rating. Rating again replaces the first rating, because it starts from the answer, not from the last rating. */
    rateReview: (r: Reviewed, rating: Rating | null, now: number): Promise<Card> => write(async () => {
      const card = rating ? rate(r.after, rating, now, r.before, r.right) : r.after;
      await undoSibling(r);
      await saveReview(card, r.right && rating !== 'forgot', now);
      await db.answers.update(r.answerId, { delta: card.points - r.before.points, updatedAt: now });
      return card;
    }),

    /** "My answer was right": the miss becomes a right answer, and the case is kept for a content fix. */
    disputeReview: (r: Reviewed, now: number, rng?: Rng): Promise<Reviewed> => write(async () => {
      if (r.right) return r;
      const after = review(r.before, true, now, rng, r.after.lastSentence);
      await undoSibling(r);
      await saveReview(after, true, now);
      await db.answers.update(r.answerId, { right: true, disputed: true, delta: after.points - r.before.points, updatedAt: now });
      await count(now, { reviewsRight: 1 });
      return { ...r, after, right: true, rated: undefined };
    }),

    /** A finished lesson. Its new items start at Learning, due tomorrow. */
    finishLesson: (r: LessonResult, now: number): Promise<{ xp: number; perfect: boolean }> => write(async () => {
      let started = 0;
      for (const id of r.newItems) {
        if (await db.cards.get(`${id}#recognize`)) continue;
        await db.cards.put(startCard(id, 'recognize', now));
        started++;
      }
      await practiseAll('lesson', r.answers, now);
      const perfect = r.accuracy === 1;
      const old = await db.lessons.get(r.lessonId);
      const row: LessonRow = {
        id: r.lessonId, finishedAt: old?.finishedAt ?? now, accuracy: Math.max(old?.accuracy ?? 0, r.accuracy), perfect: perfect || !!old?.perfect, updatedAt: now,
      };
      await db.lessons.put(row);
      const xp = RULES.xp.lesson + (perfect ? RULES.xp.perfect : 0);
      await count(now, { lessonXp: xp, newItems: started, studyMs: time(r.answers) });
      return { xp, perfect };
    }),

    /** A finished game. */
    finishGame: (answers: Given[], now: number): Promise<{ xp: number }> => write(async () => {
      await practiseAll('game', answers, now);
      await count(now, { gameXp: RULES.xp.game, studyMs: time(answers) });
      return { xp: RULES.xp.game };
    }),

    /** The placement check's result: known items start at Familiar and their lessons count as done. */
    finishPlacement: (known: { items: string[]; lessons: string[] }, now: number, rng: Rng) => write(async () => {
      const cards = new Map((await db.cards.toArray()).map((c) => [c.id, c]));
      await db.cards.bulkPut(placedCards(known.items, cards, now, rng));
      for (const id of known.lessons) {
        if (!(await db.lessons.get(id))) await db.lessons.put({ id, finishedAt: now, accuracy: 0, perfect: false, placed: true, updatedAt: now });
      }
      await db.settings.put({ ...(await settings()), placement: 'done', updatedAt: now });
    }),

    /** Once on opening the app: cover a missed yesterday, and drop answers older than 90 days. */
    openDay: (now: number) => write(async () => {
      const today = studyDate(now);
      const freeze = dayToFreeze(goalDates(await db.activity.toArray()), new Set((await db.freezes.toArray()).map((f) => f.date)), today);
      if (freeze) await db.freezes.put({ ...freeze, updatedAt: now });
      const [y, m, d] = addDays(today, -KEEP_ANSWERS_DAYS).split('-').map(Number);
      await db.answers.where('at').below(new Date(y, m - 1, d).getTime()).delete();
    }),
  };
}
