import { describe, expect, it } from 'vitest';
import { content } from '../test/drafts';
import { formsOf, grade, normalize, oneSlip, type Expected } from './grading';
import type { Word } from './model';

const words = new Set([...content.realWords, 'affect', 'effect', 'rise', 'rose', 'risen']);
const rise: Expected = { kind: 'word', answer: 'risen', accepted: [], forms: ['rise', 'rises', 'rose', 'rising'], synonyms: ['increase', 'go up'], wrong: ['fallen'] };
const show = (typed: string, want: Expected, again = false) => { const v = grade(typed, want, words, again); return v.result === 'retry' ? v.why : v.result; };

describe('typed answers', () => {
  it.each([
    ['risen', 'right'], [' Risen. ', 'right'], ['rose', 'form'], ['rise', 'form'], ['increase', 'synonym'], ['go up', 'synonym'],
    ['rizen', 'typo'], ['rsien', 'typo'], ['risenn', 'typo'], ['fallen', 'wrong'], ['banana', 'wrong'],
  ])('word: %s is %s', (typed, want) => expect(show(typed, rise)).toBe(want));
  it.each([['risen', 'right'], ['rise', 'wrong'], ['rose', 'wrong'], ['rizen', 'typo']])('grammar: %s is %s', (typed, want) => {
    expect(show(typed, { ...rise, kind: 'grammar', synonyms: [] })).toBe(want);
  });
  it('a second soft miss is a miss', () => {
    for (const t of ['rose', 'increase', 'rizen']) expect(show(t, rise, true)).toBe('wrong');
    expect(show('risen', rise, true)).toBe('right');
  });
  it('gives the first letter for a synonym', () => expect(grade('increase', rise, words)).toMatchObject({ hint: 'r' }));
  it('another taught word is wrong, not a slip', () => {
    expect(show('affect', { ...rise, answer: 'effect', forms: ['effects'], synonyms: [] })).toBe('wrong');
  });
  it('accepts both spellings and contractions', () => {
    const w: Expected = { ...rise, answer: 'organise', accepted: ['organize'], forms: [], synonyms: [] };
    expect(show('organize', w)).toBe('right');
    const g: Expected = { kind: 'grammar', answer: 'has not been sleeping', accepted: [], forms: [], synonyms: [], wrong: ['is not sleeping'] };
    expect(show('hasn’t been sleeping', g)).toBe('right');
    expect(show("isn't sleeping", g)).toBe('wrong');
    expect(show("it's growing", { ...g, answer: 'it is growing' })).toBe('right');
    expect(show("it's grown", { ...g, answer: 'it has grown' })).toBe('right');
  });
  it('does not forgive a wrong verb form as a slip', () => {
    const g: Expected = { kind: 'grammar', answer: 'should be left', accepted: [], forms: [], synonyms: [], wrong: ['should leave'] };
    expect(show('should be leave', g)).toBe('wrong');
    expect(show('must be build', { ...g, answer: 'must be built' })).toBe('wrong');
    expect(show('shoud be left', g)).toBe('typo');
  });
  it('knows the forms of a word', () => {
    expect(formsOf(content.items.get('w:restrict:verb') as Word)).toEqual(expect.arrayContaining(['restricts', 'restricted', 'restricting', 'restriction']));
    expect(formsOf(content.items.get('w:fossil-fuel:noun') as Word)).toContain('fossil fuels');
    expect(formsOf(content.items.get('w:subsidy:noun') as Word)).toContain('subsidies');
  });
  it('evens out text', () => expect(normalize('  Low-cost  “housing”, isn’t ')).toBe('low cost housing is not'));
  it('one slip only', () => { expect(oneSlip('cat', 'cart')).toBe(true); expect(oneSlip('cat', 'cat')).toBe(false); expect(oneSlip('cat', 'dot')).toBe(false); });
});
