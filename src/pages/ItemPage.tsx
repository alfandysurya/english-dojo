import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { stageFill, stageGoal } from '../domain/mastery';
import { cardId, SKILL_NAMES, STAGE_NAMES, type Skill } from '../domain/model';
import { RULES } from '../domain/rules';
import { Card, EmptyState, Icon, IconButton } from '../ui';
import { ItemCard } from '../app/ItemCard';
import { ButtonTo, capital, plural, showDate, StageChip } from '../app/pieces';
import { useApp, useStudy } from '../app/study';

export function ItemPage() {
  const { id = '' } = useParams();
  const { content } = useApp();
  const go = useNavigate();
  const item = content.items.get(id);
  if (!item) return <EmptyState icon="search" title="This item is not in the lessons" action={<ButtonTo to="/review">Go to Review</ButtonTo>} />;
  const back = () => { if ((history.state as { idx?: number } | null)?.idx) void go(-1); else void go('/review'); };
  return <>
    <header className="ed-top"><IconButton icon="chevronLeft" label="Back" className="ed-round" onClick={back} /><span className="ui-muted">{capital(item.topic)}, {item.level}</span></header>
    <div className="ed-item-grid"><div className="ui-stack"><ItemCard item={item} /></div><Progress id={id} /></div>
  </>;
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

function Progress({ id }: { id: string }) {
  const s = useStudy();
  const stage = s.stage(id);
  const recognize = s.cards.get(cardId(id, 'recognize')), recall = s.cards.get(cardId(id, 'recall'));
  const low: Skill = recall && recognize && recall.stage < recognize.stage ? 'recall' : 'recognize';
  return (
    <Card title="Your progress" action={<StageChip stage={stage} />}>
      <div className="ed-skills"><SkillTile id={id} skill="recognize" /><SkillTile id={id} skill="recall" /></div>
      {recognize && recall && recall.stage !== recognize.stage && <p className="ui-muted">The lowest skill sets the level. Practise {SKILL_NAMES[low]} first.</p>}
      <details className="ed-fold"><summary>Why these levels?<Icon name="chevronDown" size={17} /></summary>
        <p>Recognize means you can choose the answer. Recall means you can produce it yourself.</p>
        <p>A right review adds {RULES.points.reviewRight} points and moves a skill up a level. A miss takes {RULES.points.miss} points and brings it back the next day.</p>
        <ul>{([1, 2, 3, 4] as const).map((n) => <li key={n}><StageChip stage={n} /> {n === 1 ? 'checked the next day' : `checked after ${plural(RULES.waitDays[n], 'day')}`}</li>)}</ul>
        <p>Lessons and games add a few points inside a level. Only reviews change the level.</p>
      </details>
    </Card>
  );
}

function SkillTile({ id, skill }: { id: string; skill: Skill }) {
  const { store } = useApp();
  const s = useStudy();
  const card = s.cards.get(cardId(id, skill));
  const [open, setOpen] = useState(false);
  const answers = useLiveQuery(async () => (open ? store.lastAnswers(cardId(id, skill)) : []), [open, id, skill, store]);
  const name = SKILL_NAMES[skill];
  if (!card) {
    return <div className="ed-skill"><div className="ed-skill-head"><b>{name}</b><StageChip stage={0} /></div><small>{skill === 'recall' ? 'Opens when Recognize reaches Familiar.' : 'Starts with its lesson.'}</small></div>;
  }
  return (
    <button type="button" className="ed-skill" aria-expanded={open} onClick={() => setOpen(!open)} aria-label={`${name}, ${STAGE_NAMES[card.stage]}, ${card.points} of ${stageGoal(card.stage)} points. Show the last answers`}>
      <span className="ed-skill-head"><b>{name}</b><StageChip stage={card.stage} /></span>
      <span className="ed-bar" data-stage={card.stage}><i style={{ width: `${stageFill(card) * 100}%` }} /></span>
      <span className="ed-skill-nums"><small>{card.points} / {stageGoal(card.stage)}</small>{card.lastDelta !== 0 && <small data-good={card.lastDelta > 0}>{signed(card.lastDelta)}</small>}</span>
      {open && <span className="ed-answers">
        <small>Next check {showDate(card.due, false)}</small>
        {answers?.map((a) => <small key={a.id}><Icon name={a.right ? 'check' : 'close'} size={14} strokeWidth={2.4} />{new Date(a.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, {a.right ? 'right' : 'missed'}{a.mode !== 'review' && ` in a ${a.mode}`}</small>)}
        {answers?.length === 0 && <small>No answers yet.</small>}
      </span>}
    </button>
  );
}
