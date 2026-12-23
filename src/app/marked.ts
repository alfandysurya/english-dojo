import { cut, cutPhrase } from '../domain/content';
import { inflect, normalize } from '../domain/grading';
import type { Blank, Item, Sentence } from '../domain/model';

/** The part of a sentence that shows the item. For a collocation that is the whole phrase, not only its gap. */
export function marked(item: Item, sentence: Sentence, blank: Blank): { before: string; mark: string; after: string } {
  const { before, after } = cut(sentence, blank);
  if (item.kind !== 'collocation') return { before, mark: blank.answer, after };
  const phrase = cutPhrase(item);
  const fits = (want: string, got: string) => normalize(got) === normalize(want) || inflect(want).includes(normalize(got));
  const lead = phrase.before ? phrase.before.split(' ') : [];
  const tail = phrase.after ? phrase.after.split(' ') : [];
  const b = before.trimEnd().split(' ');
  const a = after.trimStart().split(' ');
  const useLead = lead.length > 0 && lead.every((w, i) => fits(w, b[b.length - lead.length + i] ?? ''));
  const useTail = tail.length > 0 && tail.every((w, i) => fits(w, a[i] ?? ''));
  const from = useLead ? before.trimEnd().length - b.slice(-lead.length).join(' ').length : before.length;
  let mark = before.slice(from) + blank.answer;
  let rest = after;
  if (useTail) {
    const n = after.length - after.trimStart().length + a.slice(0, tail.length).join(' ').length;
    const end = after.slice(0, n).replace(/[.,!?;:]+$/, '');
    mark += end;
    rest = after.slice(end.length);
  }
  return { before: before.slice(0, from), mark, after: rest };
}
