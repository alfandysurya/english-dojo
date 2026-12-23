// Opens the lessons and the saved progress, then shows the screens.
import { useEffect, useState } from 'react';
import { RouterProvider, type createBrowserRouter } from 'react-router-dom';
import type { DojoDb } from '../data/db';
import { createStore, type Store } from '../data/store';
import type { Content } from '../domain/content';
import { Button, EmptyState, Skeleton, Toaster } from '../ui';
import './app.css';
import { AppContext, StudyProvider } from './study';

export interface AppProps { router: ReturnType<typeof createBrowserRouter>; load: () => Promise<Content>; openDb: () => Promise<DojoDb> }

export function App({ router, load, openDb }: AppProps) {
  const [ready, setReady] = useState<{ content: Content; store: Store } | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    (async () => {
      const [content, db] = await Promise.all([load(), openDb()]);
      const store = createStore(db);
      await store.openDay(Date.now());
      if (live) setReady({ content, store });
    })().catch((e: unknown) => { if (live) setError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, [load, openDb, attempt]);

  if (error) {
    return (
      <main className="ed-boot">
        <EmptyState icon="alert" title="English Dojo could not open" action={<Button onClick={() => { setError(''); setAttempt((n) => n + 1); }}>Try again</Button>}>{error}</EmptyState>
      </main>
    );
  }
  if (!ready) return <main className="ed-boot"><Skeleton /></main>;
  return (
    <AppContext value={ready}>
      <StudyProvider><RouterProvider router={router} /></StudyProvider>
      <Toaster />
    </AppContext>
  );
}
