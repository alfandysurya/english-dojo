import { useState } from 'react';
import { useBlocker, useNavigate, useParams } from 'react-router-dom';
import type { Given } from '../data/store';
import type { Lesson, Unit } from '../domain/model';
import { cardId, nameOf } from '../domain/model';
import { makeRng } from '../domain/rng';
import { lessonQuestions, type Question } from '../domain/session';
import { Button, Card, Dialog, EmptyState, toast } from '../ui';
import { ItemCard } from '../app/ItemCard';
import { ButtonTo, KIND_NAMES, StageChip } from '../app/pieces';
import { useSay } from '../app/speech';
import { useApp, useStudy } from '../app/study';
import { AnswerNote } from './AnswerNote';
import { Dock, Frame, Sheet } from './Frame';
import { GoalCard } from './GoalCard';
import { QuestionStep, type Answered } from './QuestionStep';

export function LessonPage() {
  const { id = '' } = useParams();
  const { content } = useApp();
  const s = useStudy();
  const go = useNavigate();
  const found = content.lessons.get(id);
  const [state] = useState(() => s.path.find((l) => l.lessonId === id)?.state);
  const [hold, setHold] = useState(() => (state === 'next' ? s.hold : null));

  if (!found || state === 'locked' || !state) {
    return <Frame dock={<Dock><ButtonTo size="lg" block to="/learn">Go to Learn</ButtonTo></Dock>}><EmptyState icon="lock" title={found ? 'This lesson is not open yet' : 'This lesson does not exist'}>{found && 'Finish the lessons before it first.'}</EmptyState></Frame>;
  }
  if (hold) {
    return (
      <Frame onLeave={() => void go('/learn')} dock={<Dock>
        <ButtonTo size="lg" block to={s.due.length ? '/review/session' : '/review'}>{s.due.length ? 'Start review' : 'Play a game'}</ButtonTo>
        <Button size="lg" block variant="secondary" onClick={() => setHold(null)}>Learn more anyway</Button>
      </Dock>}>
        <header className="ed-done"><h1>{hold === 'reviews' ? 'Reviews first' : 'Enough new items for today'}</h1>
          <p>{hold === 'reviews' ? `${s.due.length} reviews are due. New words stick better once those are done.` : `Your pace is ${s.settings.pace} new items a day. What you learn now comes back for review, so more today means more reviews this week.`}</p></header>
      </Frame>
    );
  }
  return <Runner key={id} unit={found.unit} lesson={found.lesson} number={found.index + 1} />;
}

function Runner({ unit, lesson, number }: { unit: Unit; lesson: Lesson; number: number }) {
  const { content, store } = useApp();
  const s = useStudy();
  const say = useSay(s.settings.accent);
  const go = useNavigate();
  const [steps, setSteps] = useState<Question[]>(() => lessonQuestions({ content, cards: s.cards, rng: makeRng(Date.now()) }, unit, lesson));
  const [asked] = useState(steps.length);
  const study = lesson.newItems;
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<Given[]>([]);
  const [last, setLast] = useState<Answered | null>(null);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ xp: number; perfect: boolean; right: number; asked: number } | null>(null);
  const [fresh] = useState(() => new Set(study.filter((id) => !s.cards.has(cardId(id, 'recognize')))));
  const total = study.length + steps.length;
  const q = steps[at - study.length];
  // Nothing is saved until the end, so leaving on the way asks first. This also catches the phone's back gesture.
  const blocker = useBlocker(() => at > 0 && !result);

  if (result) return <Done unit={unit} number={number} result={result} items={study} fresh={fresh} />;

  function onChecked(a: Answered) {
    setLast(a);
    setAnswers((l) => [...l, { cardId: cardId(q.itemId, q.skill), right: a.right, typed: a.typed, sentence: q.sentence, ms: a.ms }]);
    // A miss comes back before the end.
    if (!a.right) setSteps((l) => [...l, q]);
  }
  async function next() {
    if (at + 1 < total) { setLast(null); setAt(at + 1); scrollTo(0, 0); return; }
    if (saving) return;
    setSaving(true);
    // Misses are asked again after the first round, and only first tries count.
    const right = answers.slice(0, asked).filter((a) => a.right).length;
    try {
      const r = await store.finishLesson({ lessonId: lesson.id, newItems: study, answers, accuracy: right / asked }, Date.now());
      setResult({ ...r, right, asked });
      scrollTo(0, 0);
    } catch { toast('The lesson was not saved. Press Continue to try again.', { tone: 'danger' }); }
    setSaving(false);
  }

  const studying = at < study.length ? content.items.get(study[at]) : undefined;
  return (
    <Frame onLeave={() => void go('/learn')} leaveLabel="Leave the lesson" at={at + 1} total={total}
      dock={studying && <Dock><Button key={at} size="lg" block onClick={() => void next()}>Continue</Button></Dock>}>
      {studying && <div className="ui-stack ed-study" key={studying.id}><p className="ui-muted">New {KIND_NAMES[studying.kind].toLowerCase()}</p><ItemCard item={studying} links={false} /></div>}
      {!studying && q && (
        <QuestionStep key={at} q={q} say={say} onChecked={onChecked} sheet={last && (
          <Sheet right={last.right} onContinue={() => void next()}><AnswerNote q={q} right={last.right} then="It comes back before the end." /></Sheet>
        )} />
      )}
      <Dialog open={blocker.state === 'blocked'} onClose={() => blocker.reset?.()} title="Leave the lesson?" footer={<><Button variant="secondary" onClick={() => blocker.proceed?.()}>Leave</Button><Button onClick={() => blocker.reset?.()}>Keep going</Button></>}>
        <p>A lesson is saved when you finish it. If you leave now, you start it again next time.</p>
      </Dialog>
    </Frame>
  );
}

function Done({ unit, number, result, items, fresh }: { unit: Unit; number: number; result: { xp: number; perfect: boolean; right: number; asked: number }; items: string[]; fresh: ReadonlySet<string> }) {
  const { content } = useApp();
  const s = useStudy();
  const added = items.filter((id) => fresh.has(id));
  return (
    <Frame dock={<Dock><div className="ed-pair">
      <ButtonTo variant="secondary" size="lg" to="/">Home</ButtonTo>
      {s.next && !s.hold ? <ButtonTo size="lg" to={`/lesson/${s.next.lessonId}`}>Next lesson</ButtonTo> : <ButtonTo size="lg" to={s.due.length ? '/review/session' : '/learn'}>{s.due.length ? 'Start review' : 'Go to Learn'}</ButtonTo>}
    </div></Dock>}>
      <header className="ed-done"><p>{unit.title}, lesson {number} done</p><h1>{result.perfect ? 'All right first time' : `${result.right} of ${result.asked} right`}</h1></header>
      <GoalCard xp={result.xp} />
      {added.length > 0 && (
        <Card title="New today" note="Their first review is tomorrow.">
          <div className="ui-list">{added.map((id) => {
            const item = content.items.get(id)!;
            return <div className="ui-row" key={id}><span className="ui-row-text"><b>{nameOf(item)}</b><small>{KIND_NAMES[item.kind]}</small></span><StageChip stage={s.stage(id)} /></div>;
          })}</div>
        </Card>
      )}
    </Frame>
  );
}
