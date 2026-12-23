import { useEffect, useId, useRef, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react'
import { IconButton } from './controls'
import type { Tone } from './data'
import { Icon, type IconName } from './icons'
import { cx, useIndicator } from './util'

export interface DialogProps { open: boolean; onClose: () => void; title: string; children?: ReactNode; footer?: ReactNode; variant?: 'center' | 'sheet' }
/** variant="sheet" rises from the bottom on phones and slides in from the right on wider screens. */
export function Dialog({ open, onClose, title, children, footer, variant = 'center' }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null), id = useId()
  useEffect(() => {
    const d = ref.current!
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog ref={ref} className={cx('ui-dialog', `ui-dialog-${variant}`)} aria-labelledby={id} onClose={() => open && onClose()}
      onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ui-dialog-in">
        <header><h2 id={id}>{title}</h2><IconButton icon="close" label="Close" variant="ghost" onClick={onClose} /></header>
        <div className="ui-dialog-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </dialog>
  )
}

export interface MenuItem { label: string; icon?: IconName; onSelect: () => void; danger?: boolean }
export interface MenuProps { label: string; items: MenuItem[]; icon?: IconName }
export function Menu({ label, items, icon = 'more' }: MenuProps) {
  const id = `m${useId().replace(/\W/g, '')}`, btn = useRef<HTMLSpanElement>(null), pop = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const p = pop.current!, b = btn.current!.querySelector('button')!
    b.setAttribute('popovertarget', id)
    b.setAttribute('aria-haspopup', 'menu')
    const place = (e: Event) => {
      if ((e as ToggleEvent).newState !== 'open') return
      const r = b.getBoundingClientRect(), w = 224, h = items.length * 44 + 12
      const up = r.bottom + h + 12 > innerHeight && r.top > h
      p.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.right - w))}px`
      p.style.top = `${up ? r.top - h - 6 : r.bottom + 6}px`
      p.style.transformOrigin = up ? 'bottom right' : 'top right'
    }
    const focus = (e: Event) => { if ((e as ToggleEvent).newState === 'open') p.querySelector('button')?.focus() }
    const shut = () => { if (p.matches(':popover-open')) p.hidePopover() }
    p.addEventListener('beforetoggle', place)
    p.addEventListener('toggle', focus)
    addEventListener('scroll', shut, { passive: true })
    return () => { p.removeEventListener('beforetoggle', place); p.removeEventListener('toggle', focus); removeEventListener('scroll', shut) }
  }, [id, items.length])
  const keys = (e: KeyboardEvent) => {
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!d) return
    e.preventDefault()
    const all = [...pop.current!.querySelectorAll('button')]
    all[(all.indexOf(document.activeElement as HTMLButtonElement) + d + all.length) % all.length].focus()
  }
  return <>
    <span ref={btn} style={{ display: 'contents' }}><IconButton icon={icon} label={label} variant="ghost" /></span>
    <div ref={pop} id={id} popover="auto" role="menu" aria-label={label} className="ui-menu" onKeyDown={keys}>
      {items.map((m) => <button key={m.label} type="button" role="menuitem" data-danger={m.danger || undefined} onClick={() => { pop.current!.hidePopover(); m.onSelect() }}>{m.icon && <Icon name={m.icon} size={18} />}{m.label}</button>)}
    </div>
  </>
}

export const Tooltip = ({ label, children }: { label: string; children: ReactNode }) => (
  <span className="ui-tip">{children}<span role="tooltip">{label}</span></span>
)

export interface TabsProps { value: string; onChange: (id: string) => void; label: string; tabs: { id: string; label: string; count?: number }[]; children?: ReactNode }
export function Tabs({ value, onChange, label, tabs, children }: TabsProps) {
  const id = useId(), ref = useIndicator<HTMLDivElement>(value)
  const keys = (e: KeyboardEvent) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!d) return
    const next = tabs[(tabs.findIndex((t) => t.id === value) + d + tabs.length) % tabs.length].id
    onChange(next)
    ref.current?.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus()
  }
  return <>
    <div className="ui-tabs-scroll"><div ref={ref} role="tablist" aria-label={label} className="ui-tabs" onKeyDown={keys}>
      <i className="ui-ind" />
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" id={`${id}${t.id}`} data-tab={t.id} data-item aria-controls={children ? `${id}p` : undefined} aria-selected={t.id === value} data-on={t.id === value ? '' : undefined} tabIndex={t.id === value ? 0 : -1} onClick={() => onChange(t.id)}>
          {t.label}{t.count !== undefined && <small>{t.count}</small>}
        </button>
      ))}
    </div></div>
    {children && <div role="tabpanel" id={`${id}p`} aria-labelledby={`${id}${value}`} key={value} className="ui-panel">{children}</div>}
  </>
}

/* Toasts: put <Toaster /> once near the root, then call toast('Saved') from anywhere. */
interface ToastItem { id: number; text: string; tone: Tone; action?: { label: string; onClick: () => void } }
let toasts: ToastItem[] = [], nextId = 1
const subs = new Set<() => void>()
const setToasts = (t: ToastItem[]) => { toasts = t; subs.forEach((f) => f()) }
const drop = (id: number) => setToasts(toasts.filter((t) => t.id !== id))
export function toast(text: string, opts: Partial<Pick<ToastItem, 'tone' | 'action'>> = {}) {
  const id = nextId++
  setToasts([...toasts.slice(-2), { id, text, tone: 'neutral', ...opts }])
  setTimeout(() => drop(id), opts.action ? 8000 : 4000)
}
const icons: Record<Tone, IconName> = { neutral: 'info', info: 'info', success: 'check', danger: 'alert', warning: 'alert' }
export function Toaster() {
  const list = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => toasts)
  return (
    <div className="ui-toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className="ui-toast" data-tone={t.tone}><Icon name={icons[t.tone]} size={18} strokeWidth={2.2} /><span>{t.text}</span>
          {t.action && <button type="button" onClick={() => { t.action!.onClick(); drop(t.id) }}>{t.action.label}</button>}</div>
      ))}
    </div>
  )
}
