// What the app teaches about one word, collocation or grammar point. Used on the item page and as the study card in lessons.
import { Link } from 'react-router-dom';
import { cutPhrase, sentencesFor } from '../domain/content';
import type { Collocation, Grammar, Item, Pattern, Word } from '../domain/model';
import { nameOf } from '../domain/model';
import { Badge, Card, Icon } from '../ui';
import { itemPath, Marked, SpeakButton } from './pieces';
import { useSay } from './speech';
import { useApp, useStudy } from './study';

const PATTERNS: Record<Pattern, string> = {
  'verb+noun': 'verb + noun', 'adj+noun': 'adjective + noun', 'adv+adj': 'adverb + adjective', 'verb+adv': 'verb + adverb', 'noun+prep': 'noun + preposition', 'verb+prep': 'verb + preposition',
};
const describe = (i: Item) => (i.kind === 'word'
  ? `${i.type}${i.verb ? (i.verb.regular ? ', regular' : ', irregular') : ''}`
  : i.kind === 'collocation' ? `collocation, ${PATTERNS[i.pattern]}` : 'grammar');

/** `links` is off in a lesson, where a tap must not leave the study card. */
export function ItemCard({ item, links = true }: { item: Item; links?: boolean }) {
  const { content } = useApp();
  const say = useSay(useStudy().settings.accent);
  const all = sentencesFor(content, item);
  const examples = item.examples.flatMap((id) => all.filter((x) => x.sentence.id === id));
  return <>
    <Card className="ed-item">
      <div className="ed-item-head">
        <div><h1>{nameOf(item)}</h1><p className="ui-muted">{describe(item)}</p></div>
        {item.kind !== 'grammar' && <SpeakButton say={say} text={nameOf(item)} />}
      </div>
      <p className="ed-meaning">{item.kind === 'grammar' ? item.rule : item.meaning}</p>
      {item.kind === 'word' && item.verb && <VerbForms verb={item.verb} />}
      {item.kind === 'grammar' && <Form form={item.form} />}
    </Card>
    {item.kind === 'collocation' && <Partners c={item} />}
    <Card title="Examples">
      <ul className="ed-examples">{examples.map((x) => <li key={x.sentence.id}><Marked item={item} {...x} /></li>)}</ul>
      {item.kind === 'word' && <WordMore word={item} />}
      {item.kind === 'collocation' && links && item.linkedWord && content.items.has(item.linkedWord) && (
        <dl className="ed-facts"><dt>Word</dt><dd><Link to={itemPath(item.linkedWord)}>{nameOf(content.items.get(item.linkedWord)!)}</Link></dd></dl>
      )}
    </Card>
    {item.kind === 'grammar' && <Mistake m={item.mistake} />}
  </>;
}

const VerbForms = ({ verb }: { verb: NonNullable<Word['verb']> }) => (
  <dl className="ed-tiles">{([['V1', [verb.v1]], ['V2', verb.v2], ['V3', verb.v3]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v.join(' / ')}</dd></div>)}</dl>
);
const Form = ({ form }: { form: string }) => (
  <div className="ed-form" role="img" aria-label={form}>
    {form.split(' + ').map((part, i) => <span key={part}>{i > 0 && <i>+</i>}<b>{part.replaceAll('/', ' / ')}</b></span>)}
  </div>
);
function Partners({ c }: { c: Collocation }) {
  const { before, after } = cutPhrase(c);
  const fixed = before && after ? `${before} … ${after}` : before || after;
  return (
    <Card title={`Natural partners for “${fixed}”`}>
      <div className="ui-cluster">{[c.gap, ...c.accepted].map((p) => <Badge key={p} tone="success" icon="check">{p}</Badge>)}</div>
      <h2 className="ed-gap-top">Not used with “{fixed}”</h2>
      <div className="ui-cluster">{c.wrongPartners.map((p) => <Badge key={p} tone="danger" icon="close">{p}</Badge>)}</div>
    </Card>
  );
}
const WordMore = ({ word }: { word: Word }) => (word.synonyms.length > 0 || word.family.length > 0) && (
  <dl className="ed-facts">
    {word.synonyms.length > 0 && <><dt>Synonyms</dt><dd>{word.synonyms.map((s) => <p key={s.text}><b>{s.text}</b>{s.note && <small> {s.note}</small>}</p>)}</dd></>}
    {word.family.length > 0 && <><dt>Family</dt><dd>{word.family.join(', ')}</dd></>}
  </dl>
);
const Mistake = ({ m }: { m: Grammar['mistake'] }) => (
  <Card title="Typical mistake">
    <p className="ed-verdict" data-tone="danger"><i><Icon name="close" size={16} strokeWidth={2.4} /></i><span className="ui-sr">Wrong: </span>{m.wrong}</p>
    <p className="ed-verdict" data-tone="success"><i><Icon name="check" size={16} strokeWidth={2.4} /></i><span className="ui-sr">Right: </span>{m.right}</p>
    <p className="ui-muted">{m.why}</p>
  </Card>
);
