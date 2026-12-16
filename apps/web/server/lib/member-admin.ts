/**
 * Änderungen an Personen (03 Mitglieder, 04 Dossier › Verwaltung): Anwärter aufnehmen, Urlaub, Notizen,
 * Aufnahme-Checkliste, Laufbahn/Dienstposten/OE, Slotfreigaben, Discord-Zuordnung.
 * Die Rechte prüft die API-Route; hier stehen die fachlichen Regeln und die Akteneinträge.
 */
import { and, eq, inArray, isNull, schema as s, sql } from '@eudef/db'
import {
  CANDIDATE_CAREER, ENTRY_RANK, formatTechcheck, isTechcheckStep, leaveEndPlan, leaveRangeText, leaveRequestError, oeShortName, onboardingProgress, TAKEOVER_RANK_DEFAULT,
  takeOverBlocker, type TechcheckInput, techcheckIssues,
} from '@eudef/domain'
import { notifyMembers } from './notifications.ts'
import { logRankChange } from './rank-log.ts'
import { announcePersonnel, notifyPerson } from './personnel-messages.ts'
import { type Db, loadPerson, loadPosts, loadRanks, requirementIssues, today } from './people.ts'

/** Fachlicher Fehler mit HTTP-Status; `confirm` = Hinweise, die man mit einer Bestätigung übergehen darf */
export class ServiceError extends Error {
  constructor(message: string, public status = 400, public confirm?: string[]) {
    super(message)
  }
}

export interface Actor {
  id: number
  callsign: string
  /** Superuser dürfen auch die eigene Dienstakte bearbeiten */
  isSuperuser?: boolean
}

type RecordKind = (typeof s.RECORD_KINDS)[number]

const DISCORD_ID = /^\d{17,20}$/
const MAIN_CAREER = 'Mannschaft'

function fmtDay(day: string): string {
  const [y, m, d] = day.split('-')
  return `${d}.${m}.${y}`
}

export async function addRecord(db: Db, actor: Actor, entry: { memberId: number, kind: RecordKind, text: string, date?: string, comment?: string | null }) {
  await db.insert(s.recordEntry).values({
    memberId: entry.memberId,
    date: entry.date ?? today(),
    kind: entry.kind,
    text: entry.text,
    byId: actor.id,
    byName: actor.callsign,
    comment: entry.comment || null,
  })
}

async function audit(db: Db, actor: Actor, action: string, memberId: number, data: Record<string, unknown> = {}) {
  await db.insert(s.auditLog).values({ actorId: actor.id, action, entity: 'member', entityId: String(memberId), data })
}

async function requirePerson(db: Db, memberId: number) {
  const [m] = await db.select({ id: s.member.id, callsign: s.member.callsign, dischargedOn: s.member.dischargedOn })
    .from(s.member).where(and(eq(s.member.id, memberId), eq(s.member.kind, 'person'))).limit(1)
  if (!m) throw new ServiceError('Diese Person gibt es nicht.', 404)
  return m
}

async function careerIdByName(db: Db, name: string): Promise<number> {
  const [c] = await db.select({ id: s.career.id }).from(s.career).where(eq(s.career.name, name)).limit(1)
  if (!c) throw new ServiceError(`Die Laufbahn „${name}“ fehlt in den Stammdaten.`, 500)
  return c.id
}

/** Rang nach Namen: in der Rangtabelle der Laufbahn, sonst in der ersten Tabelle, die ihn führt (Mannschaften) */
async function rankByName(db: Db, careerId: number, name: string): Promise<{ id: number, name: string } | null> {
  const rows = await db.select({ id: s.rank.id, careerId: s.rankTrack.careerId }).from(s.rank)
    .innerJoin(s.rankTrack, eq(s.rankTrack.id, s.rank.trackId))
    .where(eq(s.rank.name, name))
    .orderBy(s.rankTrack.sort)
  const pick = rows.find(r => r.careerId === careerId) ?? rows[0]
  return pick ? { id: pick.id, name } : null
}

/** Rang „Schütze“, mit dem Anwärter angelegt werden */
async function entryRankId(db: Db, careerId: number): Promise<number> {
  const pick = await rankByName(db, careerId, ENTRY_RANK)
  if (!pick) throw new ServiceError(`Der Rang „${ENTRY_RANK}“ fehlt in den Stammdaten.`, 500)
  return pick.id
}

/** Einstellung (Tabelle setting): Rang-ID nach der Übernahme in die Mannschaft; fehlt sie, gilt TAKEOVER_RANK_DEFAULT */
export const TAKEOVER_RANK_KEY = 'takeoverRankId'

/**
 * Rang nach der Übernahme in die Mannschaft: eingestellter Rang (06.6 Organisation), sonst „Jäger“,
 * sonst – wenn die Stammdaten keinen Jäger führen – der Eintrittsrang.
 */
export async function takeoverRank(db: Db): Promise<{ id: number, name: string, configured: boolean }> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, TAKEOVER_RANK_KEY)).limit(1)
  const configuredId = typeof row?.value === 'number' ? row.value : null
  if (configuredId) {
    const [r] = await db.select({ id: s.rank.id, name: s.rank.name }).from(s.rank).where(eq(s.rank.id, configuredId)).limit(1)
    if (r) return { ...r, configured: true }
  }
  const careerId = await careerIdByName(db, MAIN_CAREER)
  const pick = await rankByName(db, careerId, TAKEOVER_RANK_DEFAULT) ?? await rankByName(db, careerId, ENTRY_RANK)
  if (!pick) throw new ServiceError(`Der Rang „${TAKEOVER_RANK_DEFAULT}“ fehlt in den Stammdaten.`, 500)
  return { ...pick, configured: false }
}

/** Rang nach der Übernahme festlegen (06.6); null = zurück auf den Standard */
export async function setTakeoverRank(db: Db, actor: Actor, rankId: number | null) {
  if (rankId === null) {
    await db.delete(s.setting).where(eq(s.setting.key, TAKEOVER_RANK_KEY))
    return
  }
  const [r] = await db.select({ id: s.rank.id }).from(s.rank).where(eq(s.rank.id, rankId)).limit(1)
  if (!r) throw new ServiceError('Diesen Rang gibt es nicht.', 404)
  await db.insert(s.setting).values({ key: TAKEOVER_RANK_KEY, value: rankId, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value: rankId, updatedById: actor.id } })
}

/* ------------------------------------------------------------------ Discord */

async function assertDiscordFree(db: Db, discordId: string, memberId: number | null) {
  const [taken] = await db.select({ memberId: s.externalIdentity.memberId, callsign: s.member.callsign })
    .from(s.externalIdentity)
    .innerJoin(s.member, eq(s.member.id, s.externalIdentity.memberId))
    .where(and(eq(s.externalIdentity.provider, 'discord'), eq(s.externalIdentity.externalId, discordId)))
    .limit(1)
  if (taken && taken.memberId !== memberId) {
    throw new ServiceError(`Die Discord-ID gehört schon zu „${taken.callsign}“. Dort zuerst die Verbindung trennen.`, 409)
  }
}

function checkDiscordId(value: string): string {
  const id = value.trim()
  if (!DISCORD_ID.test(id)) throw new ServiceError('Die Discord-ID hat 17 bis 20 Ziffern (Entwicklermodus › Rechtsklick › „Benutzer-ID kopieren“).')
  return id
}

/**
 * Discord-ID eintragen (DO-22). Die Person bestätigt bei der nächsten Anmeldung („Bist du das?“).
 * Eine vorhandene Verbindung wird ersetzt, ihre Sitzungen enden.
 */
export async function linkDiscord(db: Db, actor: Actor, memberId: number, rawId: string, now = new Date()) {
  const discordId = checkDiscordId(rawId)
  await requirePerson(db, memberId)
  await assertDiscordFree(db, discordId, memberId)
  await db.transaction(async (tx) => {
    const [old] = await tx.select({ externalId: s.externalIdentity.externalId }).from(s.externalIdentity)
      .where(and(eq(s.externalIdentity.memberId, memberId), eq(s.externalIdentity.provider, 'discord'))).limit(1)
    if (old?.externalId === discordId) throw new ServiceError('Diese Discord-ID ist bereits verbunden.', 409)
    await tx.delete(s.externalIdentity).where(and(eq(s.externalIdentity.memberId, memberId), eq(s.externalIdentity.provider, 'discord')))
    if (old) await tx.update(s.session).set({ revokedAt: now, memberId: null }).where(and(eq(s.session.discordId, old.externalId), isNull(s.session.revokedAt)))
    await tx.insert(s.externalIdentity).values({ memberId, provider: 'discord', externalId: discordId, via: 'Zuordnung durch Verwaltung', linkedAt: now })
    await addRecord(tx, actor, { memberId, kind: 'DISCORD', text: `Discord-ID ${discordId} verbunden; Bestätigung bei der nächsten Anmeldung.` })
    await audit(tx, actor, 'member.discord.link', memberId, { discordId })
  })
}

/** Verbindung trennen (DO-22); alle Sitzungen dieses Discord-Kontos enden sofort */
export async function unlinkDiscord(db: Db, actor: Actor, memberId: number, now = new Date()) {
  await requirePerson(db, memberId)
  const [link] = await db.select().from(s.externalIdentity)
    .where(and(eq(s.externalIdentity.memberId, memberId), eq(s.externalIdentity.provider, 'discord'))).limit(1)
  if (!link) throw new ServiceError('Es ist kein Discord-Konto verbunden.', 409)
  await db.transaction(async (tx) => {
    await tx.delete(s.externalIdentity).where(eq(s.externalIdentity.id, link.id))
    await tx.update(s.session).set({ revokedAt: now, memberId: null }).where(and(eq(s.session.discordId, link.externalId), isNull(s.session.revokedAt)))
    await addRecord(tx, actor, { memberId, kind: 'DISCORD', text: `Discord-Verbindung getrennt (${link.displayName || link.externalId}).` })
    await audit(tx, actor, 'member.discord.unlink', memberId, { discordId: link.externalId })
  })
}

/**
 * Anfrage „Konto zuordnen“ entscheiden (MG-07). Annehmen verbindet sofort und bestätigt,
 * weil die Person selbst angefragt hat; `memberId` wählt die Akte, wenn das Callsign der Anfrage nicht passt.
 */
export async function decideClaim(db: Db, actor: Actor, claimId: number, input: { accept: boolean, memberId?: number | null }, now = new Date()) {
  const [claim] = await db.select().from(s.discordClaim).where(eq(s.discordClaim.id, claimId)).limit(1)
  if (!claim || claim.status !== 'open') throw new ServiceError('Diese Anfrage ist nicht mehr offen.', 409)
  if (!input.accept) {
    await db.update(s.discordClaim).set({ status: 'rejected', decidedAt: now, decidedById: actor.id }).where(eq(s.discordClaim.id, claimId))
    await db.insert(s.auditLog).values({ actorId: actor.id, action: 'member.discord.claim.reject', entity: 'discord_claim', entityId: String(claimId), data: { discordId: claim.discordId } })
    return null
  }
  let memberId = input.memberId ?? null
  if (!memberId) {
    const [m] = await db.select({ id: s.member.id }).from(s.member)
      .where(and(eq(s.member.callsign, claim.requestedCallsign), eq(s.member.kind, 'person'))).limit(1)
    if (!m) throw new ServiceError(`Keine Akte mit dem Callsign „${claim.requestedCallsign}“. Bitte die Akte auswählen.`)
    memberId = m.id
  }
  const person = await requirePerson(db, memberId)
  await assertDiscordFree(db, claim.discordId, memberId)
  await db.transaction(async (tx) => {
    const [old] = await tx.select({ externalId: s.externalIdentity.externalId }).from(s.externalIdentity)
      .where(and(eq(s.externalIdentity.memberId, memberId), eq(s.externalIdentity.provider, 'discord'))).limit(1)
    await tx.delete(s.externalIdentity).where(and(eq(s.externalIdentity.memberId, memberId), eq(s.externalIdentity.provider, 'discord')))
    if (old && old.externalId !== claim.discordId) {
      await tx.update(s.session).set({ revokedAt: now, memberId: null }).where(and(eq(s.session.discordId, old.externalId), isNull(s.session.revokedAt)))
    }
    await tx.insert(s.externalIdentity).values({
      memberId, provider: 'discord', externalId: claim.discordId, displayName: claim.discordName,
      via: 'Anfrage bestätigt', linkedAt: now, confirmedAt: now,
    })
    await tx.update(s.discordClaim).set({ status: 'accepted', memberId, decidedAt: now, decidedById: actor.id }).where(eq(s.discordClaim.id, claimId))
    await tx.update(s.session).set({ memberId }).where(eq(s.session.discordId, claim.discordId))
    await addRecord(tx, actor, {
      memberId, kind: 'DISCORD',
      text: `Discord-Konto „${claim.discordName}“ zugeordnet (Anfrage vom ${fmtDay(today(claim.createdAt))}).`,
    })
    await audit(tx, actor, 'member.discord.claim.accept', memberId, { discordId: claim.discordId, claimId })
  })
  return { memberId, callsign: person.callsign }
}

/* ------------------------------------------------------------------ Anwärter aufnehmen (MG-04) */

export interface NewCandidate {
  callsign: string
  /** Discord-ID (17–20 Ziffern) oder Discord-Name */
  discord?: string
  joinedOn?: string | null
  recruitedBy?: string
  orgUnitId?: number | null
}

export async function createCandidate(db: Db, actor: Actor, input: NewCandidate, now = new Date()): Promise<number> {
  const callsign = input.callsign.trim()
  if (!callsign) throw new ServiceError('Bitte Name / Callsign angeben.')
  const [dupe] = await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.callsign, callsign)).limit(1)
  if (dupe) throw new ServiceError(`Das Callsign „${callsign}“ ist schon vergeben.`, 409)
  const discord = (input.discord ?? '').trim()
  const discordId = DISCORD_ID.test(discord) ? discord : null
  if (discordId) await assertDiscordFree(db, discordId, null)

  const careerId = await careerIdByName(db, CANDIDATE_CAREER)
  const rankId = await entryRankId(db, careerId)
  let orgUnitId = input.orgUnitId ?? null
  if (orgUnitId) {
    const [u] = await db.select({ id: s.orgUnit.id }).from(s.orgUnit).where(eq(s.orgUnit.id, orgUnitId)).limit(1)
    if (!u) throw new ServiceError('Diese OE gibt es nicht.')
  }
  else {
    const [u] = await db.select({ id: s.orgUnit.id }).from(s.orgUnit).where(eq(s.orgUnit.kind, 'unassigned')).limit(1)
    orgUnitId = u?.id ?? null
  }
  const joinedOn = input.joinedOn || today(now)
  const recruitedBy = (input.recruitedBy ?? '').trim()

  return db.transaction(async (tx) => {
    const [res] = await tx.insert(s.member).values({ callsign, kind: 'person', careerId, rankId, orgUnitId, joinedOn, lastPromotionOn: joinedOn })
    const memberId = res.insertId
    await tx.insert(s.onboarding).values({ memberId, startedOn: joinedOn, startedById: actor.id, discordName: discordId ? '' : discord, recruitedBy })
    if (discordId) {
      await tx.insert(s.externalIdentity).values({ memberId, provider: 'discord', externalId: discordId, via: 'Aufnahme', linkedAt: now })
    }
    await addRecord(tx, actor, {
      memberId, kind: 'EINTRITT', date: joinedOn,
      text: `Als ${CANDIDATE_CAREER} aufgenommen (Rang ${ENTRY_RANK})${recruitedBy ? `, geworben von ${recruitedBy}` : ''}.`,
    })
    await audit(tx, actor, 'member.create', memberId, { callsign, discordId, orgUnitId })
    return memberId
  })
}

/* ------------------------------------------------------------------ Aufnahme-Checkliste (MG-08, MG-09) */

async function candidateProgress(db: Db, memberId: number) {
  const [steps, done] = await Promise.all([
    db.select({ id: s.onboardingStep.id }).from(s.onboardingStep),
    db.select({ stepId: s.onboardingProgress.stepId }).from(s.onboardingProgress).where(eq(s.onboardingProgress.memberId, memberId)),
  ])
  return onboardingProgress(steps.map(x => x.id), done.map(x => x.stepId))
}

export async function setOnboardingStep(db: Db, actor: Actor, memberId: number, stepId: number, done: boolean) {
  const person = await loadPerson(db, memberId)
  if (!person) throw new ServiceError('Diese Person gibt es nicht.', 404)
  if (person.career !== CANDIDATE_CAREER) throw new ServiceError('Die Aufnahme-Checkliste gilt nur für Anwärter.', 409)
  const [step] = await db.select({ id: s.onboardingStep.id }).from(s.onboardingStep).where(eq(s.onboardingStep.id, stepId)).limit(1)
  if (!step) throw new ServiceError('Diesen Punkt gibt es nicht.', 404)
  if (done) {
    await db.insert(s.onboardingProgress).values({ memberId, stepId, doneOn: today(), doneById: actor.id })
      .onDuplicateKeyUpdate({ set: { doneOn: sql`${s.onboardingProgress.doneOn}` } })
  }
  else {
    await db.delete(s.onboardingProgress).where(and(eq(s.onboardingProgress.memberId, memberId), eq(s.onboardingProgress.stepId, stepId)))
  }
}

/** „In die Mannschaft übernehmen“: Laufbahn Mannschaft, Rang nach takeoverRank (Standard Jäger), Akteneintrag Laufbahn (MG-09) */
export async function takeOver(db: Db, actor: Actor, memberId: number, now = new Date()) {
  const person = await loadPerson(db, memberId)
  if (!person) throw new ServiceError('Diese Person gibt es nicht.', 404)
  const blocker = takeOverBlocker(person, await candidateProgress(db, memberId))
  if (blocker) throw new ServiceError(blocker, 409)
  const careerId = await careerIdByName(db, MAIN_CAREER)
  const rank = await takeoverRank(db)
  const day = today(now)
  const { withRuleAnnouncements } = await import('./rule-unlocks.ts')
  await withRuleAnnouncements(db, [memberId], actor.callsign, () => db.transaction(async (tx) => {
    await tx.update(s.member).set({ careerId, rankId: rank.id, lastPromotionOn: day }).where(eq(s.member.id, memberId))
    await logRankChange(tx, memberId, person.rankId ?? null, rank.id, now)
    await tx.update(s.onboarding).set({ completedAt: now }).where(eq(s.onboarding.memberId, memberId))
    await addRecord(tx, actor, { memberId, kind: 'LAUFBAHN', date: day, text: `In die Mannschaft übernommen: ${CANDIDATE_CAREER} → ${MAIN_CAREER}, Rang ${rank.name}.` })
    await audit(tx, actor, 'member.takeover', memberId)
  }))
  const [unit] = person.orgUnitId ? await db.select({ name: s.orgUnit.name }).from(s.orgUnit).where(eq(s.orgUnit.id, person.orgUnitId)) : []
  await announcePersonnel(db, 'personnel.takeover', memberId, { rang: rank.name, laufbahn: MAIN_CAREER, oe: unit ? oeShortName(unit.name) : '', von: actor.callsign }, now)
}

/* ------------------------------------------------------------------ Urlaub (MG-05, MG-06) */

export async function requestLeave(db: Db, memberId: number, input: { fromOn: string | null, toOn: string | null, reason: string }, now = new Date()) {
  const error = leaveRequestError(input)
  if (error) throw new ServiceError(error)
  const [res] = await db.insert(s.leave).values({
    memberId, fromOn: input.fromOn, toOn: input.toOn || null, reason: input.reason.trim().slice(0, 255), status: 'pending', requestedAt: now,
  })
  return res.insertId
}

/** Eigenen, noch offenen Antrag zurückziehen */
export async function withdrawLeave(db: Db, memberId: number, leaveId: number) {
  const [res] = await db.delete(s.leave).where(and(eq(s.leave.id, leaveId), eq(s.leave.memberId, memberId), eq(s.leave.status, 'pending')))
  if (res.affectedRows === 0) throw new ServiceError('Nur offene eigene Anträge lassen sich zurückziehen.', 409)
}

export async function decideLeave(db: Db, actor: Actor, leaveId: number, approve: boolean, now = new Date()) {
  const [l] = await db.select().from(s.leave).where(eq(s.leave.id, leaveId)).limit(1)
  if (!l || l.status !== 'pending') throw new ServiceError('Dieser Antrag ist nicht mehr offen.', 409)
  await db.transaction(async (tx) => {
    await tx.update(s.leave).set({ status: approve ? 'approved' : 'rejected', decidedById: actor.id, decidedAt: now }).where(eq(s.leave.id, leaveId))
    const range = leaveRangeText(l, fmtDay)
    await addRecord(tx, actor, {
      memberId: l.memberId, kind: 'SONSTIGES', date: today(now),
      text: `Urlaub ${range} ${approve ? 'bestätigt' : 'abgelehnt'}${l.reason ? ` (${l.reason})` : ''}.`,
    })
    await audit(tx, actor, approve ? 'member.leave.approve' : 'member.leave.reject', l.memberId, { leaveId })
    await notifyMembers(tx, [l.memberId], {
      title: approve ? 'Urlaub bestätigt' : 'Urlaub abgelehnt',
      body: `Dein Urlaubsantrag ${range} wurde von ${actor.callsign} ${approve ? 'bestätigt' : 'abgelehnt'}.`,
      link: '/portal/profil',
    }, now)
  })
  await notifyPerson(db, 'person.leave', l.memberId, { status: approve ? 'bestätigt' : 'abgelehnt', zeitraum: leaveRangeText(l, fmtDay), zurueck: '', von: actor.callsign }, now)
  return l.memberId
}

/**
 * Bestätigten Urlaub zurücknehmen (noch nicht begonnen) oder vorzeitig beenden (`returnOn` = wieder da ab).
 * Die Person selbst oder wer Urlaub bearbeiten darf (person.leave); Eintrag in der Akte bleibt als Spur.
 */
export async function endLeave(db: Db, actor: Actor, leaveId: number, returnOn: string, opts: { manage: boolean }, now = new Date()) {
  const [l] = await db.select().from(s.leave).where(eq(s.leave.id, leaveId)).limit(1)
  if (!l || (l.memberId !== actor.id && !opts.manage)) throw new ServiceError('Diesen Urlaub gibt es nicht.', 404)
  const plan = leaveEndPlan(l, returnOn, today(now))
  if (plan.kind === 'error') throw new ServiceError(plan.message, 409)
  const range = leaveRangeText(l, fmtDay)
  const text = plan.kind === 'cancel'
    ? `Urlaub ${range} zurückgenommen.`
    : `Urlaub ${range} vorzeitig beendet, wieder da ab ${fmtDay(returnOn)}.`
  await db.transaction(async (tx) => {
    if (plan.kind === 'cancel') await tx.delete(s.leave).where(eq(s.leave.id, leaveId))
    else await tx.update(s.leave).set({ toOn: plan.toOn }).where(eq(s.leave.id, leaveId))
    await addRecord(tx, actor, { memberId: l.memberId, kind: 'SONSTIGES', date: today(now), text })
    await audit(tx, actor, plan.kind === 'cancel' ? 'member.leave.cancel' : 'member.leave.end', l.memberId, { leaveId, returnOn })
    if (l.memberId !== actor.id) {
      await notifyMembers(tx, [l.memberId], {
        title: plan.kind === 'cancel' ? 'Urlaub zurückgenommen' : 'Urlaub vorzeitig beendet',
        body: `${actor.callsign} hat deinen Urlaub ${range} ${plan.kind === 'cancel' ? 'zurückgenommen' : `beendet, du bist wieder da ab ${fmtDay(returnOn)}`}.`,
        link: '/portal/profil',
      }, now)
    }
  })
  if (l.memberId !== actor.id) {
    await notifyPerson(db, 'person.leave', l.memberId, {
      status: plan.kind === 'cancel' ? 'zurückgenommen' : 'vorzeitig beendet',
      zeitraum: range,
      zurueck: plan.kind === 'cancel' ? '' : `Wieder da ab ${fmtDay(returnOn)}.`,
      von: actor.callsign,
    }, now)
  }
  return plan.kind
}

/* ------------------------------------------------------------------ Interne Notizen (DO-09) */

export async function addNote(db: Db, actor: Actor, memberId: number, text: string) {
  const body = text.trim()
  if (!body) throw new ServiceError('Die Notiz ist leer.')
  await requirePerson(db, memberId)
  await db.insert(s.note).values({ memberId, byId: actor.id, text: body })
}

export async function deleteNote(db: Db, memberId: number, noteId: number) {
  const [res] = await db.delete(s.note).where(and(eq(s.note.id, noteId), eq(s.note.memberId, memberId)))
  if (res.affectedRows === 0) throw new ServiceError('Diese Notiz gibt es nicht.', 404)
}

/* ------------------------------------------------------------------ Techcheck mit Anwärtern */

export interface TechcheckOptions {
  /** Aufnahme-Punkt „Techcheck“ abhaken (nur Anwärter, nur mit „Anwärter aufnehmen“, nur bei „bestanden“) */
  completeStep: boolean
  /** „gefunden über“ als „Geworben von“ übernehmen, wenn dort noch nichts steht */
  takeRecruiter: boolean
}

/**
 * Techcheck als interne Notiz speichern. Den Text baut der Server aus den Feldern (gleicher Aufbau wie die
 * bisherige Discord-Notiz). `canOnboard` = Recht „Anwärter aufnehmen“ für die Nebenwirkungen auf die Aufnahme.
 */
export async function recordTechcheck(db: Db, actor: Actor, memberId: number, input: TechcheckInput, opts: TechcheckOptions & { canOnboard: boolean }) {
  const person = await loadPerson(db, memberId)
  if (!person) throw new ServiceError('Diese Person gibt es nicht.', 404)
  const issues = techcheckIssues(input)
  if (issues.length) throw new ServiceError(issues[0]!)
  const candidate = person.career === CANDIDATE_CAREER
  if ((opts.completeStep || opts.takeRecruiter) && candidate && !opts.canOnboard) {
    throw new ServiceError('Für Änderungen an der Aufnahme fehlt dir das Recht „Anwärter aufnehmen“.', 403)
  }
  const text = formatTechcheck(person.callsign, input)
  const step = opts.completeStep && candidate && input.result === 'passed'
    ? (await db.select({ id: s.onboardingStep.id, text: s.onboardingStep.text }).from(s.onboardingStep)).find(x => isTechcheckStep(x.text)) ?? null
    : null
  const recruiter = opts.takeRecruiter && candidate ? input.foundVia.trim().slice(0, 128) : ''
  return db.transaction(async (tx) => {
    const [res] = await tx.insert(s.note).values({ memberId, byId: actor.id, text })
    let stepDone = false
    if (step) {
      await tx.insert(s.onboardingProgress).values({ memberId, stepId: step.id, doneOn: input.day, doneById: actor.id })
        .onDuplicateKeyUpdate({ set: { doneOn: sql`${s.onboardingProgress.doneOn}` } })
      stepDone = true
    }
    let recruiterSet = false
    if (recruiter) {
      const [r] = await tx.update(s.onboarding).set({ recruitedBy: recruiter })
        .where(and(eq(s.onboarding.memberId, memberId), eq(s.onboarding.recruitedBy, '')))
      recruiterSet = r.affectedRows > 0
    }
    await audit(tx, actor, 'member.techcheck', memberId, { noteId: res.insertId, result: input.result, stepDone, recruiterSet })
    return { noteId: res.insertId, text, stepDone, recruiterSet }
  })
}

/* ------------------------------------------------------------------ Laufbahn, Dienstposten, OE (DO-16, DO-23) */

export interface AssignmentInput {
  careerId: number
  postIds: number[]
  orgUnitId: number | null
  /** Datum der Änderung (leer = heute) */
  date?: string | null
  note?: string
  /** Vergabe trotz fehlender Voraussetzung bestätigt */
  confirm?: boolean
}

/**
 * Speichert Laufbahn, Dienstposten und OE in einem Schritt und schreibt die Akteneinträge
 * LAUFBAHN, DIENSTPOSTEN und SONSTIGES (Versetzung). Neue Posten mit fehlender Voraussetzung
 * brauchen `confirm` (ServiceError 409 mit den Hinweisen).
 */
export async function updateAssignment(db: Db, actor: Actor, memberId: number, input: AssignmentInput) {
  const ranks = await loadRanks(db)
  const person = await loadPerson(db, memberId, { ranks })
  if (!person) throw new ServiceError('Diese Person gibt es nicht.', 404)
  const [careers, posts, units] = await Promise.all([
    db.select({ id: s.career.id, name: s.career.name }).from(s.career),
    loadPosts(db),
    db.select({ id: s.orgUnit.id, name: s.orgUnit.name, kind: s.orgUnit.kind }).from(s.orgUnit),
  ])
  const career = careers.find(c => c.id === input.careerId)
  if (!career) throw new ServiceError('Diese Laufbahn gibt es nicht.')
  const postIds = [...new Set(input.postIds)]
  const unknown = postIds.filter(id => !posts.some(p => p.id === id))
  if (unknown.length) throw new ServiceError('Unbekannter Dienstposten.')
  if (input.orgUnitId !== null && !units.some(u => u.id === input.orgUnitId)) throw new ServiceError('Diese OE gibt es nicht.')

  const added = posts.filter(p => postIds.includes(p.id) && !person.postIds.includes(p.id))
  const removed = posts.filter(p => person.postIds.includes(p.id) && !postIds.includes(p.id))
  const issues = added.flatMap(p => requirementIssues(p, { rankId: person.rankId, career: career.name }, ranks).map(i => `${p.name}: ${i} fehlt`))
  if (issues.length && !input.confirm) throw new ServiceError('Voraussetzungen nicht erfüllt. Trotzdem vergeben?', 409, issues)

  const day = input.date || today()
  const comment = input.note?.trim() || null
  const careerChanged = career.id !== person.careerId
  const unitChanged = (input.orgUnitId ?? null) !== (person.orgUnitId ?? null)
  if (!careerChanged && !unitChanged && !added.length && !removed.length) return { changed: false }

  await db.transaction(async (tx) => {
    if (careerChanged || unitChanged) await tx.update(s.member).set({ careerId: career.id, orgUnitId: input.orgUnitId }).where(eq(s.member.id, memberId))
    if (careerChanged) {
      await addRecord(tx, actor, { memberId, kind: 'LAUFBAHN', date: day, comment, text: `Laufbahnwechsel: ${person.career ?? '–'} → ${career.name}.` })
    }
    if (removed.length) {
      await tx.delete(s.memberPost).where(and(eq(s.memberPost.memberId, memberId), inArray(s.memberPost.postId, removed.map(p => p.id))))
      await addRecord(tx, actor, { memberId, kind: 'DIENSTPOSTEN', date: day, comment, text: `Dienstposten abgegeben: ${removed.map(p => p.name).join(', ')}.` })
    }
    if (added.length) {
      await tx.insert(s.memberPost).values(added.map(p => ({ memberId, postId: p.id, since: day })))
      await addRecord(tx, actor, {
        memberId, kind: 'DIENSTPOSTEN', date: day, comment,
        text: `Dienstposten übernommen: ${added.map(p => p.name).join(', ')}${issues.length ? ` (trotz fehlender Voraussetzung: ${issues.join('; ')})` : ''}.`,
      })
    }
    if (unitChanged) {
      const name = (id: number | null) => (id ? oeShortName(units.find(u => u.id === id)?.name ?? '–') : '–')
      await addRecord(tx, actor, { memberId, kind: 'SONSTIGES', date: day, comment, text: `Versetzung: ${name(person.orgUnitId)} → ${name(input.orgUnitId)}.` })
    }
    await audit(tx, actor, 'member.assignment', memberId, {
      careerId: career.id, added: added.map(p => p.id), removed: removed.map(p => p.id), orgUnitId: input.orgUnitId, confirmed: issues,
    })
  })

  /* Discord: Ankündigungen und Reserve-Nachricht (personnel-messages.ts) */
  const von = actor.callsign
  if (unitChanged) {
    const unit = (id: number | null) => units.find(u => u.id === id) ?? null
    const name = (id: number | null) => (unit(id) ? oeShortName(unit(id)!.name) : 'ohne Zuordnung')
    await announcePersonnel(db, 'personnel.unit', memberId, { oe_alt: name(person.orgUnitId), oe_neu: name(input.orgUnitId), von })
    const wasReserve = unit(person.orgUnitId)?.kind === 'reserve'
    const isReserve = unit(input.orgUnitId)?.kind === 'reserve'
    if (wasReserve !== isReserve) {
      await notifyPerson(db, 'person.reserve', memberId, {
        aenderung: isReserve ? 'in die Reserve versetzt' : `aus der Reserve zurückgeholt (${name(input.orgUnitId)})`,
        oe: name(input.orgUnitId),
        von,
      })
    }
  }
  if (careerChanged || added.length || removed.length) {
    const lines = [
      ...(careerChanged ? [`• Laufbahn: ${person.career ?? '–'} → ${career.name}`] : []),
      ...(added.length ? [`• Neuer Dienstposten: ${added.map(p => p.name).join(', ')}`] : []),
      ...(removed.length ? [`• Dienstposten abgegeben: ${removed.map(p => p.name).join(', ')}`] : []),
    ]
    await announcePersonnel(db, 'personnel.career', memberId, {
      aenderung: lines.join('\n'),
      laufbahn_alt: careerChanged ? person.career ?? '–' : '',
      laufbahn_neu: careerChanged ? career.name : '',
      posten_neu: added.map(p => p.name).join(', '),
      posten_weg: removed.map(p => p.name).join(', '),
      von,
    })
  }
  return { changed: true }
}

/* ------------------------------------------------------------------ Slotfreigaben (DO-17) */

export type UnlockLevel = (typeof s.UNLOCK_LEVELS)[number]

/** Stufe je Rolle setzen; `null` = keine Freigabe („–“, nur durch den Zeus slotbar) */
export async function setUnlock(db: Db, actor: Actor, memberId: number, roleId: number, level: UnlockLevel | null) {
  await requirePerson(db, memberId)
  const [role] = await db.select({ id: s.role.id, name: s.role.name }).from(s.role).where(eq(s.role.id, roleId)).limit(1)
  if (!role) throw new ServiceError('Diese Rolle gibt es nicht.', 404)
  if (level === null) {
    await db.delete(s.unlock).where(and(eq(s.unlock.memberId, memberId), eq(s.unlock.roleId, roleId)))
  }
  else {
    await db.insert(s.unlock).values({ memberId, roleId, level, source: null })
      .onDuplicateKeyUpdate({ set: { level, source: null } })
  }
  await audit(db, actor, 'member.unlock', memberId, { roleId, role: role.name, level })
}

const UL_LABEL: Record<string, string> = { '-': 'Keine Freigabe', '2': 'Fest ab 2nd UP', '1': 'Fest ab 1st UP', 'X': 'Freigeschaltet', 'N': 'Verboten' }
/** Rangfolge der Stufen: Discord-Nachricht nur bei einer Verbesserung */
const UL_GRADE: Record<string, number> = { '-': 0, 'N': 0, '2': 1, '1': 2, 'X': 3 }

/**
 * Mehrere Slotfreigaben auf einmal speichern (Demo „Freigaben speichern“): ein Akteneintrag „QUALIFIKATION“
 * mit allen Änderungen und der Bemerkung. Gibt die Zahl der geänderten Rollen zurück.
 */
export async function setUnlocks(db: Db, actor: Actor, memberId: number, changes: { roleId: number, level: UnlockLevel | null }[], note = ''): Promise<number> {
  await requirePerson(db, memberId)
  if (!changes.length) return 0
  const granted: string[] = []
  // Rollen, die über eine geänderte Bedingungsrolle neu greifen, kündigt personnel.unlockRule an (WUN-56)
  const { withRuleAnnouncements } = await import('./rule-unlocks.ts')
  const handled = new Set(changes.map(c => c.roleId))
  return withRuleAnnouncements(db, [memberId], actor.callsign, async () => {
    const n = await db.transaction(async (tx) => {
      const roles = await tx.select({ id: s.role.id, name: s.role.name }).from(s.role).where(inArray(s.role.id, changes.map(c => c.roleId)))
      const current = await tx.select({ roleId: s.unlock.roleId, level: s.unlock.level }).from(s.unlock).where(eq(s.unlock.memberId, memberId))
      const lines: string[] = []
      for (const c of changes) {
        const role = roles.find(r => r.id === c.roleId)
        if (!role) throw new ServiceError('Diese Rolle gibt es nicht.', 404)
        const before = current.find(u => u.roleId === c.roleId)?.level ?? '-'
        const after = c.level ?? '-'
        if (before === after) continue
        await setUnlock(tx, actor, memberId, c.roleId, c.level)
        lines.push(`${role.name}: ${UL_LABEL[before]} → ${UL_LABEL[after]}`)
        if ((UL_GRADE[after] ?? 0) > (UL_GRADE[before] ?? 0)) granted.push(`${role.name}\u0000${UL_LABEL[after]}`)
      }
      if (lines.length) {
        await addRecord(tx, actor, { memberId, kind: 'QUALIFIKATION', text: `Slotfreigaben: ${lines.join('; ')}${note.trim() ? ` – ${note.trim()}` : ''}` })
      }
      return lines.length
    })
    if (granted.length) {
      const pairs = granted.map(g => g.split('\u0000') as [string, string])
      await announcePersonnel(db, 'personnel.unlock', memberId, {
        freigaben: pairs.map(([r, l]) => `• ${r}: ${l}`).join('\n'),
        rollen: pairs.map(([r]) => r).join(', '),
        von: actor.callsign,
      })
    }
    return n
  }, (_, roleId) => handled.has(roleId))
}
