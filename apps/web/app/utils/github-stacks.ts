/**
 * 07.1: gestapelte PRs als Block. PRs desselben Stacks rücken an die Stelle ihres ersten Vorkommens (zuletzt gemergt
 * bzw. zuletzt geändert) und stehen dort wie auf GitHub von oben nach unten (oberster PR zuerst). Der erste PR eines
 * Blocks trägt die Kopfzeile, der letzte schließt ihn.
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

export function stackRows<T extends { number: number, stack: StackPlace | null }>(pulls: readonly T[]): StackRow<T>[] {
  const out: StackRow<T>[] = []
  const done = new Set<number>()
  for (const p of pulls) {
    if (done.has(p.number)) continue
    if (!p.stack) {
      done.add(p.number)
      out.push({ pull: p, head: null, inStack: false, last: false })
      continue
    }
    const sn = p.stack.number
    const group = pulls.filter(o => o.stack?.number === sn && !done.has(o.number)).sort((a, b) => b.stack!.position - a.stack!.position)
    group.forEach((g, i) => {
      done.add(g.number)
      out.push({
        pull: g,
        head: i === 0 ? { number: sn, size: p.stack!.size, shown: group.length } : null,
        inStack: true,
        last: i === group.length - 1,
      })
    })
  }
  return out
}
