// One question: pick or type, then Check. The screen that uses it shows the result.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { Verdict } from '../domain/grading';
import { kindOf } from '../domain/model';
import { check, type Gap, type Question } from '../domain/session';
import { Button, ChoiceCard } from '../ui';
import { Glyph, KIND_NAMES } from '../app/pieces';
import { useApp } from '../app/study';
import { Dock } from './Frame';

export interface Answered { right: boolean; typed: string; ms: number }
export interface QuestionStepProps {
  q: Question;
  say: ((text: string) => void) | null;
  onChecked: (a: Answered) => void;
  /** The result, once there is one. */
  sheet: ReactNode;
}

const RETRY = {
  form: ['Right word, check the form', 'One more try. This does not count as a miss yet.'],
  synonym: ['Good meaning, but another word is needed', ''],
  typo: ['Almost, check the spelling', 'One more try. This does not count as a miss yet.'],
} as const;

/** Give it a new `key` for every question. */
export function QuestionStep({ q, say, onChecked, sheet }: QuestionStepProps) {
  const { content } = useApp();
  const [value, setValue] = useState(q.type === 'fix' ? q.before + q.wrongText + q.after : '');
  const [order, setOrder] = useState<number[]>([]);
  const [retry, setRetry] = useState<Extract<Verdict, { result: 'retry' }> | null>(null);
  const [used, setUsed] = useState(false);
  const [result, setResult] = useState<boolean | null>(null);
  const start = useRef(0);
  useEffect(() => { start.current = Date.now(); }, []);

  const given = q.type === 'order' ? order.map((i) => q.tiles[i]).join(' ') : value;
  const ready = q.type === 'order' ? order.length === q.tiles.length : q.type === 'fix' ? value.trim() !== (q.before + q.wrongText + q.after).trim() && value.trim() !== '' : value.trim() !== '';
  const done = result !== null;

  function submit() {
    if (!ready || done) return;
    const v = check(q, given, content.realWords, used);
    if (v.result === 'retry') { setRetry(v); setUsed(true); return; }
    setRetry(null);
    setResult(v.result === 'right');
    onChecked({ right: v.result === 'right', typed: given, ms: Date.now() - start.current });
  }
  const type = (v: string) => { setValue(v); setRetry(null); };

  // Number keys pick an answer, Enter checks it.
  const live = useRef({ submit, done, q });
  useEffect(() => { live.current = { submit, done, q }; });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const l = live.current;
      if (l.done || (l.q.type !== 'choice' && l.q.type !== 'order') || e.repeat || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
      const option = l.q.type === 'choice' ? l.q.options[Number(e.key) - 1] : undefined;
      if (option) setValue(option);
      // On another button, Enter presses that button.
      else if (e.key === 'Enter' && !document.activeElement?.matches('button:enabled:not(.ui-choice)')) { e.preventDefault(); l.submit(); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  return <>
    <section className="ed-question" aria-label="Question">
      <div className="ed-line"><h1>{q.task}</h1><span>{KIND_NAMES[kindOf(q.itemId)]}</span></div>
      <Prompt q={q} filled={q.type === 'choice' ? value : ''} say={say} />
      {q.type === 'choice' && (
        <div role="group" aria-label="Answers" className="ed-options">
          {q.options.map((o) => (
            <ChoiceCard key={o} disabled={done} aria-pressed={value === o} onClick={() => setValue(o)}
              state={done && o === q.answer ? 'correct' : done && o === value ? 'wrong' : !done && o === value ? 'selected' : 'idle'}
              note={done && o === q.answer ? 'Answer' : done && o === value ? 'Yours' : ''}>{o}</ChoiceCard>
          ))}
        </div>
      )}
      {q.type === 'order' && <Order tiles={q.tiles} order={order} onChange={setOrder} done={done} />}
      {(q.type === 'type' || q.type === 'listen' || q.type === 'fix') && (
        <TextAnswer long={q.type === 'fix'} value={value} onChange={type} onEnter={submit} done={done} state={done ? (result ? 'right' : 'wrong') : retry ? 'retry' : undefined} />
      )}
      {retry && (
        <div className="ed-retry" role="status"><i>!</i><div><b>{RETRY[retry.why][0]}</b><p>{retry.why === 'synonym' ? `It starts with “${retry.hint}”. This does not count as a miss yet.` : RETRY[retry.why][1]}</p></div></div>
      )}
    </section>
    {done ? sheet ?? <Dock><Button size="lg" block loading>Saving</Button></Dock> : <Dock><Button size="lg" block disabled={!ready} onClick={submit}>Check</Button></Dock>}
  </>;
}

const Filled = ({ gap, text }: { gap: Gap; text: string }) => <p>{gap.before}<span className="ed-gap" data-filled={text ? '' : undefined}>{text || <span className="ui-sr">(missing part)</span>}</span>{gap.after}</p>;

function Prompt({ q, filled, say }: { q: Question; filled: string; say: QuestionStepProps['say'] }) {
  const word = q.type === 'listen' ? q.say : '';
  useEffect(() => { if (word) say?.(word); }, [word, say]);
  if (q.type === 'listen') {
    return <div className="ui-card ed-prompt ed-listen"><button type="button" className="ui-btn ui-btn-secondary ui-btn-lg" onClick={() => say?.(q.say)}><Glyph name="speaker" size={22} />Play again</button></div>;
  }
  if (q.type === 'order') return q.meaning ? <div className="ui-card ed-prompt"><p className="ed-cue">{q.meaning}</p></div> : null;
  if (q.type === 'fix') return null;
  return <div className="ui-card ed-prompt">{q.prompt && <p>{q.prompt}</p>}{q.gap && <><Filled gap={q.gap} text={filled} />{q.gap.cue && <p className="ed-cue">{q.gap.cue}</p>}</>}</div>;
}

function TextAnswer({ long, value, onChange, onEnter, done, state }: { long: boolean; value: string; onChange: (v: string) => void; onEnter: () => void; done: boolean; state?: string }) {
  const id = useId();
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  // The iPhone must not fix the spelling before the app sees it.
  const shared = {
    id, ref, value, readOnly: done, 'data-state': state, className: 'ui-input ed-answer', autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'none', spellCheck: false, enterKeyHint: 'done' as const,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); if (!e.repeat) onEnter(); } },
  };
  return <div><label className="ed-label" htmlFor={id}>{long ? 'Change the part that is wrong' : 'Your answer'}</label>{long ? <textarea rows={3} {...shared} /> : <input type="text" {...shared} />}</div>;
}

function Order({ tiles, order, onChange, done }: { tiles: string[]; order: number[]; onChange: (o: number[]) => void; done: boolean }) {
  return <>
    <div className="ed-order" role="group" aria-label="Your sentence">
      {order.length ? order.map((i) => <button key={i} type="button" className="ed-tile" disabled={done} aria-label={`${tiles[i]}, take it out`} onClick={() => onChange(order.filter((x) => x !== i))}>{tiles[i]}</button>) : <span className="ui-muted">Tap the words in order</span>}
    </div>
    <div className="ed-order-from" role="group" aria-label="Words to place">
      {tiles.map((t, i) => <button key={i} type="button" className="ed-tile" data-used={order.includes(i) || undefined} disabled={done || order.includes(i)} onClick={() => onChange([...order, i])}>{t}</button>)}
    </div>
  </>;
}
