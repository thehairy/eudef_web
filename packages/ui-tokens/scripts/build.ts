/**
 * Erzeugt src/theme.css aus src/tokens.json (Design System „EUDEF Tactical UI“).
 * Aufruf: pnpm tokens   ·   Prüfen ohne Schreiben: pnpm tokens --check
 *
 * Ergebnis:
 * - :root           alle Tokens als CSS-Variablen mit denselben Namen wie in tokens.json (--bg, --ink …)
 * - @theme          Schriften und Radien (font-display, rounded-md)
 * - @theme inline   Tailwind-Farben, die auf die Variablen zeigen (bg-surface-200, text-ink-muted, border-line)
 * - @utility        Typo-Stile als Klassen type-<name> (type-heading-m, type-label …)
 * Weil die Tailwind-Farben nur auf Variablen zeigen, kann das Portal --accent je Person zur Laufzeit überschreiben.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

interface Token { name: string, value: string, usage?: string }
interface TypeStyle { name: string, fontSize: string, lineHeight: number, fontWeight: number, letterSpacing?: string, usage?: string }
interface Tokens {
  name: string
  color: { tokens: Token[] }
  type: { families: Record<string, string>, groups: { family: string, styles: TypeStyle[] }[] }
  spacing: { tokens: Token[] }
  radius: { tokens: Token[] }
  size: { tokens: Token[] }
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const tokens = JSON.parse(readFileSync(join(root, 'src/tokens.json'), 'utf8')) as Tokens

const comment = (t: { usage?: string }) => (t.usage ? ` /* ${t.usage.replaceAll('*/', '* /')} */` : '')
const lines: string[] = []
const out = (s = '') => lines.push(s)

out(`/* ${tokens.name} — erzeugt aus tokens.json durch scripts/build.ts. Nicht von Hand ändern. */`)
out()
out(':root {')
out('  color-scheme: dark;')
for (const t of tokens.color.tokens) out(`  --${t.name}: ${t.value.toLowerCase()};${comment(t)}`)
for (const t of [...tokens.spacing.tokens, ...tokens.size.tokens]) out(`  --${t.name}: ${t.value};${comment(t)}`)
out('}')
out()
out('/* Schriften und Radien tragen schon Tailwind-Namen (--font-*, --radius-*) und stehen deshalb nur hier. */')
out('@theme {')
for (const [family, stack] of Object.entries(tokens.type.families)) out(`  --font-${family}: ${stack};`)
for (const t of tokens.radius.tokens) out(`  --${t.name}: ${t.value};${comment(t)}`)
out('}')
out()
out('/* Farben zeigen auf die Variablen oben, damit --accent je Person zur Laufzeit überschrieben werden kann. */')
out('@theme inline {')
for (const t of tokens.color.tokens) out(`  --color-${t.name}: var(--${t.name});`)
out('}')

for (const group of tokens.type.groups) {
  for (const s of group.styles) {
    out()
    out(`/*${s.usage ? ` ${s.usage.replaceAll('*/', '* /')}` : ''} */`)
    out(`@utility type-${s.name} {`)
    out(`  font-family: var(--font-${group.family});`)
    out(`  font-size: ${s.fontSize};`)
    out(`  line-height: ${s.lineHeight};`)
    out(`  font-weight: ${s.fontWeight};`)
    out(`  letter-spacing: ${s.letterSpacing ?? '0'};`)
    out('}')
  }
}

const css = `${lines.join('\n')}\n`
const target = join(root, 'src/theme.css')

if (process.argv.includes('--check')) {
  const current = readFileSync(target, 'utf8')
  if (current !== css) {
    console.error('src/theme.css ist nicht aktuell. Bitte `pnpm tokens` ausführen und committen.')
    process.exit(1)
  }
  console.log('theme.css ist aktuell.')
}
else {
  writeFileSync(target, css)
  console.log(`theme.css geschrieben (${tokens.color.tokens.length} Farben).`)
}
