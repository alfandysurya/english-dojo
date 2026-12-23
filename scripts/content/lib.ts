// Checks the unit files and turns them into one file per level. Pure, so the tests can run it on made-up units.
import { z } from 'zod';
import { cut } from '../../src/domain/content.ts';
import { formsOf, normalize } from '../../src/domain/grading.ts';
import type { Item, LevelContent, Sentence, Unit } from '../../src/domain/model.ts';

const text = z.string().trim().min(1);
const level = z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
const base = { level, topic: text, tags: z.array(z.enum(['task1', 'task2', 'speaking', 'linking', 'academic', 'idiom'])), source: text, approved: z.boolean() };
const word = z.strictObject({
  id: z.string().regex(/^w:[a-z-]+:[a-z]+\d*$/), ...base, kind: z.literal('word'), headword: text,
  type: z.enum(['verb', 'noun', 'adjective', 'adverb', 'preposition', 'conjunction', 'phrase']), meaning: text,
  verb: z.strictObject({ v1: text, v2: z.array(text).min(1), v3: z.array(text).min(1), regular: z.boolean() }).optional(),
  otherForms: z.array(text).optional(), spellings: z.array(text).min(1),
  synonyms: z.array(z.strictObject({ text, note: text.optional() })).min(1).max(3), family: z.array(text), examples: z.array(text).min(2),
}).refine((w) => w.type !== 'verb' || w.verb, { error: 'a verb needs V1, V2 and V3', path: ['verb'] });
const collocation = z.strictObject({
  id: z.string().regex(/^c:[a-z-]+\d*$/), ...base, kind: z.literal('collocation'), phrase: text, meaning: text, gap: text,
  accepted: z.array(text), wrongPartners: z.array(text).min(3),
  pattern: z.enum(['verb+noun', 'adj+noun', 'adv+adj', 'verb+adv', 'noun+prep', 'verb+prep']), linkedWord: text.optional(), examples: z.array(text).min(1),
});
const grammar = z.strictObject({
  id: z.string().regex(/^g:[a-z-]+\d*$/), ...base, kind: z.literal('grammar'), title: text, rule: text, form: text, area: text,
  mistake: z.strictObject({ wrong: text, right: text, why: text }), examples: z.array(text).min(2).max(3), practice: z.array(text).min(8),
});
const sentence = z.strictObject({
  id: text, text, grammar: text.optional(), uses: z.array(text),
  blanks: z.array(z.strictObject({ item: text, answer: text, accepted: z.array(text), cue: text, wrong: z.array(text).min(3) })).min(1),
});
const unitFile = z.strictObject({
  unit: z.strictObject({
    id: text, title: text.optional(), level, order: z.number().int(), topic: text, grammar: text,
    lessons: z.array(z.strictObject({ id: text, newItems: z.array(text), sentences: z.array(text).min(1) })).length(6),
  }),
  grammar: z.array(grammar).length(1), words: z.array(word), collocations: z.array(collocation), sentences: z.array(sentence),
});

/** "b2-cost-of-living" reads "Cost of living" when the file gives no title. */
const titleFrom = (id: string) => { const t = id.replace(/^[abc][12]-/, '').replaceAll('-', ' '); return t[0].toUpperCase() + t.slice(1); };

export interface BuildInput {
  files: { name: string; json: unknown }[];
  /** Ids already published: progress is stored under them, so none may disappear. */
  publishedIds: string[];
  /** A1 and A2 words, or null while the list has not been added. */
  knownWords: Set<string> | null;
  drafts: boolean;
}
export interface BuildResult { errors: string[]; warnings: string[]; levels: LevelContent[]; heldBack: string[]; approvedIds: string[] }

export function buildContent({ files, publishedIds, knownWords, drafts }: BuildInput): BuildResult {
  const errors: string[] = [], warnings: string[] = [], heldBack: string[] = [];
  const units: { unit: Unit; items: Item[]; sentences: Sentence[]; approved: boolean }[] = [];
  for (const f of files) {
    const r = unitFile.safeParse(f.json);
    if (!r.success) { for (const i of r.error.issues) errors.push(`${f.name}: ${i.path.join('.')}: ${i.message}`); continue; }
    const items = [...r.data.grammar, ...r.data.words, ...r.data.collocations] as Item[];
    units.push({ unit: { ...r.data.unit, title: r.data.unit.title ?? titleFrom(r.data.unit.id) }, items, sentences: r.data.sentences, approved: items.every((i) => i.approved) });
  }
  if (errors.length) return { errors, warnings, levels: [], heldBack, approvedIds: [] };
  units.sort((a, b) => a.unit.level.localeCompare(b.unit.level) || a.unit.order - b.unit.order);

  // One of each id
  const allIds = units.flatMap((u) => [u.unit.id, ...u.unit.lessons.map((l) => l.id), ...u.items.map((i) => i.id), ...u.sentences.map((s) => s.id)]);
  for (const id of new Set(allIds.filter((id, i) => allIds.indexOf(id) !== i))) errors.push(`${id} is used twice`);
  const items = new Map(units.flatMap((u) => u.items).map((i) => [i.id, i]));
  const sentences = new Map(units.flatMap((u) => u.sentences).map((s) => [s.id, s]));
  for (const id of publishedIds) if (!allIds.includes(id)) errors.push(`${id} was published before and is missing now: progress on it would be lost`);

  // Links
  const needSentence = (from: string, ids: string[]) => { for (const id of ids) if (!sentences.has(id)) errors.push(`${from}: no sentence ${id}`); };
  for (const u of units) {
    const own = new Set(u.items.map((i) => i.id));
    const taught = u.unit.lessons.flatMap((l) => l.newItems);
    if (!own.has(u.unit.grammar)) errors.push(`${u.unit.id}: its grammar ${u.unit.grammar} is not in the file`);
    if (u.unit.lessons[0].newItems.join() !== u.unit.grammar) errors.push(`${u.unit.id}: lesson 1 must teach only the grammar`);
    if (u.unit.lessons[5].newItems.length) errors.push(`${u.unit.id}: the unit check must not teach anything new`);
    for (const id of own) if (taught.filter((t) => t === id).length !== 1) errors.push(`${id} must be taught in exactly one lesson`);
    for (const id of taught) if (!own.has(id)) errors.push(`${u.unit.id}: teaches ${id}, which is not in the file`);
    for (const l of u.unit.lessons) needSentence(l.id, l.sentences);
  }
  for (const i of items.values()) {
    needSentence(i.id, i.examples);
    if (i.kind === 'grammar') needSentence(i.id, i.practice);
    for (const id of i.kind === 'grammar' ? [...i.examples, ...i.practice] : i.examples) {
      const s = sentences.get(id);
      if (s && !s.blanks.some((b) => b.item === i.id)) errors.push(`${id} is listed under ${i.id} but has no blank for it`);
    }
    if (i.kind === 'collocation' && !` ${i.phrase} `.includes(` ${i.gap} `)) errors.push(`${i.id}: the gap "${i.gap}" is not in "${i.phrase}"`);
  }

  // Sentences and blanks
  for (const s of sentences.values()) {
    for (const id of s.uses) if (!items.has(id)) errors.push(`${s.id}: uses ${id}, which does not exist`);
    for (const b of s.blanks) {
      const item = items.get(b.item);
      if (!item) { errors.push(`${s.id}: tests ${b.item}, which does not exist`); continue; }
      if (!s.uses.includes(b.item)) errors.push(`${s.id}: tests ${b.item} but does not list it under uses`);
      try { cut(s, b); } catch (e) { errors.push(`${s.id}: ${(e as Error).message}`); }
      const right = new Set([b.answer, ...b.accepted].map(normalize));
      const near = item.kind === 'word' ? item.synonyms.map((x) => normalize(x.text)) : item.kind === 'collocation' ? item.accepted.map(normalize) : [];
      for (const w of b.wrong) {
        if (right.has(normalize(w))) errors.push(`${s.id}: the wrong choice "${w}" is also a right answer`);
        else if (near.includes(normalize(w))) errors.push(`${s.id}: the wrong choice "${w}" is a listed synonym or partner of ${b.item}`);
      }
      if (new Set(b.wrong.map(normalize)).size < b.wrong.length) errors.push(`${s.id}: a wrong choice is listed twice`);
    }
  }

  // Grammar first
  for (const u of units) {
    for (const i of u.items) {
      if (i.kind === 'word' && !i.examples.some((id) => sentences.get(id)?.grammar === u.unit.grammar)) errors.push(`${i.id}: no example uses the unit's grammar`);
      if (i.kind === 'grammar') {
        const plain = i.practice.filter((id) => sentences.get(id)?.uses.every((x) => x === i.id)).length;
        if (plain < 4) errors.push(`${i.id}: only ${plain} practice sentences use no other taught item, and 4 are needed`);
      }
    }
  }

  // Only known or already taught words
  if (!knownWords) warnings.push('content/known.csv is missing, so the check that sentences use only known words did not run');
  else {
    const taught = new Set<string>(knownWords);
    const learn = (i: Item) => { for (const f of formsOf(i)) for (const w of normalize(f).split(' ')) taught.add(w); };
    for (const u of units) for (const l of u.unit.lessons) {
      for (const id of l.newItems) { const i = items.get(id); if (i) { learn(i); if (i.kind === 'collocation') normalize(i.phrase).split(' ').forEach((w) => taught.add(w)); } }
      for (const id of l.sentences) {
        const odd = normalize(sentences.get(id)?.text ?? '').split(' ').filter((w) => !taught.has(w) && !/^\d/.test(w));
        if (odd.length) errors.push(`${id}: uses ${odd.join(', ')}, not taught yet and not A1 or A2`);
      }
    }
  }

  // A unit ships whole or not at all: one missing item would leave a hole in its lessons.
  const shipped = units.filter((u) => { const ok = drafts || u.approved; if (!ok) heldBack.push(u.unit.id); return ok; });
  const have = new Set(shipped.flatMap((u) => u.sentences.map((s) => s.id)));
  const byLevel = new Map<string, LevelContent>();
  for (const u of shipped) {
    const l = byLevel.get(u.unit.level) ?? { level: u.unit.level, units: [], items: [], sentences: [] };
    // A unit check can mix in sentences of an earlier unit that is still held back.
    l.units.push({ ...u.unit, lessons: u.unit.lessons.map((x) => ({ ...x, sentences: x.sentences.filter((id) => have.has(id)) })) });
    l.items.push(...u.items);
    l.sentences.push(...u.sentences);
    byLevel.set(u.unit.level, l);
  }
  const approvedIds = units.filter((u) => u.approved).flatMap((u) => [...u.unit.lessons.map((l) => l.id), ...u.items.map((i) => i.id)]);
  return { errors, warnings, levels: [...byLevel.values()], heldBack, approvedIds };
}

/** How many items name each PDF as their source, and how many name none. */
export function sourceReport(levels: LevelContent[]): string[] {
  const count = new Map<string, number>();
  const all = levels.flatMap((l) => l.items);
  let added = 0;
  for (const i of all) {
    const pdfs = i.source.match(/[^,;]+?\.pdf/g) ?? [];
    if (!pdfs.length) added++;
    for (const p of pdfs) count.set(p.trim(), (count.get(p.trim()) ?? 0) + 1);
  }
  return [...[...count].sort((a, b) => b[1] - a[1]).map(([p, n]) => `${String(n).padStart(4)}  ${p}`), `${String(added).padStart(4)}  not from a PDF`];
}
