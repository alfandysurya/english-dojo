import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Given } from '../data/store';
import { sentencesFor } from '../domain/content';
import { cardId, meaningOf, nameOf, type Item } from '../domain/model';
import { makeRng, shuffle } from '../domain/rng';
import { Button, Icon, toast } from '../ui';
import { capital, plural, SpeakButton, typeOf } from '../app/pieces';
import { useSay } from '../app/speech';
import { useApp, useStudy } from '../app/study';
import { Dock, Frame } from '../session/Frame';
import { GameDone, NothingToPlay } from './Done';

const ROUND = 10;
const SWIPE = 90;
const uniq = (l: string[]) => [...new Set(l)].sort();

export function Flashcards() {
  const { content } = useApp();
  const s = useStudy();
  const [items] = useState(() => s.studied.map((id) => content.items.get(id)!));
  const [filter, setFilter] = useState({ level: '', topic: '', type: '' });
  const [round, setRound] = useState(0);
  if (!items.length) return <NothingToPlay>Finish your first lesson, then its items appear here.</NothingToPlay>;
  const fits = (i: Item, f = filter) => (!f.level || i.level === f.level) && (!f.topic || i.topic === f.topic) && (!f.type || typeOf(i) === f.type);
  // Only choices that still leave a card.
  const choices = (key: keyof typeof filter, get: (i: Item) => string) => uniq(items.filter((i) => fits(i, { ...filter, [key]: '' })).map(get));
  const pick = (patch: Partial<typeof filter>) => { setFilter({ ...filter, ...patch }); setRound(round + 1); };
  const filters = (
    <div className="ed-filters">
      <Pick label="Level" all="Level" value={filter.level} options={choices('level', (i) => i.level)} onChange={(level) => pick({ level })} />
      <Pick label="Topic" all="Topic" value={filter.topic} options={choices('topic', (i) => i.topic)} onChange={(topic) => pick({ topic })} />
      <Pick label="Type" all="Type" value={filter.type} options={choices('type', typeOf)} onChange={(type) => pick({ type })} />
    </div>
  );
  return <Round key={round} items={items.filter((i) => fits(i))} filters={filters} again={() => setRound(round + 1)} />;
}
const Pick = ({ label, all, value, options, onChange }: { label: string; all: string; value: string; options: string[]; onChange: (v: string) => void }) => (
  <span className="ed-pick"><select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}><option value="">{value ? 'All' : all}</option>{options.map((o) => <option key={o} value={o}>{capital(o)}</option>)}</select><Icon name="chevronDown" size={16} /></span>
);

function Round({ items, filters, again }: { items: Item[]; filters: React.ReactNode; again: () => void }) {
  const { content, store } = useApp();
  const s = useStudy();
  const say = useSay(s.settings.accent);
  const go = useNavigate();
  const [deck, setDeck] = useState(() => shuffle(items, makeRng(Date.now())).slice(0, ROUND));
  const [total] = useState(deck.length);
  const [back, setBack] = useState(false);
  const [answers, setAnswers] = useState<Given[]>([]);
  const [xp, setXp] = useState<number | null>(null);
  const start = useRef(0);
  const saving = useRef(false);
  const item = deck[0];
  useEffect(() => { start.current = Date.now(); }, [item]);

  async function answer(knew: boolean) {
    if (!item || saving.current) return;
    const id = cardId(item.id, 'recognize');
    // The first answer of a card is the one that counts.
    const list = answers.some((a) => a.cardId === id) ? answers : [...answers, { cardId: id, right: knew, typed: knew ? 'know' : 'again', ms: Date.now() - start.current }];
    const rest = knew ? deck.slice(1) : [...deck.slice(1), item];
    if (!rest.length) {
      saving.current = true;
      try { setXp((await store.finishGame(list, Date.now())).xp); } catch { toast('The game was not saved. Try again.', { tone: 'danger' }); }
      saving.current = false;
      return;
    }
    setAnswers(list);
    setBack(false);
    // A single card left that is not known yet stays on top.
    setDeck(rest);
  }
  const keys = useRef(answer);
  useEffect(() => { keys.current = answer; });
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'ArrowRight') void keys.current(true);
      if (e.key === 'ArrowLeft') void keys.current(false);
    };
    addEventListener('keydown', down);
    return () => removeEventListener('keydown', down);
  }, []);

  if (xp !== null) {
    const first = answers.filter((a) => a.right).length + (answers.some((a) => a.cardId === cardId(item.id, 'recognize')) ? 0 : 1);
    return <GameDone title="Flashcards done" line={`${first} of ${total} known`} xp={xp} again={again} />;
  }
  const done = total - deck.length;
  const example = sentencesFor(content, item)[0]?.sentence.text;
  return (
    <Frame onLeave={() => void go('/review')} leaveLabel="Leave flashcards" at={done + 1} total={total}
      dock={<Dock><div className="ed-pair"><Button size="lg" variant="secondary" icon="repeat" onClick={() => void answer(false)}>Again</Button><Button size="lg" icon="check" onClick={() => void answer(true)}>Know</Button></div></Dock>}>
      {filters}
      <SwipeCard key={`${item.id}-${answers.length}-${deck.length}`} left={deck.length - 1} back={back} onFlip={() => setBack(!back)} onSwipe={(knew) => void answer(knew)} label={`${nameOf(item)}. ${back ? meaningOf(item) : 'Show the meaning'}`}>
        <small>{capital(typeOf(item))}</small>
        <b>{nameOf(item)}</b>
        {back ? <><span>{meaningOf(item)}</span>{example && <em>{example}</em>}</> : <small className="ed-flip-hint"><Icon name="repeat" size={16} />Tap to see the meaning</small>}
      </SwipeCard>
      {item.kind !== 'grammar' && <div className="ed-card-say"><SpeakButton say={say} text={nameOf(item)} /></div>}
      <p className="ui-sr" role="status">{plural(deck.length, 'card')} left</p>
    </Frame>
  );
}

/** Tap to flip, swipe right for Know, left for Again. The buttons and arrow keys do the same. */
function SwipeCard({ left, back, onFlip, onSwipe, label, children }: { left: number; back: boolean; onFlip: () => void; onSwipe: (knew: boolean) => void; label: string; children: React.ReactNode }) {
  const from = useRef<number | null>(null);
  const moved = useRef(false);
  const [x, setX] = useState(0);
  const move = (e: PointerEvent) => {
    if (from.current === null) return;
    const dx = e.clientX - from.current;
    if (Math.abs(dx) > 8) moved.current = true;
    if (moved.current) setX(dx);
  };
  const end = () => {
    if (from.current === null) return;
    from.current = null;
    if (Math.abs(x) > SWIPE) onSwipe(x > 0);
    setX(0);
  };
  return (
    <div className="ed-deck" data-left={Math.min(2, left)}>
      <button type="button" className="ed-flash" aria-label={label} data-back={back || undefined} data-drag={x !== 0 || undefined} style={{ transform: x ? `translateX(${x}px) rotate(${x / 26}deg)` : undefined }}
        onPointerDown={(e) => { from.current = e.clientX; moved.current = false; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={move} onPointerUp={end} onPointerCancel={() => { from.current = null; setX(0); }}
        onClick={() => { if (!moved.current) onFlip(); moved.current = false; }}>
        <span key={String(back)}>{children}</span>
        {Math.abs(x) > 24 && <strong data-tone={x > 0 ? 'success' : 'danger'}>{x > 0 ? 'Know' : 'Again'}</strong>}
      </button>
    </div>
  );
}
