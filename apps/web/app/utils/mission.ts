/** Hilfen für Missionsformulare: Europe/Berlin ↔ Formularfelder */
import type { DetailsModel } from '~/components/mission/DetailsForm.vue'

const parts = (d: Date) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).formatToParts(d).map(p => [p.type, p.value]))

export function berlinDay(d: Date | string): string {
  const p = parts(new Date(d))
  return `${p.year}-${p.month}-${p.day}`
}
export function berlinTime(d: Date | string): string {
  const p = parts(new Date(d))
  return `${p.hour}:${p.minute}`
}
/** Wert für <input type="datetime-local"> in Berliner Zeit */
export function berlinLocal(d: Date | string | null | undefined): string {
  return d ? `${berlinDay(d)}T${berlinTime(d)}` : ''
}
/**
 * datetime-local (Berliner Wandzeit) → ISO. Rechnet über den Versatz von Europe/Berlin zum angegebenen Zeitpunkt,
 * damit es unabhängig von der Zeitzone des Browsers stimmt.
 */
export function localToIso(v: string): string | null {
  if (!v) return null
  const guess = new Date(`${v}:00Z`)
  const p = parts(guess)
  const asUtc = Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!)
  return new Date(guess.getTime() - (asUtc - guess.getTime())).toISOString()
}

export function emptyDetails(): DetailsModel {
  return { type: 'main_event', title: '', date: '', start: '19:00', end: '23:00', up1: '', up2: '', signupOpensAt: '', mapId: null, mapName: '', loadoutId: null, modsetVersion: '', gameServerId: null, announceNote: '', reminderNote: '', reminder2Note: '', dlcIds: [], zeusIds: [], builderId: null, training: null, schedule: null }
}

export function detailsBody(m: DetailsModel) {
  return {
    ...m,
    up1: localToIso(m.up1),
    up2: localToIso(m.up2),
    signupOpensAt: localToIso(m.signupOpensAt),
    training: m.type === 'training' ? m.training : null,
  }
}
