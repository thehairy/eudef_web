import type { StagedRecord } from './staging.ts'

/**
 * Einträge der Personalakten → Dienstakte des Portals. Texte im Stil der Demo („Beförderung zum Jäger“,
 * „Wechsel in die Laufbahn Gruppenführung“, „Bestellt zum Ausbilder“); der Kommentar der Akte bleibt eigenes Feld
 * (das Dossier zeigt „Text – Kommentar“), die Spalte „Sanktion“ wird als „Maßnahme: …“ an den Kommentar gehängt.
 */

export type RecordKind
  = | 'EINTRITT' | 'BEFÖRDERUNG' | 'DEGRADIERUNG' | 'LAUFBAHN' | 'DIENSTPOSTEN' | 'DISCORD' | 'FEHLEN'
    | 'SANKTION' | 'ENTLASSUNG' | 'WIEDERAUFNAHME' | 'QUALIFIKATION' | 'SONSTIGES'

export interface MappedRecord {
  kind: RecordKind
  text: string
  comment: string | null
  /** Nicht zuordenbare Aktion: als „Sonstiges“ übernommen */
  unknownAction: boolean
}

const LEAVING = /^(verlässt|verließ|austritt)/i

export function mapRecord(e: StagedRecord, careers: ReadonlySet<string>): MappedRecord {
  const target = e.target.trim()
  const sheetText = e.text.trim()
  const comments = [e.comment.trim(), e.penalty ? `Maßnahme: ${e.penalty.trim()}` : ''].filter(Boolean)
  const comment = comments.length ? comments.join(' – ') : null
  const withTarget = (prefix: string) => (target ? `${prefix} ${target}` : prefix)
  const out = (kind: RecordKind, text: string, c: string | null = comment): MappedRecord => ({ kind, text, comment: c, unknownAction: false })

  switch (e.action.trim()) {
    case '':
      if (/^eintritt$/i.test(sheetText)) return out('EINTRITT', 'Eintritt')
      break
    case 'Beförderung':
      return out('BEFÖRDERUNG', withTarget('Beförderung zum'))
    case 'Degradierung':
      return out('DEGRADIERUNG', withTarget('Degradierung zum'))
    case 'Laufbahn':
      return out('LAUFBAHN', LEAVING.test(sheetText) ? withTarget('Verlässt die Laufbahn') : withTarget('Wechsel in die Laufbahn'))
    case 'Dienstposten':
      // „Bestellt zum Reservist“: Reservist ist im Portal eine Laufbahn, kein Dienstposten
      if (careers.has(target) && !LEAVING.test(sheetText)) return out('LAUFBAHN', withTarget('Wechsel in die Laufbahn'))
      return out('DIENSTPOSTEN', LEAVING.test(sheetText) ? withTarget('Verlässt den Dienstposten') : withTarget('Bestellt zum'))
    case 'Sanktion':
      return out('SANKTION', sheetText ? `Sanktion (${sheetText})` : 'Sanktion')
    case 'Entlassung':
      return out('ENTLASSUNG', 'Entlassung')
    case 'Sonst.':
      if (/^eintritt$/i.test(sheetText)) return out('WIEDERAUFNAHME', 'Wiedereintritt')
      if (LEAVING.test(sheetText)) return out('ENTLASSUNG', 'Austritt')
      // Freitext steht im Kommentar („Purple Heart“, „Eintrag in die Zeus Whitelist.“): wird zum Text
      if (!sheetText && e.comment.trim()) return out('SONSTIGES', e.comment.trim(), e.penalty ? `Maßnahme: ${e.penalty.trim()}` : null)
      return out('SONSTIGES', [sheetText, e.comment.trim()].filter(Boolean).join(': ') || 'Sonstiges', e.penalty ? `Maßnahme: ${e.penalty.trim()}` : null)
  }
  const text = [e.action, sheetText, target].map(s => s.trim()).filter(Boolean).join(' ') || 'Eintrag'
  return { kind: 'SONSTIGES', text, comment, unknownAction: true }
}
