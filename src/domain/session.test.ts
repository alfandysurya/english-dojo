import { describe, expect, it } from 'vitest';
import { content } from '../test/drafts';

import { startCard } from './mastery';
import { kindOf, type Card, type Stage } from './model';
import { makeRng } from './rng';
import { check, lessonQuestions, matchPairs, recallQuestion, recognizeQuestion, reviewRound, typingGame, type Question, type RecallStyle, type Setup } from './session';

const setup = (seed = 1, cards: Card[] = []): Setup => ({ content, cards: new Map(cards.map((c) => [c.id, c])), rng: makeRng(seed) });
const ids = [...content.items.keys()];
const ok = (q: Question, given = q.type === 'fix' ? q.before + q.answer + q.after : q.answer) => check(q, given, content.realWords).result;

describe('questions', () => {
  it('every item can be asked in every way, and its own answer is right', () => {
    const styles: RecallStyle[] = ['gap', 'meaning', 'listen', 'order', 'fix'];
    for (const id of ids) for (let seed = 1; seed <= 12; seed++) {
      const item = content.items.get(id)!, s = setup(seed);
      const c = recognizeQuestion(s, item);
      if (c.type !== 'choice') throw new Error('not a choice');
      expect(c.options, id).toHaveLength(4);
      expect(new Set(c.options).size, `${id}: ${c.options}`).toBe(4);
      expect(c.options.filter((x) => ok(c, x) === 'right'), id).toEqual([c.answer]);
      for (const style of styles) {
        const q = recallQuestion(s, item, style);
        expect(ok(q), `${id} ${q.type} ${q.answer}`).toBe('right');
        if (q.type === 'fix') expect(ok(q, q.before + q.wrongText + q.after), `${id} unchanged`).toBe('wrong');
        if (q.type === 'order') expect(q.tiles.join(' ')).not.toBe(q.answer);
      }
    }
  });
  it('never offers a synonym as a wrong choice', () => {
    for (let seed = 1; seed < 60; seed++) {
      const q = recognizeQuestion(setup(seed), content.items.get('w:substantial:adjective')!);
      if (q.type === 'choice') expect(q.options).not.toContain(q.task === 'Choose the word' ? 'considerable' : 'large enough to matter');
    }
  });
  it('fixing the mistake grades only the wrong part, and rejects other changes', () => {
    const q = recallQuestion(setup(3), content.items.get('c:fall-sharply')!, 'fix');
    if (q.type !== 'fix') throw new Error('not a fix');
    expect(ok(q, `${q.before}steeply${q.after}`)).toBe('right');
    expect(ok(q, `Nobody${q.answer}${q.after}`)).toBe('wrong');
  });
  it('the same seed gives the same session', () => {
    const u = content.units[0];
    expect(lessonQuestions(setup(9), u, u.lessons[1])).toEqual(lessonQuestions(setup(9), u, u.lessons[1]));
  });
});

describe('lessons', () => {
  it.each(content.units.flatMap((u) => u.lessons.map((l, i) => [l.id, u, i] as const)))('%s goes from choosing to typing', (_id, u, i) => {
    for (let seed = 1; seed < 20; seed++) {
      const qs = lessonQuestions(setup(seed), u, u.lessons[i]);
      expect(qs.length).toBeGreaterThanOrEqual(12);
      expect(qs.length).toBeLessThanOrEqual(14);
      const firstRecall = qs.findIndex((q) => q.skill === 'recall');
      expect(qs.slice(firstRecall).every((q) => q.skill === 'recall')).toBe(true);
      const newItems = u.lessons[i].newItems;
      for (const id of newItems) expect(qs.filter((q) => q.itemId === id).map((q) => q.skill)).toEqual(expect.arrayContaining(['recognize', 'recall']));
      if (newItems.length) expect(qs.every((q) => newItems.includes(q.itemId))).toBe(true);
    }
  });
  it('the unit check is half grammar and brings back the earlier unit', () => {
    const u = content.units[1];
    const qs = lessonQuestions(setup(4), u, u.lessons[5]);
    const grammar = qs.filter((q) => kindOf(q.itemId) === 'grammar');
    expect(grammar).toHaveLength(6);
    expect(grammar.some((q) => q.itemId === content.units[0].grammar)).toBe(true);
    expect(new Set(grammar.map((q) => q.sentence)).size).toBe(6);
  });
});

describe('reviews', () => {
  const G = 'g:passive-with-modals';
  const known = (id: string, stage: Stage) => startCard(id, 'recognize', 0, stage);
  it('grammar uses sentences with learned words, else plain ones, and never the last sentence', () => {
    for (let seed = 1; seed < 40; seed++) {
      const plain = recognizeQuestion(setup(seed, [known('w:emission:noun', 1)]), content.items.get(G)!);
      expect(content.sentences.get(plain.sentence!)!.uses).toEqual([G]);
      const mixed = recognizeQuestion(setup(seed, ['w:emission:noun', 'w:habitat:noun'].map((i) => known(i, 2))), content.items.get(G)!);
      expect(content.sentences.get(mixed.sentence!)!.uses.length).toBeGreaterThan(1);
      const card = { ...known(G, 1), lastSentence: plain.sentence };
      const [next] = reviewRound(setup(seed), [card]);
      expect(next.sentence).not.toBe(plain.sentence);
    }
  });
  it('the question gets harder with the stage', () => {
    const type = (id: string, stage: Stage) => reviewRound(setup(2), [startCard(id, 'recall', 0, stage)])[0].type;
    expect([1, 2, 3, 4].map((s) => type('c:fall-sharply', s as Stage))).toEqual(['type', 'order', 'fix', 'fix']);
    expect([1, 2, 3].map((s) => type('w:soar:verb', s as Stage))).toEqual(['type', 'type', 'type']);
  });
  it('skips cards whose item is no longer in the lessons', () => expect(reviewRound(setup(), [startCard('w:gone:noun', 'recall', 0)])).toEqual([]));
});

describe('games', () => {
  it('typing asks ten different words and collocations', () => {
    const qs = typingGame(setup(5), ids);
    expect(qs).toHaveLength(10);
    expect(new Set(qs.map((q) => q.itemId)).size).toBe(10);
    for (const q of qs) expect(ok(q)).toBe('right');
  });
  it('match pairs never has two right answers for one half', () => {
    for (let seed = 1; seed < 60; seed++) {
      const pairs = matchPairs(setup(seed), ids);
      expect(pairs).toHaveLength(5);
      expect(new Set(pairs.map((p) => p.left)).size).toBe(5);
      expect(new Set(pairs.map((p) => p.right)).size).toBe(5);
    }
  });
});
