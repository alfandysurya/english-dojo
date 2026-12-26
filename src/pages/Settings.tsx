import { useRef, useState, type ReactNode } from 'react';
import { exportBackup, readBackup, restoreBackup, type BackupFile } from '../data/backup';
import { levelsFor, pathUnits, unitItems } from '../domain/content';
import type { SettingsRow } from '../domain/model';
import { examPace } from '../domain/progress';
import { studyDate } from '../domain/time';
import { AppearanceSettings, Button, Card, Dialog, Grid, ListRow, PageHeader, Stepper, toast } from '../ui';
import { ButtonTo, plural, showDate } from '../app/pieces';
import { useAccount, useSync } from '../app/account';
import { useApp, useStudy } from '../app/study';

const PACES = [5, 6, 8, 10, 12, 15, 20, 25, 30];
const GOALS = [10, 20, 30, 40, 50];

export function Settings() {
  const { content, store } = useApp();
  const s = useStudy();
  const set = (patch: Partial<Omit<SettingsRow, 'id' | 'updatedAt'>>) =>
    store.saveSettings(patch, Date.now()).catch(() => toast('That change was not saved. Try again.', { tone: 'danger' }));
  const items = pathUnits(content, s.settings.band).flatMap(unitItems);
  const pace = examPace(items.filter((id) => s.stage(id) === 0).length, s.settings.examDate, s.now);
  return <>
    <PageHeader title="Settings" />
    <Grid min={320}>
      <Card title="Your target">
        <Stepper label="Band" min={4} max={9} step={0.5} value={s.settings.band} onChange={(band) => void set({ band })} format={(v) => v.toFixed(1)} note={`Path: ${levelsFor(s.settings.band).join(', ')}`} />
        <div className="ui-list ed-rows">
          <Row title="Exam date" note={pace ? (pace.days ? `${plural(pace.days, 'day')} left` : 'Today') : s.settings.examDate ? 'This date has passed' : 'Not set'}>
            <input type="date" aria-label="Exam date" min={studyDate(s.now)} value={s.settings.examDate ?? ''} onChange={(e) => void set({ examDate: e.target.value || null })} />
          </Row>
          <Row title="New items a day" note={!pace ? undefined : pace.perDay === null ? 'The last two weeks are for review' : pace.perDay > 0 ? `${pace.perDay} a day is enough to finish in time` : 'Nothing new is left'}>
            <Pick label="New items a day" value={String(s.settings.pace)} onChange={(v) => void set({ pace: Number(v) })} options={withValue(PACES, s.settings.pace).map((n) => [String(n), String(n)])} />
          </Row>
        </div>
      </Card>
      <Card title="Study">
        <div className="ui-list ed-rows">
          <Row title="Daily goal"><Pick label="Daily goal" value={String(s.settings.dailyGoal)} onChange={(v) => void set({ dailyGoal: Number(v) })} options={withValue(GOALS, s.settings.dailyGoal).map((n) => [String(n), `${n} XP`])} /></Row>
          <Row title="Voice"><Pick label="Voice" value={s.settings.accent} onChange={(v) => void set({ accent: v as SettingsRow['accent'] })} options={[['british', 'British'], ['american', 'American']]} /></Row>
          <Row title="Placement check" note="Skip what you already know"><ButtonTo variant="secondary" to="/placement">Take it</ButtonTo></Row>
        </div>
      </Card>
      <Card title="Appearance"><AppearanceSettings /></Card>
      <AccountCard now={s.now} />
      {/* The trial page runs in a frame that blocks downloads. */}
      {!import.meta.env.VITE_TRIAL && <Backup />}
    </Grid>
  </>;
}
const withValue = (list: number[], v: number) => (list.includes(v) ? list : [...list, v].sort((a, b) => a - b));
const Row = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => <ListRow title={title} note={note} end={children} />;
const Pick = ({ label, value, options, onChange }: { label: string; value: string; options: string[][]; onChange: (v: string) => void }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
);

function AccountCard({ now }: { now: number }) {
  const account = useAccount();
  const sync = useSync();
  if (!account || !sync) return null;
  const minutes = sync.at === null ? 0 : Math.max(0, Math.floor((now - sync.at) / 60_000));
  const ago = minutes < 1 ? 'just now' : minutes < 60 ? `${plural(minutes, 'minute')} ago` : minutes < 1440 ? `${plural(Math.floor(minutes / 60), 'hour')} ago` : `${plural(Math.floor(minutes / 1440), 'day')} ago`;
  const note = { syncing: 'Syncing', synced: `Synced ${ago}`, waiting: `Can't sync right now. Last synced ${ago}`, signin: 'Sign in again to sync. Your progress is safe here.' }[sync.status];
  return (
    <Card title="Account">
      <div className="ui-list ed-rows ed-account">
        <Row title={account.email} note={note}>
          {sync.status === 'signin' ? <Button onClick={account.signIn}>Sign in</Button> : <Button variant="secondary" onClick={account.signOut}>Sign out</Button>}
        </Row>
      </div>
    </Card>
  );
}

function Backup() {
  const { store } = useApp();
  const synced = !!useAccount();
  const input = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<BackupFile | null>(null);
  const [error, setError] = useState('');

  async function save() {
    setError('');
    try {
      const now = Date.now();
      const file = new File([await exportBackup(store.db, now)], `english-dojo-${studyDate(now)}.json`, { type: 'application/json' });
      // On an iPhone the share sheet is the way to save a file.
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        return;
      }
      const url = URL.createObjectURL(file);
      Object.assign(document.createElement('a'), { href: url, download: file.name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError('The backup could not be saved. Try again.');
    }
  }
  async function open(file: File | undefined) {
    if (!file) return;
    setError('');
    try { setFound(readBackup(await file.text())); } catch (e) { setError((e as Error).message); }
    if (input.current) input.current.value = '';
  }
  async function restore() {
    try {
      await restoreBackup(store.db, found!);
      toast('Progress restored', { tone: 'success' });
    } catch { setError('The backup could not be restored. Nothing was changed.'); }
    setFound(null);
  }
  return (
    <Card title="Backup" note={synced ? 'Your progress is on all your devices. A copy in a file is extra safety.' : 'Your progress is saved on this device only. Keep a copy.'}>
      <div className="ed-pair">
        <Button variant="secondary" size="lg" icon="download" onClick={() => void save()}>Export</Button>
        <Button variant="secondary" size="lg" icon="upload" onClick={() => input.current?.click()}>Restore</Button>
      </div>
      <input ref={input} type="file" accept="application/json,.json" hidden aria-label="Backup file" onChange={(e) => void open(e.target.files?.[0])} />
      {error && <p className="ed-error" role="alert">{error}</p>}
      <Dialog open={!!found} onClose={() => setFound(null)} title="Replace your progress?" footer={<><Button variant="secondary" onClick={() => setFound(null)}>Cancel</Button><Button variant="danger" onClick={() => void restore()}>Replace</Button></>}>
        {found && <p>This backup is from {showDate(found.exportedAt.slice(0, 10))} and holds {plural(new Set(found.tables.cards.map((c) => c.itemId)).size, 'item')} and {plural(found.tables.lessons.length, 'finished lesson')}. It replaces everything saved on {synced ? 'all your devices' : 'this device'}.</p>}
      </Dialog>
    </Card>
  );
}
