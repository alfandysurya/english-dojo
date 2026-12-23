import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Reviewed } from '../data/store';
import { orderDue, RATINGS, type Rating } from '../domain/mastery';
import { cardId, nameOf, SKILL_NAMES } from '../domain/model';
import { makeRng } from '../domain/rng';
import { RULES } from '../domain/rules';
import { reviewRound, type Question } from '../domain/session';
import { Card, EmptyState, Icon, toast } from '../ui';
import { ButtonTo, capital, KIND_NAMES, plural, StageMove } from '../app/pieces';
import { useSay } from '../app/speech';
import { useApp, useStudy } from '../app/study';
import { AnswerNote } from './AnswerNote';
import { Dock, Frame, Sheet } from './Frame';
import { QuestionStep, type Answered } from './QuestionStep';
import { GoalCard } from './GoalCard';

const signed = (n: number) => (n > 0 ? `+${n} points` : n < 0 ? `−${-n} points` : 'Points unchanged');

export function ReviewSession() {
  const [round, setRound] = useState(0);
  return <Round key={round} again={() => setRound(round + 1)} />;
}

function Round({ again }: { again: () => void }) {
  const { content, store } = useApp();
  const s = useStudy();
  const say = useSay(s.settings.accent);
  const go = useNavigate();
  // The round is fixed when it starts. Answers change the cards, not the questions.
  const [questions] = useState<Question[]>(() => reviewRound({ content, cards: s.cards, rng: makeRng(Date.now()), canListen: !!say }, orderDue(s.due, Date.now(), RULES.reviewRound)));
  const [at, setAt] = useState(0);
  const [results, setResults] = useState<Reviewed[]>([]);
  const [failed, setFailed] = useState(false);
  const [xpBefore] = useState(s.xpToday);
  const q = questions[at];
  const now = results[at];

  if (!questions.length) {
    return <Frame dock={<Dock><ButtonTo size="lg" block to="/review">Go to Review</ButtonTo></Dock>}><EmptyState icon="check" title="All reviews done">Nothing is due right now.</EmptyState></Frame>;
  }
  if (!q) return <Done results={results.filter(Boolean)} xp={s.xpToday - xpBefore} again={again} />;

  async function answer(a: Answered) {
    try {
      const r = await store.reviewAnswer({ cardId: cardId(q.itemId, q.skill), right: a.right, typed: a.typed, sentence: q.sentence, ms: a.ms }, Date.now());
      setResults((l) => { const n = [...l]; n[at] = r; return n; });
    } catch {
      setFailed(true);
      toast('This answer was not saved. It will come back in your next review.', { tone: 'danger' });
    }
  }
  const replace = (r: Reviewed) => setResults((l) => l.map((x, i) => (i === at ? r : x)));
  const next = () => { setFailed(false); setAt(at + 1); scrollTo(0, 0); };
  return (
    <Frame onLeave={() => void go('/review')} leaveLabel="Leave the review" at={at + 1} total={questions.length}>
      <QuestionStep key={at} q={q} say={say} onChecked={(a) => void answer(a)} sheet={now ? <Result key={now.answerId} q={q} r={now} onChange={replace} onContinue={next} /> : failed ? <Sheet right={false} title="Not saved" onContinue={next} /> : null} />
    </Frame>
  );
}

function Result({ q, r, onChange, onContinue }: { q: Question; r: Reviewed; onChange: (r: Reviewed) => void; onContinue: () => void }) {
  const { content, store } = useApp();
  const [rating, setRating] = useState<Rating | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (work: () => Promise<Reviewed>) => {
    if (busy) return;
    setBusy(true);
    try { onChange(await work()); } catch { toast('That change was not saved. Try again.', { tone: 'danger' }); }
    setBusy(false);
  };
  // `r.after` stays the result of the answer, because every rating starts from it.
  const [shown, setShown] = useState(r.after);
  const rateIt = (value: Rating | null) => save(async () => {
    const card = await store.rateReview(r, value, Date.now());
    setRating(value);
    setShown(card);
    return { ...r, rated: card };
  });
  const dispute = () => save(async () => {
    const fixed = await store.disputeReview(r, Date.now());
    setShown(fixed.after);
    setRating(null);
    return fixed;
  });
  const item = content.items.get(q.itemId)!;
  const delta = shown.points - r.before.points;
  return (
    <Sheet right={r.right} end={signed(delta)} onContinue={onContinue}>
      <AnswerNote q={q} right={r.right} then="This one comes back tomorrow." />
      {(r.right || shown.stage !== r.before.stage) && <div className="ed-line ed-moved"><span>{nameOf(item)}, {SKILL_NAMES[q.skill]}</span><StageMove from={r.before.stage} to={shown.stage} /></div>}
      <div>
        <p className="ui-muted" id="rate">How well did you know it? Optional.</p>
        <div className="ed-rates" role="group" aria-labelledby="rate">{RATINGS.map((x) => <button key={x} type="button" aria-pressed={rating === x} onClick={() => void rateIt(rating === x ? null : x)}>{capital(x)}</button>)}</div>
      </div>
      {!r.right && q.type !== 'choice' && <button type="button" className="ed-link" onClick={() => void dispute()}>My answer was right</button>}
    </Sheet>
  );
}

function Done({ results, xp, again }: { results: Reviewed[]; xp: number; again: () => void }) {
  const { content } = useApp();
  const s = useStudy();
  const [all, setAll] = useState(false);
  const right = results.filter((r) => r.right).length;
  const final = useMemo(() => results.map((r) => ({ ...r, end: r.rated ?? r.after })), [results]);
  const up = final.filter((r) => r.end.stage > r.before.stage).sort((a, b) => b.end.stage - a.end.stage);
  const back = [...new Set(final.filter((r) => !r.right || r.end.stage < r.before.stage).map((r) => nameOf(content.items.get(r.before.itemId)!)))];
  return (
    <Frame dock={<Dock><div className="ed-pair">
      <ButtonTo variant="secondary" size="lg" to="/">Home</ButtonTo>
      {s.due.length ? <button type="button" className="ui-btn ui-btn-primary ui-btn-lg" onClick={again}>Review {Math.min(s.due.length, RULES.reviewRound)} more</button>
        : s.next && !s.hold ? <ButtonTo size="lg" to={`/lesson/${s.next.lessonId}`}>Next lesson</ButtonTo>
          : <ButtonTo size="lg" to="/review">Play a game</ButtonTo>}
    </div></Dock>}>
      <header className="ed-done"><p>Review done</p><h1>{right} of {results.length} right</h1></header>
      <GoalCard xp={xp} />
      {up.length > 0 && (
        <Card title="Moved up">
          <div className="ui-list">{up.slice(0, all ? undefined : 4).map((r) => {
            const item = content.items.get(r.before.itemId)!;
            return <div className="ui-row" key={r.before.id}><span className="ui-row-text"><b>{nameOf(item)}</b><small>{KIND_NAMES[item.kind]}, {SKILL_NAMES[r.before.skill]}</small></span><StageMove from={r.before.stage} to={r.end.stage} /></div>;
          })}</div>
          {up.length > 4 && !all && <button type="button" className="ed-more" onClick={() => setAll(true)}>{plural(up.length - 4, 'more', 'more')} moved up<Icon name="chevronDown" size={18} /></button>}
        </Card>
      )}
      {back.length > 0 && <Card title="Back tomorrow"><p className="ui-muted">{back.join(', ')}</p></Card>}
    </Frame>
  );
}
