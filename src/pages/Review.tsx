import { useState } from 'react';
import { Link } from 'react-router-dom';
import { normalize } from '../domain/grading';
import { kindOf, meaningOf, nameOf } from '../domain/model';
import { Button, Card, EmptyState, Icon, PageHeader, SearchInput } from '../ui';
import { ButtonTo, Glyph, itemPath, KIND_PLURALS, KINDS, plural, showDate, StageChip } from '../app/pieces';
import { useApp, useStudy } from '../app/study';

const GAMES = [
  { to: '/games/flashcards', name: 'Flashcards', note: 'Flip, then know or again', icon: 'cards' },
  { to: '/games/match', name: 'Match pairs', note: 'Collocations on the clock', icon: 'match' },
  { to: '/games/typing', name: 'Typing', note: 'Meaning first, then type', icon: 'keyboard' },
] as const;
const PAGE = 20;

export function Review() {
  const { content } = useApp();
  const s = useStudy();
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(PAGE);
  const words = normalize(search);
  const found = s.studied.map((id) => content.items.get(id)!).reverse()
    .filter((i) => !words || normalize(`${nameOf(i)} ${meaningOf(i)} ${i.topic}`).includes(words));
  const nextDate = [...s.cards.values()].filter((c) => content.items.has(c.itemId)).map((c) => c.due).sort()[0];

  if (!s.studied.length) {
    return <>
      <PageHeader title="Review" />
      <Card><EmptyState icon="repeat" title="Nothing to review yet" action={s.next && <ButtonTo to={`/lesson/${s.next.lessonId}`}>Open the first lesson</ButtonTo>}>
        What you study in a lesson comes back here the next day. The games open then too.</EmptyState></Card>
    </>;
  }
  return <>
    <PageHeader title="Review" />
    <Card title={s.due.length ? `${s.due.length} due today` : 'All reviews done'}>
      {s.due.length ? <>
        <dl className="ed-tiles ed-counts">{KINDS.map((k) => <div key={k}><dd>{s.due.filter((c) => kindOf(c.itemId) === k).length}</dd><dt>{KIND_PLURALS[k]}</dt></div>)}</dl>
        <ButtonTo size="lg" block to="/review/session">Start review</ButtonTo>
      </> : <p className="ui-muted">The next one is due on {showDate(nextDate, false)}.</p>}
    </Card>
    <section>
      <h2 className="ed-section">Games</h2><p className="ui-muted ed-section">Extra practice. Your review dates stay the same.</p>
      <div className="ed-games">{GAMES.map((g) => <Link key={g.to} to={g.to} className="ui-card ui-lift"><i data-game={g.icon}><Glyph name={g.icon} /></i><b>{g.name}</b><small>{g.note}</small></Link>)}</div>
    </section>
    <Card title="Everything you have learned">
      <SearchInput placeholder="Search words or grammar" aria-label="Search words or grammar" value={search} onChange={(e) => { setSearch(e.target.value); setShown(PAGE); }} />
      <div className="ui-list ed-found">
        {found.slice(0, shown).map((i) => (
          <Link key={i.id} to={itemPath(i.id)} className="ui-row"><span className="ui-row-text"><b>{nameOf(i)}</b><small className="ed-one-line">{meaningOf(i)}</small></span><StageChip stage={s.stage(i.id)} /></Link>
        ))}
      </div>
      {!found.length && <p className="ui-muted ed-none">Nothing you have learned matches “{search}”.</p>}
      {found.length > shown && <Button variant="secondary" block onClick={() => setShown(shown + PAGE)}>Show more<Icon name="chevronDown" size={18} /></Button>}
      <p className="ui-sr" role="status">{search && plural(found.length, 'result')}</p>
    </Card>
  </>;
}
