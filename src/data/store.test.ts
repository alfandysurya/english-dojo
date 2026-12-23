import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { goalDates, placementBlocks } from '../domain/progress';
import { makeRng } from '../domain/rng';
import { at, content } from '../test/drafts';
import { exportBackup, readBackup, restoreBackup } from './backup';
import { DojoDb, progressTables } from './db';
import { createStore, type Given, type Store } from './store';

let store: Store, n = 0;
beforeEach(() => { store = createStore(new DojoDb(`test-${n++}`)); });
afterEach(() => store.db.delete());

const R = 'w:soar:verb#recognize';
const given = (cardId: string, right = true, more: Partial<Given> = {}): Given => ({ cardId, right, typed: 'x', ms: 4000, ...more });
const lesson = (now: number, accuracy = 1) => store.finishLesson({ lessonId: 'l1', newItems: ['w:soar:verb', 'c:rely-on'], answers: [given(R), given('w:soar:verb#recall')], accuracy }, now);
const dump = async () => Object.fromEntries(await Promise.all(progressTables(store.db).map(async (t) => [t.name, await t.toArray()])));

describe('a lesson', () => {
  it('starts its items at Learning, due tomorrow, with points for right answers', async () => {
    expect(await lesson(at(10))).toEqual({ xp: 15, perfect: true });
    expect(await store.dueCount(at(10))).toBe(0);
    expect(await store.dueCount(at(11, 0))).toBe(2);
    const cards = await store.cards();
    expect(cards.get(R)).toMatchObject({ stage: 1, points: 10 });
    expect(cards.has('w:soar:verb#recall')).toBe(false);
    expect((await store.db.activity.toArray())[0]).toMatchObject({ lessonXp: 15, newItems: 2, studyMs: 8000, goal: 20 });
  });
  it('taken again keeps the first date and best result, and adds no new items', async () => {
    await lesson(at(10), 0.8);
    await lesson(at(12), 1);
    expect(await store.db.lessons.get('l1')).toMatchObject({ finishedAt: at(10), accuracy: 1, perfect: true });
    expect((await store.db.activity.toArray()).map((a) => a.newItems)).toEqual([2, 0]);
  });
});

describe('a review', () => {
  beforeEach(() => lesson(at(10)));
  it('moves the card, opens Recall, and logs the answer', async () => {
    const r = await store.reviewAnswer(given(R, true, { sentence: 's:1' }), at(11));
    expect(r.after).toMatchObject({ stage: 2, points: 110, due: '2027-01-14', lastSentence: 's:1' });
    expect((await store.cards()).get('w:soar:verb#recall')).toMatchObject({ stage: 1, due: '2027-01-12' });
    expect((await store.lastAnswers(R))[0]).toMatchObject({ mode: 'review', stageBefore: 1, delta: 100 });
  });
  it('rating again replaces the first rating', async () => {
    const r = await store.reviewAnswer(given(R), at(11));
    await store.rateReview(r, 'forgot', at(11));
    expect((await store.cards()).get(R)).toMatchObject({ points: 100, due: '2027-01-11' });
    await store.rateReview(r, 'mastered', at(11));
    expect((await store.cards()).get(R)).toMatchObject({ stage: 4, points: 300 });
    await store.rateReview(r, null, at(11));
    expect((await store.cards()).get(R)).toEqual(r.after);
  });
  it('"My answer was right" turns the miss into a right answer and keeps the case', async () => {
    const r = await store.reviewAnswer(given(R, false), at(11));
    expect((await store.cards()).has('w:soar:verb#recall')).toBe(false);
    await store.disputeReview(r, at(11));
    expect((await store.cards()).get(R)).toMatchObject({ stage: 2, points: 110, lapses: 0, right: 1 });
    expect((await store.cards()).has('w:soar:verb#recall')).toBe(true);
    expect(await store.db.answers.get(r.answerId)).toMatchObject({ right: true, disputed: true });
    expect((await store.db.activity.where('date').equals('2027-01-11').toArray())[0]).toMatchObject({ reviewsDone: 1, reviewsRight: 1 });
  });
  it('saves nothing when any part fails', async () => {
    const before = await dump();
    // The activity row is the last thing written, so the card and the log are already in the transaction by then.
    const fail = () => { throw new Error('disk full'); };
    store.db.activity.hook('creating', fail);
    await expect(store.reviewAnswer(given(R), at(11))).rejects.toThrow('disk full');
    store.db.activity.hook('creating').unsubscribe(fail);
    expect(await dump()).toEqual(before);
  });
});

describe('games, settings and days', () => {
  it('a finished game leaves every stage and due date as it was', async () => {
    await lesson(at(10));
    const look = async () => [...(await store.cards()).values()].map((c) => [c.id, c.stage, c.due]);
    const before = await look();
    expect(await store.finishGame([given(R), given(R, false), given('c:rely-on#recognize')], at(11))).toEqual({ xp: 5 });
    expect(await look()).toEqual(before);
    expect((await store.cards()).get(R)?.points).toBe(20);
  });
  it('changing the target leaves the cards untouched', async () => {
    await lesson(at(10));
    const cards = await store.cards();
    await store.saveSettings({ band: 8, examDate: '2027-06-01', pace: 5 }, at(11));
    expect(await store.cards()).toEqual(cards);
    expect(await store.settings()).toMatchObject({ band: 8, pace: 5, dailyGoal: 20 });
  });
  it('placement marks lessons done without touching studied items', async () => {
    await lesson(at(10));
    const [b] = placementBlocks(content, 6.5);
    await store.finishPlacement({ items: b.items, lessons: b.units.flatMap((u) => u.lessons.map((l) => l.id)) }, at(10), makeRng(1));
    const cards = await store.cards();
    expect(cards.get(R)).toMatchObject({ stage: 1, points: 10 });
    expect(cards.get('w:habitat:noun#recall')).toMatchObject({ stage: 2 });
    expect(await store.db.lessons.count()).toBe(13);
  });
  it('covers one missed day and drops answers older than 90 days', async () => {
    await lesson(at(4)); await store.finishGame([], at(4)); // 20 XP on Monday, then a missed Tuesday
    expect(goalDates(await store.db.activity.toArray()).size).toBe(1);
    await store.openDay(at(6)); await store.openDay(at(6));
    expect(await store.db.freezes.toArray()).toMatchObject([{ date: '2027-01-05' }]);
    await store.openDay(at(20, 12, 0, 6));
    expect(await store.db.answers.count()).toBe(0);
    expect((await store.cards()).size).toBe(2);
  });
});

describe('backup', () => {
  beforeEach(async () => { await lesson(at(10)); await store.reviewAnswer(given(R), at(11)); await store.saveSettings({ band: 7 }, at(11)); });
  it('export then restore gives identical progress', async () => {
    const text = await exportBackup(store.db, at(11)), before = await dump();
    await store.finishGame([given(R)], at(12)); await store.saveSettings({ band: 5 }, at(12));
    await restoreBackup(store.db, readBackup(text));
    expect(await dump()).toEqual(before);
  });
  it('a damaged file is refused and changes nothing', async () => {
    const text = await exportBackup(store.db, at(11)), before = await dump();
    const bad = JSON.parse(text); bad.tables.cards[0].stage = 9;
    const wrongPoints = JSON.parse(text); wrongPoints.tables.cards[0].points = 399;
    for (const t of [text.slice(0, -5), '{}', JSON.stringify(bad), JSON.stringify(wrongPoints)]) expect(() => readBackup(t)).toThrow();
    const twice = readBackup(text); twice.tables.cards.push(twice.tables.cards[0]);
    await expect(restoreBackup(store.db, twice)).rejects.toThrow();
    expect(await dump()).toEqual(before);
  });
});
