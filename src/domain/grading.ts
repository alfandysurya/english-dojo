// Checking typed answers. The first rule that fits decides, so the order matters: "rise" is one letter from "risen",
// and a typing-slip check that ran first would forgive a grammar mistake.
import type { Item, Kind, Word } from './model';
import { RULES } from './rules';

export type Verdict =
  | { result: 'right' }
  | { result: 'wrong' }
  /** One more try before it counts. `hint` is the first letter, for a synonym. */
  | { result: 'retry'; why: 'form' | 'synonym' | 'typo'; hint?: string };

export interface Expected {
  kind: Kind;
  answer: string;
  accepted: string[];
  /** Other forms of the same word: rise, rises, rose for "risen". */
  forms: string[];
  synonyms: string[];
  /** Tempting wrong answers from the lesson content. */
  wrong: string[];
}

const CONTRACTIONS: [RegExp, string][] = [
  [/\bwon't\b/g, 'will not'], [/\bcan't\b/g, 'can not'], [/\bcannot\b/g, 'can not'], [/\bshan't\b/g, 'shall not'],
  [/n't\b/g, ' not'], [/'re\b/g, ' are'], [/'ve\b/g, ' have'], [/'ll\b/g, ' will'], [/\bi'm\b/g, 'i am'],
];

/** Capitals, spaces, curly quotes, hyphens, end punctuation and clear contractions evened out. */
export function normalize(text: string): string {
  let s = text.toLowerCase().replace(/[\u2018\u2019\u02bc`]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[-\u2010-\u2015]/g, ' ');
  for (const [from, to] of CONTRACTIONS) s = s.replace(from, to);
  return s.replace(/[.,!?;:"]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** "it's" can be "it is" or "it has", so a typed answer may have several readings. */
function readings(text: string): string[] {
  const s = normalize(text);
  let out = [s];
  for (const [mark, words] of [["'s", ['is', 'has']], ["'d", ['had', 'would']]] as const) {
    const re = new RegExp(`${mark}\\b`, 'g');
    if (re.test(s)) out = out.flatMap((x) => [x, ...words.map((w) => x.replace(re, ` ${w}`))]);
  }
  return out;
}

/** One letter added, missing, changed, or two neighbours swapped. */
export function oneSlip(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (x: string, n: number) => x.slice(i + n);
  return rest(a, 1) === rest(b, 1) || rest(a, 1) === rest(b, 0) || rest(a, 0) === rest(b, 1)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(a, 2) === rest(b, 2));
}

/** `realWords`: every word the lessons contain. A slip that lands on a real word is a different word, not a typing slip. */
export function grade(typed: string, want: Expected, realWords: ReadonlySet<string>, alreadyRetried = false): Verdict {
  const mine = readings(typed);
  const has = (list: string[]) => list.some((x) => readings(x).some((r) => mine.includes(r)));
  const right = [want.answer, ...want.accepted];
  if (has(right)) return { result: 'right' };
  const soft = (v: Verdict): Verdict => (alreadyRetried ? { result: 'wrong' } : v);

  if (has(want.forms)) return want.kind === 'grammar' ? { result: 'wrong' } : soft({ result: 'retry', why: 'form' });
  if (has(want.synonyms)) {
    return RULES.synonymRetry ? soft({ result: 'retry', why: 'synonym', hint: normalize(want.answer)[0] }) : { result: 'wrong' };
  }
  if (has(want.wrong)) return { result: 'wrong' };

  const slip = right.some((r) => {
    const goal = normalize(r);
    if (!oneSlip(mine[0], goal)) return false;
    const known = goal.split(' ');
    return mine[0].split(' ').every((w) => known.includes(w) || !realWords.has(w));
  });
  return slip ? soft({ result: 'retry', why: 'typo' }) : { result: 'wrong' };
}

// ---- word forms ----
const IRREGULAR: Record<string, string[]> = {
  be: ['am', 'is', 'are', 'was', 'were', 'been', 'being'], become: ['became'], break: ['broke', 'broken'], bring: ['brought'],
  build: ['built'], buy: ['bought'], catch: ['caught'], choose: ['chose', 'chosen'], come: ['came'], cut: ['cutting'],
  deal: ['dealt'], do: ['does', 'did', 'done'], draw: ['drew', 'drawn'], drive: ['drove', 'driven'], fall: ['fell', 'fallen'],
  feel: ['felt'], find: ['found'], get: ['got', 'gotten', 'getting'], give: ['gave', 'given'], go: ['went', 'gone'],
  grow: ['grew', 'grown'], have: ['has', 'had'], hold: ['held'], keep: ['kept'], lead: ['led'], leave: ['left'], lose: ['lost'],
  make: ['made'], meet: ['met'], pay: ['paid'], put: ['putting'], rise: ['rose', 'risen'], run: ['ran', 'running'],
  see: ['saw', 'seen'], sell: ['sold'], send: ['sent'], set: ['setting'], speak: ['spoke', 'spoken'], spend: ['spent'],
  take: ['took', 'taken'], teach: ['taught'], think: ['thought'], win: ['won', 'winning'], write: ['wrote', 'written'],
};

export const irregularForms = (word: string): string[] => IRREGULAR[word] ?? [];

/** Every likely form of a word. Extra spellings such as "restrictting" do no harm: nobody types them. */
export function inflect(word: string): string[] {
  const [head, ...tail] = word.toLowerCase().split(' ');
  const e = head.endsWith('e');
  const y = /[^aeiou]y$/.test(head);
  const stem = e || y ? head.slice(0, -1) : head;
  const last = head.at(-1) ?? '';
  const heads = [
    head, ...(IRREGULAR[head] ?? []),
    y ? `${stem}ies` : /(s|x|z|ch|sh)$/.test(head) ? `${head}es` : `${head}s`,
    y ? `${stem}ied` : `${stem}ed`, y ? `${head}ing` : `${stem}ing`,
    `${head}${last}ed`, `${head}${last}ing`,
  ];
  return heads.map((h) => [h, ...tail].join(' '));
}
/** For nouns made of two words, the end changes: fossil fuel, fossil fuels. */
const inflectEnd = (word: string): string[] => {
  const parts = word.split(' ');
  const end = parts.pop() ?? '';
  return inflect(end).map((f) => [...parts, f].join(' '));
};

export function formsOf(item: Item): string[] {
  if (item.kind === 'grammar') return [];
  if (item.kind === 'collocation') return item.pattern.startsWith('verb') && item.phrase.startsWith(item.gap) ? inflect(item.gap) : [item.gap];
  const w: Word = item;
  const base = w.verb
    ? [w.verb.v1, ...w.verb.v2, ...w.verb.v3, ...w.spellings.flatMap(inflect)]
    : w.type === 'noun' ? w.spellings.flatMap(inflectEnd) : w.type === 'phrase' ? w.spellings.flatMap(inflect) : w.spellings;
  return [...new Set([w.headword, ...base, ...(w.otherForms ?? []), ...w.family])];
}
