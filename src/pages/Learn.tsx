import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BANDS, levelsFor } from '../domain/content';
import { nameOf, type Level, type Unit } from '../domain/model';
import type { PathLesson } from '../domain/progress';
import { Card, cx, EmptyState, Icon, Meter, PageHeader, Segmented } from '../ui';
import { ButtonTo, TopicArt } from '../app/pieces';
import { useApp, useStudy } from '../app/study';

export function Learn() {
  const s = useStudy();
  const levels = levelsFor(s.settings.band);
  const [picked, setPicked] = useState<Level | null>(null);
  // Opens on the level you are working in.
  const level = picked && levels.includes(picked) ? picked : s.next?.unit.level ?? s.path.at(-1)?.unit.level ?? levels[0];
  const units = [...new Set(s.path.map((l) => l.unit))].filter((u) => u.level === level);
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  return <>
    <PageHeader title="Learn" />
    <div>
      <Segmented block label="Level" value={level} onChange={setPicked} options={levels.map((l) => ({ value: l, label: levels.length > 2 ? l : `${l}, band ${BANDS[l]}` }))} />
      <p className="ui-muted ed-under">{levels.length > 2 ? `${level} is about band ${BANDS[level]}.` : 'Bands are approximate.'}</p>
    </div>
    {!units.length && <Card><EmptyState icon="book" title={`No ${level} lessons yet`}>They appear here once they are written and approved.</EmptyState></Card>}
    {units.map((unit, i) => (
      <UnitCard key={unit.id} unit={unit} number={i + 1} steps={s.path.filter((l) => l.unit === unit)}
        open={toggled[unit.id] ?? unit === (s.next?.unit ?? units.at(-1))} onToggle={(open) => setToggled({ ...toggled, [unit.id]: open })} />
    ))}
  </>;
}

function UnitCard({ unit, number, steps, open, onToggle }: { unit: Unit; number: number; steps: PathLesson[]; open: boolean; onToggle: (open: boolean) => void }) {
  const { content } = useApp();
  const grammar = nameOf(content.items.get(unit.grammar)!);
  const done = steps.filter((l) => l.state === 'done').length;
  const all = done === steps.length;
  const locked = steps.every((l) => l.state === 'locked');
  return (
    <Card className={cx('ed-unit', open && 'ed-unit-open')}>
      <button type="button" className="ed-unit-head" aria-expanded={open} onClick={() => onToggle(!open)}>
        {!open && <span className="ed-dot" data-state={all ? 'done' : locked ? 'locked' : 'next'}>{all ? <Icon name="check" size={17} strokeWidth={2.4} /> : locked ? <Icon name="lock" size={15} /> : number}</span>}
        <span className="ed-unit-name">{open ? <><small>Unit {number}</small><b>{unit.title}</b></> : <b>Unit {number}, {unit.title}</b>}<small>{grammar}</small></span>
        {open ? <TopicArt topic={unit.topic} /> : <Icon name="chevronDown" size={20} />}
      </button>
      {open && <>
        <div className="ed-line"><span>Lessons done</span><span><b>{done}</b> of {steps.length}</span></div>
        <Meter value={done} max={steps.length} label="Lessons done" />
        <ol className="ed-steps">{steps.map((l) => <Step key={l.lessonId} l={l} grammar={grammar} />)}</ol>
      </>}
    </Card>
  );
}

function Step({ l, grammar }: { l: PathLesson; grammar: string }) {
  const { content } = useApp();
  const { newItems } = l.unit.lessons[l.index];
  const isGrammar = newItems.includes(l.unit.grammar);
  const title = isGrammar ? 'Grammar' : newItems.length ? 'Words in the grammar' : 'Unit check';
  const note = isGrammar ? grammar : newItems.length ? newItems.map((id) => nameOf(content.items.get(id)!)).slice(0, 3).join(', ') : 'Nothing new, mixed questions';
  const body = <>
    <span className="ed-dot" data-state={l.state}>{l.state === 'done' ? <Icon name="check" size={17} strokeWidth={2.4} /> : l.state === 'locked' ? <Icon name="lock" size={15} /> : l.index + 1}</span>
    <span className="ed-step-text"><b>{title}</b><small>{note}</small></span>
  </>;
  return (
    <li data-state={l.state}>
      {l.state === 'done' ? <Link to={`/lesson/${l.lessonId}`} aria-label={`${title}: ${note}. Done. Study it again`}>{body}</Link> : <div>{body}{l.state === 'next' && <ButtonTo to={`/lesson/${l.lessonId}`}>Start</ButtonTo>}{l.state === 'locked' && <span className="ui-sr">Locked</span>}</div>}
    </li>
  );
}
