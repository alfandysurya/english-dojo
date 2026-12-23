import { describe, expect, it } from 'vitest';
import { files } from '../../src/test/drafts';
import { buildContent } from './lib';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = any;
const run = (change: (units: Raw[]) => void = () => {}, more: Partial<Parameters<typeof buildContent>[0]> = {}) => {
  const f = files();
  change(f.map((x) => x.json));
  return buildContent({ files: f, publishedIds: [], knownWords: null, drafts: true, ...more });
};
const mark = (u: Raw, approved: boolean) => [...u.grammar, ...u.words, ...u.collocations].forEach((i: Raw) => { i.approved = approved; });

describe('lesson checks', () => {
  it('the trial units pass, and are named', () => {
    const r = run();
    expect(r.errors).toEqual([]);
    expect(r.levels[0].units.map((u) => u.title)).toEqual(['Cost of living', 'Protecting nature']);
  });
  it('leaves out what is not approved', () => {
    expect(run((u) => u.forEach((x) => mark(x, false)), { drafts: false })).toMatchObject({ levels: [], heldBack: ['b2-cost-of-living', 'b2-protecting-nature'], approvedIds: [] });
    const r = run((u) => { mark(u[0], false); mark(u[1], true); }, { drafts: false });
    expect(r.levels[0].units.map((u) => u.id)).toEqual(['b2-protecting-nature']);
    const have = new Set(r.levels[0].sentences.map((s) => s.id));
    expect(r.levels[0].units[0].lessons.flatMap((l) => l.sentences).every((s) => have.has(s))).toBe(true);
  });
  it.each<[string, RegExp, (u: Raw[]) => void]>([
    ['a verb without V3', /V1, V2 and V3/, (u) => { delete u[0].words.find((w: Raw) => w.type === 'verb').verb; }],
    ['an empty meaning', /meaning/, (u) => { u[0].words[0].meaning = ' '; }],
    ['an id used twice', /used twice/, (u) => { u[1].words[0].id = u[0].words[0].id; }],
    ['a wrong choice that is right', /also a right answer/, (u) => { const b = u[0].sentences[0].blanks[0]; b.wrong[0] = b.answer; }],
    ['a wrong choice that is a synonym', /listed synonym/, (u) => { u[0].sentences.find((s: Raw) => s.blanks[0].item === 'w:household:noun').blanks[0].wrong[0] = 'home'; }],
    ['an answer missing from its sentence', /is not in/, (u) => { u[0].sentences[0].text = 'Something else.'; }],
    ['a word with no example in the grammar', /no example uses/, (u) => { u[0].sentences.forEach((s: Raw) => { delete s.grammar; }); }],
    ['a missing sentence', /no sentence/, (u) => { u[0].words[0].examples[0] = 's:none'; }],
  ])('catches %s', (_n, message, change) => expect(run(change).errors.join('\n')).toMatch(message));
  it('catches a published id that disappeared', () => expect(run(undefined, { publishedIds: ['w:gone:noun'] }).errors[0]).toMatch(/w:gone:noun was published/));
  it('with a word list, catches words nobody taught', () => expect(run(undefined, { knownWords: new Set(['the']) }).errors.join()).toMatch(/not taught yet/));
});
