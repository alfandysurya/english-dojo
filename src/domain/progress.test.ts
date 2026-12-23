import { describe, expect, it } from 'vitest';
import { at, content } from '../test/drafts';
import { startCard } from './mastery';
import type { ActivityRow, Card } from './model';
import { coverage, dayToFreeze, dayXp, examPace, goalDates, lessonHold, path, placedCards, placementBlocks, placementItems, streak } from './progress';
import { makeRng } from './rng';

const NOW = at(10);
const day = (date: string, more: Partial<ActivityRow> = {}): ActivityRow => ({ id: `${date}|a`, date, device: 'a', lessonXp: 0, gameXp: 0, reviewsRight: 0, reviewsDone: 0, newItems: 0, studyMs: 0, goal: 20, updatedAt: 1, ...more });

describe('path', () => {
  it('finishing a lesson opens the next one', () => {
    const states = (done: string[]) => path(content, 6.5, new Set(done)).slice(0, 3).map((l) => l.state);
    expect(states([])).toEqual(['next', 'locked', 'locked']);
    expect(states(['b2-cost-of-living-l1'])).toEqual(['done', 'next', 'locked']);
  });
  it('the target band picks the levels', () => {
    expect(path(content, 5, new Set())).toHaveLength(0);
    expect(path(content, 6.5, new Set())).toHaveLength(12);
  });
});

describe('pace', () => {
  const hold = (activity: ActivityRow[], due = 0, newItems = 7) => lessonHold({ due, newItems, pace: 10, activity, now: NOW });
  it('allows two lessons of 7 in a day and stops a third', () => {
    expect(hold([day('2027-01-10', { newItems: 7 })])).toBeNull();
    expect(hold([day('2027-01-10', { newItems: 14 })])).toBe('pace');
  });
  it('looks back three days', () => {
    expect(hold([day('2027-01-08', { newItems: 14 }), day('2027-01-09', { newItems: 14 })])).toBe('pace');
    expect(hold([day('2027-01-07', { newItems: 14 }), day('2027-01-09', { newItems: 14 })])).toBeNull();
  });
  it('waits while more than 100 reviews are due, except for a unit check', () => {
    expect(hold([], 100)).toBeNull();
    expect(hold([], 101)).toBe('reviews');
    expect(hold([], 101, 0)).toBeNull();
  });
  it('exam pace leaves the last two weeks free', () => {
    expect(examPace(400, '2027-04-07', NOW)).toEqual({ days: 87, perDay: 6 });
    expect(examPace(400, '2027-01-20', NOW)).toEqual({ days: 10, perDay: null });
    expect(examPace(400, '2027-01-01', NOW)).toBeNull();
  });
});

describe('placement', () => {
  it('asks four items a block, grammar included', () => {
    const [b] = placementBlocks(content, 6.5);
    const items = placementItems(b, makeRng(1));
    expect(items).toHaveLength(4);
    expect(items[0]).toMatch(/^g:/);
  });
  it('starts known items at Familiar, spread over 30 days, and leaves studied ones alone', () => {
    const studied = startCard('w:soar:verb', 'recognize', NOW);
    const items = placementBlocks(content, 6.5)[0].items;
    const made = placedCards(items, new Map<string, Card>([[studied.id, studied]]), NOW, makeRng(1));
    expect(made).toHaveLength((items.length - 1) * 2);
    expect(made.every((c) => c.stage === 2 && c.points === 100)).toBe(true);
    const perDay = new Map<string, number>();
    for (const c of made) perDay.set(c.due, (perDay.get(c.due) ?? 0) + 1);
    expect(perDay.size).toBe(30);
    expect(Math.max(...perDay.values()) - Math.min(...perDay.values())).toBeLessThanOrEqual(1);
  });
});

describe('numbers on Home', () => {
  it('counts coverage by kind', () => {
    const cards = new Map([startCard('w:soar:verb', 'recognize', NOW, 3), startCard('c:rely-on', 'recognize', NOW)].map((c) => [c.id, c]));
    const c = coverage([...content.items.keys()], cards);
    expect(c.word).toEqual({ total: 40, stages: [39, 0, 0, 1, 0] });
    expect(c.collocation).toEqual({ total: 14, stages: [13, 1, 0, 0, 0] });
    expect(c.grammar.total).toBe(2);
  });
  it('review XP stops at 20 a day over all devices', () => {
    expect(dayXp([day('2027-01-10', { reviewsRight: 15, lessonXp: 10 }), day('2027-01-10', { reviewsRight: 15, gameXp: 5 })])).toBe(35);
  });
  it('uses the goal of each day, so a new goal does not rewrite the streak', () => {
    expect([...goalDates([day('2027-01-09', { lessonXp: 20 }), day('2027-01-10', { lessonXp: 20, goal: 40 })])]).toEqual(['2027-01-09']);
  });
  it('streak: today can still be open, and one freeze a week covers a missed day', () => {
    const met = new Set(['2027-01-06', '2027-01-07', '2027-01-08']);
    expect(streak(met, new Set(), '2027-01-09')).toBe(3);
    expect(streak(met, new Set(), '2027-01-10')).toBe(0);
    expect(dayToFreeze(met, new Set(), '2027-01-10')).toEqual({ date: '2027-01-09', week: '2027-W01' });
    expect(streak(met, new Set(['2027-01-09']), '2027-01-10')).toBe(4);
    expect(dayToFreeze(met, new Set(['2027-01-05']), '2027-01-10')).toBeNull(); // used this week
    expect(dayToFreeze(new Set(), new Set(), '2027-01-10')).toBeNull();
  });
});
