// Turns tokens/tokens.json into src/ui/tokens.css.
import { readFileSync, writeFileSync } from 'node:fs'

const root = new URL('..', import.meta.url)
const t = JSON.parse(readFileSync(new URL('tokens/tokens.json', root), 'utf8'))
const themed = { ...t.color, ...t.shadow }
const lines = (i) => Object.entries(themed).map(([k, v]) => `  --${k}: ${v[i]};`).join('\n')
const flat = ['space', 'radius', 'blur', 'motion'].flatMap((g) =>
  Object.entries(t[g]).map(([k, v]) => `  --${k}: ${v[0]};`))
const type = Object.entries(t.type).map(([k, [size, line, weight, track]]) =>
  `  --type-${k}: ${weight} ${size}/${line} var(--font-sans);\n  --track-${k}: ${track};`)

writeFileSync(new URL('src/ui/tokens.css', root), `/* Generated from tokens/tokens.json. Edit that file, then run: npm run tokens */
:root, [data-theme='light'] {
  color-scheme: light;
${lines(0)}
}

[data-theme='dark'] {
  color-scheme: dark;
${lines(1)}
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme]) {
    color-scheme: dark;
${lines(1).replace(/^/gm, '  ')}
  }
}

:root {
  --font-sans: ${t.font.sans};
${flat.join('\n')}
${type.join('\n')}
}
`)

console.log('Wrote src/ui/tokens.css')
