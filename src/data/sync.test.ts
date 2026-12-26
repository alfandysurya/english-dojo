import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Card } from '../domain/model';
import { at } from '../test/drafts';
import { FakeServer } from '../test/server';
import { exportBackup, readBackup, restoreBackup } from './backup';
import { DojoDb, openFor, progressTables } from './db';
import { createStore, type Given, type Store } from './store';
import { syncOnce, type Remote } from './sync';

let n = 0;
const device = (): Store => createStore(new DojoDb(`sync-${n++}`));
const sync = (s: Store, remote: Remote, now = at(10)) => syncOnce(s.db, remote, () => now);
const given = (cardId: string, right = true): Given => ({ cardId, right, typed: 'x', ms: 4000 });
const W = 'w:soar:verb', R = `${W}#recognize`;
const lesson = (s: Store, now: number, id = 'l1', items = [W, 'c:rely-on'], accuracy = 1) => s.finishLesson({ lessonId: id, newItems: items, answers: [given(`${items[0]}#recognize`)], accuracy }, now);
const dump = async (s: Store) => Object.fromEntries(await Promise.all(progressTables(s.db).map(async (t) => [t.name, await t.toArray()])));
const settle = async (server: Remote, ...all: Store[]) => { for (let i = 0; i < 2; i++) for (const s of all) await sync(s, server); };
const same = async (a: Store, b: Store) => expect(await dump(a)).toEqual(await dump(b));

describe('sync', () => {
  it('brings a second device to the same progress', async () => {
    const server = new FakeServer(), phone = device(), pc = device();
    await lesson(phone, at(10));
    await phone.saveSettings({ examDate: '2027-06-01' }, at(10));
    await settle(server, phone, pc);
    await same(phone, pc);
    expect(await pc.dueCount(at(11))).toBe(2);
    expect(await phone.db.outbox.count()).toBe(0);
    expect((await pc.db.local.get('local'))!.syncedAt).toBe(at(10));
  });
  it('sends only what changed', async () => {
    const server = new FakeServer(), phone = device();
    await lesson(phone, at(10)); await sync(phone, server);
    const sent = server.pushed;
    await sync(phone, server); expect(server.pushed).toBe(sent);
    await phone.saveSettings({ pace: 5 }, at(11)); await sync(phone, server);
    expect(server.pushed).toBe(sent + 1);
  });
  it('keeps both sides when two devices studied offline', async () => {
    const server = new FakeServer(), phone = device(), pc = device();
    await lesson(phone, at(10)); await settle(server, phone, pc);
    await phone.reviewAnswer(given(R, false), at(11, 9));
    await pc.reviewAnswer(given(R), at(11, 12)); // later, so its result counts
    await lesson(phone, at(11, 13), 'l2', ['w:decline:verb'], 0.8);
    await lesson(pc, at(11, 14), 'l2', ['w:decline:verb'], 1);
    await settle(server, phone, pc);
    await same(phone, pc);
    expect(await phone.db.cards.get(R)).toMatchObject({ right: 1, wrong: 0, lastSeenAt: at(11, 12) });
    expect((await phone.db.answers.toArray()).filter((a) => a.mode === 'review')).toHaveLength(2);
    expect(await phone.db.lessons.get('l2')).toMatchObject({ finishedAt: at(11, 13), accuracy: 1, perfect: true });
    expect((await phone.db.activity.toArray()).filter((a) => a.date === '2027-01-11')).toHaveLength(2);
  });
  it('a review counts over practice done later on another device', async () => {
    const server = new FakeServer(), phone = device(), pc = device();
    await lesson(phone, at(10)); await settle(server, phone, pc);
    await phone.reviewAnswer(given(R), at(11, 9));
    await pc.finishGame([given(R)], at(11, 12));
    await settle(server, pc, phone);
    await same(phone, pc);
    expect((await pc.db.cards.get(R) as Card).stage).toBe(2);
  });
  it('carries a deletion, unless the record changed later elsewhere', async () => {
    const server = new FakeServer(), phone = device(), pc = device();
    await lesson(phone, at(10)); await settle(server, phone, pc);
    const remove = async (id: string, now: number) => { await phone.db.cards.delete(id); await phone.db.outbox.put({ table: 'cards', key: id, at: now, rev: 'x' }); };
    await remove(R, at(11, 9)); await remove('c:rely-on#recognize', at(11, 9));
    await pc.reviewAnswer(given(R), at(11, 12));
    await settle(server, phone, pc);
    await same(phone, pc);
    expect(await pc.db.cards.get('c:rely-on#recognize')).toBeUndefined();
    expect(await phone.db.cards.get(R)).toMatchObject({ stage: 2 });
  });
  it('a restored backup replaces the progress on every device, even one that studied meanwhile', async () => {
    const server = new FakeServer(), phone = device(), pc = device();
    await lesson(phone, at(10)); await settle(server, phone, pc);
    const backup = readBackup(await exportBackup(phone.db, at(10)));
    const wanted = await dump(phone);
    await lesson(phone, at(11), 'l2', ['w:decline:verb']); await settle(server, phone, pc);
    await restoreBackup(phone.db, backup);
    await lesson(pc, at(12), 'l3', ['w:mitigate:verb']);
    await sync(phone, server); await sync(pc, server); await sync(phone, server);
    expect(await dump(phone)).toEqual(wanted);
    expect(await dump(pc)).toEqual(wanted);
  });
  it('a backup restored in the middle of a sync still wins', async () => {
    const server = new FakeServer(), phone = device(), pc = device();
    await lesson(phone, at(10)); await sync(phone, server);
    const backup = readBackup(await exportBackup(phone.db, at(10)));
    await lesson(pc, at(11), 'l2', ['w:decline:verb']); await sync(pc, server);
    let once = true;
    const remote: Remote = { ...server.api, pull: async (a) => { const p = await server.pull(a); if (once) { once = false; await restoreBackup(phone.db, backup); } return p; } };
    await sync(phone, remote);
    expect((await dump(phone)).lessons.map((l: { id: string }) => l.id)).toEqual(['l1']);
    await sync(pc, server); await same(phone, pc);
  });
  it('a change made while rows are on their way is sent next', async () => {
    const server = new FakeServer(), phone = device(), pc = device();
    let once = true;
    const remote: Remote = { ...server.api, push: async (r, l, g) => { if (once) { once = false; await phone.saveSettings({ pace: 7 }, at(12)); } return server.push(r, l, g); } };
    await phone.saveSettings({ pace: 5 }, at(10));
    await sync(phone, remote); await sync(pc, server);
    expect((await pc.settings()).pace).toBe(7);
  });
  it('merges when another device saves between fetching and sending', async () => {
    const server = new FakeServer(), phone = device(), pc = device();
    await lesson(phone, at(10)); await lesson(pc, at(11), 'l2', ['w:decline:verb']);
    let once = true;
    const remote: Remote = { ...server.api, push: async (r, l, g) => { if (once) { once = false; await sync(pc, server); } return server.push(r, l, g); } };
    await sync(phone, remote); await sync(pc, server);
    await same(phone, pc);
    expect(await phone.db.lessons.count()).toBe(2);
  });
  it('loses nothing when the connection drops at any point', async () => {
    for (let at_ = 1; at_ <= 4; at_++) for (const after of [false, true]) {
      const server = new FakeServer(), phone = device(), pc = device();
      await lesson(phone, at(10)); await lesson(pc, at(11), 'l2', ['w:decline:verb']); await sync(pc, server);
      let calls = 0;
      const drop = <A extends unknown[], T>(f: (...a: A) => Promise<T>) => async (...a: A): Promise<T> => { const bad = ++calls === at_; if (bad && !after) throw new Error('offline'); const v = await f(...a); if (bad) throw new Error('offline'); return v; };
      await sync(phone, { pull: drop(server.api.pull), push: drop(server.api.push), startGeneration: server.api.startGeneration }).catch(() => {});
      await settle(server, phone, pc);
      await same(phone, pc);
      expect(await pc.db.lessons.count()).toBe(2);
    }
  });
  it('handles more than one batch', async () => {
    const server = new FakeServer(), phone = device(), pc = device();
    await lesson(phone, at(10), 'l1', Array.from({ length: 1201 }, (_, i) => `w:x${i}:noun`));
    await settle(server, phone, pc);
    expect(await pc.db.cards.count()).toBe(1201);
  });
});

describe('accounts on one device', () => {
  it('the first takes over earlier progress and sends it; another starts with its own', async () => {
    const name = `acc-${n++}`;
    const before = createStore(new DojoDb(name)); await lesson(before, at(10)); before.db.close();
    const ann = createStore(await openFor('ann', name)); const annServer = new FakeServer();
    expect(await ann.db.lessons.count()).toBe(1);
    await sync(ann, annServer); const pc = device(); await sync(pc, annServer); expect(await pc.db.lessons.count()).toBe(1);
    ann.db.close();
    const ben = await openFor('ben', name); expect(await ben.lessons.count()).toBe(0); ben.close();
    expect(await (await openFor('ann', name)).lessons.count()).toBe(1);
  });
  it('progress saved by the version without sync is all marked for sending', async () => {
    const name = `old-${n++}`;
    const { default: Dexie } = await import('dexie');
    const old = new Dexie(name);
    old.version(1).stores({ cards: 'id, itemId, due', lessons: 'id', answers: 'id, cardId, at', activity: 'id, date', freezes: 'week', settings: 'id', local: 'id' });
    await old.table('lessons').put({ id: 'l1', finishedAt: 1, accuracy: 1, perfect: true, updatedAt: 1 });
    await old.table('freezes').put({ week: '2027-W01', date: '2027-01-05', updatedAt: 1 });
    old.close();
    const db = await openFor('ann', name);
    expect((await db.outbox.toArray()).map((o) => o.key).sort()).toEqual(['2027-W01', 'l1']);
  });
});
