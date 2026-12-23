import { afterEach, describe, expect, it } from 'vitest';
import { at } from '../test/drafts';
import { isDue, itemStage, orderDue, practise, rate, review, settlePair, startCard, type Rating } from './mastery';
import type { Card, Stage } from './model';
import { makeRng } from './rng';
import { studyDate } from './time';

const NOW = at(10);
const card = (stage: Stage, points: number, more: Partial<Card> = {}): Card => ({ ...startCard('w:rise:verb', 'recognize', NOW, stage), points, due: '2027-01-10', ...more });

describe('review answers', () => {
  it.each([[1, 20, 2, 120, '2027-01-13'], [2, 100, 3, 200, '2027-01-17'], [3, 290, 4, 390, '2027-02-09'], [4, 350, 4, 400, '2027-02-09']] as const)(
    'right at stage %i with %i points goes to stage %i, %i points, due %s', (stage, points, s2, p2, due) => {
      expect(review(card(stage, points), true, NOW)).toMatchObject({ stage: s2, points: p2, due, lastDelta: p2 - points });
    });
  it('a miss costs 30 and comes back tomorrow', () => {
    expect(review(card(3, 250), false, NOW)).toMatchObject({ stage: 3, points: 220, due: '2027-01-11', lastDelta: -30, lapses: 1 });
  });
  it('the shield stops the first loss at the stage floor, and the second one drops it', () => {
    const once = review(card(3, 210), false, NOW);
    expect(once).toMatchObject({ stage: 3, points: 200, lastShield: true });
    expect(review(once, false, NOW)).toMatchObject({ stage: 2, points: 170, lastShield: false });
  });
  it('never goes below Learning', () => {
    expect(review(card(1, 0, { lastDelta: -30 }), false, NOW)).toMatchObject({ stage: 1, points: 0 });
  });
  it('waits of 7 days or more vary by up to 10%, shorter ones never', () => {
    const rng = makeRng(1);
    const month = new Set(Array.from({ length: 200 }, () => review(card(3, 200), true, NOW, rng).due));
    expect([...month].sort().at(0)).toBe('2027-02-06');
    expect([...month].sort().at(-1)).toBe('2027-02-12');
    expect(new Set(Array.from({ length: 50 }, () => review(card(1, 0), true, NOW, rng).due)).size).toBe(1);
  });
});

describe('lesson and game answers', () => {
  it('add 10, up to 30 a day, and never a stage or date', () => {
    let c = card(1, 0);
    for (let i = 0; i < 6; i++) c = practise(c, true, NOW);
    expect(c).toMatchObject({ points: 30, stage: 1, due: '2027-01-10' });
    expect(practise(c, true, at(11)).points).toBe(40);
  });
  it('stop at the top of the stage, and a miss changes nothing', () => {
    expect(practise(card(2, 195), true, NOW)).toMatchObject({ points: 199, stage: 2 });
    const c = card(2, 150);
    expect(practise(c, false, NOW)).toBe(c);
  });
});

describe('ratings', () => {
  const before = card(2, 150);
  const right = review(before, true, NOW); // Strong, 250, due in 7 days
  const wrong = review(before, false, NOW); // Familiar, 120, due tomorrow
  it.each<[Rating, Partial<Card>]>([
    ['forgot', { stage: 3, points: 200, due: '2027-01-10' }],
    ['hard', { stage: 3, points: 250, due: '2027-01-11' }],
    ['okay', { stage: 3, points: 250, due: '2027-01-17' }],
    ['good', { stage: 3, points: 250, due: '2027-01-21' }],
    ['mastered', { stage: 4, points: 300, due: '2027-02-09' }],
  ])('%s after a right answer', (r, want) => expect(rate(right, r, NOW, before, true)).toMatchObject(want));
  it.each<[Rating, Partial<Card>]>([
    ['forgot', { stage: 2, points: 120 }], ['hard', { points: 120 }], ['okay', { points: 120 }], ['good', { points: 150 }], ['mastered', { stage: 2, points: 150 }],
  ])('%s after a miss still comes back tomorrow', (r, want) => expect(rate(wrong, r, NOW, before, false)).toMatchObject({ ...want, due: '2027-01-11' }));
});

describe('two skills', () => {
  it('Recall opens when Recognize reaches Familiar, due the next day', () => {
    expect(settlePair(card(1, 20), undefined, true, NOW)).toBeUndefined();
    expect(settlePair(card(2, 100), undefined, true, NOW)).toMatchObject({ id: 'w:rise:verb#recall', stage: 1, due: '2027-01-11' });
  });
  it('a Mastered Recall postpones Recognize to three days after its own next check', () => {
    const recall = { ...card(4, 400, { due: '2027-02-09' }), skill: 'recall' as const };
    expect(settlePair(recall, card(4, 350, { due: '2027-01-15' }), true, NOW)).toMatchObject({ due: '2027-02-12' });
    expect(settlePair(recall, card(4, 350), false, NOW)).toBeUndefined();
    expect(settlePair(recall, card(3, 250), true, NOW)).toBeUndefined();
  });
  it('the lowest started skill sets the stage, and Mastered needs both', () => {
    expect(itemStage()).toBe(0);
    expect(itemStage(card(3, 200))).toBe(3);
    expect(itemStage(card(4, 300))).toBe(3);
    expect(itemStage(card(4, 300), card(1, 0))).toBe(1);
    expect(itemStage(card(4, 300), card(4, 300))).toBe(4);
  });
  it('reaches Mastered 11 or 12 days after the lesson at the earliest, give or take the 10%', () => {
    let day = 10, rec: Card | undefined = startCard('w:x:verb', 'recognize', at(day)), rcl: Card | undefined;
    while (itemStage(rec, rcl) < 4) {
      day++;
      const now = at(day);
      if (isDue(rec, now)) { rec = review(rec, true, now); rcl ??= settlePair(rec, undefined, true, now); }
      if (rcl && isDue(rcl, now)) rcl = review(rcl, true, now);
    }
    expect(day - 10).toBe(12);
  });
});

describe('what is due', () => {
  const zone = process.env.TZ;
  afterEach(() => { process.env.TZ = zone; });
  it('opens at local midnight', () => {
    const c = card(1, 0, { due: '2027-01-11' });
    expect(isDue(c, at(10, 23, 59))).toBe(false);
    expect(isDue(c, at(11, 0, 0))).toBe(true);
  });
  it('survives clock changes and a change of time zone', () => {
    process.env.TZ = 'Europe/London';
    const now = new Date(2027, 2, 27, 23, 30).getTime(); // the night before clocks go forward
    const c = review(card(1, 0), true, now);
    expect(c.due).toBe('2027-03-30');
    expect(isDue(c, new Date(2027, 2, 29, 23, 59).getTime())).toBe(false);
    expect(isDue(c, new Date(2027, 2, 30, 0, 0).getTime())).toBe(true);
    process.env.TZ = 'Asia/Jakarta';
    expect(isDue(c, new Date(2027, 2, 30, 0, 0).getTime())).toBe(true);
    expect(studyDate(new Date(2027, 2, 30, 0, 0).getTime())).toBe('2027-03-30');
  });
  it('puts the most overdue first and keeps one item\'s skills apart', () => {
    const mk = (id: string, skill: 'recognize' | 'recall', due: string) => ({ ...startCard(id, skill, NOW), due });
    const due = orderDue([mk('w:a:noun', 'recognize', '2027-01-01'), mk('w:a:noun', 'recall', '2027-01-02'), mk('w:b:noun', 'recognize', '2027-01-09'), mk('w:c:noun', 'recognize', '2027-01-12')], NOW);
    expect(due.map((c) => c.id)).toEqual(['w:a:noun#recognize', 'w:b:noun#recognize', 'w:a:noun#recall']);
  });
});
