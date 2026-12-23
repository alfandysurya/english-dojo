import { useId, type ComponentProps, type ReactNode } from 'react'
import { Icon, type IconName } from './icons'
import { cx, useIndicator } from './util'

type Size = 'sm' | 'md' | 'lg'

interface ButtonLook {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: Size
  block?: boolean
  icon?: IconName
  loading?: boolean
}
const btn = ({ variant = 'primary', size = 'md', block }: ButtonLook, extra?: string) =>
  cx('ui-btn', `ui-btn-${variant}`, `ui-btn-${size}`, block && 'ui-btn-block', extra)

export interface ButtonProps extends ButtonLook, ComponentProps<'button'> {}
export function Button({ variant, size, block, icon, loading, className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button type="button" className={btn({ variant, size, block }, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <Spinner size={18} /> : icon && <Icon name={icon} size={19} />}{children}
    </button>
  )
}

export interface ButtonLinkProps extends ButtonLook, ComponentProps<'a'> {}
export function ButtonLink({ variant, size, block, icon, loading: _, className, children, ...rest }: ButtonLinkProps) {
  return <a className={btn({ variant, size, block }, className)} {...rest}>{icon && <Icon name={icon} size={19} />}{children}</a>
}

export interface IconButtonProps extends ComponentProps<'button'> { icon: IconName; label: string; variant?: 'secondary' | 'ghost' | 'primary'; dot?: boolean }
export function IconButton({ icon, label, variant = 'secondary', dot, className, ...rest }: IconButtonProps) {
  return (
    <button type="button" aria-label={label} title={label} className={cx('ui-icon-btn', `ui-btn-${variant}`, className)} {...rest}>
      <Icon name={icon} />{dot && <i className="ui-dot" />}
    </button>
  )
}

export function Spinner({ size = 22 }: { size?: number }) {
  return <svg className="ui-spinner" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 3a9 9 0 1 1-9 9" /></svg>
}

/* Forms */
export interface FieldProps { label: string; hint?: ReactNode; error?: ReactNode; children: (a: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode }
export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId(), note = error ?? hint
  return (
    <div className="ui-field">
      <label htmlFor={id}>{label}</label>
      {children({ id, 'aria-describedby': note ? `${id}n` : undefined, 'aria-invalid': error ? true : undefined })}
      {note && <p id={`${id}n`} className={error ? 'ui-error' : undefined}>{error && <Icon name="alert" size={16} />}{note}</p>}
    </div>
  )
}

export const Input = ({ className, ...rest }: ComponentProps<'input'>) => <input className={cx('ui-input', className)} {...rest} />
export const Textarea = ({ className, ...rest }: ComponentProps<'textarea'>) => <textarea rows={3} className={cx('ui-input', className)} {...rest} />
export const Select = ({ className, children, ...rest }: ComponentProps<'select'>) => (
  <span className="ui-select"><select className={cx('ui-input', className)} {...rest}>{children}</select><Icon name="chevronDown" size={18} /></span>
)
export const SearchInput = ({ className, ...rest }: ComponentProps<'input'>) => (
  <span className={cx('ui-search', className)}><Icon name="search" size={18} /><input type="search" aria-label="Search" placeholder="Search" {...rest} /></span>
)

export interface CheckProps extends Omit<ComponentProps<'input'>, 'type'> { label: ReactNode }
export const Checkbox = ({ label, ...rest }: CheckProps) => (
  <label className="ui-check"><input type="checkbox" {...rest} /><span className="ui-box"><Icon name="check" size={16} strokeWidth={3} /></span><span>{label}</span></label>
)
export const Radio = ({ label, ...rest }: CheckProps) => (
  <label className="ui-check"><input type="radio" {...rest} /><span className="ui-box ui-box-round" /><span>{label}</span></label>
)

export interface SwitchProps { checked: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }
export const Switch = ({ checked, onChange, label, disabled }: SwitchProps) => (
  <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className="ui-switch" onClick={() => onChange(!checked)}><span /></button>
)

export interface StepperProps { value: number; onChange: (v: number) => void; label: string; min?: number; max?: number; step?: number; format?: (v: number) => string; note?: ReactNode }
export function Stepper({ value, onChange, label, min = 0, max = 100, step = 1, format = String, note }: StepperProps) {
  const go = (d: number) => onChange(Math.min(max, Math.max(min, Number((value + d).toFixed(6)))))
  return (
    <div className="ui-stepper" role="group" aria-label={label}>
      <button type="button" aria-label={`Lower ${label.toLowerCase()}`} disabled={value <= min} onClick={() => go(-step)}><Icon name="minus" /></button>
      <div><output key={value}>{format(value)}</output>{note && <small>{note}</small>}</div>
      <button type="button" aria-label={`Raise ${label.toLowerCase()}`} disabled={value >= max} onClick={() => go(step)}><Icon name="plus" /></button>
    </div>
  )
}

export interface SliderProps extends Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'type'> { value: number; onChange: (v: number) => void; label: string }
export function Slider({ value, onChange, label, min = 0, max = 100, ...rest }: SliderProps) {
  const p = ((value - Number(min)) / (Number(max) - Number(min))) * 100
  return <input type="range" className="ui-slider" aria-label={label} min={min} max={max} value={value} style={{ '--p': `${p}%` }} onChange={(e) => onChange(Number(e.target.value))} {...rest} />
}

export interface Option<T extends string> { value: T; label: string; icon?: IconName }
export interface SegmentedProps<T extends string> { value: T; onChange: (v: T) => void; options: Option<T>[]; label: string; block?: boolean }
export function Segmented<T extends string>({ value, onChange, options, label, block }: SegmentedProps<T>) {
  const name = useId(), ref = useIndicator<HTMLDivElement>(value)
  return (
    <div ref={ref} role="radiogroup" aria-label={label} className={cx('ui-segmented', block && 'ui-segmented-block')}>
      <i className="ui-ind" />
      {options.map((o) => (
        <label key={o.value} data-item data-on={o.value === value ? '' : undefined}>
          <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
          {o.icon && <Icon name={o.icon} size={18} />}{o.label}
        </label>
      ))}
    </div>
  )
}

export interface ChoiceCardProps extends ComponentProps<'button'> { state?: 'idle' | 'selected' | 'correct' | 'wrong'; note?: string }
export function ChoiceCard({ state = 'idle', note, children, ...rest }: ChoiceCardProps) {
  const text = note ?? { idle: '', selected: '', correct: 'Correct', wrong: 'Wrong' }[state]
  return (
    <button type="button" className="ui-choice" data-state={state} aria-pressed={state !== 'idle'} {...rest}>
      <span>{children}</span>{text && <small><Icon name={state === 'wrong' ? 'close' : 'check'} size={16} strokeWidth={2.4} />{text}</small>}
    </button>
  )
}
