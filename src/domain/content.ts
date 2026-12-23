// Lookups over the built lesson content.
import { formsOf, irregularForms, normalize } from './grading';
import { nameOf, type Blank, type Collocation, type Item, type Lesson, type Level, type LevelContent, type Sentence, type Unit } from './model';

export interface Content {
  units: Unit[];
  items: Map<string, Item>;
  sentences: Map<string, Sentence>;
  lessons: Map<string, { lesson: Lesson; unit: Unit; index: number }>;
  unitOf: Map<string, Unit>;
  /** Every word that appears in the lessons, to tell a typing slip from a different word. */
  realWords: Set<string>;
}

export const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const BANDS: Record<Level, string> = { A1: '2.0 to 3.0', A2: '3.0 to 3.5', B1: '4.0 to 5.0', B2: '5.5 to 6.5', C1: '7.0 to 8.0', C2: '8.5 to 9.0' };

/** The levels on the path for a target band. */
export function levelsFor(band: number): Level[] {
  return band <= 5 ? ['B1'] : band <= 6.5 ? ['B1', 'B2'] : band <= 8 ? ['B1', 'B2', 'C1'] : ['B1', 'B2', 'C1', 'C2'];
}

export function indexContent(levels: LevelContent[]): Content {
  const units = levels.flatMap((l) => l.units)
    .sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.order - b.order);
  const items = new Map(levels.flatMap((l) => l.items).map((i) => [i.id, i]));
  const sentences = new Map(levels.flatMap((l) => l.sentences).map((s) => [s.id, s]));
  const lessons: Content['lessons'] = new Map();
  const unitOf: Content['unitOf'] = new Map();
  for (const unit of units) {
    unit.lessons.forEach((lesson, index) => {
      lessons.set(lesson.id, { lesson, unit, index });
      for (const id of lesson.newItems) unitOf.set(id, unit);
    });
  }
  const realWords = new Set<string>();
  const add = (t: string) => { for (const w of normalize(t).split(' ')) realWords.add(w.replace(/^[('/]+|[)'/]+$/g, '')); };
  for (const s of sentences.values()) { add(s.text); for (const b of s.blanks) [b.cue, ...b.wrong, ...b.accepted].forEach(add); }
  for (const i of items.values()) { add(nameOf(i)); formsOf(i).forEach(add); }
  for (const w of Array.from(realWords)) irregularForms(w).forEach(add);
  realWords.delete('');
  return { units, items, sentences, lessons, unitOf, realWords };
}

export const pathUnits = (c: Content, band: number): Unit[] => c.units.filter((u) => levelsFor(band).includes(u.level));
export const unitItems = (u: Unit): string[] => u.lessons.flatMap((l) => l.newItems);

/** Sentences that can test an item, each with the blank that does. */
export function sentencesFor(c: Content, item: Item): { sentence: Sentence; blank: Blank }[] {
  const ids = item.kind === 'grammar' ? [...item.practice, ...item.examples] : item.examples;
  return ids.flatMap((id) => {
    const sentence = c.sentences.get(id);
    const blank = sentence?.blanks.find((b) => b.item === item.id);
    return sentence && blank ? [{ sentence, blank }] : [];
  });
}

/** A sentence cut around its blank. */
export function cut(s: Sentence, b: Blank): { before: string; after: string } {
  // The answer as whole words, so "in" is not found inside "since".
  const esc = b.answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const at = s.text.search(new RegExp(`(?<![\\w])${esc}(?![\\w])`));
  if (at < 0) throw new Error(`"${b.answer}" is not in "${s.text}"`);
  return { before: s.text.slice(0, at), after: s.text.slice(at + b.answer.length) };
}
/** The fixed part of a collocation around its gap. */
export function cutPhrase(c: Collocation): { before: string; after: string } {
  const words = c.phrase.split(' ');
  const gap = c.gap.split(' ');
  const at = words.findIndex((_, i) => gap.every((g, j) => words[i + j] === g));
  return { before: words.slice(0, at).join(' '), after: words.slice(at + gap.length).join(' ') };
}
