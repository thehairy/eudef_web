import type { DbCell } from '@eudef/domain'

/** Entwicklerportal › 06 Datenbank: Zelle als Text (NULL, Binärgröße, Zeitstempel ohne T/Z) */
export function dbCellText(v: DbCell, shape: string): string {
  if (v === null) return 'NULL'
  if (shape === 'binary') return `‹${Number(v).toLocaleString('de-DE')} B›`
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(v)) return v.replace('T', ' ').replace(/\.\d{3}Z$/, '').replace(/Z$/, '')
  return String(v)
}
