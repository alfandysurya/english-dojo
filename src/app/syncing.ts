// Decides when to sync: on opening, on leaving, when the connection returns, soon after a change, and every 5 minutes.
import { liveQuery } from 'dexie';
import type { DojoDb } from '../data/db';
import { currentUser, NotAllowed, remote, SignedOut } from '../data/supabase';
import { syncOnce } from '../data/sync';
import type { SyncState } from './account';

const EVERY = 5 * 60_000, AFTER_CHANGE = 10_000;

export class Syncing {
  private state: SyncState = { status: 'syncing', at: null };
  private listeners = new Set<() => void>();
  private stops: (() => void)[] = [];
  private running: Promise<void> | null = null;
  private stopped = false;
  private db: DojoDb;
  private owner: string;
  private onLeave: (why: 'private' | 'expired') => void;
  constructor(db: DojoDb, owner: string, onLeave: (why: 'private' | 'expired') => void) { this.db = db; this.owner = owner; this.onLeave = onLeave; }

  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  get = () => this.state;
  private set(p: Partial<SyncState>) { this.state = { ...this.state, ...p }; this.listeners.forEach((f) => f()); }

  /** On a device that has never synced this waits for the first sync, so earlier progress is there from the first screen. */
  async start(): Promise<void> {
    const at = (await this.db.local.get('local'))?.syncedAt ?? null;
    this.set({ at });
    if (at === null) {
      await this.now();
      if (this.stopped) return;
      if (this.state.status === 'signin') { this.onLeave('expired'); return; }
      if (this.state.status !== 'synced') throw new Error('Your progress could not be fetched. Check your connection and try again.');
    } else void this.now();
    const run = () => void this.now();
    const timer = setInterval(run, EVERY);
    document.addEventListener('visibilitychange', run);
    addEventListener('online', run);
    let soon: ReturnType<typeof setTimeout> | undefined;
    const changes = liveQuery(() => this.db.outbox.count()).subscribe((n) => { clearTimeout(soon); if (n) soon = setTimeout(run, AFTER_CHANGE); });
    this.stops = [() => clearInterval(timer), () => document.removeEventListener('visibilitychange', run), () => removeEventListener('online', run), () => { clearTimeout(soon); changes.unsubscribe(); }];
  }
  stop() { this.stopped = true; this.stops.forEach((f) => f()); this.stops = []; }

  now(): Promise<void> { return (this.running ??= this.run().finally(() => { this.running = null; })); }
  private async run(): Promise<void> {
    if (this.stopped) return;
    if (!navigator.onLine) { this.set({ status: 'waiting' }); return; }
    this.set({ status: 'syncing' });
    try {
      // Never send one person's progress to another person's account.
      if ((await currentUser())?.id !== this.owner) throw new SignedOut();
      await syncOnce(this.db, remote, Date.now);
      this.set({ status: 'synced', at: Date.now() });
    } catch (e) {
      if (this.stopped) return;
      if (e instanceof NotAllowed) { this.onLeave('private'); return; }
      if (e instanceof SignedOut) { this.set({ status: navigator.onLine ? 'signin' : 'waiting' }); return; }
      console.warn('Sync will try again later:', e);
      this.set({ status: 'waiting' });
    }
  }
}
