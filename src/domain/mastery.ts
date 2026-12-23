// Points, stages and due dates for one skill of one item. Pure: every function takes the time and returns a new card.
import { cardId, type Card, type Skill, type Stage } from './model';
import type { Rng } from './rng';
import { RULES } from './rules';
import { addDays, daysBetween, studyDate } from './time';

const P = RULES.points;

export const stageFloor = (s: Stage): number => Math.max(0, s - 1) * P.perStage;
export const stageTop = (s: Stage): number => (s === 0 ? 0 : s >= 4 ? P.max : stageFloor(s) + P.perStage - 1);
const stageOf = (points: number): Stage => Math.min(4, 1 + Math.floor(points / P.perStage)) as Stage;
/** Points needed for the next stage (400 when Mastered). */
export const stageGoal = (s: Stage): number => (s >= 4 ? P.max : stageFloor(s) + P.perStage);
/** How full the bar is inside the current stage, 0 to 1. */
export const stageFill = (c: Pick<Card, 'stage' | 'points'>): number => (c.stage === 0 ? 0 : (c.points - stageFloor(c.stage)) / P.perStage);

export function startCard(itemId: string, skill: Skill, now: number, stage: Stage = 1, due = addDays(studyDate(now), 1)): Card {
  return {
    id: cardId(itemId, skill), itemId, skill, stage, points: stageFloor(stage), due,
    lapses: 0, right: 0, wrong: 0, lastSeenAt: null, lastDelta: 0, lastShield: false, updatedAt: now,
  };
}

function wait(stage: Stage, rng?: Rng): number {
  const days = RULES.waitDays[stage];
  if (!rng || days < RULES.jitterFromDays) return days;
  return Math.round(days * (1 + (rng() * 2 - 1) * RULES.jitter));
}

/** Take points away. The shield stops the first loss at the stage's lowest point; a second loss in a row drops the stage. */
function lose(card: Card, amount: number): Pick<Card, 'stage' | 'points' | 'lastDelta' | 'lastShield'> {
  const floor = stageFloor(card.stage);
  const lostLast = card.lastShield || card.lastDelta < 0;
  const target = Math.max(0, card.points - amount);
  if (target >= floor) return { stage: card.stage, points: target, lastDelta: target - card.points, lastShield: false };
  if (!lostLast) return { stage: card.stage, points: floor, lastDelta: floor - card.points, lastShield: true };
  return { stage: stageOf(target), points: target, lastDelta: target - card.points, lastShield: false };
}

/** An answer in a review: the only kind of answer that moves stages and dates. */
export function review(card: Card, right: boolean, now: number, rng?: Rng, sentence?: string): Card {
  const today = studyDate(now);
  const seen = { lastSeenAt: now, updatedAt: now, lastSentence: sentence ?? card.lastSentence };
  if (right) {
    const points = Math.min(P.max, card.points + P.reviewRight);
    const stage = stageOf(points);
    return { ...card, ...seen, stage, points, lastDelta: points - card.points, lastShield: false, due: addDays(today, wait(stage, rng)), right: card.right + 1 };
  }
  return { ...card, ...seen, ...lose(card, P.miss), due: addDays(today, 1), lapses: card.lapses + 1, wrong: card.wrong + 1 };
}

/** A right answer in a lesson or game: a few points, never a new stage or date. A miss there changes nothing. */
export function practise(card: Card, right: boolean, now: number): Card {
  if (!right || card.stage === 0) return card;
  const today = studyDate(now);
  const used = card.extraDate === today ? (card.extraToday ?? 0) : 0;
  const delta = Math.max(0, Math.min(P.extraRight, P.extraPerDay - used, stageTop(card.stage) - card.points));
  if (!delta) return card;
  return { ...card, points: card.points + delta, lastDelta: delta, lastShield: false, extraDate: today, extraToday: used + delta, updatedAt: now };
}

export type Rating = 'forgot' | 'hard' | 'okay' | 'good' | 'mastered';
export const RATINGS: Rating[] = ['forgot', 'hard', 'okay', 'good', 'mastered'];

/** The optional rating after a review answer. `before` is the card as it was before that answer. */
export function rate(card: Card, rating: Rating, now: number, before: Card, right: boolean): Card {
  const today = studyDate(now);
  if (!right) {
    // The miss already cost points. Good or Mastered means it was a slip: the points return, tomorrow's check stays.
    if (rating !== 'good' && rating !== 'mastered') return card;
    return { ...card, stage: before.stage, points: before.points, lastDelta: 0, lastShield: false, updatedAt: now };
  }
  switch (rating) {
    case 'forgot': return { ...card, ...lose(card, P.forgot), due: today, lapses: card.lapses + 1, updatedAt: now };
    case 'hard': { const t = addDays(today, 1); return { ...card, due: card.due < t ? card.due : t, updatedAt: now }; }
    case 'good': return { ...card, due: addDays(today, Math.round(RULES.waitDays[card.stage] * RULES.goodFactor)), updatedAt: now };
    case 'mastered': {
      const points = Math.max(card.points, stageFloor(4));
      return { ...card, stage: 4, points, lastDelta: points - before.points, lastShield: false, due: addDays(today, RULES.waitDays[4]), updatedAt: now };
    }
    default: return card;
  }
}

/** What one review answer does to the item's other skill: Recall opens at Familiar, and a Mastered Recall postpones Recognize. */
export function settlePair(changed: Card, other: Card | undefined, right: boolean, now: number): Card | undefined {
  if (changed.skill === 'recognize') {
    return !other && changed.stage >= 2 ? startCard(changed.itemId, 'recall', now) : undefined;
  }
  if (!RULES.masteredRecallPostponesRecognize || !right || !other || changed.stage < 4 || other.stage < 4) return undefined;
  const due = addDays(changed.due, RULES.recognizeDaysAfterRecall);
  return due > other.due ? { ...other, due, updatedAt: now } : undefined;
}

export const isDue = (c: Card, now: number): boolean => c.due <= studyDate(now);

/** Due cards, most overdue first for their stage, with one item's two skills kept apart when possible. */
export function orderDue(cards: Card[], now: number, limit = Infinity): Card[] {
  const today = studyDate(now);
  const lateness = (c: Card) => (daysBetween(c.due, today) + 1) / RULES.waitDays[c.stage || 1];
  const rest = cards.filter((c) => isDue(c, now)).sort((a, b) => lateness(b) - lateness(a) || (a.id < b.id ? -1 : 1));
  const out: Card[] = [];
  while (rest.length && out.length < limit) {
    const last = out.at(-1);
    const i = Math.max(0, rest.findIndex((c) => c.itemId !== last?.itemId));
    out.push(...rest.splice(i, 1));
  }
  return out;
}

/** An item's stage is its lowest started skill. Mastered needs both skills there. */
export function itemStage(recognize?: Card, recall?: Card): Stage {
  if (!recognize && !recall) return 0;
  const low = Math.min(recognize?.stage ?? 4, recall?.stage ?? 4) as Stage;
  return low === 4 && !(recognize && recall) ? 3 : low;
}
