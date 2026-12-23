import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

// Appearance settings, saved on the device and written to <html> as data attributes.
export interface Prefs {
  theme: 'system' | 'light' | 'dark'
  nav: 'side' | 'top'
  collapsed: boolean
  blur: boolean
  motion: boolean
}

export const defaultPrefs: Prefs = { theme: 'system', nav: 'side', collapsed: false, blur: true, motion: true }
const KEY = 'english-dojo-ui'
const listeners = new Set<() => void>()
const root = document.documentElement
let setTheme = false

function read(): Prefs {
  try {
    return { ...defaultPrefs, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return defaultPrefs
  }
}

let prefs = read()

function apply() {
  if (prefs.theme !== 'system') {
    root.dataset.theme = prefs.theme
    setTheme = true
  } else if (setTheme) {
    delete root.dataset.theme
    setTheme = false
  }
  root.dataset.blur = prefs.blur ? 'on' : 'off'
  root.dataset.motion = prefs.motion ? 'on' : 'off'
}
apply()

export const motionOk = () =>
  prefs.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches

export const isDark = () =>
  (root.dataset.theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark'

/** Runs a state change as an animated cross-fade where the browser can. */
export function withTransition(change: () => void) {
  if (!motionOk() || !document.startViewTransition || document.hidden) return change()
  root.classList.add('ui-moving')
  document.startViewTransition(() => flushSync(change)).finished
    .catch(() => {}).finally(() => root.classList.remove('ui-moving'))
}

export function setPrefs(next: Partial<Prefs>) {
  withTransition(() => {
    prefs = { ...prefs, ...next }
    try { localStorage.setItem(KEY, JSON.stringify(prefs)) } catch { /* private window: keep it for this visit */ }
    apply()
    listeners.forEach((f) => f())
  })
}

// Follow changes made in another tab.
addEventListener('storage', (e) => {
  if (e.key !== KEY) return
  withTransition(() => {
    prefs = read()
    apply()
    listeners.forEach((f) => f())
  })
})

const subscribe = (f: () => void) => {
  listeners.add(f)
  return () => { listeners.delete(f) }
}

export const usePrefs = () => useSyncExternalStore(subscribe, () => prefs)
