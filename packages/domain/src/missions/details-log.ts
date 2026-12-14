/**
 * Protokoll „Event-Details geändert“ (WUN-63): welche Felder sich geändert haben, als Zeilen für `mission_log.items`.
 * Beide Stände sind schon fertig formatierte Anzeigetexte je Feld (Reihenfolge = Reihenfolge im Formular).
 */
export type DetailsSnapshot = [label: string, value: string][]

/** Längere Freitexte (Discord-Hinweise) im Protokoll kürzen */
export const DETAILS_LOG_MAX = 80

function short(v: string): string {
  const t = v.replace(/\s+/g, ' ').trim()
  if (!t) return '–'
  return t.length > DETAILS_LOG_MAX ? `„${t.slice(0, DETAILS_LOG_MAX - 1)}…“` : `„${t}“`
}

/** Zeilen wie `Titel: „Alt“ → „Neu“`; unveränderte Felder fallen weg */
export function detailsChangeItems(before: DetailsSnapshot, after: DetailsSnapshot): string[] {
  const old = new Map(before)
  const items: string[] = []
  for (const [label, value] of after) {
    const prev = old.get(label) ?? ''
    if (prev === value) continue
    items.push(`${label}: ${short(prev)} → ${short(value)}`)
  }
  return items
}
