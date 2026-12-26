// The sign-in in front of the app. After the first sign-in the app opens for its owner without a connection too.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { openFor } from '../data/db';
import { currentUser, isAllowed, returned, signIn, signOut, type User } from '../data/supabase';
import { Button, Icon, Skeleton } from '../ui';
import { App, type AppProps } from './app';
import './app.css';
import { AccountContext, type Account } from './account';
import { Logo } from './pieces';
import { Syncing } from './syncing';

const OWNER = 'english-dojo-owner';
const savedOwner = (): User | null => { try { return JSON.parse(localStorage.getItem(OWNER) ?? 'null'); } catch { return null; } };
type Where = { at: 'checking' } | { at: 'out'; error?: string } | { at: 'private' } | { at: 'in'; user: User };
const FAILED = 'Signing in did not work. Try again.';

/** Where to begin: the owner goes straight in; someone coming back from Google is checked first. */
async function whereToBegin(): Promise<Where> {
  if (returned.refused) return { at: 'private' };
  if (returned.failed) return { at: 'out', error: FAILED };
  const owner = savedOwner();
  if (owner && !returned.signedIn) return { at: 'in', user: owner };
  const user = await currentUser();
  if (!user) return owner ? { at: 'in', user: owner } : { at: 'out', error: returned.signedIn ? FAILED : undefined };
  if (await isAllowed()) {
    localStorage.setItem(OWNER, JSON.stringify(user));
    return { at: 'in', user };
  }
  await leave();
  return { at: 'private' };
}
async function leave() {
  localStorage.removeItem(OWNER);
  await signOut().catch(() => {});
}

export function Gate({ router, load }: Pick<AppProps, 'router' | 'load'>) {
  const [where, setWhere] = useState<Where>({ at: 'checking' });
  useEffect(() => { whereToBegin().then(setWhere, () => setWhere({ at: 'out', error: 'Could not check your account. Check your connection and try again.' })); }, []);
  const go = useCallback(() => {
    if (!navigator.onLine) { setWhere({ at: 'out', error: 'Connect to the internet to sign in.' }); return; }
    signIn().catch(() => setWhere({ at: 'out', error: FAILED }));
  }, []);
  if (where.at === 'checking') return <main className="ed-boot"><Skeleton /></main>;
  if (where.at === 'in') return <SignedIn key={where.user.id} user={where.user} router={router} load={load} onLeave={setWhere} />;
  if (where.at === 'private') {
    return (
      <Door icon={<span className="ed-door-lock"><Icon name="lock" size={30} /></span>} title="This app is private" text="That Google account is not on the list, so you have been signed out.">
        <Button size="lg" block onClick={go}>Use another account</Button>
      </Door>
    );
  }
  return (
    <Door big icon={<Logo size={76} />} title="English Dojo" text="Words, collocations and grammar for IELTS, a little every day.">
      {where.error && <p className="ed-error" role="alert">{where.error}</p>}
      <Button size="lg" block onClick={go}>Continue with Google</Button>
      <p className="ui-muted">Only approved accounts can get in.</p>
    </Door>
  );
}

const Door = ({ icon, title, text, big, children }: { icon: ReactNode; title: string; text: string; big?: boolean; children: ReactNode }) => (
  <main className="ed-door ui-enter" data-big={big}>
    <div>{icon}<h1>{title}</h1><p>{text}</p></div>
    <footer>{children}</footer>
  </main>
);

function SignedIn({ user, router, load, onLeave }: { user: User; onLeave: (w: Where) => void } & Pick<AppProps, 'router' | 'load'>) {
  const [sync, setSync] = useState<Syncing | null>(null);
  const live = useRef<Syncing | null>(null);
  useEffect(() => () => live.current?.stop(), []);
  const out = useCallback(async (to: Where) => {
    live.current?.stop();
    await leave();
    void router.navigate('/', { replace: true });
    onLeave(to);
  }, [router, onLeave]);

  const openDb = useCallback(async () => {
    live.current?.stop();
    const db = await openFor(user.id);
    const s = new Syncing(db, user.id, (why) => void out(why === 'private' ? { at: 'private' } : { at: 'out', error: 'Your sign-in has expired. Sign in again.' }));
    live.current = s;
    await s.start();
    setSync(s);
    return db;
  }, [user.id, out]);

  const account = useMemo<Account | null>(() => sync && {
    email: user.email, sync,
    signIn: () => void signIn().catch(() => {}),
    signOut: () => void Promise.race([sync.now(), new Promise((r) => setTimeout(r, 4000))]).then(() => out({ at: 'out' })),
  }, [sync, user.email, out]);
  return <AccountContext value={account}><App router={router} load={load} openDb={openDb} /></AccountContext>;
}
