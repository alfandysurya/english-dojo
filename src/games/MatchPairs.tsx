import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cardId } from '../domain/model';
import { makeRng, shuffle } from '../domain/rng';
import { matchPairs } from '../domain/session';
import { cx, Icon, toast } from '../ui';
import { useApp, useStudy } from '../app/study';
import { Frame, Sheet } from '../session/Frame';
import { GameDone, NothingToPlay } from './Done';

const PAIRS = 5;
const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

export function MatchPairs() {
  const [round, setRound] = useState(0);
  return <Round key={round} again={() => setRound(round + 1)} />;
}

type Side = 'left' | 'right';
function Round({ again }: { again: () => void }) {
  const { content, store } = useApp();
  const s = useStudy();
  const go = useNavigate();
  const [game] = useState(() => {
    const rng = makeRng(Date.now());
    const pairs = matchPairs({ content, cards: s.cards, rng }, s.studied, PAIRS);
    const order = pairs.map((_, i) => i);
    return { pairs, left: shuffle(order, rng), right: shuffle(order, rng) };
  });
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(start);
  const [found, setFound] = useState<number[]>([]);
  const [picked, setPicked] = useState<{ left: number | null; right: number | null }>({ left: null, right: null });
  const [message, setMessage] = useState('');
  const missed = useRef(new Set<number>());
  const [end, setEnd] = useState<{ ms: number; best: boolean } | null>(null);
  const [xp, setXp] = useState<number | null>(null);
  const [shown, setShown] = useState(false);
  const { pairs } = game;
  const over = found.length === pairs.length;
  useEffect(() => {
    if (over) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [over]);

  if (pairs.length < 3) return <NothingToPlay>Match pairs needs at least three collocations that you have studied.</NothingToPlay>;
  if (xp !== null && shown && end) return <GameDone title={end.best ? 'Your best time so far' : `Your best is ${clock(s.settings.bestMatch ?? end.ms)}`} line={clock(end.ms)} xp={xp} again={again} />;

  function tap(side: Side, k: number) {
    const next = { ...picked, [side]: picked[side] === k ? null : k };
    setMessage('');
    if (next.left === null || next.right === null) { setPicked(next); return; }
    setPicked({ left: null, right: null });
    if (next.left !== next.right) {
      missed.current.add(next.left).add(next.right);
      setMessage('Not a pair. Try another one.');
      return;
    }
    const all = [...found, next.left];
    setFound(all);
    if (all.length === pairs.length) void finish(Date.now() - start);
  }
  async function finish(ms: number) {
    setNow(start + ms);
    // Only full rounds compare with each other.
    const best = pairs.length === PAIRS && ms < (s.settings.bestMatch ?? Infinity);
    setEnd({ ms, best });
    try {
      const r = await store.finishGame(pairs.map((p, i) => ({ cardId: cardId(p.itemId, 'recognize'), right: !missed.current.has(i), typed: p.right, ms: ms / pairs.length })), Date.now());
      if (best) await store.saveSettings({ bestMatch: ms }, Date.now());
      setXp(r.xp);
    } catch { toast('The game was not saved.', { tone: 'danger' }); setXp(0); }
  }
  const column = (side: Side) => (
    <div role="group" aria-label={side === 'left' ? 'First half' : 'Second half'}>{game[side].map((k) => {
      const done = found.includes(k);
      return <button key={k} type="button" className={cx('ed-half', done && 'ed-half-done')} aria-pressed={picked[side] === k} disabled={done} onClick={() => tap(side, k)}><span>{pairs[k][side]}</span>{done && <Icon name="check" size={16} strokeWidth={2.4} />}{done && <span className="ui-sr">matched</span>}</button>;
    })}</div>
  );
  return (
    <Frame onLeave={() => void go('/review')} leaveLabel="Leave the game" at={found.length} total={pairs.length}
      dock={over && xp !== null && <Sheet right title={pairs.length === PAIRS ? 'All five matched' : 'All matched'} end={`+${xp} XP`} onContinue={() => { setShown(true); scrollTo(0, 0); }} />}>
      <header className="ed-clock"><b role="timer" aria-live="off">{clock(now - start)}</b><h1>Match the words that go together</h1></header>
      <div className="ed-halves">{column('left')}{column('right')}</div>
      <p className="ed-error" role="status">{message}</p>
    </Frame>
  );
}
