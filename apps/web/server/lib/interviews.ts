/**
 * Gesprächstermine für Anwärter (Kennenlernen & Techcheck).
 * - Prüfer = Mitglieder mit „Anwärter aufnehmen“ (member.onboard); sie pflegen im Profil ihre Anwesenheit.
 * - Nicht freigeschaltete Nutzer kreuzen auf der Freischaltungsseite Wunschtermine an.
 * - Ein Prüfer wählt einen Wunsch aus und bestätigt ihn, lehnt die Anfrage ab oder sagt einen Termin ab.
 * Der Anwärter erfährt das auf der Freischaltungsseite und per Discord (Vorlagen unter Discord → Nachrichten, Outbox).
 * Die Prüfer bekommen eine Direktnachricht bei neuen Anfragen (wer an einem Wunsch Zeit hat) und wenn ein Anwärter
 * buchen will, aber kein Termin frei ist (alle Prüfer, höchstens einmal am Tag je Anwärter).
 */
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lt, or, schema as s } from '@eudef/db'
import {
  availabilityIssues,
  type AvailabilityWindow,
  berlinDate,
  INTERVIEW_SLOT_MINUTES,
  type Interviewer,
  interviewOptionsIssue,
  isAvailable,
  isBusy,
  openInterviewSlots,
  parseIsoDate,
} from '@eudef/domain'
import { loadMemberCard, loadPermissions } from './accounts.ts'
import { discordIdOfMember, messageConfig, sendPersonal, siteUrlFromEnv } from './discord-messages.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { resolveAudience } from './notifications.ts'
import type { Db } from './people.ts'

/** Ein bestätigter Termin gilt bis so lange nach Beginn als „aktuell“ */
const SCHEDULED_GRACE_MS = 2 * 3_600_000
/** Abgeschlossene Anfragen bleiben so lange für den Anwärter sichtbar */
const CLOSED_VISIBLE_MS = 14 * 86_400_000
/** Löschfrist für Anfragen (Datenschutz) */
export const INTERVIEW_RETENTION_DAYS = 90

const whenFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
/** „Fr. 04.12., 16:30 Uhr“ */
export const interviewWhen = (d: Date) => `${whenFmt.format(d)} Uhr`

/* ---------- Prüfer und Anwesenheit ---------- */

async function hasOnboardRight(db: Db, memberId: number): Promise<boolean> {
  const card = await loadMemberCard(db as never, memberId)
  if (!card || card.dischargedOn) return false
  return (await loadPermissions(db as never, card)).includes('member.onboard')
}

/** Alle Prüfer mit eingetragener Anwesenheit, Sperrtagen und bestätigten Terminen */
export async function loadInterviewers(db: Db, now: Date): Promise<Interviewer[]> {
  const windows = await db.select().from(s.interviewAvailability).orderBy(asc(s.interviewAvailability.weekday), asc(s.interviewAvailability.startMinute))
  const ids = [...new Set(windows.map(w => w.memberId))]
  if (!ids.length) return []
  const eligible: number[] = []
  for (const id of ids) if (await hasOnboardRight(db, id)) eligible.push(id)
  if (!eligible.length) return []
  const blocks = await db.select().from(s.interviewBlock).where(and(inArray(s.interviewBlock.memberId, eligible), gt(s.interviewBlock.day, berlinDate(new Date(now.getTime() - 86_400_000)))))
  const busy = await db.select({ id: s.interviewRequest.interviewerId, at: s.interviewRequest.scheduledAt }).from(s.interviewRequest)
    .where(and(eq(s.interviewRequest.status, 'scheduled'), inArray(s.interviewRequest.interviewerId, eligible), gt(s.interviewRequest.scheduledAt, new Date(now.getTime() - SCHEDULED_GRACE_MS))))
  return eligible.map(id => ({
    id,
    windows: windows.filter(w => w.memberId === id).map(w => ({ weekday: w.weekday, startMinute: w.startMinute, endMinute: w.endMinute })),
    blockedDays: blocks.filter(b => b.memberId === id).map(b => b.day),
    busy: busy.filter(b => b.id === id && b.at).map(b => b.at!),
  }))
}

export async function myAvailability(db: Db, memberId: number, now = new Date()) {
  const windows = await db.select({ weekday: s.interviewAvailability.weekday, startMinute: s.interviewAvailability.startMinute, endMinute: s.interviewAvailability.endMinute })
    .from(s.interviewAvailability).where(eq(s.interviewAvailability.memberId, memberId))
    .orderBy(asc(s.interviewAvailability.weekday), asc(s.interviewAvailability.startMinute))
  const blocked = await db.select({ day: s.interviewBlock.day }).from(s.interviewBlock)
    .where(and(eq(s.interviewBlock.memberId, memberId), gt(s.interviewBlock.day, berlinDate(new Date(now.getTime() - 86_400_000)))))
    .orderBy(asc(s.interviewBlock.day))
  return { windows, blockedDays: blocked.map(b => b.day) }
}

/** Wochenraster und Sperrtage ersetzen. Bestätigte Termine bleiben bestehen. */
export async function saveAvailability(db: Db, memberId: number, input: { windows: AvailabilityWindow[], blockedDays: string[] }, now = new Date()) {
  const issues = availabilityIssues(input.windows)
  if (issues.length) throw new ServiceError(issues.join(' '))
  const today = berlinDate(now)
  const days = [...new Set(input.blockedDays)].filter(d => parseIsoDate(d) && d >= today)
  if (days.length > 120) throw new ServiceError('Höchstens 120 gesperrte Tage.')
  await db.transaction(async (tx) => {
    await tx.delete(s.interviewAvailability).where(eq(s.interviewAvailability.memberId, memberId))
    if (input.windows.length) await tx.insert(s.interviewAvailability).values(input.windows.map(w => ({ memberId, ...w })))
    await tx.delete(s.interviewBlock).where(eq(s.interviewBlock.memberId, memberId))
    if (days.length) await tx.insert(s.interviewBlock).values(days.map(day => ({ memberId, day })))
  })
}

/* ---------- Anfragen ---------- */

type RequestRow = typeof s.interviewRequest.$inferSelect

async function optionsOf(db: Db, ids: number[]): Promise<Map<number, Date[]>> {
  const out = new Map<number, Date[]>()
  if (!ids.length) return out
  const rows = await db.select().from(s.interviewOption).where(inArray(s.interviewOption.requestId, ids)).orderBy(asc(s.interviewOption.startsAt))
  for (const r of rows) (out.get(r.requestId) ?? out.set(r.requestId, []).get(r.requestId)!).push(r.startsAt)
  return out
}

/** Offene Anfrage mit mindestens einem künftigen Wunsch, oder bestätigter Termin, der noch nicht lange vorbei ist */
function isActive(r: RequestRow, options: Date[], now: Date): boolean {
  if (r.status === 'open') return options.some(o => o > now)
  if (r.status === 'scheduled') return !!r.scheduledAt && r.scheduledAt.getTime() > now.getTime() - SCHEDULED_GRACE_MS
  return false
}

async function activeRequest(db: Db, discordId: string, now: Date) {
  const rows = await db.select().from(s.interviewRequest)
    .where(and(eq(s.interviewRequest.discordId, discordId), inArray(s.interviewRequest.status, ['open', 'scheduled'])))
    .orderBy(desc(s.interviewRequest.id))
  const opts = await optionsOf(db, rows.map(r => r.id))
  return rows.find(r => isActive(r, opts.get(r.id) ?? [], now)) ?? null
}

async function callsigns(db: Db, ids: (number | null)[]): Promise<Map<number, string>> {
  const list = [...new Set(ids.filter((x): x is number => x != null))]
  if (!list.length) return new Map()
  const rows = await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, list))
  return new Map(rows.map(r => [r.id, r.callsign]))
}

/** Akten zu Discord-IDs (verknüpfte Konten) */
async function aktenByDiscord(db: Db, discordIds: string[]): Promise<Map<string, number>> {
  const list = [...new Set(discordIds)]
  if (!list.length) return new Map()
  const rows = await db.select({ discordId: s.externalIdentity.externalId, memberId: s.externalIdentity.memberId }).from(s.externalIdentity)
    .where(and(eq(s.externalIdentity.provider, 'discord'), inArray(s.externalIdentity.externalId, list)))
  return new Map(rows.map(r => [r.discordId, r.memberId]))
}

/** Freischaltungsseite: eigene Anfrage (aktuell oder kürzlich abgeschlossen) und freie Termine */
export async function candidateView(db: Db, discordId: string, now = new Date()) {
  const [latest] = await db.select().from(s.interviewRequest).where(eq(s.interviewRequest.discordId, discordId)).orderBy(desc(s.interviewRequest.id)).limit(1)
  const opts = latest ? await optionsOf(db, [latest.id]) : new Map<number, Date[]>()
  const options = latest ? opts.get(latest.id) ?? [] : []
  const active = latest ? isActive(latest, options, now) : false
  const recent = latest && (active || now.getTime() - latest.updatedAt.getTime() < CLOSED_VISIBLE_MS)
  const names = latest ? await callsigns(db, [latest.interviewerId]) : new Map<number, string>()
  const request = latest && recent
    ? {
        id: latest.id,
        status: latest.status === 'open' && !active ? 'expired' as const : latest.status,
        active,
        options: options.map(o => o.toISOString()),
        note: latest.note,
        scheduledAt: latest.scheduledAt?.toISOString() ?? null,
        interviewer: latest.interviewerId ? names.get(latest.interviewerId) ?? null : null,
        reason: latest.reason,
        byCandidate: latest.closedByCandidate,
      }
    : null
  const slots = active ? [] : openInterviewSlots(await loadInterviewers(db, now), now)
  return { request, slots: slots.map(x => ({ at: x.at.toISOString(), free: x.free })), slotMinutes: INTERVIEW_SLOT_MINUTES }
}

export async function requestInterview(db: Db, who: { discordId: string, discordName: string }, input: { options: string[], note: string }, now = new Date()) {
  if (await activeRequest(db, who.discordId, now)) throw new ServiceError('Du hast schon eine offene Anfrage oder einen Termin.', 409)
  const options = [...new Set(input.options)].map(o => new Date(o)).filter(d => !Number.isNaN(d.getTime()))
  const open = openInterviewSlots(await loadInterviewers(db, now), now)
  const issue = interviewOptionsIssue(options, open)
  if (issue) throw new ServiceError(issue, 409)
  const id = await db.transaction(async (tx) => {
    const [res] = await tx.insert(s.interviewRequest).values({
      discordId: who.discordId,
      discordName: who.discordName.slice(0, 128),
      note: input.note.trim().slice(0, 500),
      createdAt: now,
      updatedAt: now,
    })
    await tx.insert(s.interviewOption).values(options.map(startsAt => ({ requestId: res.insertId, startsAt })))
    return res.insertId
  })
  await notifyNewRequest(db, who.discordName, options, input.note.trim().slice(0, 500), now)
  return id
}

/* ---------- Benachrichtigung der Prüfer ---------- */

const profileLink = () => `${siteUrlFromEnv().replace(/\/+$/, '')}/portal/profil?tab=anw`

/** Alle Prüfer: wirksames Recht „Anwärter aufnehmen“, nicht entlassen */
async function allInterviewerIds(db: Db): Promise<number[]> {
  const candidates = await resolveAudience(db, { careerIds: [], postIds: [], memberIds: [], permissions: ['member.onboard'] })
  const out: number[] = []
  for (const id of candidates) if (await hasOnboardRight(db, id)) out.push(id)
  return out
}

/** Neue Anfrage: DM an jeden Prüfer, der an mindestens einem Wunschtermin laut Anwesenheit Zeit hat */
async function notifyNewRequest(db: Db, name: string, options: Date[], note: string, now: Date) {
  const cfg = await messageConfig(db, 'candidate.interviewRequested')
  if (!cfg) return
  const sorted = [...options].sort((a, b) => a.getTime() - b.getTime())
  const all = sorted.map(interviewWhen).join(' · ')
  const interviewers = await loadInterviewers(db, now)
  const names = await callsigns(db, interviewers.map(i => i.id))
  for (const iv of interviewers) {
    const fits = sorted.filter(o => isAvailable(iv, o, now))
    if (!fits.length) continue
    await sendPersonal(db, 'candidate.interviewRequested', { discordId: await discordIdOfMember(db, iv.id) }, {
      name, pruefer: names.get(iv.id) ?? '', termine: fits.map(interviewWhen).join(' · '), alle_termine: all, hinweis: note, link: profileLink(),
    }, now, cfg)
  }
}

/** Setting: Discord-ID des Anwärters → Zeitpunkt der letzten Meldung „keine Termine frei“ */
const NO_SLOTS_SETTING = 'interviews.noSlotsNotice'
/** So lange nach einer Meldung wird für denselben Anwärter nicht erneut gemeldet */
export const NO_SLOTS_REPEAT_MS = 86_400_000

/**
 * Freischaltungsseite ohne freie Termine: alle Prüfer per DM bitten, Anwesenheit einzutragen. Höchstens einmal je
 * NO_SLOTS_REPEAT_MS und Anwärter. Rückgabe: ob die Prüfer in dieser Frist schon benachrichtigt wurden (oder jetzt).
 */
export async function notifyNoSlots(db: Db, who: { discordId: string, discordName: string }, now = new Date()): Promise<boolean> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, NO_SLOTS_SETTING)).limit(1)
  const raw = row?.value && typeof row.value === 'object' && !Array.isArray(row.value) ? row.value as Record<string, unknown> : {}
  const recent = (v: unknown) => typeof v === 'string' && now.getTime() - Date.parse(v) < NO_SLOTS_REPEAT_MS && Date.parse(v) <= now.getTime()
  if (recent(raw[who.discordId])) return true
  const kept: Record<string, string> = {}
  for (const [k, v] of Object.entries(raw)) if (recent(v)) kept[k] = v as string
  kept[who.discordId] = now.toISOString()
  await db.insert(s.setting).values({ key: NO_SLOTS_SETTING, value: kept }).onDuplicateKeyUpdate({ set: { value: kept } })
  const cfg = await messageConfig(db, 'candidate.interviewNoSlots')
  if (!cfg) return true
  const ids = await allInterviewerIds(db)
  const names = await callsigns(db, ids)
  for (const id of ids) {
    await sendPersonal(db, 'candidate.interviewNoSlots', { discordId: await discordIdOfMember(db, id) }, {
      name: who.discordName, pruefer: names.get(id) ?? '', link: profileLink(),
    }, now, cfg)
  }
  return true
}

/** Der Anwärter zieht seine Anfrage zurück oder sagt den Termin ab */
export async function cancelByCandidate(db: Db, discordId: string, reason: string, now = new Date()) {
  const r = await activeRequest(db, discordId, now)
  if (!r) throw new ServiceError('Es gibt keine offene Anfrage.', 404)
  await db.update(s.interviewRequest).set({ status: 'cancelled', closedByCandidate: true, closedById: null, reason: reason.trim().slice(0, 500), updatedAt: now })
    .where(eq(s.interviewRequest.id, r.id))
  if (r.status === 'scheduled' && r.interviewerId && r.scheduledAt) {
    const [who] = await db.select({ callsign: s.member.callsign }).from(s.member).where(eq(s.member.id, r.interviewerId))
    await sendPersonal(db, 'candidate.interviewCancelledByCandidate', { discordId: await discordIdOfMember(db, r.interviewerId) }, {
      name: r.discordName, pruefer: who?.callsign ?? '', termin: interviewWhen(r.scheduledAt), grund: reason.trim().slice(0, 500),
    }, now)
  }
}

/** Profil-Reiter Anwesenheit: offene Anfragen, bestätigte Termine, kürzlich abgeschlossene */
export async function interviewerView(db: Db, viewerId: number, now = new Date()) {
  const interviewers = await loadInterviewers(db, now)
  const me: Interviewer = interviewers.find(i => i.id === viewerId) ?? { id: viewerId, windows: [], blockedDays: [], busy: [] }
  if (!interviewers.some(i => i.id === viewerId)) {
    const busy = await db.select({ at: s.interviewRequest.scheduledAt }).from(s.interviewRequest)
      .where(and(eq(s.interviewRequest.status, 'scheduled'), eq(s.interviewRequest.interviewerId, viewerId), gt(s.interviewRequest.scheduledAt, now)))
    me.busy = busy.map(b => b.at!).filter(Boolean)
  }
  const rows = await db.select().from(s.interviewRequest)
    .where(or(
      inArray(s.interviewRequest.status, ['open', 'scheduled']),
      gt(s.interviewRequest.updatedAt, new Date(now.getTime() - CLOSED_VISIBLE_MS)),
    ))
    .orderBy(asc(s.interviewRequest.createdAt))
  const opts = await optionsOf(db, rows.map(r => r.id))
  const names = await callsigns(db, rows.flatMap(r => [r.interviewerId, r.closedById]))
  const open = rows.filter(r => r.status === 'open' && isActive(r, opts.get(r.id) ?? [], now)).map(r => ({
    id: r.id,
    name: r.discordName,
    note: r.note,
    createdAt: r.createdAt.toISOString(),
    options: (opts.get(r.id) ?? []).filter(o => o > now).map(o => ({
      at: o.toISOString(),
      /** Ich bin laut Anwesenheit da und frei */
      mine: isAvailable(me, o, now),
      /** Ich habe da schon einen Termin */
      busy: isBusy(me, o),
      /** So viele Prüfer sind da frei */
      free: interviewers.filter(i => isAvailable(i, o, now)).length,
    })),
  }))
  const scheduledRows = rows.filter(r => r.status === 'scheduled' && isActive(r, [], now))
  const akten = await aktenByDiscord(db, scheduledRows.map(r => r.discordId))
  const scheduled = scheduledRows
    .sort((a, b) => a.scheduledAt!.getTime() - b.scheduledAt!.getTime())
    .map(r => ({
      id: r.id,
      name: r.discordName,
      note: r.note,
      at: r.scheduledAt!.toISOString(),
      interviewer: r.interviewerId ? names.get(r.interviewerId) ?? '—' : '—',
      mine: r.interviewerId === viewerId,
      /** Discord-ID des Anwärters, um beim Techcheck die Akte anzulegen */
      discordId: r.discordId,
      /** Akte, die schon mit diesem Discord-Konto verknüpft ist (für den Techcheck) */
      memberId: akten.get(r.discordId) ?? null,
    }))
  const closed = rows.filter(r => r.status === 'declined' || r.status === 'cancelled')
    .filter(r => now.getTime() - r.updatedAt.getTime() < CLOSED_VISIBLE_MS)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .map(r => ({
      id: r.id,
      name: r.discordName,
      status: r.status,
      at: r.updatedAt.toISOString(),
      by: r.closedByCandidate ? 'Anwärter' : (r.closedById ? names.get(r.closedById) ?? '—' : '—'),
      reason: r.reason,
    }))
  return { open, scheduled, closed, slotMinutes: INTERVIEW_SLOT_MINUTES }
}

/** Anzahl offener Anfragen (Dashboard der Prüfer) */
export async function openInterviewCount(db: Db, now = new Date()): Promise<number> {
  const rows = await db.select({ id: s.interviewRequest.id }).from(s.interviewRequest)
    .innerJoin(s.interviewOption, eq(s.interviewOption.requestId, s.interviewRequest.id))
    .where(and(eq(s.interviewRequest.status, 'open'), gt(s.interviewOption.startsAt, now)))
  return new Set(rows.map(r => r.id)).size
}

async function loadRequest(db: Db, id: number) {
  const [r] = await db.select().from(s.interviewRequest).where(eq(s.interviewRequest.id, id)).limit(1)
  if (!r) throw new ServiceError('Diese Anfrage gibt es nicht.', 404)
  return r
}

/** Prüfer bestätigt einen der Wunschtermine und übernimmt das Gespräch */
export async function scheduleInterview(db: Db, actor: Actor, requestId: number, atIso: string, now = new Date()) {
  const r = await loadRequest(db, requestId)
  if (r.status !== 'open') throw new ServiceError('Die Anfrage ist nicht mehr offen.', 409)
  const at = new Date(atIso)
  const options = (await optionsOf(db, [r.id])).get(r.id) ?? []
  if (!options.some(o => o.getTime() === at.getTime())) throw new ServiceError('Das ist keiner der Wunschtermine.')
  if (at <= now) throw new ServiceError('Der Termin liegt in der Vergangenheit.', 409)
  const mine = await db.select({ at: s.interviewRequest.scheduledAt }).from(s.interviewRequest)
    .where(and(eq(s.interviewRequest.status, 'scheduled'), eq(s.interviewRequest.interviewerId, actor.id), isNotNull(s.interviewRequest.scheduledAt)))
  if (isBusy({ busy: mine.map(m => m.at!) }, at)) throw new ServiceError('Zu dieser Zeit hast du schon einen Gesprächstermin.', 409)
  const [res] = await db.update(s.interviewRequest).set({ status: 'scheduled', scheduledAt: at, interviewerId: actor.id, closedById: null, reason: '', updatedAt: now })
    .where(and(eq(s.interviewRequest.id, r.id), eq(s.interviewRequest.status, 'open')))
  if (res.affectedRows === 0) throw new ServiceError('Jemand anderes hat die Anfrage gerade bearbeitet.', 409)
  await sendPersonal(db, 'candidate.interviewScheduled', { discordId: r.discordId }, { name: r.discordName, termin: interviewWhen(at), pruefer: actor.callsign }, now)
}

/** Offene Anfrage ablehnen, z. B. weil kein Wunsch passt */
export async function declineInterview(db: Db, actor: Actor, requestId: number, reason: string, now = new Date()) {
  const text = reason.trim()
  if (!text) throw new ServiceError('Bitte gib einen Grund an.')
  const r = await loadRequest(db, requestId)
  const [res] = await db.update(s.interviewRequest).set({ status: 'declined', closedById: actor.id, reason: text.slice(0, 500), updatedAt: now })
    .where(and(eq(s.interviewRequest.id, r.id), eq(s.interviewRequest.status, 'open')))
  if (res.affectedRows === 0) throw new ServiceError('Die Anfrage ist nicht mehr offen.', 409)
  await sendPersonal(db, 'candidate.interviewDeclined', { discordId: r.discordId }, { name: r.discordName, grund: text }, now)
}

/** Bestätigten Termin absagen (jeder Prüfer, z. B. wenn der eigentliche Prüfer ausfällt) */
export async function cancelInterview(db: Db, actor: Actor, requestId: number, reason: string, now = new Date()) {
  const text = reason.trim()
  if (!text) throw new ServiceError('Bitte gib einen Grund an.')
  const r = await loadRequest(db, requestId)
  const [res] = await db.update(s.interviewRequest).set({ status: 'cancelled', closedById: actor.id, closedByCandidate: false, reason: text.slice(0, 500), updatedAt: now })
    .where(and(eq(s.interviewRequest.id, r.id), eq(s.interviewRequest.status, 'scheduled')))
  if (res.affectedRows === 0) throw new ServiceError('Dieser Termin ist nicht mehr bestätigt.', 409)
  await sendPersonal(db, 'candidate.interviewCancelled', { discordId: r.discordId }, { name: r.discordName, termin: r.scheduledAt ? interviewWhen(r.scheduledAt) : '—', grund: text }, now)
}

/* ---------- Benachrichtigung und Löschfrist ---------- */

/** Anfragen nach Ablauf der Frist löschen (letzte Änderung und Termin länger als 90 Tage her) */
export async function purgeInterviewRequests(db: Db, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - INTERVIEW_RETENTION_DAYS * 86_400_000)
  const [res] = await db.delete(s.interviewRequest).where(and(
    lt(s.interviewRequest.updatedAt, cutoff),
    or(isNull(s.interviewRequest.scheduledAt), lt(s.interviewRequest.scheduledAt, cutoff)),
  ))
  return res.affectedRows
}
