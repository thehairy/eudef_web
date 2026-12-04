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

/* ---------- Stile wie in der Demo (vmBase: S, chip, statusStyle) ---------- */

export function rgba(hex: string, a: number): string {
  const h = hex.replace('#', '')
  return `rgba(${Number.parseInt(h.slice(0, 2), 16)},${Number.parseInt(h.slice(2, 4), 16)},${Number.parseInt(h.slice(4, 6), 16)},${a})`
}

/** Farbiges Kennzeichen (OE, Stab, Missionsart) */
export function chip(hex: string): string {
  return `background: ${rgba(hex, 0.14)}; color: ${hex}; border: 1px solid ${rgba(hex, 0.45)}`
}

export const S = {
  ok: 'background: var(--accent-soft); color: var(--accent-text); border: 1px solid transparent',
  warn: 'background: transparent; color: var(--warn-text); border: 1px solid rgba(245,158,11,0.55)',
  res: 'background: rgba(217,119,6,0.16); color: var(--warn-text); border: 1px solid transparent',
  mute: 'background: transparent; color: var(--ink-muted); border: 1px solid var(--line-strong)',
  dim: 'background: transparent; color: var(--ink-dim); border: 1px dashed var(--line-strong)',
  no: 'background: rgba(242,160,160,0.10); color: var(--danger-text); border: 1px solid rgba(242,160,160,0.45)',
} as const

export const STATUS_STYLE: Record<string, string> = {
  Ja: S.ok, Aktiv: S.ok, Später: S.warn, Anwärter: S.warn, Reserve: S.res, Nein: S.mute, Urlaub: S.mute, Inaktiv: S.dim, Offen: S.dim, Entlassen: S.no,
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
