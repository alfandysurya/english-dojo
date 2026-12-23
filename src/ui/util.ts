import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { motionOk } from './prefs'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/** Slides a highlight to the child marked data-on. Put the ref on the list and render <i className="ui-ind" /> first. */
export function useIndicator<T extends HTMLElement>(key: unknown) {
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    const measure = () => {
      const on = box.querySelector<HTMLElement>('[data-on]')
      box.style.setProperty('--iw', `${on?.offsetWidth ?? 0}px`)
      box.style.setProperty('--ih', `${on?.offsetHeight ?? 0}px`)
      box.style.setProperty('--ix', `${on?.offsetLeft ?? 0}px`)
      box.style.setProperty('--iy', `${on?.offsetTop ?? 0}px`)
    }
    measure()
    const sizes = new ResizeObserver(measure)
    sizes.observe(box)
    box.querySelectorAll('[data-item]').forEach((el) => sizes.observe(el))
    const ready = requestAnimationFrame(() => box.setAttribute('data-ready', ''))
    return () => { sizes.disconnect(); cancelAnimationFrame(ready) }
  }, [key])
  return ref
}

/** Counts from the last value to the new one. */
export function useCountUp(value: number, ms = 800) {
  const [shown, setShown] = useState(() => (motionOk() ? 0 : value))
  const from = useRef(shown)
  useEffect(() => {
    if (!motionOk() || from.current === value) { from.current = value; setShown(value); return }
    const start = performance.now(), a = from.current
    let id = requestAnimationFrame(function step(now) {
      const p = Math.min(1, Math.max(0, (now - start) / ms)), v = a + (value - a) * (1 - (1 - p) ** 3)
      from.current = p === 1 ? value : v
      setShown(from.current)
      if (p < 1) id = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(id)
  }, [value, ms])
  return shown
}

export function useScrolled(px = 8) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const f = () => setOn(scrollY > px)
    f()
    addEventListener('scroll', f, { passive: true })
    return () => removeEventListener('scroll', f)
  }, [px])
  return on
}
