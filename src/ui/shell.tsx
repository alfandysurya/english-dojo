import { Fragment, useState, type ElementType, type ReactNode } from 'react'
import { IconButton, Segmented, Switch } from './controls'
import { ListRow } from './data'
import { Icon, type IconName } from './icons'
import { Dialog } from './overlays'
import { isDark, setPrefs, usePrefs } from './prefs'
import { cx, useIndicator, useScrolled } from './util'

export interface NavItem { id: string; label: string; icon: IconName; href: string; group?: string; count?: number }
export interface AppShellProps {
  brand: string
  logo?: ReactNode
  items: NavItem[]
  current: string
  children: ReactNode
  /** Extra controls at the end of the bar, on tablet and PC. */
  navEnd?: ReactNode
  /** Your router's link component. It receives href. */
  link?: ElementType
}

export const LogoMark = ({ size = 34 }: { size?: number }) => (
  <svg aria-hidden="true" className="ui-logo" width={size} height={size} viewBox="0 0 34 34">
    <rect width="34" height="34" rx="10" fill="var(--action)" />
    {[8, 14, 20].map((x) => <rect key={x} x={x} y="9" width="3" height="16" rx="1.5" fill="var(--on-action)" />)}
    <rect x="25" y="9" width="3" height="16" rx="1.5" fill="var(--accent)" />
  </svg>
)

/** Page frame. PC: side or top bar. Tablet: icon rail or top bar. Phone: bottom tabs. */
export function AppShell({ brand, logo = <LogoMark />, items, current, children, navEnd, link: Link = 'a' }: AppShellProps) {
  const prefs = usePrefs(), [more, setMore] = useState(false), scrolled = useScrolled()
  const ref = useIndicator<HTMLDivElement>(`${current}${prefs.nav}${prefs.collapsed}`)
  const extra = items.length > 5, isExtra = (i: number) => extra && i > 3
  const top = prefs.nav === 'top'
  const hiddenOn = items.findIndex((n) => n.id === current) > 3 && extra
  return (
    <div className="ui-shell" data-nav={prefs.nav} data-collapsed={prefs.collapsed || undefined} data-scrolled={scrolled || undefined}>
      <a className="ui-skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus() }}>Skip to content</a>
      <nav className="ui-nav" aria-label="Main">
        <div className="ui-brand">{logo}<span>{brand}</span></div>
        <div className="ui-links" ref={ref}>
          <i className="ui-ind" />
          {items.map((n, i) => {
            const on = n.id === current
            return (
              <Fragment key={n.id}>
                {n.group && n.group !== items[i - 1]?.group && <span className="ui-nav-group">{n.group}</span>}
                <Link href={n.href} data-item data-on={on ? '' : undefined} aria-current={on ? 'page' : undefined} className={cx('ui-link', isExtra(i) && 'ui-link-extra')} style={{ '--vt': `ui-item-${n.id}` }}>
                  <Icon name={n.icon} size={20} strokeWidth={on ? 2.1 : 1.8} /><span>{n.label}</span>{!!n.count && <small>{n.count}</small>}
                </Link>
              </Fragment>
            )
          })}
          {extra && <button type="button" className="ui-link ui-link-more" data-item data-active={hiddenOn || undefined} onClick={() => setMore(true)}><Icon name="more" size={20} /><span>More</span></button>}
        </div>
        <div className="ui-nav-end">
          {navEnd}
          <ThemeToggle />
          <IconButton className="ui-nav-move" variant="ghost" icon={top ? 'navSide' : 'navTop'} label={top ? 'Move bar to the side' : 'Move bar to the top'} onClick={() => setPrefs({ nav: top ? 'side' : 'top' })} />
          {!top && <IconButton className="ui-nav-fold" variant="ghost" icon={prefs.collapsed ? 'expand' : 'collapse'} label={prefs.collapsed ? 'Show labels' : 'Hide labels'} onClick={() => setPrefs({ collapsed: !prefs.collapsed })} />}
        </div>
      </nav>
      <main id="main" tabIndex={-1} className="ui-main">{children}</main>
      {extra && <Dialog open={more} onClose={() => setMore(false)} title="More" variant="sheet">
        <div className="ui-list" onClick={() => setMore(false)}>{items.slice(4).map((n) => <ListRow key={n.id} title={n.label} icon={n.icon} href={n.href} />)}</div>
      </Dialog>}
    </div>
  )
}

export interface PageHeaderProps { title: ReactNode; note?: ReactNode; children?: ReactNode }
/** Sticks to the top and turns to frosted glass once the page scrolls, on tablet and PC with the side bar. */
export const PageHeader = ({ title, note, children }: PageHeaderProps) => (
  <header className="ui-page-head"><div><h1>{title}</h1>{note && <p>{note}</p>}</div>{children && <div className="ui-page-actions">{children}</div>}</header>
)

export function ThemeToggle() {
  usePrefs()
  const dark = isDark()
  return <IconButton variant="ghost" icon={dark ? 'sun' : 'moon'} label={dark ? 'Use light mode' : 'Use dark mode'} onClick={() => setPrefs({ theme: dark ? 'light' : 'dark' })} />
}

/** Ready-made settings rows for theme, bar position, blur and motion. */
export function AppearanceSettings() {
  const p = usePrefs()
  return (
    <div className="ui-list">
      <ListRow title="Theme" end={<Segmented label="Theme" value={p.theme} onChange={(theme) => setPrefs({ theme })} options={[{ value: 'system', label: 'Auto' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />} />
      <div className="ui-wide-only"><ListRow title="Navigation bar" note="On tablet and PC" end={<Segmented label="Navigation bar" value={p.nav} onChange={(nav) => setPrefs({ nav })} options={[{ value: 'side', label: 'Side', icon: 'navSide' }, { value: 'top', label: 'Top', icon: 'navTop' }]} />} /></div>
      <ListRow title="Blur" note="Frosted bars and menus" end={<Switch label="Blur" checked={p.blur} onChange={(blur) => setPrefs({ blur })} />} />
      <ListRow title="Animation" end={<Switch label="Animation" checked={p.motion} onChange={(motion) => setPrefs({ motion })} />} />
    </div>
  )
}
