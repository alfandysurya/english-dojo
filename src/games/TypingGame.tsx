import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Given } from '../data/store';
import { sentencesFor } from '../domain/content';
import { practise } from '../domain/mastery';
import { cardId, nameOf } from '../domain/model';
import { makeRng } from '../domain/rng';
import { typingGame } from '../domain/session';
import { toast } from '../ui';
import { useApp, useStudy } from '../app/study';
import { Frame, Sheet } from '../session/Frame';
import { QuestionStep, type Answered } from '../session/QuestionStep';
import { GameDone, NothingToPlay } from './Done';

export function TypingGame() {
  const [round, setRound] = useState(0);
  return <Round key={round} again={() => setRound(round + 1)} />;
}

function Round({ again }: { again: () => void }) {
  const { content, store } = useApp();
  const s = useStudy();
  const go = useNavigate();
  const [questions] = useState(() => typingGame({ content, cards: s.cards, rng: makeRng(Date.now()) }, s.studied));
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<Given[]>([]);
  const [last, setLast] = useState<Answered | null>(null);
  const [xp, setXp] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  if (!questions.length) return <NothingToPlay>Finish a lesson with words first.</NothingToPlay>;
  if (xp !== null) return <GameDone title="Typing done" line={`${answers.filter((a) => a.right).length} of ${questions.length} right`} xp={xp} again={again} />;

  const q = questions[at];
  const item = content.items.get(q.itemId)!;
  const card = s.cards.get(cardId(q.itemId, 'recall'));
  const points = card && last?.right ? practise(card, true, s.now).points - card.points : 0;
  async function next() {
    if (at + 1 < questions.length) { setLast(null); setAt(at + 1); scrollTo(0, 0); return; }
    if (saving) return;
    setSaving(true);
    try { setXp((await store.finishGame(answers, Date.now())).xp); } catch { toast('The game was not saved. Press Continue to try again.', { tone: 'danger' }); }
    setSaving(false);
  }
  return (
    <Frame onLeave={() => void go('/review')} leaveLabel="Leave the game" at={at + 1} total={questions.length}>
      <QuestionStep key={at} q={q} say={null} onChecked={(a) => { setLast(a); setAnswers([...answers, { cardId: cardId(q.itemId, q.skill), right: a.right, typed: a.typed, ms: a.ms }]); }}
        sheet={last && <Sheet right={last.right} end={points > 0 && `+${points} points`} onContinue={() => void next()}><p className="ed-note"><b>{nameOf(item)}</b><br />{sentencesFor(content, item)[0]?.sentence.text}</p></Sheet>} />
    </Frame>
  );
}
