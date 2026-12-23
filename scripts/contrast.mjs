// Checks every text and control colour against the backgrounds it is used on.
import { readFileSync } from 'node:fs'

const { color } = JSON.parse(readFileSync(new URL('../tokens/tokens.json', import.meta.url), 'utf8'))
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
const pairs = [
  ...['text', 'text-soft', 'text-muted'].flatMap((f) => ['bg', 'surface', 'surface-2'].map((b) => [f, b, 4.5])),
  ['on-action', 'action', 4.5], ['on-action', 'action-hover', 4.5],
  ...['success', 'danger', 'warning', 'info'].flatMap((f) => [[f, `${f}-soft`, 4.5], [f, 'surface', 4.5]]),
  ...['accent', 'step-1', 'step-2', 'step-3'].map((b) => ['on-accent', b, 4.5]),
  ['border-strong', 'surface', 3], ['focus', 'bg', 3], ['focus', 'surface', 3], ['accent-deep', 'surface', 3],
]
let bad = 0
for (const [f, b, min] of pairs)
  ['light', 'dark'].forEach((theme, i) => {
    const r = ratio(color[f][i], color[b][i])
    if (r < min) { bad++; console.log(`FAIL ${theme}: ${f} on ${b} is ${r.toFixed(2)}, needs ${min}`) }
  })
console.log(bad ? `${bad} pairs too low` : `All ${pairs.length * 2} pairs pass`)
process.exit(bad ? 1 : 0)
