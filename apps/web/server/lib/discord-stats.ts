/**
 * Abschlussstatistik einer Mission für Discord: aus dem veröffentlichten AAR (operation, participation, Ausbildungszeit,
 * Fehlen). Gepostet wird sie von syncDiscordMissions in den Archiv-Channel, mit dem Abschluss oder bei spätem AAR danach.
 */
import { and, eq, inArray, schema as s } from '@eudef/db'
import { aarResultLabel, abortHoursLabel, eventTypeLabel, fmtHours } from '@eudef/domain'
import type { Embed } from './discord-bot.ts'
import type { Db } from './people.ts'

/** Discord: Beschreibung höchstens 4096 Zeichen, Feld 1024; wir bleiben deutlich darunter (6000 je Nachricht insgesamt) */
const LIST_MAX = 2400
const SUMMARY_MAX = 700

export interface MissionStats {
  operationId: number
  title: string
  type: string
  result: string | null
  summary: string | null
  abortHours: string | null
  abortReason: string
  durationHours: number | null
  /** Einsatzzeit je Person laut Einsatz (Faktor schon angewendet) */
  creditHours: number
  zeus: string[]
  attendees: { name: string, role: string, operationHours: number, trainingHours: number, partial: boolean }[]
  absences: { unexcused: number, excused: number, open: number }
}

/** Liest die Statistik zum AAR der Mission; null, solange kein AAR veröffentlicht ist */
export async function loadMissionStats(db: Db, missionId: number): Promise<MissionStats | null> {
  const [row] = await db.select({ op: s.operation, aar: s.aar }).from(s.operation)
    .innerJoin(s.aar, eq(s.aar.operationId, s.operation.id))
    .where(and(eq(s.operation.missionId, missionId), eq(s.aar.status, 'final')))
  if (!row) return null
  const { op, aar } = row
  const parts = await db.select({ p: s.participation, callsign: s.member.callsign }).from(s.participation)
    .leftJoin(s.member, eq(s.member.id, s.participation.memberId))
    .where(eq(s.participation.operationId, op.id))
  const zeus = await db.select({ name: s.operationZeus.displayName, callsign: s.member.callsign }).from(s.operationZeus)
    .leftJoin(s.member, eq(s.member.id, s.operationZeus.memberId))
    .where(eq(s.operationZeus.operationId, op.id)).orderBy(s.operationZeus.position)
  const bookings = await db.select({ id: s.trainingBooking.id, hours: s.trainingBooking.hours }).from(s.trainingBooking)
    .where(eq(s.trainingBooking.operationId, op.id))
  const credits = bookings.length
    ? await db.select().from(s.trainingCredit).where(inArray(s.trainingCredit.bookingId, bookings.map(b => b.id)))
    : []
  const extra = await db.select().from(s.extraHours).where(eq(s.extraHours.operationId, op.id))
  const absences = await db.select({ status: s.absence.status }).from(s.absence).where(eq(s.absence.aarId, aar.id))

  const bookingHours = new Map(bookings.map(b => [b.id, Number(b.hours)]))
  const trainingOf = (memberId: number | null) => memberId == null
    ? 0
    : credits.filter(c => c.memberId === memberId).reduce((sum, c) => sum + (bookingHours.get(c.bookingId) ?? 0), 0)
      + extra.filter(x => x.memberId === memberId && x.kind === 'training').reduce((sum, x) => sum + Number(x.hours), 0)
  const extraOpOf = (memberId: number | null) => memberId == null
    ? 0
    : extra.filter(x => x.memberId === memberId && x.kind === 'operation').reduce((sum, x) => sum + Number(x.hours), 0)
  // Ausbildung und Offduty schreiben keine Einsatzzeit gut (aar.ts); Gutschrift steht dann trotzdem in operation.creditHours
  const opCredit = op.type === 'training' || op.type === 'off_duty' ? 0 : Number(op.creditHours)

  return {
    operationId: op.id,
    title: op.title,
    type: op.type,
    result: aar.result,
    summary: aar.summary,
    abortHours: aar.abortHours,
    abortReason: aar.abortReason,
    durationHours: op.durationHours == null ? null : Number(op.durationHours),
    creditHours: opCredit,
    zeus: zeus.map(z => z.callsign ?? z.name).filter(Boolean),
    attendees: parts.map(({ p, callsign }) => ({
      name: callsign ?? (p.displayName || 'Ehemaliges Mitglied'),
      role: p.roleName,
      operationHours: (p.creditHours != null ? Number(p.creditHours) : opCredit) + extraOpOf(p.memberId),
      trainingHours: trainingOf(p.memberId),
      partial: p.partial,
    })).sort((a, b) => a.name.localeCompare(b.name, 'de')),
    absences: {
      unexcused: absences.filter(a => a.status === 'unexcused').length,
      excused: absences.filter(a => a.status === 'excused').length,
      open: absences.filter(a => a.status === 'open').length,
    },
  }
}

const RESULT_COLOR: Record<string, number> = { fulfilled: 0x3BA55C, partial: 0xE0A43A, failed: 0xD9534F }

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}

/** Embed „Abschlussstatistik“: Ergebnis, Zeiten, Anwesende mit gutgeschriebenen Stunden, Fehlen */
export function statsEmbed(st: MissionStats, siteUrl: string): Embed {
  const url = siteUrl ? `${siteUrl.replace(/\/+$/, '')}/portal/einsaetze/${st.operationId}` : ''
  const hoursOf = (a: MissionStats['attendees'][number]) => [
    a.operationHours > 0 ? fmtHours(a.operationHours) : '',
    a.trainingHours > 0 ? `${fmtHours(a.trainingHours)} Ausb.` : '',
  ].filter(Boolean).join(' + ') || '0 h'
  const lines: string[] = []
  let used = 0
  for (const [i, a] of st.attendees.entries()) {
    const line = `• **${a.name}** · ${a.role} · ${hoursOf(a)}${a.partial ? ' (anteilig)' : ''}`
    if (used + line.length + 1 > LIST_MAX) {
      lines.push(`… und ${st.attendees.length - i} weitere`)
      break
    }
    lines.push(line)
    used += line.length + 1
  }
  const sumOp = st.attendees.reduce((x, a) => x + a.operationHours, 0)
  const sumTr = st.attendees.reduce((x, a) => x + a.trainingHours, 0)
  const abs = st.absences
  const fields: NonNullable<Embed['fields']> = [
    ...(st.result ? [{ name: 'Ergebnis', value: aarResultLabel(st.result), inline: true }] : []),
    ...(st.durationHours != null ? [{ name: 'Dauer', value: fmtHours(st.durationHours), inline: true }] : []),
    { name: 'Anwesend', value: String(st.attendees.length), inline: true },
    ...(st.creditHours > 0 ? [{ name: 'Einsatzzeit je Person', value: fmtHours(st.creditHours), inline: true }] : []),
    { name: 'Stunden gesamt', value: [`${fmtHours(sumOp)} Einsatz`, ...(sumTr > 0 ? [`${fmtHours(sumTr)} Ausbildung`] : [])].join('\n'), inline: true },
    { name: 'Fehlen', value: abs.unexcused + abs.excused + abs.open ? [`${abs.unexcused} unentschuldigt`, `${abs.excused} entschuldigt`, ...(abs.open ? [`${abs.open} offen`] : [])].join('\n') : 'keine', inline: true },
    ...(st.zeus.length ? [{ name: 'Zeus', value: clip(st.zeus.join(', '), 1000), inline: false }] : []),
    ...(st.abortHours || st.abortReason ? [{ name: 'Abgebrochen', value: clip([st.abortReason, st.abortHours ? `Stunden: ${abortHoursLabel(st.abortHours)}` : ''].filter(Boolean).join(' · '), 1000), inline: false }] : []),
    ...(st.summary?.trim() ? [{ name: 'Zusammenfassung', value: clip(st.summary.trim(), SUMMARY_MAX), inline: false }] : []),
  ]
  return {
    title: `Abschlussstatistik: ${clip(st.title, 200)}`,
    url: url || undefined,
    description: `${eventTypeLabel(st.type as never)}\n\n**Anwesende**\n${lines.join('\n') || 'niemand erfasst'}`,
    color: (st.result && RESULT_COLOR[st.result]) || 0x8DB8E8,
    fields,
  }
}
