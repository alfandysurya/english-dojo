// Path, pace, placement, XP and streak. All worked out from the records, never stored as totals.
import { pathUnits, unitItems, type Content } from './content';
import { kindOf, type ActivityRow, type Card, type Kind, type Stage, type Unit } from './model';
import { itemStage, startCard } from './mastery';
import { shuffle, type Rng } from './rng';
import { RULES } from './rules';
import { addDays, daysBetween, isoWeek, studyDate } from './time';

// ---- path ----
export interface PathLesson { unit: Unit; lessonId: string; index: number; state: 'done' | 'next' | 'locked' }
/** Every lesson on the path. The first unfinished one is next, and finishing it opens the one after. */
export function path(c: Content, band: number, done: ReadonlySet<string>): PathLesson[] {
  let open = true;
  return pathUnits(c, band).flatMap((unit) => unit.lessons.map((l, index) => {
    if (done.has(l.id)) return { unit, lessonId: l.id, index, state: 'done' as const };
    const state = open ? ('next' as const) : ('locked' as const);
    open = false;
    return { unit, lessonId: l.id, index, state };
  }));
}

/** Why the next lesson should wait, or null. "Learn more anyway" overrides either reason. */
export function lessonHold(o: { due: number; newItems: number; pace: number; activity: ActivityRow[]; now: number }): 'reviews' | 'pace' | null {
  if (!o.newItems) return null;
  if (o.due > RULES.pauseAboveDue) return 'reviews';
  const today = studyDate(o.now);
  const from = addDays(today, 1 - RULES.paceDays);
  const sum = (since: string) => o.activity.filter((a) => a.date >= since && a.date <= today).reduce((n, a) => n + a.newItems, 0);
  const tooMany = sum(today) + o.newItems > o.pace * RULES.paceDayFactor || sum(from) + o.newItems > o.pace * RULES.paceDays;
  return tooMany ? 'pace' : null;
}

/** Days to the exam and the new items a day that finish the path two weeks before it. */
export function examPace(itemsLeft: number, examDate: string | null, now: number): { days: number; perDay: number | null } | null {
  if (!examDate) return null;
  const days = daysBetween(studyDate(now), examDate);
  if (days < 0) return null;
  const studyDays = days - RULES.examBufferDays;
  return { days, perDay: itemsLeft === 0 ? 0 : studyDays > 0 ? Math.ceil(itemsLeft / studyDays) : null };
}

// ---- coverage ----
export type Coverage = Record<Kind, { total: number; stages: [number, number, number, number, number] }>;
export function coverage(itemIds: string[], cards: ReadonlyMap<string, Card>): Coverage {
  const empty = () => ({ total: 0, stages: [0, 0, 0, 0, 0] as [number, number, number, number, number] });
  const out: Coverage = { word: empty(), collocation: empty(), grammar: empty() };
  for (const id of itemIds) {
    const row = out[kindOf(id)];
    row.total++;
    row.stages[stageIn(id, cards)]++;
  }
  return out;
}
export const stageIn = (itemId: string, cards: ReadonlyMap<string, Card>): Stage => itemStage(cards.get(`${itemId}#recognize`), cards.get(`${itemId}#recall`));

// ---- placement ----
export interface Block { units: Unit[]; items: string[] }
export function placementBlocks(c: Content, band: number): Block[] {
  const units = pathUnits(c, band);
  const out: Block[] = [];
  // Blocks stay inside one level, so a result reads "B1, 6 to 10".
  for (const u of units) {
    const last = out.at(-1);
    if (last && last.units[0].level === u.level && last.units.length < RULES.placement.unitsPerBlock) { last.units.push(u); last.items.push(...unitItems(u)); }
    else out.push({ units: [u], items: unitItems(u) });
  }
  return out;
}
/** Four items of a block to ask about: grammar first, then a mix. */
export function placementItems(b: Block, rng: Rng): string[] {
  const mixed = shuffle(b.items, rng);
  const grammar = mixed.filter((i) => kindOf(i) === 'grammar').slice(0, 1);
  return [...grammar, ...mixed.filter((i) => kindOf(i) !== 'grammar')].slice(0, RULES.placement.questions);
}
export const blockPassed = (right: number): boolean => right >= RULES.placement.pass;

/** Cards for the items a learner already knows: both skills at Familiar, first reviews spread evenly. Studied items are left alone. */
export function placedCards(itemIds: string[], cards: ReadonlyMap<string, Card>, now: number, rng: Rng): Card[] {
  const fresh = shuffle(itemIds.filter((id) => !cards.has(`${id}#recognize`)), rng);
  const skills = [...fresh.map((id) => [id, 'recognize'] as const), ...fresh.map((id) => [id, 'recall'] as const)];
  const today = studyDate(now);
  return skills.map(([id, skill], i) => startCard(id, skill, now, RULES.placement.startStage, addDays(today, 1 + Math.floor((i * RULES.placement.spreadDays) / skills.length))));
}

// ---- XP and streak ----
export const dayXp = (rows: ActivityRow[]): number =>
  rows.reduce((n, r) => n + r.lessonXp + r.gameXp, 0) + Math.min(RULES.xp.reviewPerDay, rows.reduce((n, r) => n + r.reviewsRight, 0) * RULES.xp.review);

function byDate(activity: ActivityRow[]): Map<string, ActivityRow[]> {
  const out = new Map<string, ActivityRow[]>();
  for (const a of activity) out.set(a.date, [...(out.get(a.date) ?? []), a]);
  return out;
}
export const xpOn = (activity: ActivityRow[], date: string): number => dayXp(activity.filter((a) => a.date === date));

/** Dates on which the goal of that day was met. */
export function goalDates(activity: ActivityRow[]): Set<string> {
  return new Set([...byDate(activity)].filter(([, rows]) => {
    const goal = rows.reduce((a, b) => (b.updatedAt > a.updatedAt ? b : a)).goal;
    return dayXp(rows) >= goal;
  }).map(([d]) => d));
}
/** Days in a row, back from today. An unfinished today doesn't break it. A frozen day counts, as in Nihongo Dojo. */
export function streak(met: ReadonlySet<string>, frozen: ReadonlySet<string>, today: string): number {
  let n = met.has(today) ? 1 : 0;
  for (let d = addDays(today, -1); met.has(d) || frozen.has(d); d = addDays(d, -1)) n++;
  return n;
}
/** The one missed day a freeze should cover now: yesterday, after a running streak, with this week's freeze unused. */
export function dayToFreeze(met: ReadonlySet<string>, frozen: ReadonlySet<string>, today: string): { date: string; week: string } | null {
  const date = addDays(today, -1);
  const week = isoWeek(date);
  if (met.has(date) || frozen.has(date) || [...frozen].some((d) => isoWeek(d) === week)) return null;
  return met.has(addDays(date, -1)) || frozen.has(addDays(date, -1)) ? { date, week } : null;
}
