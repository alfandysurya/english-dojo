import { useState, type ComponentProps, type ReactNode } from 'react'
import { Icon, type IconName } from './icons'
import { cx, useCountUp } from './util'

export type Tone = 'neutral' | 'success' | 'danger' | 'warning' | 'info'

export interface CardProps extends Omit<ComponentProps<'section'>, 'title'> { title?: ReactNode; note?: ReactNode; action?: ReactNode; lift?: boolean }
export function Card({ title, note, action, lift, className, children, ...rest }: CardProps) {
  return (
    <section className={cx('ui-card', lift && 'ui-lift', className)} {...rest}>
      {(title || action) && <header className="ui-card-head"><div>{title && <h2>{title}</h2>}{note && <p>{note}</p>}</div>{action}</header>}
      {children}
    </section>
  )
}
export const Tile = ({ className, ...rest }: ComponentProps<'div'>) => <div className={cx('ui-tile', className)} {...rest} />

export interface GridProps extends ComponentProps<'div'> { min?: number }
/** Columns that wrap by themselves: each is at least `min` pixels wide. */
export const Grid = ({ min = 280, className, style, ...rest }: GridProps) => <div className={cx('ui-grid', className)} style={{ '--min': `${min}px`, ...style }} {...rest} />

export interface ListRowProps { title: ReactNode; note?: ReactNode; icon?: IconName; lead?: ReactNode; end?: ReactNode; onClick?: () => void; href?: string }
export function ListRow({ title, note, icon, lead, end, onClick, href }: ListRowProps) {
  const body = <>
    {lead ?? (icon && <span className="ui-row-icon"><Icon name={icon} /></span>)}
    <span className="ui-row-text"><b>{title}</b>{note && <small>{note}</small>}</span>
    {end}{(onClick || href) && <Icon name="chevronRight" size={17} />}
  </>
  if (href) return <a className="ui-row" href={href}>{body}</a>
  return onClick ? <button type="button" className="ui-row" onClick={onClick}>{body}</button> : <div className="ui-row">{body}</div>
}

export const Badge = ({ tone = 'neutral', icon, children }: { tone?: Tone; icon?: IconName; children: ReactNode }) => (
  <span className="ui-badge" data-tone={tone}>{icon && <Icon name={icon} size={14} strokeWidth={2.2} />}{children}</span>
)
export const StepBadge = ({ step, children }: { step: 1 | 2 | 3 | 4; children: ReactNode }) => (
  <span className="ui-badge ui-step-badge"><i style={{ background: `var(--step-${step})` }} />{children}</span>
)
export interface ChipProps extends ComponentProps<'button'> { selected?: boolean; icon?: IconName }
export const Chip = ({ selected, icon, children, ...rest }: ChipProps) => (
  <button type="button" className="ui-chip" aria-pressed={!!selected} {...rest}>{icon && <Icon name={icon} size={16} />}{children}</button>
)

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
export interface AvatarProps { name: string; src?: string; size?: number }
export const Avatar = ({ name, src, size = 40 }: AvatarProps) => (
  <span className="ui-avatar" role="img" aria-label={name} title={name} style={{ width: size, height: size, fontSize: size * 0.36 }}>{src ? <img src={src} alt="" /> : initials(name)}</span>
)
export const AvatarGroup = ({ names, max = 3, size = 34 }: { names: string[]; max?: number; size?: number }) => (
  <span className="ui-avatars">{names.slice(0, max).map((n) => <Avatar key={n} name={n} size={size} />)}{names.length > max && <small>+{names.length - max}</small>}</span>
)

export interface StatProps { value: number; label: ReactNode; format?: (n: number) => string; unit?: ReactNode; change?: number; goodWhen?: 'up' | 'down'; big?: boolean }
export function Stat({ value, label, format = (n) => Math.round(n).toLocaleString(), unit, change, goodWhen = 'up', big }: StatProps) {
  const shown = useCountUp(value)
  return (
    <div className={cx('ui-stat', big && 'ui-stat-big')}>
      {!big && <span>{label}</span>}
      <strong><span aria-hidden="true">{format(shown)}</span><span className="ui-sr">{format(value)}</span>{unit && <small>{unit}</small>}</strong>
      {big && <span>{label}</span>}
      {change !== undefined && <em data-good={change === 0 ? undefined : (change > 0) === (goodWhen === 'up')}>{change > 0 ? '↑' : change < 0 ? '↓' : ''} {Math.abs(change)}% <i>vs last week</i></em>}
    </div>
  )
}

export interface MeterProps { value: number; max?: number; label: string; size?: 'sm' | 'md' | 'lg' }
/** The striped progress bar. */
export const Meter = ({ value, max = 100, label, size = 'md' }: MeterProps) => (
  <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className={`ui-meter ui-meter-${size}`}>
    <div style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
  </div>
)

export interface StageBarProps { stages: { label: string; value: number }[]; total: number; legend?: boolean }
/** Up to four ordered stages on one striped bar. The rest of the total stays unfilled. */
export function StageBar({ stages, total, legend }: StageBarProps) {
  return <>
    <div role="img" aria-label={stages.map((s) => `${s.value} ${s.label}`).join(', ') + ` of ${total}`} className="ui-meter ui-stages">
      {stages.map((s, i) => <span key={s.label} title={`${s.label}: ${s.value}`} style={{ width: `${(s.value / total) * 100}%`, background: `var(--step-${4 - i})` }} />)}
    </div>
    {legend && <StageLegend labels={stages.map((s) => s.label)} />}
  </>
}
export const StageLegend = ({ labels }: { labels: string[] }) => (
  <div className="ui-legend">{labels.map((l, i) => <span key={l}><i style={{ background: `var(--step-${4 - i})` }} />{l}</span>)}</div>
)

export interface Column<R> { key: string; label: string; render: (row: R) => ReactNode; align?: 'end' }
export interface TableProps<R> { columns: Column<R>[]; rows: R[]; rowKey: (r: R) => string; caption: string }
/** A table on wide screens. Each row becomes a small card on phones. */
export function Table<R>({ columns, rows, rowKey, caption }: TableProps<R>) {
  return (
    <table className="ui-table"><caption className="ui-sr">{caption}</caption>
      <thead><tr>{columns.map((c) => <th key={c.key} data-align={c.align}>{c.label}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={rowKey(r)}>{columns.map((c) => <td key={c.key} data-label={c.label} data-align={c.align}>{c.render(r)}</td>)}</tr>)}</tbody>
    </table>
  )
}

export const Skeleton = ({ lines = 3 }: { lines?: number }) => (
  <div className="ui-skeleton" role="status" aria-label="Loading">{Array.from({ length: lines }, (_, i) => <i key={i} />)}</div>
)
export const EmptyState = ({ icon = 'spark', title, children, action }: { icon?: IconName; title: string; children?: ReactNode; action?: ReactNode }) => (
  <div className="ui-empty"><span className="ui-row-icon"><Icon name={icon} size={24} /></span><h3>{title}</h3>{children && <p>{children}</p>}{action}</div>
)
const toneIcon: Record<Tone, IconName> = { neutral: 'info', info: 'info', success: 'check', danger: 'alert', warning: 'alert' }
export const Banner = ({ tone = 'info', title, children, action }: { tone?: Tone; title: ReactNode; children?: ReactNode; action?: ReactNode }) => (
  <div className="ui-banner" data-tone={tone} role={tone === 'danger' ? 'alert' : 'status'}><Icon name={toneIcon[tone]} /><div><b>{title}</b>{children && <p>{children}</p>}</div>{action}</div>
)

export interface FlipCardProps { front: ReactNode; back: ReactNode; label?: string }
export function FlipCard({ front, back, label = 'Flip card' }: FlipCardProps) {
  const [on, setOn] = useState(false)
  return (
    <button type="button" className="ui-flip" aria-pressed={on} aria-label={label} onClick={() => setOn(!on)}>
      <span className="ui-flip-in"><span className="ui-face" aria-hidden={on}>{front}</span><span className="ui-face ui-face-back" aria-hidden={!on}>{back}</span></span>
    </button>
  )
}
