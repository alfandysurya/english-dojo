import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

export interface Point { label: string; value: number }
interface ChartProps { data: Point[]; label: string; format?: (n: number) => string }
const plain = (n: number) => n.toLocaleString()

/** Every chart carries the same numbers as a table for screen readers. */
const DataTable = ({ data, label, format = plain }: ChartProps) => (
  <div className="ui-sr"><table><caption>{label}</caption><tbody>{data.map((d) => <tr key={d.label}><th>{d.label}</th><td>{format(d.value)}</td></tr>)}</tbody></table></div>
)

export interface BarChartProps extends ChartProps { current?: number; height?: number }
export function BarChart({ data, label, format = plain, current = data.length - 1, height = 172 }: BarChartProps) {
  const max = Math.max(1, ...data.map((d) => d.value))
  return (
    <figure className="ui-chart">
      <div className="ui-bars" aria-hidden="true" style={{ height }}>
        {data.map((d, i) => (
          <div key={d.label} data-current={i === current || undefined} style={{ '--i': i }}>
            <div><b>{format(d.value)}</b><span style={{ '--v': d.value / max }} /></div><small>{d.label}</small>
          </div>
        ))}
      </div>
      <DataTable data={data} label={label} format={format} />
    </figure>
  )
}

export interface LineChartProps extends ChartProps { height?: number }
export function LineChart({ data, label, format = plain, height = 220 }: LineChartProps) {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(0), [at, setAt] = useState<number | null>(null)
  const fill = `f${useId().replace(/\W/g, '')}`
  useLayoutEffect(() => {
    const el = box.current!
    const fit = () => setW(el.clientWidth)
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const rough = Math.max(1, ...data.map((d) => d.value)) / 3, mag = 10 ** Math.floor(Math.log10(rough))
  const tick = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= rough)!
  const top = 16, foot = 26, left = 40, right = 14, h = height - top - foot
  const x = (i: number) => left + (i / Math.max(1, data.length - 1)) * (w - left - right)
  const y = (v: number) => top + h - (v / (tick * 3)) * h
  // Smooth line whose curves never go past the points.
  const line = data.map((d, i) => {
    if (!i) return `M${x(0)} ${y(d.value)}`
    const mid = (x(i - 1) + x(i)) / 2
    return `C${mid} ${y(data[i - 1].value)} ${mid} ${y(d.value)} ${x(i)} ${y(d.value)}`
  }).join('')
  const every = Math.ceil((data.length * 44) / Math.max(1, w - left))
  const near = (e: PointerEvent) => {
    const px = e.clientX - box.current!.getBoundingClientRect().left
    setAt(Math.min(data.length - 1, Math.max(0, Math.round(((px - left) / (w - left - right)) * (data.length - 1)))))
  }
  const keys = (e: KeyboardEvent) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!d) return
    e.preventDefault()
    setAt((a) => Math.min(data.length - 1, Math.max(0, (a ?? data.length - 1) + d)))
  }
  const p = at ?? data.length - 1
  return (
    <figure className="ui-chart">
      <div ref={box} className="ui-line" style={{ height }} tabIndex={0} role="group" aria-label={`${label}. Use the left and right arrows to read each point.`}
        onPointerMove={near} onPointerDown={near} onPointerLeave={() => setAt(null)} onKeyDown={keys} onBlur={() => setAt(null)}>
        {w > 0 && <>
          <svg width={w} height={height} aria-hidden="true">
            <defs><linearGradient id={fill} x1="0" y1="0" x2="0" y2="1"><stop stopColor="var(--accent)" stopOpacity=".5" /><stop offset="1" stopColor="var(--accent)" stopOpacity="0" /></linearGradient></defs>
            {[0, 1, 2, 3].map((n) => <g key={n}><line x1={left} x2={w - right} y1={y(n * tick)} y2={y(n * tick)} stroke="var(--border)" /><text x={left - 10} y={y(n * tick) + 4} textAnchor="end">{format(n * tick)}</text></g>)}
            {data.map((d, i) => (data.length - 1 - i) % every === 0 && <text key={d.label} x={x(i)} y={height - 5} textAnchor={i === data.length - 1 ? 'end' : 'middle'} dx={i === data.length - 1 ? right : 0}>{d.label}</text>)}
            <path className="ui-line-area" d={`${line}V${top + h}H${left}Z`} fill={`url(#${fill})`} />
            <path className="ui-line-path" pathLength={1} d={line} />
            {at !== null && <line x1={x(p)} x2={x(p)} y1={top} y2={top + h} stroke="var(--border-strong)" />}
            <circle cx={x(p)} cy={y(data[p].value)} r="5" fill="var(--accent-deep)" stroke="var(--surface)" strokeWidth="2" />
          </svg>
          {at !== null && <div className="ui-chart-tip" aria-live="polite" style={{ left: Math.min(w - 60, Math.max(60, x(p))), top: Math.max(0, y(data[p].value) - 58) }}><b>{format(data[p].value)}</b> {data[p].label}</div>}
        </>}
      </div>
      <DataTable data={data} label={label} format={format} />
    </figure>
  )
}

export interface GaugeProps { value: number; label: string }
/** A half dial of 24 ticks. Value is 0 to 100. */
export function Gauge({ value, label }: GaugeProps) {
  const n = 24
  return (
    <div className="ui-gauge" role="img" aria-label={`${label}: ${value}%`}>
      <svg viewBox="0 0 200 108">
        {Array.from({ length: n }, (_, i) => {
          const a = Math.PI * (1 - (i + 0.5) / n), c = Math.cos(a), s = Math.sin(a)
          return <line key={i} style={{ '--i': i }} data-on={(i + 0.5) / n <= value / 100 || undefined} x1={100 + c * 68} y1={102 - s * 68} x2={100 + c * 92} y2={102 - s * 92} />
        })}
      </svg>
      <div><strong>{value}%</strong><small>{label}</small></div>
    </div>
  )
}

export interface HeatmapProps { rows: string[]; columns: string[]; values: number[][]; label: string; unit?: string }
export function Heatmap({ rows, columns, values, label, unit = '' }: HeatmapProps) {
  const max = Math.max(1, ...values.flat())
  return (
    <div className="ui-heat-wrap">
      <table className="ui-heat"><caption className="ui-sr">{label}</caption>
        <thead><tr><td />{columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
        <tbody>{rows.map((r, y) => (
          <tr key={r}><th scope="row">{r}</th>{columns.map((c, x) => {
            const v = values[y][x]
            return <td key={c}><i title={`${r}, ${c}: ${v}${unit}`} style={{ '--v': v / max, '--i': x + y }}><span className="ui-sr">{v}{unit}</span></i></td>
          })}</tr>
        ))}</tbody>
      </table>
    </div>
  )
}
