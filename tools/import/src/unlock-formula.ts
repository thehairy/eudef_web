import { parseUnlockCode, type UnlockLevel } from './parse.ts'

/*
 * Formeln der Rollen-Matrix („Rollen“) als bedingte Freigaben lesen. Das Sheet leitet Freigaben je Spalte
 * mit derselben Formel ab, z. B. `IF(TRUE=OR(K11="2-UP",K11="X"),"1-UP","")` in der Spalte GrpFhr.:
 * Hat Stv. GrpFhr. 2nd UP oder X, dann GrpFhr. 1st UP. Verstanden werden IF-Ketten mit Vergleichen auf
 * eine Zelle derselben Zeile (`="…"`, `<>""`, auch in OR) und der reine Zellbezug (`W11`: Stufe übernehmen).
 */

/** Bedingte Freigabe in Spaltenbuchstaben: Hat Spalte `ifCol` eine der Stufen, dann mindestens `thenLevel` */
export interface FormulaRule { ifCol: string, ifLevels: UnlockLevel[], thenLevel: UnlockLevel }

const ALL: UnlockLevel[] = ['X', '1', '2', 'N']
const GRANT: UnlockLevel[] = ['X', '1', '2']

class Unsupported extends Error {}

/** Formel einer Zelle in Zeile `row` (ohne „=“) → Regeln; null, wenn die Formel nicht in dieses Muster passt */
export function formulaToRules(formula: string, row: number): FormulaRule[] | null {
  try {
    const p = new Parser(formula.replace(/^=/, '').replace(/\s+/g, ''), row)
    const rules = p.expr()
    p.end()
    return rules
  }
  catch (e) {
    if (e instanceof Unsupported) return null
    throw e
  }
}

/** Gleiche Formel in jeder Zeile? Zeilennummer der eigenen Zeile durch „#“ ersetzen */
export function normalizeFormula(formula: string, row: number): string {
  return formula.replace(/^=/, '').replace(new RegExp(`(?<![$A-Z])([A-Z]{1,3})${row}(?!\\d)`, 'g'), '$1#')
}

class Parser {
  private i = 0
  private readonly s: string
  private readonly row: number
  constructor(s: string, row: number) {
    this.s = s
    this.row = row
  }

  end() {
    if (this.i !== this.s.length) throw new Unsupported()
  }

  private eat(t: string): boolean {
    if (this.s.startsWith(t, this.i)) {
      this.i += t.length
      return true
    }
    return false
  }

  private want(t: string) {
    if (!this.eat(t)) throw new Unsupported()
  }

  /** Zellbezug in derselben Zeile → Spaltenbuchstaben */
  private ref(): string {
    const m = /^([A-Z]{1,3})(\d+)/.exec(this.s.slice(this.i))
    if (!m || Number(m[2]) !== this.row) throw new Unsupported()
    this.i += m[0].length
    return m[1]!
  }

  private str(): string {
    const m = /^"([^"]*)"/.exec(this.s.slice(this.i))
    if (!m) throw new Unsupported()
    this.i += m[0].length
    return m[1]!
  }

  private level(value: string): UnlockLevel {
    const c = parseUnlockCode(value)
    if (!c) throw new Unsupported()
    return c.level
  }

  /** Ergebnis: IF-Kette oder Zellbezug */
  expr(): FormulaRule[] {
    if (!this.s.startsWith('IF(', this.i)) {
      const col = this.ref()
      return GRANT.map(l => ({ ifCol: col, ifLevels: [l], thenLevel: l }))
    }
    const branches: { col: string, levels: UnlockLevel[], value: string }[] = []
    let more = true
    while (more) {
      this.want('IF(')
      const cond = this.cond()
      this.want(',')
      const value = this.str()
      this.want(',')
      branches.push({ ...cond, value })
      more = this.s.startsWith('IF(', this.i)
      if (!more) {
        if (this.str() !== '') throw new Unsupported()
      }
    }
    for (let k = 0; k < branches.length; k++) this.want(')')

    // Frühere Zweige gewinnen: deren Stufen aus späteren Bedingungen herausnehmen (nur bei gleicher Spalte eindeutig)
    const out: FormulaRule[] = []
    const taken = new Map<string, Set<UnlockLevel>>()
    for (const b of branches) {
      if (taken.size && !taken.has(b.col)) throw new Unsupported()
      const seen = taken.get(b.col) ?? new Set()
      const levels = b.levels.filter(l => !seen.has(l))
      levels.forEach(l => seen.add(l))
      taken.set(b.col, seen)
      if (b.value === '' || !levels.length) continue
      const then = this.level(b.value)
      if (then === 'N') throw new Unsupported()
      out.push({ ifCol: b.col, ifLevels: levels, thenLevel: then })
    }
    return out
  }

  /** Bedingung: Vergleich, OR(…), optional mit „=TRUE“ bzw. „TRUE=“ */
  private cond(): { col: string, levels: UnlockLevel[] } {
    const pre = this.eat('TRUE=')
    let r: { col: string, levels: UnlockLevel[] }
    if (this.eat('OR(')) {
      const parts = [this.cmp()]
      while (this.eat(',')) parts.push(this.cmp())
      this.want(')')
      if (parts.some(p => p.col !== parts[0]!.col)) throw new Unsupported()
      r = { col: parts[0]!.col, levels: [...new Set(parts.flatMap(p => p.levels))] }
    }
    else {
      r = this.cmp()
    }
    if (!pre) this.eat('=TRUE')
    return r
  }

  private cmp(): { col: string, levels: UnlockLevel[] } {
    const col = this.ref()
    if (this.eat('<>')) {
      if (this.str() !== '') throw new Unsupported()
      return { col, levels: [...ALL] }
    }
    this.want('=')
    return { col, levels: [this.level(this.str())] }
  }
}
