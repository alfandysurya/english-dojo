// Builds the questions of every lesson, review round, placement block and game. The same inputs give the same questions.
import { cut, cutPhrase, sentencesFor, unitItems, type Content } from './content';
import { formsOf, grade, normalize, type Expected, type Verdict } from './grading';
import { cardId, type Card, type Collocation, type Item, type Lesson, type Skill, type Stage, type Unit, type Word } from './model';
import { pick, shuffle, type Rng } from './rng';
import { RULES } from './rules';

interface Base {
  itemId: string;
  skill: Skill;
  /** What to do, such as "Choose the correct form". */
  task: string;
  answer: string;
  sentence?: string;
  /** Shown after a miss. */
  why?: string;
}
/** A sentence with a gap, or a plain prompt. */
export interface Gap { before: string; after: string; cue: string }
export type Question =
  | (Base & { type: 'choice'; prompt?: string; gap?: Gap; options: string[] })
  | (Base & { type: 'type'; prompt?: string; gap?: Gap; expected: Expected })
  | (Base & { type: 'listen'; say: string; expected: Expected })
  | (Base & { type: 'order'; meaning?: string; tiles: string[] })
  | (Base & { type: 'fix'; wrongText: string; before: string; after: string; expected: Expected });

export type Cards = ReadonlyMap<string, Card>;
export interface Setup { content: Content; cards: Cards; rng: Rng; canListen?: boolean }

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const startsSentence = (before: string) => before.trim() === '';

function expectedFor(item: Item, answer: string, accepted: string[], wrong: string[]): Expected {
  return {
    kind: item.kind, answer, accepted, wrong, forms: formsOf(item),
    synonyms: item.kind === 'word' ? item.synonyms.map((s) => s.text) : [],
  };
}
const whyOf = (item: Item) => (item.kind === 'grammar' ? item.mistake.why : undefined);

/** Do two words share a meaning, a family or a spelling? Then neither can be a wrong choice for the other. */
function related(a: Word, b: Word): boolean {
  const names = (w: Word) => [w.headword, ...w.spellings, ...w.family, ...(w.otherForms ?? [])].map(normalize);
  const near = (w: Word) => w.synonyms.map((s) => normalize(s.text));
  const an = names(a), bn = names(b), as = near(a), bs = near(b);
  return an.some((x) => bn.includes(x) || bs.includes(x)) || as.some((x) => bn.includes(x) || bs.includes(x));
}

/** Three wrong words: same level and type first, then the same level, then anything. */
function wrongWords(s: Setup, word: Word, count = 3): Word[] {
  const pool = [...s.content.items.values()].filter((i): i is Word => i.kind === 'word' && i.id !== word.id && !related(i, word));
  const rank = (w: Word) => (w.type === word.type ? 0 : 2) + (w.level === word.level ? 0 : 1);
  const out: Word[] = [];
  for (const w of shuffle(pool, s.rng).sort((a, b) => rank(a) - rank(b))) {
    if (out.length === count) break;
    if (!out.some((o) => related(o, w) || o.meaning === w.meaning)) out.push(w);
  }
  return out;
}

/** A sentence that tests the item: not the one shown last time, and for grammar only with words already learned. */
function chooseSentence(s: Setup, item: Item, avoid?: string, only?: ReadonlySet<string>) {
  const all = sentencesFor(s.content, item);
  let pool = only ? all.filter((x) => only.has(x.sentence.id)) : all;
  if (!pool.length) pool = all;
  if (item.kind === 'grammar' && !only) {
    const others = (x: (typeof all)[number]) => x.sentence.uses.filter((id) => id !== item.id);
    const known = (id: string) => (s.cards.get(cardId(id, 'recognize'))?.stage ?? 0) >= 2;
    const mixed = pool.filter((x) => others(x).length > 0 && others(x).every(known));
    const plain = pool.filter((x) => others(x).length === 0);
    const fresh = (list: typeof all) => list.filter((x) => x.sentence.id !== avoid);
    pool = [fresh(mixed), fresh(plain), fresh(pool)].find((l) => l.length) ?? pool;
  }
  const fresh = pool.filter((x) => x.sentence.id !== avoid);
  const from = fresh.length ? fresh : pool;
  return from.length ? pick(from, s.rng) : undefined;
}

interface Options { avoid?: string; only?: ReadonlySet<string> }

/** Recognize: choose the answer. */
export function recognizeQuestion(s: Setup, item: Item, o: Options = {}): Question {
  const base = { itemId: item.id, skill: 'recognize' as const, type: 'choice' as const, why: whyOf(item) };
  if (item.kind === 'word') {
    const wrong = wrongWords(s, item);
    if (s.rng() < 0.5) {
      return { ...base, task: 'Choose the meaning', prompt: item.headword, answer: item.meaning, options: shuffle([item.meaning, ...wrong.map((w) => w.meaning)], s.rng) };
    }
    return { ...base, task: 'Choose the word', prompt: item.meaning, answer: item.headword, options: shuffle([item.headword, ...wrong.map((w) => w.headword)], s.rng) };
  }
  const found = chooseSentence(s, item, o.avoid, o.only);
  if (!found) {
    if (item.kind === 'grammar') throw new Error(`${item.id} has no sentence`);
    const { before, after } = cutPhrase(item);
    return { ...base, task: 'Choose the natural partner', gap: { before, after, cue: item.meaning }, answer: item.gap, options: shuffle([item.gap, ...item.wrongPartners.slice(0, 3)], s.rng) };
  }
  const { sentence, blank } = found;
  return {
    ...base, task: item.kind === 'grammar' ? 'Choose the correct form' : 'Choose the natural partner',
    gap: { ...cut(sentence, blank), cue: blank.cue }, sentence: sentence.id, answer: blank.answer,
    options: shuffle([blank.answer, ...blank.wrong.slice(0, 3)], s.rng),
  };
}

export type RecallStyle = 'gap' | 'meaning' | 'listen' | 'order' | 'fix';

export function recallStyle(item: Item, stage: Stage, rng: Rng, canListen = false): RecallStyle {
  if (stage <= 1) return 'gap';
  if (item.kind === 'word') return stage >= 3 && canListen && rng() < 0.5 ? 'listen' : 'meaning';
  return stage === 2 ? 'order' : 'fix';
}

/** Recall: produce the answer. */
export function recallQuestion(s: Setup, item: Item, style: RecallStyle, o: Options = {}): Question {
  const base = { itemId: item.id, skill: 'recall' as const, why: whyOf(item) };
  if (item.kind === 'word' && (style === 'meaning' || style === 'listen')) {
    const expected = expectedFor(item, item.headword, item.spellings, []);
    return style === 'listen'
      ? { ...base, type: 'listen', task: 'Listen and type the word', say: item.headword, answer: item.headword, expected }
      : { ...base, type: 'type', task: 'Type the word for this meaning', prompt: item.meaning, answer: item.headword, expected };
  }
  const found = chooseSentence(s, item, o.avoid, o.only);
  if (!found) throw new Error(`${item.id} has no sentence`);
  const { sentence, blank } = found;
  const { before, after } = cut(sentence, blank);
  const expected = expectedFor(item, blank.answer, blank.accepted, blank.wrong);
  const shared = { ...base, sentence: sentence.id };
  if (style === 'order' && item.kind !== 'word') {
    return { ...shared, type: 'order', task: 'Put the words in order', answer: sentence.text, meaning: item.kind === 'collocation' ? item.meaning : undefined, tiles: mixTiles(sentence.text.split(' '), s.rng) };
  }
  if (style === 'fix' && item.kind !== 'word') {
    const bad = pick(blank.wrong, s.rng);
    return { ...shared, type: 'fix', task: 'Find and fix the mistake', before, after, wrongText: startsSentence(before) ? capital(bad) : bad, answer: blank.answer, expected };
  }
  return { ...shared, type: 'type', task: item.kind === 'grammar' ? 'Type the correct form' : 'Type the missing word', gap: { before, after, cue: blank.cue }, answer: blank.answer, expected };
}

/** Shuffled, and never already in order. */
function mixTiles(words: string[], rng: Rng): string[] {
  if (new Set(words).size < 2) return words;
  let out = shuffle(words, rng);
  while (out.join(' ') === words.join(' ')) out = shuffle(words, rng);
  return out;
}

/** Marks an answer: the chosen option, the typed text, the tiles in order, or the whole corrected sentence. */
export function check(q: Question, given: string, realWords: ReadonlySet<string>, alreadyRetried = false): Verdict {
  if (q.type === 'choice' || q.type === 'order') return { result: given === q.answer ? 'right' : 'wrong' };
  if (q.type !== 'fix') return grade(given, q.expected, realWords, alreadyRetried);
  // Only the corrected part is graded. Any change to the rest of the sentence is a miss.
  const all = normalize(given), before = normalize(q.before), after = normalize(q.after);
  const parts = all.split(' '), b = before ? before.split(' ') : [], a = after ? after.split(' ') : [];
  const kept = b.every((w, i) => parts[i] === w) && a.every((w, i) => parts[parts.length - a.length + i] === w) && parts.length > b.length + a.length;
  return kept ? grade(parts.slice(b.length, parts.length - a.length).join(' '), q.expected, realWords, alreadyRetried) : { result: 'wrong' };
}

// ---- sessions ----

export function reviewRound(s: Setup, due: Card[]): Question[] {
  return due.flatMap((card) => {
    const item = s.content.items.get(card.itemId);
    if (!item) return [];
    const o = { avoid: card.lastSentence };
    return [card.skill === 'recognize' ? recognizeQuestion(s, item, o) : recallQuestion(s, item, recallStyle(item, card.stage, s.rng, s.canListen), o)];
  });
}

/** The questions after the study cards: choosing first, then typing. */
export function lessonQuestions(s: Setup, unit: Unit, lesson: Lesson): Question[] {
  if (!lesson.newItems.length) return unitCheck(s, unit, lesson);
  const items = lesson.newItems.map((id) => itemOf(s, id));
  const only = new Set(lesson.sentences);
  const last = new Map<string, string>();
  const run = (item: Item, make: (o: Options) => Question) => {
    const q = make({ only, avoid: last.get(item.id) });
    if (q.sentence) last.set(item.id, q.sentence);
    return q;
  };
  if (items.length === 1) {
    const [item] = items;
    const half = RULES.lessonQuestions / 2;
    // Walk through the lesson's own sentences first, so none repeats before all were used.
    const own = shuffle(sentencesFor(s.content, item).filter((x) => only.has(x.sentence.id)), s.rng);
    return Array.from({ length: RULES.lessonQuestions }, (_, i) => {
      const o = own.length ? { only: new Set([own[i % own.length].sentence.id]) } : {};
      return i < half ? recognizeQuestion(s, item, o) : recallQuestion(s, item, i < RULES.lessonQuestions - 2 || item.kind === 'word' ? 'gap' : 'order', o);
    });
  }
  return [
    ...shuffle(items, s.rng).map((i) => run(i, (o) => recognizeQuestion(s, i, o))),
    ...shuffle(items, s.rng).map((i) => run(i, (o) => recallQuestion(s, i, 'gap', o))),
  ];
}

/** Nothing new: half from this unit's words and collocations, half grammar, from earlier units where there are any. */
function unitCheck(s: Setup, unit: Unit, lesson: Lesson): Question[] {
  const half = RULES.lessonQuestions / 2;
  const own = shuffle(unitItems(unit).filter((id) => id !== unit.grammar), s.rng).slice(0, half);
  const words = own.map((id, i) => (i < half / 2 ? recognizeQuestion(s, itemOf(s, id)) : recallQuestion(s, itemOf(s, id), 'gap')));

  const at = s.content.units.indexOf(unit);
  const earlier = shuffle(s.content.units.slice(0, Math.max(0, at)).map((u) => u.grammar), s.rng);
  const only = new Set(lesson.sentences);
  const used = new Set<string>();
  const grammar = Array.from({ length: half }, (_, i) => {
    const id = i % 2 && earlier.length ? earlier[(i >> 1) % earlier.length] : unit.grammar;
    const item = itemOf(s, id);
    const all = sentencesFor(s.content, item).map((x) => x.sentence.id).filter((x) => !used.has(x));
    const listed = all.filter((x) => only.has(x));
    const o = { only: new Set(listed.length ? listed : all) };
    const q = i < half / 2 ? recognizeQuestion(s, item, o) : recallQuestion(s, item, 'gap', o);
    if (q.sentence) used.add(q.sentence);
    return q;
  });
  return [...words, ...grammar].sort((a, b) => Number(a.skill === 'recall') - Number(b.skill === 'recall'));
}

/** The typing game: ten meanings, words and collocations already studied. */
export function typingGame(s: Setup, itemIds: string[], count = 10): Question[] {
  return shuffle(itemIds, s.rng).map((id) => itemOf(s, id)).filter((i) => i.kind !== 'grammar').slice(0, count).map((item) => (
    item.kind === 'word' ? recallQuestion(s, item, 'meaning') : {
      type: 'type', itemId: item.id, skill: 'recall', task: 'Type the collocation for this meaning', prompt: item.meaning, answer: item.phrase,
      expected: { kind: 'collocation', answer: item.phrase, accepted: item.accepted.map((a) => withPartner(item, a)), forms: formsOf(item).map((f) => withPartner(item, f)), synonyms: [], wrong: item.wrongPartners.map((w) => withPartner(item, w)) },
    }));
}
function withPartner(c: Collocation, partner: string): string {
  const { before, after } = cutPhrase(c);
  return [before, partner, after].filter(Boolean).join(' ');
}

export interface Pair { itemId: string; left: string; right: string }
/** Match pairs: up to five collocations cut in two, where no left half fits a second right half. */
export function matchPairs(s: Setup, itemIds: string[], count = 5): Pair[] {
  const picked: Collocation[] = [];
  for (const id of shuffle(itemIds, s.rng)) {
    const c = s.content.items.get(id);
    if (picked.length === count) break;
    if (c?.kind !== 'collocation') continue;
    const partners = (x: Collocation) => [x.gap, ...x.accepted].map(normalize);
    // Prepositions fit many phrases ("a rise in", "rely on"), so a round holds at most one of them.
    const isPrep = (x: Collocation) => x.pattern.endsWith('prep');
    if (picked.some((p) => partners(p).some((g) => partners(c).includes(g)) || (isPrep(p) && isPrep(c)))) continue;
    picked.push(c);
  }
  return picked.map((c) => {
    const { before, after } = cutPhrase(c);
    return before && after ? { itemId: c.id, left: `${before} … ${after}`, right: c.gap }
      : before ? { itemId: c.id, left: before, right: c.gap } : { itemId: c.id, left: c.gap, right: after };
  });
}

function itemOf(s: Setup, id: string): Item {
  const item = s.content.items.get(id);
  if (!item) throw new Error(`No item ${id}`);
  return item;
}
