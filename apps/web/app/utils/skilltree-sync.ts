/** Ergebnis von „Mit Skilltree abgleichen“ (Job skilltree:milestones von Hand) */
export interface SkilltreeSyncResult { checked: number, errors: number, awarded: number, granted: number, skills: number }

/** Toast-Text: Meilensteine, neu erkannte Skills für Freigabe-Regeln, Freigaben, Fehler */
export function syncText(r: SkilltreeSyncResult): string {
  const parts = [`${r.awarded} Meilenstein(e) abgehakt`]
  if (r.skills) parts.push(`${r.skills} Skill(s) für Freigabe-Regeln erkannt`)
  if (r.granted) parts.push(`${r.granted} Freigabe(n)`)
  return `Abgleich fertig: ${parts.join(', ')}.${r.errors ? ` ${r.errors} Konto/Konten nicht abrufbar.` : ''}`
}
