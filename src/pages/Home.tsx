import { useNavigate } from 'react-router-dom';
import { unitItems } from '../domain/content';
import { nameOf, kindOf } from '../domain/model';
import { coverage, examPace, placementBlocks, xpOn } from '../domain/progress';
import { addDays, studyDate } from '../domain/time';
import { levelsFor, pathUnits } from '../domain/content';
import { Badge, Banner, BarChart, Button, Card, EmptyState, Grid, Icon, Meter, PageHeader, StageLegend, Stat, Tile } from '../ui';
import { ButtonTo, COVERAGE_LABELS, CoverageBar, KIND_PLURALS, KINDS, plural, TopicArt } from '../app/pieces';
import { useAccount, useSync } from '../app/account';
import { useApp, useStudy } from '../app/study';

const greeting = (h: number) => (h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 18 ? 'Good afternoon' : 'Good evening');
export const countItems = (ids: string[]) => {
  const n = (k: string) => ids.filter((id) => kindOf(id) === k).length;
  return [n('grammar') && `${n('grammar')} grammar point`, n('word') && plural(n('word'), 'word'), n('collocation') && plural(n('collocation'), 'collocation')].filter(Boolean).join(', ') || 'Nothing new, mixed questions';
};
const listLevels = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);

export function Home() {
  const { content, store } = useApp();
  const s = useStudy();
  const go = useNavigate();
  const account = useAccount();
  const expired = useSync()?.status === 'signin';
  const items = pathUnits(content, s.settings.band).flatMap(unitItems);
  const cover = coverage(items, s.cards);
  const levels = listLevels(levelsFor(s.settings.band));
  const today = studyDate(s.now);
  const left = items.filter((id) => s.stage(id) === 0).length;
  const pace = examPace(left, s.settings.examDate, s.now);
  const started = s.studied.length > 0;
  const lesson = s.next && s.next.unit.lessons[s.next.index];

  const note = !pace ? 'A little English every day.'
    : `${pace.days === 0 ? 'Your exam is today.' : `${plural(pace.days, 'day')} to your exam.`}${
      pace.perDay === null ? (pace.days ? ' Time to review, not to add new items.' : '') : pace.perDay > 0 ? ` ${plural(pace.perDay, 'new item')} a day gets you there.` : ''}`;
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => ({
    label: new Date(`${d}T12:00`).toLocaleDateString('en-GB', { weekday: 'short' }), value: xpOn(s.activity, d) }));

  return <>
    <PageHeader title={greeting(new Date(s.now).getHours())} note={note}>
      {s.streak > 0 && <Badge tone="warning" icon="flame">{plural(s.streak, 'day')}</Badge>}
    </PageHeader>

    {account && expired && <Banner tone="warning" title="Sign in to sync" action={<Button onClick={account.signIn}>Sign in</Button>}>Your progress is still saved on this device.</Banner>}

    {/* With a single group of units, four right answers would skip the whole path, so the check is only in Settings. */}
    {!started && s.settings.placement === 'open' && placementBlocks(content, s.settings.band).length > 1 && (
      <Card title="Already know some of this?" note="A short check finds your starting point, so you can skip it.">
        <div className="ed-pair">
          <Button variant="secondary" size="lg" onClick={() => void store.saveSettings({ placement: 'done' }, Date.now())}>Begin at Unit 1</Button>
          <ButtonTo size="lg" to="/placement">Take the check</ButtonTo>
        </div>
      </Card>
    )}

    <Grid min={300}>
      <Card className="ed-due">
        <Stat big value={s.due.length} label={`${s.due.length === 1 ? 'review' : 'reviews'} due today`} />
        <div className="ed-line"><span>Daily goal</span><span><b>{s.xpToday}</b> of {s.settings.dailyGoal} XP</span></div>
        <Meter value={Math.min(s.xpToday, s.settings.dailyGoal)} max={s.settings.dailyGoal} label="Daily goal" size="lg" />
        {s.due.length > 0 && <Button size="lg" block onClick={() => go('/review/session')}>Start review</Button>}
      </Card>
      {s.next && lesson ? (
        <Card className="ed-next">
          <div className="ed-next-head">
            <div><p className="ui-muted">Next lesson, {s.next.index + 1} of {s.next.unit.lessons.length}</p><h2>{s.next.unit.title}</h2><p className="ui-muted">{countItems(lesson.newItems)}</p></div>
            <TopicArt topic={s.next.unit.topic} small />
          </div>
          <ul className="ed-words ui-wide-only">{lesson.newItems.map((id) => <li key={id}>{nameOf(content.items.get(id)!)}</li>)}</ul>
          <ButtonTo size="lg" block variant={s.due.length ? 'secondary' : 'primary'} to={`/lesson/${s.next.lessonId}`}>Open lesson</ButtonTo>
        </Card>
      ) : (
        <Card>{items.length
          ? <EmptyState icon="check" title="Every lesson is done">Reviews keep it fresh. New lessons appear here when they are added.</EmptyState>
          : <EmptyState icon="book" title="No lessons yet">Lessons appear here once they are approved.</EmptyState>}
        </Card>
      )}
    </Grid>

    {items.length > 0 && (
      <Card title={`Strong or better, ${levels}`} action={<div className="ui-wide-only ed-legend"><StageLegend labels={COVERAGE_LABELS} /></div>}>
        <Grid min={200} className="ed-cover">
          {KINDS.map((k) => (
            <Tile key={k}>
              <Stat value={cover[k].stages[3] + cover[k].stages[4]} label={KIND_PLURALS[k]} unit={`of ${cover[k].total}`} />
              <CoverageBar stages={cover[k].stages} total={cover[k].total} />
            </Tile>
          ))}
        </Grid>
        <div className="ed-narrow-only"><StageLegend labels={COVERAGE_LABELS} /></div>
      </Card>
    )}
    {week.some((d) => d.value > 0) && <Card title="XP this week"><BarChart data={week} label="XP on each of the last seven days" /></Card>}
    {started && !s.settings.examDate && <p className="ui-muted ed-tip"><Icon name="calendar" size={16} />Set your exam date in Settings to see how many new items a day you need.</p>}
  </>;
}
