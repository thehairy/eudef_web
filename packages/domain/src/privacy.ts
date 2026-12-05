/**
 * Datenschutz (DS-02 bis DS-12): Fristen und das Ersetzen eines Namens in Freitexten.
 * Reine Funktionen; die Löschung selbst steht in apps/web/server/lib/privacy.ts.
 */

/** Frist für Löschaufträge: 1 Monat ab Auftrag (Art. 12 Abs. 3 DSGVO) */
export const DELETION_DEADLINE_MONTHS = 1
/** Akte und Konto 12 Monate nach dem Austritt löschen (so in der Datenschutzerklärung) */
export const FORMER_MEMBER_RETENTION_MONTHS = 12
/** IP-Adressen im Anmelde-Protokoll und in Sitzungen höchstens 90 Tage (so in der Datenschutzerklärung) */
export const IP_RETENTION_DAYS = 90

/** Platzhalter nach automatischer Löschung 12 Monate nach dem Austritt (wie Ehemalige im Import) */
export const FORMER_MEMBER_ALIAS = 'Ehemaliges Mitglied'
/** Platzhalter nach einer beauftragten Löschung */
export const deletedAlias = (n: number) => `Gelöschtes Mitglied #${n}`

/**
 * Kalendertag plus n Monate, "YYYY-MM-DD". Gibt es den Tag im Zielmonat nicht, gilt dessen letzter Tag
 * (31.01. + 1 Monat = 28./29.02., wie § 188 Abs. 3 BGB).
 */
export function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number]
  const total = y * 12 + (m - 1) + n
  const ty = Math.floor(total / 12)
  const tm = total - ty * 12
  const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate()
  return `${String(ty).padStart(4, '0')}-${String(tm + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`
}

/** Letzter Tag der Frist eines Löschauftrags */
export function deletionDueOn(requestedOn: string): string {
  return addMonths(requestedOn, DELETION_DEADLINE_MONTHS)
}

/** Ab diesem Tag wird ein Entlassener automatisch gelöscht (DS-12) */
export function formerMemberPurgeOn(dischargedOn: string): string {
  return addMonths(dischargedOn, FORMER_MEMBER_RETENTION_MONTHS)
}

export function isFormerMemberDue(dischargedOn: string | null, today: string): boolean {
  return !!dischargedOn && formerMemberPurgeOn(dischargedOn) <= today
}

/** Zeitpunkt, vor dem IP-Adressen gelöscht werden (DS-02) */
export function ipCutoff(now: Date): Date {
  return new Date(now.getTime() - IP_RETENTION_DAYS * 864e5)
}

function escapeRx(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Fundstellen eines Namens als ganzes Wort (Groß-/Kleinschreibung beachtet), wie die Demo (`nameRx`):
 * „Muster“ trifft „Muster,“ und „an Muster.“, aber nicht „Mustermann“.
 */
export function nameRegex(name: string): RegExp {
  return new RegExp(`(^|[^\\p{L}\\p{N}_])${escapeRx(name)}(?=$|[^\\p{L}\\p{N}_])`, 'gu')
}

/** Kommt der Name als ganzes Wort im Text vor? */
export function mentionsName(text: string, name: string): boolean {
  return !!name && text.includes(name) && nameRegex(name).test(text)
}

/** Name im Text durch den Platzhalter ersetzen; `count` = Anzahl ersetzter Stellen */
export function replaceName(text: string, name: string, alias: string): { text: string, count: number } {
  if (!name || !text.includes(name)) return { text, count: 0 }
  let n = 0
  const out = text.replace(nameRegex(name), (_m, pre: string) => {
    n++
    return `${pre}${alias}`
  })
  return { text: out, count: n }
}

/** Name in allen Zeichenketten eines JSON-Werts ersetzen (Briefing, AAR-Hinweise, Protokolle) */
export function replaceNameDeep<T>(value: T, name: string, alias: string): { value: T, count: number } {
  let n = 0
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') {
      const r = replaceName(v, name, alias)
      n += r.count
      return r.text
    }
    if (Array.isArray(v)) return v.map(walk)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
    return v
  }
  const out = walk(value) as T
  return { value: out, count: n }
}

/** Ausschnitt um die erste Fundstelle (±40 Zeichen) für die Vorschau vor der Löschung (DS-05) */
export function snippetAround(text: string, name: string, radius = 40): string | null {
  const rx = nameRegex(name)
  const m = rx.exec(text)
  if (!m) return null
  const i = m.index + m[1]!.length
  const a = Math.max(0, i - radius)
  const b = Math.min(text.length, i + name.length + radius)
  return `${a > 0 ? '…' : ''}${text.slice(a, b)}${b < text.length ? '…' : ''}`
}
