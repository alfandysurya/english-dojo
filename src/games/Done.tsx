// The end of a game, and what to show when there is nothing to play with yet.
import type { ReactNode } from 'react';
import { Button, EmptyState } from '../ui';
import { ButtonTo } from '../app/pieces';
import { Dock, Frame } from '../session/Frame';
import { GoalCard } from '../session/GoalCard';

export const GameDone = ({ title, line, xp, again, children }: { title: string; line: string; xp: number; again: () => void; children?: ReactNode }) => (
  <Frame dock={<Dock><div className="ed-pair"><ButtonTo variant="secondary" size="lg" to="/review">Back to Review</ButtonTo><Button size="lg" onClick={again}>Play again</Button></div></Dock>}>
    <header className="ed-done"><p>{title}</p><h1>{line}</h1></header>
    <GoalCard xp={xp} />
    {children}
  </Frame>
);
export const NothingToPlay = ({ children }: { children: ReactNode }) => (
  <Frame dock={<Dock><ButtonTo size="lg" block to="/learn">Go to Learn</ButtonTo></Dock>}><EmptyState icon="book" title="Not enough to play with yet">{children}</EmptyState></Frame>
);
