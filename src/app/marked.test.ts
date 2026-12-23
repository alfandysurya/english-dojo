import { describe, expect, it } from 'vitest';
import { sentencesFor } from '../domain/content';
import { content } from '../test/drafts';
import { marked } from './marked';

const show = (id: string) => {
  const item = content.items.get(id)!;
  return sentencesFor(content, item).map((x) => { const m = marked(item, x.sentence, x.blank); return `${m.before}[${m.mark}]${m.after}`; });
};
describe('the highlighted part of an example', () => {
  it('covers the whole collocation, also when its verb changes form', () => {
    expect(show('c:fall-sharply')).toEqual(['House prices [fell sharply] in 2009.', 'Sales have been [falling sharply] since May.']);
  });
  it('never loses or adds a letter', () => {
    for (const item of content.items.values()) {
      for (const x of sentencesFor(content, item)) {
        const m = marked(item, x.sentence, x.blank);
        expect(m.before + m.mark + m.after).toBe(x.sentence.text);
        expect(m.mark).toContain(x.blank.answer);
      }
    }
  });
});
