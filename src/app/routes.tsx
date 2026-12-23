import type { RouteObject } from 'react-router-dom';
import { Flashcards } from '../games/Flashcards';
import { MatchPairs } from '../games/MatchPairs';
import { TypingGame } from '../games/TypingGame';
import { Home } from '../pages/Home';
import { ItemPage } from '../pages/ItemPage';
import { Learn } from '../pages/Learn';
import { Review } from '../pages/Review';
import { Settings } from '../pages/Settings';
import { LessonPage } from '../session/LessonPage';
import { Placement } from '../session/Placement';
import { ReviewSession } from '../session/ReviewSession';
import { NotFound, Shell } from './Shell';

export const routes: RouteObject[] = [
  {
    element: <Shell />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/learn', element: <Learn /> },
      { path: '/review', element: <Review /> },
      { path: '/settings', element: <Settings /> },
      { path: '/item/:id', element: <ItemPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
  { path: '/lesson/:id', element: <LessonPage /> },
  { path: '/review/session', element: <ReviewSession /> },
  { path: '/games/flashcards', element: <Flashcards /> },
  { path: '/games/match', element: <MatchPairs /> },
  { path: '/games/typing', element: <TypingGame /> },
  { path: '/placement', element: <Placement /> },
];
