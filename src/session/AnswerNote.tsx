// What a miss says: the answer where it isn't already on screen, and why.
import type { Question } from '../domain/session';

export const AnswerNote = ({ q, right, then }: { q: Question; right: boolean; then?: string }) => {
  if (right) return null;
  const full = q.type === 'fix' ? q.before + q.answer + q.after : q.answer;
  return <p className="ed-note">{q.type !== 'choice' && <>The answer is <b>{full}</b>{/[.!?]$/.test(full) ? ' ' : '. '}</>}{q.why && `${q.why} `}{then}</p>;
};
