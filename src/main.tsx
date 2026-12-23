import '@fontsource-variable/inter';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import { App } from './app/app';
import { routes } from './app/routes';
import { offerUpdate } from './app/update';
import { loadContent } from './data/content';
import { DojoDb } from './data/db';

const router = createBrowserRouter(routes, { basename: import.meta.env.BASE_URL });
const openDb = async () => new DojoDb();
const load = () => loadContent();

const HOUR = 3_600_000;
const apply = registerSW({
  onNeedRefresh: () => offerUpdate(() => void apply(true)),
  onRegisteredSW: (_, sw) => {
    if (sw) setInterval(() => { if (navigator.onLine) sw.update().catch(() => {}); }, HOUR);
  },
});
// Asks the browser not to clear progress when the phone runs low on space.
navigator.storage?.persist?.().catch(() => {});

createRoot(document.getElementById('root')!).render(<App router={router} load={load} openDb={openDb} />);
