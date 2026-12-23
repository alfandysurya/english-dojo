// Small parts used on several screens. The general ones come from src/ui; these know about English Dojo.
import type { ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import type { Blank, Item, Kind, Sentence, Stage } from '../domain/model';
import { STAGE_NAMES } from '../domain/model';
import { cx, Icon, StageBar } from '../ui';
import { marked } from './marked';

export const Logo = ({ size = 34 }: { size?: number }) => (
  <svg aria-hidden="true" className="ui-logo" width={size} height={size} viewBox="0 0 34 34">
    <rect width="34" height="34" rx="10" fill="var(--action)" />
    <rect x="9" y="9" width="16" height="4" rx="2" fill="var(--on-action)" />
    <rect x="9" y="15" width="10" height="4" rx="2" fill="var(--ed-logo-mid)" />
    <rect x="9" y="21" width="16" height="4" rx="2" fill="var(--on-action)" />
  </svg>
);

const paths = {
  speaker: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11',
  cards: 'M9.500 4h7A2.500 2.500 0 0 1 19 6.500v10a2.500 2.500 0 0 1-2.500 2.500h-7A2.500 2.500 0 0 1 7 16.500v-10A2.500 2.500 0 0 1 9.500 4zM4.500 8v10.500A2.500 2.500 0 0 0 7 21h8',
  match: 'M5.500 4h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM15.500 13h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2zM14 7.500h3.500V10M10 16.500H6.500V14',
  keyboard: 'M5.500 6h13A2.500 2.500 0 0 1 21 8.500v7a2.500 2.500 0 0 1-2.500 2.500h-13A2.500 2.500 0 0 1 3 15.500v-7A2.500 2.500 0 0 1 5.500 6zM7 10h.01M11 10h.01M15 10h.01M8 14h8',
};
export const Glyph = ({ name, size = 20 }: { name: keyof typeof paths; size?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>
);

export const SpeakButton = ({ say, text }: { say: ((t: string) => void) | null; text: string }) => say && (
  <button type="button" className="ui-icon-btn ui-btn-secondary" aria-label={`Listen to ${text}`} onClick={() => say(text)}><Glyph name="speaker" /></button>
);

export interface ButtonToProps extends LinkProps { variant?: 'primary' | 'secondary' | 'ghost'; size?: 'sm' | 'md' | 'lg'; block?: boolean }
/** A button that goes to another screen. */
export const ButtonTo = ({ variant = 'primary', size = 'md', block, className, ...rest }: ButtonToProps) => (
  <Link className={cx('ui-btn', `ui-btn-${variant}`, `ui-btn-${size}`, block && 'ui-btn-block', className)} {...rest} />
);

export const StageChip = ({ stage }: { stage: Stage }) => (
  <span className="ed-chip" data-stage={stage}>{stage === 4 && <span aria-hidden="true">★</span>}{STAGE_NAMES[stage]}</span>
);
export const StageMove = ({ from, to }: { from: Stage; to: Stage }) => (
  <span className="ed-move"><StageChip stage={from} />{from !== to && <><Icon name="chevronRight" size={14} /><span className="ui-sr">to</span><StageChip stage={to} /></>}</span>
);

export const KIND_NAMES: Record<Kind, string> = { word: 'Word', collocation: 'Collocation', grammar: 'Grammar' };
export const KIND_PLURALS: Record<Kind, string> = { word: 'Words', collocation: 'Collocations', grammar: 'Grammar' };
export const KINDS: Kind[] = ['word', 'collocation', 'grammar'];
export const typeOf = (i: Item) => (i.kind === 'word' ? i.type : i.kind);
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const itemPath = (id: string) => `/item/${encodeURIComponent(id)}`;
/** '2027-03-20' reads "20 Mar 2027". */
export const showDate = (date: string, year = true) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: year ? 'numeric' : undefined });
};

const COVERAGE = ['★ Mastered', 'Strong', 'Familiar', 'Learning'];
/** Coverage bar: one block per stage, most learned first. */
export const CoverageBar = ({ stages, total }: { stages: readonly number[]; total: number }) => (
  <StageBar total={Math.max(1, total)} stages={COVERAGE.map((label, i) => ({ label, value: stages[4 - i] }))} />
);
export const COVERAGE_LABELS = COVERAGE;

export const Marked = ({ item, sentence, blank }: { item: Item; sentence: Sentence; blank: Blank }): ReactNode => {
  const m = marked(item, sentence, blank);
  return <>{m.before}<mark className="ed-mark">{m.mark}</mark>{m.after}</>;
};

/** A picture for a unit's topic: things on a small stand. */
export function TopicArt({ topic, small }: { topic: string; small?: boolean }) {
  return (
    <svg aria-hidden="true" className="ed-art" width={small ? 96 : 128} height={small ? 84 : 112} viewBox="0 0 128 112">
      <path d="M10 78 64 102 118 78v6L64 108 10 84z" fill="var(--ed-stand-edge)" />
      <path d="M64 54 118 78 64 102 10 78z" fill="var(--ed-stand)" />
      <path d="M64 63 98 78 64 93 30 78z" fill="var(--ed-stand-mat)" />
      {art[topic] ?? art.other}
    </svg>
  );
}
const coin = (x: number, y: number) => <g key={`${x},${y}`}><path d={`M${x - 15} ${y}v5c0 4 7 7 15 7s15-3 15-7v-5z`} fill="#e0a21b" /><ellipse cx={x} cy={y} rx="15" ry="7" fill="#ffd43b" /><ellipse cx={x} cy={y} rx="9" ry="4" fill="#ffe98a" /></g>;
const art: Record<string, ReactNode> = {
  environment: <>
    <path d="M42 66v10c0 6 10 10 22 10s22-4 22-10V66z" fill="#ffb27c" /><ellipse cx="64" cy="66" rx="22" ry="9" fill="#ffc79f" /><ellipse cx="64" cy="66" rx="17" ry="6.500" fill="#7a4a2c" />
    <path d="M64 66C64 50 63 42 64 30" stroke="#1f9d55" strokeWidth="4" fill="none" strokeLinecap="round" />
    <path d="M64 44C46 46 36 36 35 20c18-1 29 8 29 24z" fill="#9be15d" /><path d="M64 34c-1-17 9-27 28-28 1 18-9 29-28 28z" fill="#1f9d55" />
  </>,
  money: <>{[76, 68].map((y) => coin(46, y))}{[80, 72, 64, 56, 48, 40, 32].map((y) => coin(78, y))}</>,
  other: <>
    <path d="M38 72v8l26 11 26-11v-8L64 83z" fill="#ff9b54" /><path d="M64 60 90 72 64 83 38 72z" fill="#ffc79f" />
    <path d="M38 58v8l26 11 26-11v-8L64 69z" fill="#1f9d55" /><path d="M64 46 90 58 64 69 38 58z" fill="#9be15d" />
    <path d="M44 44v8l20 9 20-9v-8l-20 9z" fill="#e0a21b" /><path d="M64 34 84 44 64 53 44 44z" fill="#ffd43b" />
  </>,
};
