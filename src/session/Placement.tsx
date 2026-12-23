import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cardId } from '../domain/model';
import { blockPassed, placementBlocks, placementItems, type Block } from '../domain/progress';
import { makeRng } from '../domain/rng';
import { RULES } from '../domain/rules';
import { recallQuestion, recognizeQuestion, type Question } from '../domain/session';
import { Button, Card, EmptyState, toast } from '../ui';
import { ButtonTo, plural, StageChip } from '../app/pieces';
import { useSay } from '../app/speech';
import { useApp, useStudy } from '../app/study';
import { AnswerNote } from './AnswerNote';
import { Dock, Frame, Sheet } from './Frame';
import { QuestionStep, type Answered } from './QuestionStep';

const P = RULES.placement;

export function Placement() {
  const { content, store } = useApp();
  const s = useStudy();
  const say = useSay(s.settings.accent);
  const go = useNavigate();
  const [rng] = useState(() => makeRng(Date.now()));
  const unitNumber = (id: string) => { const u = content.units.find((x) => x.id === id)!; return content.units.filter((x) => x.level === u.level).indexOf(u) + 1; };
  const nameOfBlock = (b: Block) => { const [a, z] = [unitNumber(b.units[0].id), unitNumber(b.units.at(-1)!.id)]; return `${b.units[0].level}, ${a === z ? a : `${a} to ${z}`}`; };

  // Blocks whose lessons are all done have nothing to skip.
  const [blocks] = useState(() => {
    const open = new Set(s.path.filter((l) => l.state !== 'done').map((l) => l.unit.id));
    return placementBlocks(content, s.settings.band).filter((b) => b.units.some((u) => open.has(u.id)));
  });
  const ask = (b: Block): Question[] => placementItems(b, rng).map((id, i) => {
    const setup = { content, cards: s.cards, rng };
    const item = content.items.get(id)!;
    // Half choosing, half typing, because known items start both skills.
    return i % 2 ? recallQuestion(setup, item, 'gap') : recognizeQuestion(setup, item);
  });
  const [questions, setQuestions] = useState<Question[]>([]);
  const [scores, setScores] = useState<number[]>([]);
  const [at, setAt] = useState(0);
  const [right, setRight] = useState(0);
  const [last, setLast] = useState<Answered | null>(null);
  const [result, setResult] = useState<{ items: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const block = scores.length;

  async function next() {
    if (saving) return;
    if (at + 1 < questions.length) { setLast(null); setAt(at + 1); scrollTo(0, 0); return; }
    const all = [...scores, right];
    if (blockPassed(right) && blocks[block + 1]) {
      setScores(all); setRight(0); setAt(0); setLast(null); setQuestions(ask(blocks[block + 1])); scrollTo(0, 0);
      return;
    }
    setSaving(true);
    const passed = blocks.filter((_, i) => i < all.length && blockPassed(all[i]));
    const items = passed.flatMap((b) => b.items);
    try {
      await store.finishPlacement({ items, lessons: passed.flatMap((b) => b.units).flatMap((u) => u.lessons).map((l) => l.id) }, Date.now(), rng);
      setResult({ items: items.filter((id) => !s.cards.has(cardId(id, 'recognize'))).length });
      setScores(all);
      scrollTo(0, 0);
    } catch { toast('The result was not saved. Press Continue to try again.', { tone: 'danger' }); }
    setSaving(false);
  }

  if (!blocks.length) return <Frame dock={<Dock><ButtonTo size="lg" block to="/">Go to Home</ButtonTo></Dock>}><EmptyState icon="check" title="Nothing left to skip">Every lesson on your path is already done.</EmptyState></Frame>;

  if (result) {
    const start = s.next;
    return (
      <Frame dock={<Dock><ButtonTo size="lg" block to="/">Go to Home</ButtonTo></Dock>}>
        <header className="ed-done"><p>Your starting point</p><h1>{start ? `${start.unit.level}, Unit ${unitNumber(start.unit.id)}` : 'End of the path'}</h1></header>
        <Card><ul className="ed-blocks">{blocks.map((b, i) => (
          <li key={b.units[0].id}><b>{nameOfBlock(b)}</b>
            <span aria-hidden="true">{Array.from({ length: P.questions }, (_, n) => <i key={n} data-on={n < (scores[i] ?? 0) || undefined} />)}</span>
            {i < scores.length ? <em data-passed={blockPassed(scores[i]) || undefined}>{scores[i]} of {P.questions}{blockPassed(scores[i]) && ', passed'}</em> : <em data-skipped>Not asked</em>}
          </li>
        ))}</ul></Card>
        {result.items > 0 && (
          <Card title={`${plural(result.items, 'item')} start at`} action={<StageChip stage={P.startStage} />}>
            <p className="ui-muted">Their first reviews are spread over {P.spreadDays} days, so you can prove you know them a few at a time.</p>
          </Card>
        )}
      </Frame>
    );
  }
  if (!questions.length) {
    return (
      <Frame onLeave={() => void go(-1)} dock={<Dock>
        <Button size="lg" block onClick={() => setQuestions(ask(blocks[0]))}>Start the check</Button>
        {s.settings.placement === 'open' && <Button size="lg" block variant="secondary" onClick={() => void store.saveSettings({ placement: 'done' }, Date.now()).then(() => go('/'))}>Begin at Unit 1</Button>}
      </Dock>}>
        <header className="ed-done"><h1>Find your starting point</h1><p>Skip what you already know. You can take this again in Settings.</p></header>
        <Card><ul className="ed-numbers">
          <li><b>{blocks.length * P.questions}</b>questions at most, in under 5 minutes</li>
          <li><b>{P.pass}</b>right out of {P.questions} passes a group of up to {P.unitsPerBlock} units</li>
          <li><b>{P.spreadDays}</b>days to review what you already know, a little each day</li>
        </ul></Card>
      </Frame>
    );
  }
  const q = questions[at];
  return (
    <Frame onLeave={() => void go(-1)} leaveLabel="Leave the check" at={block * P.questions + at + 1} total={blocks.length * P.questions}>
      <QuestionStep key={`${block}-${at}`} q={q} say={say} onChecked={(a) => { setLast(a); if (a.right) setRight(right + 1); }}
        sheet={last && <Sheet right={last.right} onContinue={() => void next()}><AnswerNote q={q} right={last.right} /></Sheet>} />
    </Frame>
  );
}
