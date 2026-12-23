// The trial build: the whole app in one page, for looking at it before it is published. See vite.trial.config.ts.
// It runs in a sandboxed frame, so it keeps no address and no offline files, and its progress may not last.
import '@fontsource-variable/inter/wght.css';
import { indexedDB, IDBKeyRange } from 'fake-indexeddb';
import { createRoot } from 'react-dom/client';
import { createMemoryRouter } from 'react-router-dom';
import { App } from './app/app';
import { routes } from './app/routes';
import { DojoDb } from './data/db';
import { indexContent } from './domain/content';
import type { LevelContent } from './domain/model';

const files = import.meta.glob<LevelContent>('../public/content/??.json', { eager: true, import: 'default' });
const load = async () => indexContent(Object.values(files));
async function openDb() {
  try {
    const db = new DojoDb('english-dojo-trial');
    await db.open();
    return db;
  } catch {
    // The frame has no storage: keep progress in memory for this visit.
    return new DojoDb('english-dojo-trial', { indexedDB, IDBKeyRange });
  }
}
createRoot(document.getElementById('root')!).render(<App router={createMemoryRouter(routes)} load={load} openDb={openDb} />);
