/**
 * Entwicklerportal › GitHub: gestapelte PRs als Block. PRs desselben Stacks (im selben Repo) rücken an die Stelle ihres
 * ersten Vorkommens (zuletzt gemergt bzw. zuletzt geändert) und stehen dort wie auf GitHub von oben nach unten
 * (oberster PR zuerst). Der erste PR eines Blocks trägt die Kopfzeile, der letzte schließt ihn.
 */
export interface StackPlace {
  number: number
  position: number
  size: number
}

export interface StackRow<T> {
  pull: T
  /** Kopfzeile vor diesem PR: Stack-Nummer, PRs im Stack insgesamt, davon in dieser Liste */
  head: { number: number, size: number, shown: number } | null
  inStack: boolean
  /** letzter PR seines Blocks */
  last: boolean
}

interface Stackable {
  number: number | null
  stack: StackPlace | null
  /** eindeutiger Schlüssel über alle Repos (sonst die Nummer) */
  key?: string
  /** Repo-Kennung: Stack-Nummern gelten je Repo */
  repo?: string
}

export function stackRows<T extends Stackable>(pulls: readonly T[]): StackRow<T>[] {
  const out: StackRow<T>[] = []
  const done = new Set<string>()
  const id = (p: T) => p.key ?? String(p.number)
  const stackId = (p: T) => `${p.repo ?? ''}#${p.stack?.number ?? ''}`
  for (const p of pulls) {
    if (done.has(id(p))) continue
    if (!p.stack) {
      done.add(id(p))
      out.push({ pull: p, head: null, inStack: false, last: false })
      continue
    }
    const sid = stackId(p)
    const group = pulls.filter(o => o.stack && stackId(o) === sid && !done.has(id(o))).sort((a, b) => b.stack!.position - a.stack!.position)
    group.forEach((g, i) => {
      done.add(id(g))
      out.push({
        pull: g,
        head: i === 0 ? { number: p.stack!.number, size: p.stack!.size, shown: group.length } : null,
        inStack: true,
        last: i === group.length - 1,
      })
    })
  }
  return out
}
