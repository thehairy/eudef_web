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

/** Kurz und relativ: "gerade eben", "vor 12 Min.", "vor 3 Std.", danach Datum mit Uhrzeit */
export function fmtAgo(value: string | Date | null | undefined, now: number = Date.now()): string {
  if (!value) return '–'
  const min = Math.floor((now - new Date(value).getTime()) / 60_000)
  if (min < 1) return 'gerade eben'
  if (min < 60) return `vor ${min} Min.`
  if (min < 24 * 60) return `vor ${Math.floor(min / 60)} Std.`
  return fmtWhen(value)
}

const slotFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
/** Gesprächstermin: "Fr. 04.12., 16:30 Uhr" */
export function fmtSlot(value: string | Date): string {
  return `${slotFmt.format(new Date(value))} Uhr`
}

const slotDayFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'long', day: '2-digit', month: '2-digit' })
/** Tag eines Termins: "Freitag, 04.12." */
export function fmtSlotDay(value: string | Date): string {
  return slotDayFmt.format(new Date(value))
}

const slotTimeFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' })
/** Uhrzeit eines Termins: "16:30" */
export function fmtSlotTime(value: string | Date): string {
  return slotTimeFmt.format(new Date(value))
}

/* ---------- Stile wie in der Demo (vmBase: S, chip, statusStyle) ---------- */

export function rgba(hex: string, a: number): string {
  const h = hex.replace('#', '')
  return `rgba(${Number.parseInt(h.slice(0, 2), 16)},${Number.parseInt(h.slice(2, 4), 16)},${Number.parseInt(h.slice(4, 6), 16)},${a})`
}

/** Farbiges Kennzeichen (OE, Stab, Missionsart) */
export function chip(hex: string): string {
  return `background: ${rgba(hex, 0.14)}; color: ${hex}; border: 1px solid ${rgba(hex, 0.45)}`
}

/** Punktfarbe je Status in den OE-Karten */
export function statusDot(status: string): string {
  return status === 'Aktiv' ? '#7FD1AE' : status === 'Urlaub' ? '#9AA3B2' : status === 'Anwärter' ? '#E0A43A' : '#3A4150'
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
