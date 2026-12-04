/** Anzeige-Helfer für Datum und Status (Europe/Berlin, deutsch) */

/** "2026-12-04" → "04.12.2026" */
export function fmtDay(day: string | null | undefined): string {
  if (!day) return '–'
  const [y, m, d] = day.slice(0, 10).split('-')
  return `${d}.${m}.${y}`
}

const dateTime = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short' })
export function fmtWhen(value: string | Date | null | undefined): string {
  return value ? `${dateTime.format(new Date(value))} Uhr` : '–'
}

/** Status-Farben (Tokens) */
export const STATUS_CLASS: Record<string, string> = {
  Aktiv: 'text-ok-text',
  Inaktiv: 'text-ink-dim',
  Urlaub: 'text-warn-text',
  Anwärter: 'text-accent-text',
  Entlassen: 'text-danger-text',
}

/** Fehlermeldung und Bestätigungs-Hinweise einer API-Antwort */
export function apiError(e: unknown): { message: string, confirm: string[] | null, status: number } {
  const err = e as { statusCode?: number, data?: { message?: string, statusMessage?: string, data?: { message?: string, confirm?: string[] | null } } }
  const inner = err.data?.data
  return {
    message: inner?.message ?? err.data?.statusMessage ?? err.data?.message ?? 'Das hat nicht geklappt.',
    confirm: inner?.confirm ?? null,
    status: err.statusCode ?? 0,
  }
}
