import { useStudy } from '../app/study';
import { plural } from '../app/pieces';
import { Card, Icon, Meter } from '../ui';

export function GoalCard({ xp }: { xp: number }) {
  const { xpToday, settings, streak } = useStudy();
  const reached = xpToday >= settings.dailyGoal;
  return (
    <Card title={reached ? 'Daily goal reached' : 'Daily goal'} action={xp > 0 && <b className="ed-plus">+{xp} XP</b>}>
      <Meter value={Math.min(xpToday, settings.dailyGoal)} max={settings.dailyGoal} label="Daily goal" size="lg" />
      <div className="ed-line ed-goal"><span>{xpToday} XP today, goal {settings.dailyGoal}</span>{streak > 0 && <span className="ed-streak"><Icon name="flame" size={16} />{plural(streak, 'day')}</span>}</div>
    </Card>
  );
}
