// The sign-in in front of the app. After the first sign-in the app opens for its owner without a connection too.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type SubmitEvent } from 'react';
import { openFor } from '../data/db';
import { NotAllowed, signIn, signOut, WrongPassword, type User } from '../data/supabase';
import { Button, Field, Icon, Input } from '../ui';
import { App, type AppProps } from './app';
import './app.css';
import { AccountContext, type Account } from './account';
import { Logo } from './pieces';
import { Syncing } from './syncing';

const OWNER = 'english-dojo-owner';
const savedOwner = (): User | null => { try { return JSON.parse(localStorage.getItem(OWNER) ?? 'null'); } catch { return null; } };
type Where = { at: 'out'; error?: string; /** Whose sign-in expired. They can go back without signing in. */ back?: User } | { at: 'private' } | { at: 'in'; user: User };

async function leave() {
  localStorage.removeItem(OWNER);
  await signOut().catch(() => {});
}

export function Gate({ router, load }: Pick<AppProps, 'router' | 'load'>) {
  const [where, setWhere] = useState<Where>(() => { const user = savedOwner(); return user ? { at: 'in', user } : { at: 'out' }; });
  if (where.at === 'in') return <SignedIn key={where.user.id} user={where.user} router={router} load={load} onLeave={setWhere} />;
  if (where.at === 'private') {
    return (
      <Door icon={<span className="ed-door-lock"><Icon name="lock" size={30} /></span>} title="This app is private" text="That account is not on the list, so you have been signed out.">
        <Button size="lg" block onClick={() => setWhere({ at: 'out' })}>Use another account</Button>
      </Door>
    );
  }
  return (
    <Door big icon={<Logo size={76} />} title="English Dojo" text="Words, collocations and grammar for IELTS, a little every day.">
      <SignInForm where={where} onDone={setWhere} />
    </Door>
  );
}

function SignInForm({ where, onDone }: { where: Extract<Where, { at: 'out' }>; onDone: (w: Where) => void }) {
  const [error, setError] = useState(where.error);
  const [busy, setBusy] = useState(false);
  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true); setError(undefined);
    try {
      const user = await signIn(String(form.get('email')).trim(), String(form.get('password')));
      localStorage.setItem(OWNER, JSON.stringify(user));
      onDone({ at: 'in', user });
    } catch (e) {
      if (e instanceof NotAllowed) { await leave(); onDone({ at: 'private' }); return; }
      setError(e instanceof WrongPassword ? 'Wrong email or password.' : 'Could not sign in. Check your connection and try again.');
      setBusy(false);
    }
  }
  return (
    <form className="ed-sign-in" onSubmit={(e) => void submit(e)}>
      <Field label="Email">{(a) => <Input {...a} name="email" type="email" autoComplete="username" required defaultValue={where.back?.email} />}</Field>
      <Field label="Password">{(a) => <Input {...a} name="password" type="password" autoComplete="current-password" required />}</Field>
      {error && <p className="ed-error" role="alert">{error}</p>}
      <Button type="submit" size="lg" block loading={busy}>Sign in</Button>
      {where.back ? <Button variant="ghost" block onClick={() => onDone({ at: 'in', user: where.back! })}>Not now</Button> : <p className="ui-muted">Only approved accounts can get in.</p>}
    </form>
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
    signIn: () => onLeave({ at: 'out', back: user }),
    signOut: () => void Promise.race([sync.now(), new Promise((r) => setTimeout(r, 4000))]).then(() => out({ at: 'out' })),
  }, [sync, user, out, onLeave]);
  return <AccountContext value={account}><App router={router} load={load} openDb={openDb} /></AccountContext>;
}
