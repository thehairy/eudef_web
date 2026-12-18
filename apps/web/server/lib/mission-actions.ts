/**
 * Änderungen an einer Mission (02 Missionen): Rückmeldung, Slotten, Zeus-Modus, Genehmigung, Briefing, Details.
 * Jede Aktion läuft in einer Transaktion und sperrt die Mission (SELECT … FOR UPDATE), damit zwei gleichzeitige
 * Klicks nacheinander geprüft werden (MI-20). UNIQUE(slot) und UNIQUE(mission, member) sichern zusätzlich ab.
 */
import { and, eq, inArray, isNull, lte, saveSlotList, schema as s, type Database, type StoredGroup } from '@eudef/db'
import {
  abortHoursFor, abortHoursLabel, type AbortHours, type Assignment, autoCloseAt, overtimeMinutes, canEndEarly, checkLimits, endInstant, LIMITS_FREE_KEY, limitsAdvisory, type EventType, cloneGroups, drillLiable, editReview, freeSlotsFor, type GroupDef, groupShortName, normalizeBriefing, briefingMapErrors, briefingIssues, briefingReadingErrors, briefingChangeItems, cleanBriefingReason,
  hasUnlock, type MessageKey, normalizeCondition, normalizeGroupRadio, normalizeRadioSetting, pickRandom, reviewLogItems, slotGate, slotKey, slotsLocked, type Slotting, toBerlin,
} from '@eudef/domain'
import { discordIdOfMember, messageConfig, missionVarsOf, sendPersonal } from './discord-messages.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { loadMissionSettings } from './mission-settings.ts'
import { queueSlotsOpened } from './slots-opened.ts'
import { gateText, sanctionGateInput } from './sanctions.ts'
import { syncSlotHolds } from './credits-sources.ts'
import { freezeMissionArms } from './briefing-arms.ts'
import { notifyMembers } from './notifications.ts'
import {
  buildSlotting, canEditParticipation, canManageMission, loadMaster, loadMissionState, loadUnlockCodes, memberNames, type MissionMaster, missionPending, type MissionState,
} from './mission-data.ts'

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]

export interface Viewer extends Actor {
  permissions: readonly string[]
}

type SlotAction = (typeof s.slotLog.action.enumValues)[number]

interface Ctx {
  tx: Tx
  st: MissionState
  master: MissionMaster
  now: Date
  /** Slots oder Status geändert: nach dem Commit das Slot-Pfand dieser Mission nachziehen */
  holds?: boolean
}

/** Mission sperren und Zustand laden */
async function withMission<T>(db: Database, missionId: number, fn: (c: Ctx) => Promise<T>, now = new Date()): Promise<T> {
  let holds = false
  try {
    const out = await db.transaction(async (tx: Tx) => {
      const [row] = await tx.select({ id: s.mission.id }).from(s.mission).where(eq(s.mission.id, missionId)).for('update')
      if (!row) throw new ServiceError('Mission nicht gefunden.', 404)
      const [st, master] = await Promise.all([loadMissionState(tx, missionId), loadMaster(tx)])
      const c: Ctx = { tx, st: st!, master, now }
      const res = await fn(c)
      holds = !!c.holds
      return res
    })
    // Slot-Pfand sofort vormerken bzw. freigeben statt erst im Minutentakt (BUG-22); Fehler holt der Job nach
    if (holds) await syncSlotHolds(db, now, { missionIds: [missionId] }).catch(e => console.warn('[credits:holds]', e))
    return out
  }
  catch (e) {
    if (isDuplicate(e)) throw new ServiceError('Jemand war schneller – der Slot ist inzwischen vergeben. Bitte neu laden.', 409)
    throw e
  }
}

function isDuplicate(e: unknown): boolean {
  let cur: unknown = e
  for (let i = 0; i < 4 && cur; i++) {
    if ((cur as { code?: string }).code === 'ER_DUP_ENTRY') return true
    cur = (cur as { cause?: unknown }).cause
  }
  return false
}

function requireManage(c: Ctx, v: Viewer) {
  if (!canManageMission(c.st, { memberId: v.id, permissions: v.permissions })) {
    throw new ServiceError('Nur Zeus, Missionsbauer oder „Alle Missionen verwalten“.', 403)
  }
}

/** Recht „Ohne Freigabe einteilen“: andere auch ohne Freigabe für die Rolle auf Slots setzen (auch als Hauptzeus nötig) */
export const ASSIGN_ANY = 'slots.assignAny'

/**
 * Einteilen durch die Leitung: ohne „Ohne Freigabe einteilen“ nur Personen mit Freigabe (X, 1st/2nd UP, auch über
 * Grundfreigabe oder Regel) für die Rolle des Slots. Gilt auch für „Fester Slot“ und das Bestätigen.
 */
async function requireUnlockToAssign(c: Ctx, v: Viewer, pairs: { memberId: number, roleId: number }[]) {
  if (v.permissions.includes(ASSIGN_ANY) || !pairs.length) return
  const codeOf = await loadUnlockCodes(c.tx, c.master, pairs.map(p => p.memberId), { at: c.st.m.startsAt })
  const missing = pairs.filter(p => !hasUnlock(codeOf(p.memberId, p.roleId)))
  if (!missing.length) return
  const names = await memberNames(c.tx, missing.map(p => p.memberId))
  const list = missing.map(p => `${names.get(p.memberId) ?? 'Mitglied'} (${c.master.roleName(p.roleId)})`).join(', ')
  throw new ServiceError(`Keine Freigabe für diese Rolle: ${list}. Einteilen ohne Freigabe braucht „Ohne Freigabe einteilen“.`, 403)
}

function requireOpenMission(c: Ctx) {
  if (c.st.m.status !== 'published') throw new ServiceError('Die Mission ist nicht veröffentlicht.', 409)
}

/**
 * Persönliche Discord-Nachricht zu einem Slot (Discord → Nachrichten: Slot geändert, ausgetragen, eingeteilt), nur bei
 * veröffentlichten Missionen. Geht über die Outbox in derselben Transaktion; ausgeschaltet oder ohne Konto: nichts.
 */
async function notifySlot(c: Ctx, key: MessageKey, memberId: number, vars: Record<string, string>) {
  if (c.st.m.status !== 'published') return
  const cfg = await messageConfig(c.tx, key)
  if (!cfg) return
  const discordId = await discordIdOfMember(c.tx, memberId)
  if (!discordId) return
  const names = await memberNames(c.tx, [memberId])
  await sendPersonal(c.tx, key, { discordId, missionId: c.st.m.id }, { ...(await missionVarsOf(c.tx, c.st.m.id)), name: names.get(memberId) ?? '', ...vars }, c.now, cfg)
}

function slotParts(c: Ctx, key: string): { team: string, rolle: string } | null {
  const [gk, i] = [key.slice(0, key.lastIndexOf(':')), Number(key.slice(key.lastIndexOf(':') + 1))]
  const g = c.st.groups.find(x => x.key === gk)
  const sl = g?.slots[i]
  return g && sl ? { team: groupShortName(g.name), rolle: c.master.roleName(sl.roleId) } : null
}

function slotLabel(c: Ctx, key: string): string {
  const p = slotParts(c, key)
  return p ? `${p.team} – ${p.rolle}` : key
}

async function log(c: Ctx, entry: { action: SlotAction, key?: string | null, memberId: number | null, previousMemberId?: number | null, actorId: number | null }) {
  await c.tx.insert(s.slotLog).values({
    missionId: c.st.m.id,
    slotId: entry.key ? c.st.slotIdOf.get(entry.key) ?? null : null,
    memberId: entry.memberId,
    previousMemberId: entry.previousMemberId ?? null,
    actorId: entry.actorId,
    action: entry.action,
    label: entry.key ? slotLabel(c, entry.key).slice(0, 255) : '',
    at: c.now,
  })
}

async function missionLog(c: Ctx, kind: (typeof s.MISSION_LOG_KINDS)[number], text: string, actorId: number | null, items: string[] | null = null) {
  await c.tx.insert(s.missionLog).values({ missionId: c.st.m.id, kind, text, items, actorId, at: c.now })
}

/** Slots gesperrt, weil die Mission läuft (Missions-Einstellungen) */
async function isLocked(c: Ctx) {
  return slotsLocked(c.st.m, c.now, await loadMissionSettings(c.tx))
}

/**
 * Sperre beim Slotten für ein Mitglied: Entlassung, Event-Sperre, laufende Mission, Genehmigung, Öffnung, Wartezeit
 * (SR-20, SR-21, SA-22). Die Verteilung durch Leitung bzw. zum Beginn (MI-25) übergeht die Sperre der laufenden Mission.
 */
async function gateFor(c: Ctx, memberId: number, opts: { ignoreRunning?: boolean } = {}) {
  const [m] = await c.tx.select({ dischargedOn: s.member.dischargedOn }).from(s.member).where(eq(s.member.id, memberId))
  const sanc = await sanctionGateInput(c.tx, memberId, c.st.m, c.master)
  return slotGate({
    running: !opts.ignoreRunning && await isLocked(c),
    now: c.now,
    opensAt: c.st.m.signupOpensAt,
    publishedAt: c.st.m.publishedAt,
    pendingApproval: missionPending(c.st, c.master).pending,
    discharged: !!m?.dischargedOn,
    banUntil: sanc.banUntil ?? null,
    waitHours: sanc.waitHours,
    waitSrc: sanc.waitSrc,
  })
}

const fmtTs = (d: Date) => {
  const t = toBerlin(d)
  return `${String(t.day).padStart(2, '0')}.${String(t.month).padStart(2, '0')}.${t.year} ${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`
}

/** Slotten erlaubt? (Genehmigung, Anmeldung offen, Sanktionen) */
async function requireGate(c: Ctx, memberId: number) {
  requireOpenMission(c)
  const gate = await gateFor(c, memberId)
  if (!gate.ok) {
    throw new ServiceError(gate.why === 'pending'
      ? 'Die Mission wartet auf Genehmigung – Anmeldung und Slotten sind gesperrt.'
      : gate.why === 'open'
        ? 'Die Anmeldung ist noch nicht offen.'
        : gateText(gate, fmtTs), 409)
  }
}

/** Benötigte, noch nicht bestätigte DLCs für Mission bzw. Slot */
async function missingDlcs(c: Ctx, memberId: number, key: string | null): Promise<number[]> {
  const need = new Set(c.st.dlcIds)
  if (key) {
    const ref = c.st.groups.flatMap(g => g.slots.map((x, i) => ({ k: slotKey(g.key, i), x }))).find(r => r.k === key)
    for (const d of ref?.x.dlcIds ?? []) need.add(d)
  }
  if (!need.size) return []
  const ok = await c.tx.select({ dlcId: s.dlcConfirmation.dlcId }).from(s.dlcConfirmation)
    .where(and(eq(s.dlcConfirmation.missionId, c.st.m.id), eq(s.dlcConfirmation.memberId, memberId)))
  const have = new Set(ok.map(x => x.dlcId))
  return [...need].filter(d => !have.has(d))
}

async function confirmDlcIds(c: Ctx, memberId: number, dlcIds: number[]) {
  if (!dlcIds.length) return
  await c.tx.insert(s.dlcConfirmation).values(dlcIds.map(dlcId => ({ missionId: c.st.m.id, memberId, dlcId, confirmedAt: c.now })))
    .onDuplicateKeyUpdate({ set: { confirmedAt: c.now } })
}

async function dlcGuard(c: Ctx, memberId: number, key: string | null, confirmed: boolean) {
  const miss = await missingDlcs(c, memberId, key)
  if (!miss.length) return
  if (!confirmed) {
    throw new ServiceError(`Benötigt ${miss.map(d => c.master.dlcs.get(d) ?? 'DLC').join(' & ')}. Stelle sicher, dass du es besitzt.`, 409, [`DLC: ${miss.map(d => c.master.dlcs.get(d)).join(', ')}`])
  }
  await confirmDlcIds(c, memberId, miss)
}

/**
 * Person aus ihrem Slot austragen. Verlässt der feste Inhaber seinen festen Slot (selbst, verdrängt, entfernt,
 * Absage …), wird der Slot wieder ein normaler Slot: kein fester Inhaber, keine Reservierung.
 */
async function removeAssignment(c: Ctx, memberId: number) {
  c.holds = true
  await c.tx.delete(s.slotAssignment).where(and(eq(s.slotAssignment.missionId, c.st.m.id), eq(s.slotAssignment.memberId, memberId)))
  for (const [k, m] of Object.entries(c.st.assignment)) {
    if (m !== memberId) continue
    delete c.st.assignment[k]
    const def = slotDefOf(c, k)
    if (def?.id && def.fixedMemberId === memberId) {
      await c.tx.update(s.slot).set({ fixedMemberId: null }).where(eq(s.slot.id, def.id))
      def.fixedMemberId = null
    }
  }
}

/** Gast vom Slot nehmen (Zeus entfernt ihn oder setzt ein Mitglied dorthin) */
async function dropGuest(c: Ctx, key: string, actorId: number | null, why = '') {
  const name = c.st.guests[key]
  const slotId = c.st.slotIdOf.get(key)
  if (name === undefined || !slotId) return
  await c.tx.delete(s.slotGuest).where(eq(s.slotGuest.slotId, slotId))
  delete c.st.guests[key]
  const [a] = actorId ? await c.tx.select({ c: s.member.callsign }).from(s.member).where(eq(s.member.id, actorId)) : []
  await missionLog(c, 'details', `${a ? `Zeus ${a.c}` : 'Zeus'} hat Gast „${name}“ von ${slotLabel(c, key)} entfernt${why}.`, actorId)
}

async function insertAssignment(c: Ctx, key: string, memberId: number, opts: { by: number | null, zeus?: boolean, random?: boolean }) {
  const slotId = c.st.slotIdOf.get(key)
  if (!slotId) throw new ServiceError('Diesen Slot gibt es nicht mehr.', 404)
  c.holds = true
  // Ein Mitglied verdrängt einen Gast (nur über den Zeus möglich: Eintragen und Zufall lassen Gast-Slots aus)
  if (c.st.guests[key] !== undefined) await dropGuest(c, key, opts.by, ' (Mitglied eingeteilt)')
  await c.tx.insert(s.slotAssignment).values({
    missionId: c.st.m.id,
    slotId,
    memberId,
    assignedAt: c.now,
    assignedById: opts.by,
    zeusConfirmedAt: opts.zeus ? c.now : null,
    zeusConfirmedById: opts.zeus ? opts.by : null,
    random: !!opts.random,
  })
  c.st.assignment[key] = memberId
}

async function ensureYes(c: Ctx, memberId: number) {
  const cur = c.st.signups.get(memberId)?.status
  if (cur === 'yes') return
  await c.tx.insert(s.signup).values({ missionId: c.st.m.id, memberId, status: 'yes', comment: '' })
    .onDuplicateKeyUpdate({ set: { status: 'yes' } })
}

/* ------------------------------------------------------------------ Rückmeldung */

async function isDrillExempt(c: Ctx, memberId: number): Promise<boolean> {
  const [r] = await c.tx.select({ exempt: s.career.exemptFromDrills }).from(s.member).leftJoin(s.career, eq(s.career.id, s.member.careerId)).where(eq(s.member.id, memberId))
  return !!r?.exempt
}

/** Manöver-Abmeldung anlegen oder aktualisieren; mit „Abmeldungen bestätigen“ gleich bestätigt (SR-28) */
async function upsertAbsence(c: Ctx, memberId: number, reason: string, by: Viewer) {
  const confirmed = by.permissions.includes('signup.offConfirm')
  await c.tx.insert(s.drillAbsenceRequest).values({
    missionId: c.st.m.id,
    memberId,
    reason,
    status: confirmed ? 'approved' : 'pending',
    requestedById: by.id,
    requestedAt: c.now,
    decidedById: confirmed ? by.id : null,
    decidedAt: confirmed ? c.now : null,
  }).onDuplicateKeyUpdate({ set: { reason, status: confirmed ? 'approved' : 'pending', decidedById: confirmed ? by.id : null, decidedAt: confirmed ? c.now : null, decisionReason: '' } })
}

export async function setSignup(db: Database, v: Viewer, missionId: number, input: { status: 'yes' | 'later' | 'no', comment?: string, dlcConfirmed?: boolean }, now = new Date()) {
  return withMission(db, missionId, async (c) => {
    requireOpenMission(c)
    if (missionPending(c.st, c.master).pending) throw new ServiceError('Die Mission wartet auf Genehmigung – Rückmeldungen sind gesperrt.', 409)
    const cur = c.st.signups.get(v.id)?.status
    if (cur === 'reserve' && input.status !== 'no') throw new ServiceError('Du stehst auf Reserve. Du kannst nur absagen.', 409)
    // Event-Sperre (SA-22): keine Zusage; Absagen geht immer (SA-02)
    if (input.status === 'yes' || input.status === 'later') {
      const gate = await gateFor(c, v.id)
      if (gate.why === 'ban' || gate.why === 'left') throw new ServiceError(gateText(gate, fmtTs), 409)
    }
    // Ohne Kommentar (Schnell-Rückmeldung auf dem Dashboard) bleibt der bisherige stehen
    const comment = (input.comment ?? c.st.signups.get(v.id)?.comment ?? '').trim().slice(0, 512)
    const liable = drillLiable(c.st.m.type, await isDrillExempt(c, v.id))
    if (input.status === 'yes') await dlcGuard(c, v.id, null, !!input.dlcConfirmed)
    await c.tx.insert(s.signup).values({ missionId, memberId: v.id, status: input.status, comment })
      .onDuplicateKeyUpdate({ set: { status: input.status, comment } })
    if (input.status === 'no') {
      // Läuft die Mission, bleibt der Slot trotz Absage stehen (Slots gesperrt)
      const slot = await isLocked(c) ? null : Object.entries(c.st.assignment).find(([, m]) => m === v.id)?.[0]
      if (slot) {
        await removeAssignment(c, v.id)
        await log(c, { action: 'leave', key: slot, memberId: v.id, actorId: v.id })
      }
      // Wie in der Demo: Absage ohne Grund ist möglich, gilt aber als unentschuldigt (keine Abmeldung zum Bestätigen)
      if (liable && comment) await upsertAbsence(c, v.id, comment, v)
      else if (liable) await c.tx.delete(s.drillAbsenceRequest).where(and(eq(s.drillAbsenceRequest.missionId, missionId), eq(s.drillAbsenceRequest.memberId, v.id)))
    }
    else if (liable) {
      await c.tx.delete(s.drillAbsenceRequest).where(and(eq(s.drillAbsenceRequest.missionId, missionId), eq(s.drillAbsenceRequest.memberId, v.id)))
    }
  }, now)
}

/** Reserve setzen oder aufheben (signup.reserve): Reserve verliert den Slot */
export async function setReserve(db: Database, v: Viewer, missionId: number, memberId: number, on: boolean, now = new Date()) {
  return withMission(db, missionId, async (c) => {
    requireOpenMission(c)
    const cur = c.st.signups.get(memberId)
    if (on) {
      await c.tx.insert(s.signup).values({ missionId, memberId, status: 'reserve', comment: '' }).onDuplicateKeyUpdate({ set: { status: 'reserve' } })
      const slot = Object.entries(c.st.assignment).find(([, m]) => m === memberId)?.[0]
      if (slot) {
        await removeAssignment(c, memberId)
        await log(c, { action: 'zeus_remove', key: slot, memberId, actorId: v.id })
      }
    }
    else if (cur?.status === 'reserve') {
      await c.tx.update(s.signup).set({ status: 'later' }).where(and(eq(s.signup.missionId, missionId), eq(s.signup.memberId, memberId)))
    }
  }, now)
}

export type ParticipationStatus = 'yes' | 'later' | 'no' | 'remove'

const PART_LABEL: Record<ParticipationStatus, string> = { yes: 'Ja', later: 'Später', no: 'Nein', remove: 'Anmeldung entfernt' }

/**
 * Teilnahme eines anderen Mitglieds ändern (Leitung bzw. „Missionen erstellen“): Ja, Später, Nein oder die
 * Anmeldung ganz entfernen. Nein und Entfernen tragen aus dem Slot aus. Bei Manövern wird ein Nein mit Grund
 * zur Abmeldung (mit „Abmeldungen bestätigen“ gleich bestätigt), ohne Grund gilt das Fehlen als unentschuldigt
 * – wie bei der eigenen Absage. Entfernen löscht auch eine Abmeldung: das Mitglied steht wieder ohne Rückmeldung da.
 */
export async function editParticipation(db: Database, v: Viewer, missionId: number, memberId: number, input: { status: ParticipationStatus, comment: string }, now = new Date()) {
  return withMission(db, missionId, async (c) => {
    if (!canEditParticipation(c.st, { memberId: v.id, permissions: v.permissions })) {
      throw new ServiceError('Teilnahmen ändern darf nur die Leitung der Mission (Zeus, Missionsbauer, „Alle Missionen verwalten“).', 403)
    }
    requireOpenMission(c)
    const [m] = await c.tx.select({ callsign: s.member.callsign, discharged: s.member.dischargedOn }).from(s.member).where(eq(s.member.id, memberId))
    if (!m) throw new ServiceError('Mitglied nicht gefunden.', 404)
    if (m.discharged && input.status !== 'no' && input.status !== 'remove') throw new ServiceError('Das Mitglied ist ausgeschieden.', 409)
    const comment = input.comment.trim().slice(0, 512)
    const cur = c.st.signups.get(memberId)
    if (input.status === 'remove' && !cur) throw new ServiceError('Das Mitglied hat keine Rückmeldung.', 409)
    const slot = Object.entries(c.st.assignment).find(([, x]) => x === memberId)?.[0]
    // Läuft die Mission, nimmt ein Nein den Slot nicht mehr weg; „Anmeldung entfernen“ schon (bewusste Korrektur der Leitung)
    if (slot && (input.status === 'remove' || (input.status === 'no' && !(await isLocked(c))))) {
      await removeAssignment(c, memberId)
      await log(c, { action: 'zeus_remove', key: slot, memberId, actorId: v.id })
    }
    const liable = drillLiable(c.st.m.type, await isDrillExempt(c, memberId))
    const dropAbsence = () => c.tx.delete(s.drillAbsenceRequest).where(and(eq(s.drillAbsenceRequest.missionId, missionId), eq(s.drillAbsenceRequest.memberId, memberId)))
    if (input.status === 'remove') {
      await c.tx.delete(s.signup).where(and(eq(s.signup.missionId, missionId), eq(s.signup.memberId, memberId)))
      await dropAbsence()
    }
    else {
      await c.tx.insert(s.signup).values({ missionId, memberId, status: input.status, comment })
        .onDuplicateKeyUpdate({ set: { status: input.status, comment } })
      if (input.status === 'no' && liable && comment) await upsertAbsence(c, memberId, comment, v)
      else if (liable) await dropAbsence()
    }
    const before = cur ? PART_LABEL[cur.status as ParticipationStatus] ?? (cur.status === 'reserve' ? 'Reserve' : cur.status) : 'ohne Rückmeldung'
    await missionLog(c, 'details', `${v.callsign} hat die Teilnahme von ${m.callsign} geändert: ${before} → ${PART_LABEL[input.status]}${comment && input.status !== 'remove' ? ` („${comment}“)` : ''}.`, v.id)
  }, now)
}

export async function decideAbsence(db: Database, v: Viewer, missionId: number, memberId: number, approve: boolean, reason: string, now = new Date()) {
  if (!v.permissions.includes('signup.offConfirm')) throw new ServiceError('Keine Berechtigung.', 403)
  if (!approve && !reason.trim()) throw new ServiceError('Bitte begründe die Ablehnung.', 400)
  const res = await db.update(s.drillAbsenceRequest).set({ status: approve ? 'approved' : 'rejected', decidedById: v.id, decidedAt: now, decisionReason: reason.trim().slice(0, 512) })
    .where(and(eq(s.drillAbsenceRequest.missionId, missionId), eq(s.drillAbsenceRequest.memberId, memberId)))
  if (!res[0].affectedRows) throw new ServiceError('Keine Abmeldung gefunden.', 404)
}

export async function confirmDlcs(db: Database, v: Viewer, missionId: number, dlcIds: number[], now = new Date()) {
  return withMission(db, missionId, c => confirmDlcIds(c, v.id, dlcIds.filter(d => c.master.dlcs.has(d))), now)
}

/* ------------------------------------------------------------------ Slotten */

async function joinSlot(c: Ctx, sl: Slotting, memberId: number, key: string, opts: { actorId: number, action?: SlotAction }) {
  const res = sl.canJoin(memberId, key)
  if (!res.ok) throw new ServiceError(res.reason, 409)
  const prev = Object.entries(c.st.assignment).find(([, m]) => m === memberId)?.[0]
  if (prev) {
    await removeAssignment(c, memberId)
    await log(c, { action: 'leave', key: prev, memberId, actorId: opts.actorId })
  }
  await insertAssignment(c, key, memberId, { by: opts.actorId, random: opts.action === 'random' || opts.action === 'auto' })
  await ensureYes(c, memberId)
  await log(c, { action: res.withoutUnlock ? 'no_unlock' : opts.action ?? 'take', key, memberId, actorId: opts.actorId })
  return { key, withoutUnlock: res.withoutUnlock }
}

/** Freien Slot nehmen (MI-14). Ohne Freigabe erlaubt, wird aber protokolliert (SR-07). */
export async function takeSlot(db: Database, v: Viewer, missionId: number, key: string, opts: { dlcConfirmed?: boolean } = {}, now = new Date()) {
  return withMission(db, missionId, async (c) => {
    await requireGate(c, v.id)
    if (c.st.signups.get(v.id)?.status === 'reserve') throw new ServiceError('Du stehst auf Reserve.', 409)
    await dlcGuard(c, v.id, key, !!opts.dlcConfirmed)
    const sl = await buildSlotting(c.tx, c.st, c.master, [v.id], c.now)
    return joinSlot(c, sl, v.id, key, { actorId: v.id })
  }, now)
}

/** Slot übernehmen (MI-15, SR-08) */
export async function takeOverSlot(db: Database, v: Viewer, missionId: number, key: string, opts: { dlcConfirmed?: boolean } = {}, now = new Date()) {
  return withMission(db, missionId, async (c) => {
    await requireGate(c, v.id)
    await dlcGuard(c, v.id, key, !!opts.dlcConfirmed)
    const sl = await buildSlotting(c.tx, c.st, c.master, [v.id], c.now)
    const res = sl.canTakeOver(v.id, key)
    if (!res.ok) throw new ServiceError(res.reason, 409)
    await removeAssignment(c, res.displaced)
    await log(c, { action: 'displaced', key, memberId: res.displaced, previousMemberId: null, actorId: v.id })
    const prev = Object.entries(c.st.assignment).find(([, m]) => m === v.id)?.[0]
    if (prev) {
      await removeAssignment(c, v.id)
      await log(c, { action: 'leave', key: prev, memberId: v.id, actorId: v.id })
    }
    await insertAssignment(c, key, v.id, { by: v.id })
    await ensureYes(c, v.id)
    await log(c, { action: 'take_over', key, memberId: v.id, previousMemberId: res.displaced, actorId: v.id })
    return { key, displaced: res.displaced }
  }, now)
}

export async function leaveSlot(db: Database, v: Viewer, missionId: number, now = new Date()) {
  return withMission(db, missionId, async (c) => {
    requireOpenMission(c)
    if (await isLocked(c)) throw new ServiceError('Die Mission läuft – Austragen ist gesperrt.', 409)
    const key = Object.entries(c.st.assignment).find(([, m]) => m === v.id)?.[0]
    if (!key) throw new ServiceError('Du hast keinen Slot.', 409)
    await removeAssignment(c, v.id)
    await log(c, { action: 'leave', key, memberId: v.id, actorId: v.id })
  }, now)
}

/**
 * Per Zufall auf einen freien Slot mit Freigabe. `art` steht in der Discord-Nachricht „Per Zufall eingeteilt“
 * (Zufälliger Slot, Verteilung durch …, Verteilung zum Missionsbeginn).
 */
async function randomFor(c: Ctx, memberId: number, actorId: number | null, action: SlotAction, rng: () => number, art: string) {
  const sl = await buildSlotting(c.tx, c.st, c.master, [memberId], c.now)
  const confirmed = new Set((await c.tx.select({ dlcId: s.dlcConfirmation.dlcId }).from(s.dlcConfirmation)
    .where(and(eq(s.dlcConfirmation.missionId, c.st.m.id), eq(s.dlcConfirmation.memberId, memberId)))).map(x => x.dlcId))
  const dlcOf = new Map(c.st.groups.flatMap(g => g.slots.map((x, i) => [slotKey(g.key, i), x.dlcIds] as const)))
  const pick = pickRandom(freeSlotsFor(sl, memberId, { dlcMissing: k => (dlcOf.get(k) ?? []).some(d => !confirmed.has(d)) }), rng)
  if (!pick) return null
  await insertAssignment(c, pick.key, memberId, { by: actorId, random: true })
  await ensureYes(c, memberId)
  await log(c, { action, key: pick.key, memberId, actorId })
  await notifySlot(c, 'person.slotRandom', memberId, { slot: slotLabel(c, pick.key), ...slotParts(c, pick.key), art })
  return pick.key
}

/** „Zufälligen Slot mit Freigabe nehmen“ (MI-17) */
export async function randomSlot(db: Database, v: Viewer, missionId: number, opts: { dlcConfirmed?: boolean } = {}, now = new Date(), rng: () => number = Math.random) {
  return withMission(db, missionId, async (c) => {
    await requireGate(c, v.id)
    if (Object.values(c.st.assignment).includes(v.id)) throw new ServiceError('Du hast schon einen Slot.', 409)
    const st = c.st.signups.get(v.id)?.status
    if (st === 'reserve' || st === 'no') throw new ServiceError('Mit dieser Rückmeldung kannst du nicht slotten.', 409)
    await dlcGuard(c, v.id, null, !!opts.dlcConfirmed)
    const key = await randomFor(c, v.id, v.id, 'random', rng, 'Zufälliger Slot')
    if (!key) throw new ServiceError('Kein freier Slot mit deiner Freigabe.', 409)
    return { key }
  }, now)
}

/** „Jetzt verteilen“: alle „Ja“ ohne Slot zufällig auf Slots mit Freigabe (SR-23) */
export async function autoAssign(db: Database, v: Viewer, missionId: number, now = new Date(), rng: () => number = Math.random) {
  return withMission(db, missionId, async (c) => {
    requireManage(c, v)
    requireOpenMission(c)
    const slotted = new Set(Object.values(c.st.assignment))
    const todo = [...c.st.signups.entries()].filter(([id, x]) => x.status === 'yes' && !slotted.has(id)).map(([id]) => id).sort((a, b) => a - b)
    let placed = 0
    const waiting: number[] = []
    for (const id of todo) {
      // Wer eine Wartezeit oder Event-Sperre hat, wird nicht verteilt (Demo: „(Wartezeit)“)
      if (!(await gateFor(c, id, { ignoreRunning: true })).ok) {
        waiting.push(id)
        continue
      }
      if (await randomFor(c, id, v.id, 'auto', rng, `Verteilung durch ${v.callsign}`)) placed++
    }
    return { placed, left: todo.length - placed, waiting: waiting.length }
  }, now)
}

/**
 * MI-25: Zum Missionsbeginn verteilt das Portal alle „Ja“ ohne Slot zufällig auf Slots mit Freigabe – einmal je
 * Mission, ohne Klick (Job `missions:autoassign` im Minutentakt, server/lib/jobs.ts). Erledigt = audit_log `mission.autoassign`.
 */
export async function autoAssignDue(db: Database, now = new Date(), rng: () => number = Math.random) {
  const due = await db.select({ id: s.mission.id }).from(s.mission)
    .where(and(eq(s.mission.status, 'published'), lte(s.mission.startsAt, now), isNull(s.mission.closedAt)))
  if (!due.length) return []
  const done = new Set((await db.select({ id: s.auditLog.entityId }).from(s.auditLog)
    .where(and(eq(s.auditLog.action, 'mission.autoassign'), inArray(s.auditLog.entityId, due.map(d => String(d.id)))))).map(d => Number(d.id)))
  const out: { missionId: number, placed: number, left: number }[] = []
  for (const { id } of due) {
    if (done.has(id)) continue
    out.push(await withMission(db, id, async (c) => {
      const slotted = new Set(Object.values(c.st.assignment))
      const todo = [...c.st.signups.entries()].filter(([mid, x]) => x.status === 'yes' && !slotted.has(mid)).map(([mid]) => mid).sort((a, b) => a - b)
      let placed = 0
      for (const mid of todo) {
        const g = await gateFor(c, mid, { ignoreRunning: true })
        if (!g.ok && (g.why === 'ban' || g.why === 'wait' || g.why === 'left')) continue
        if (await randomFor(c, mid, null, 'auto', rng, 'Verteilung zum Missionsbeginn')) placed++
      }
      await c.tx.insert(s.auditLog).values({ actorId: null, action: 'mission.autoassign', entity: 'mission', entityId: String(id), data: { placed, left: todo.length - placed } })
      return { missionId: id, placed, left: todo.length - placed }
    }, now))
  }
  return out
}

/* ------------------------------------------------------------------ Zeus-Modus */

/**
 * Fester Inhaber eines Slots dieser Mission setzen oder aufheben. Ein Mitglied ist höchstens auf einem Slot der
 * Mission fest: wird es woanders fest, ist der alte Slot wieder normal.
 */
async function setFixedHolder(c: Ctx, key: string, memberId: number | null) {
  const slotId = c.st.slotIdOf.get(key)!
  if (memberId !== null) {
    const others = c.st.groups.flatMap(g => g.slots).filter(x => x.id && x.id !== slotId && x.fixedMemberId === memberId).map(x => x.id!)
    if (others.length) await c.tx.update(s.slot).set({ fixedMemberId: null }).where(inArray(s.slot.id, others))
  }
  await c.tx.update(s.slot).set({ fixedMemberId: memberId }).where(eq(s.slot.id, slotId))
  for (const g of c.st.groups) for (const x of g.slots) {
    if (x.id === slotId) x.fixedMemberId = memberId
    else if (memberId !== null && x.fixedMemberId === memberId) x.fixedMemberId = null
  }
}

function slotDefOf(c: Ctx, key: string) {
  const slotId = c.st.slotIdOf.get(key)
  return c.st.groups.flatMap(g => g.slots).find(x => x.id === slotId) ?? null
}

/**
 * Zeus teilt jemanden ein (fest, ME-19) – auch über bestehende Belegung. Mit `fixed` legt dieselbe Aktion fest,
 * ob die Person fester Inhaber des Slots ist (true) oder der Slot keinen festen Inhaber mehr hat (false);
 * ohne `fixed` bleibt der feste Inhaber, wie er ist.
 */
export async function zeusAssign(db: Database, v: Viewer, missionId: number, key: string, memberId: number, opts: { fixed?: boolean, now?: Date } = {}) {
  return withMission(db, missionId, async (c) => {
    requireManage(c, v)
    // Wie „Prüfen & speichern“ mit festem Inhaber: auch vor der Veröffentlichung, nur nicht nach dem Ende
    if (c.st.m.status === 'ended' || c.st.m.status === 'cancelled') throw new ServiceError('Die Mission ist abgeschlossen.', 409)
    if (!c.st.slotIdOf.has(key)) throw new ServiceError('Diesen Slot gibt es nicht mehr.', 404)
    const [m] = await c.tx.select({ id: s.member.id, discharged: s.member.dischargedOn }).from(s.member).where(eq(s.member.id, memberId))
    if (!m || m.discharged) throw new ServiceError('Mitglied nicht gefunden.', 404)
    await requireUnlockToAssign(c, v, [{ memberId, roleId: slotDefOf(c, key)!.roleId }])
    if (opts.fixed !== undefined) {
      const want = opts.fixed ? memberId : null
      if (slotDefOf(c, key)?.fixedMemberId !== want || opts.fixed) await setFixedHolder(c, key, want)
    }
    const prev = c.st.assignment[key] ?? null
    if (prev === memberId) {
      await c.tx.update(s.slotAssignment).set({ zeusConfirmedAt: c.now, zeusConfirmedById: v.id }).where(eq(s.slotAssignment.slotId, c.st.slotIdOf.get(key)!))
      await log(c, { action: 'zeus_confirm', key, memberId, actorId: v.id })
      return
    }
    if (prev !== null) {
      await removeAssignment(c, prev)
      await log(c, { action: 'displaced', key, memberId: prev, actorId: v.id })
      await notifySlot(c, 'person.slotRemoved', prev, { slot: slotLabel(c, key), von: v.callsign })
    }
    await removeAssignment(c, memberId)
    await insertAssignment(c, key, memberId, { by: v.id, zeus: true })
    await ensureYes(c, memberId)
    await log(c, { action: 'zeus_assign', key, memberId, previousMemberId: prev, actorId: v.id })
    if (memberId !== v.id) await notifySlot(c, 'person.slotAssigned', memberId, { slot: slotLabel(c, key), von: v.callsign })
  }, opts.now)
}

/** Länge eines Gastnamens */
export const GUEST_NAME_MAX = 64

/**
 * Gast per Freitext auf einen Slot setzen (Person ohne Mitgliedskonto, z. B. Gastspieler einer befreundeten Einheit).
 * Ein Mitglied auf dem Slot wird dabei ausgetragen. Gäste bekommen keine Stunden, Nachrichten oder Rückmeldung.
 */
export async function zeusGuest(db: Database, v: Viewer, missionId: number, key: string, rawName: string, now = new Date()) {
  const name = rawName.replace(/\s+/g, ' ').trim().slice(0, GUEST_NAME_MAX)
  if (!name) throw new ServiceError('Bitte einen Namen für den Gast eingeben.', 400)
  return withMission(db, missionId, async (c) => {
    requireManage(c, v)
    if (c.st.m.status === 'ended' || c.st.m.status === 'cancelled') throw new ServiceError('Die Mission ist abgeschlossen.', 409)
    const slotId = c.st.slotIdOf.get(key)
    if (!slotId) throw new ServiceError('Diesen Slot gibt es nicht mehr.', 404)
    const g = c.st.groups.find(x => x.key === key.slice(0, key.lastIndexOf(':')))
    if (g?.mode === 'off') throw new ServiceError('Das Team ist ausgeschaltet.', 409)
    const prev = c.st.assignment[key] ?? null
    if (prev !== null) {
      await removeAssignment(c, prev)
      await log(c, { action: 'zeus_remove', key, memberId: prev, actorId: v.id })
      if (prev !== v.id) await notifySlot(c, 'person.slotRemoved', prev, { slot: slotLabel(c, key), von: v.callsign })
    }
    const before = c.st.guests[key]
    if (before === name) return
    await c.tx.insert(s.slotGuest).values({ missionId, slotId, name, assignedById: v.id, assignedAt: c.now })
      .onDuplicateKeyUpdate({ set: { name, assignedById: v.id, assignedAt: c.now } })
    c.st.guests[key] = name
    await missionLog(c, 'details', `Zeus ${v.callsign} hat Gast „${name}“ auf ${slotLabel(c, key)} eingetragen${before ? ` (vorher „${before}“)` : ''}.`, v.id)
  }, now)
}

export async function zeusConfirm(db: Database, v: Viewer, missionId: number, key: string, now = new Date()) {
  return withMission(db, missionId, async (c) => {
    requireManage(c, v)
    const occ = c.st.assignment[key]
    if (occ === undefined) throw new ServiceError('Der Slot ist frei.', 409)
    await requireUnlockToAssign(c, v, [{ memberId: occ, roleId: slotDefOf(c, key)!.roleId }])
    await c.tx.update(s.slotAssignment).set({ zeusConfirmedAt: c.now, zeusConfirmedById: v.id }).where(eq(s.slotAssignment.slotId, c.st.slotIdOf.get(key)!))
    await log(c, { action: 'zeus_confirm', key, memberId: occ, actorId: v.id })
  }, now)
}

/**
 * Slot freimachen: trägt die Person aus (ein fester Slot wird dabei wieder normal). Ein freier Slot mit festem
 * Inhaber (Altbestand, z. B. Inhaber beim Erstellen nicht einteilbar) verliert nur die Reservierung.
 */
export async function zeusRemove(db: Database, v: Viewer, missionId: number, key: string, now = new Date()) {
  return withMission(db, missionId, async (c) => {
    requireManage(c, v)
    if (!c.st.slotIdOf.has(key)) throw new ServiceError('Diesen Slot gibt es nicht mehr.', 404)
    const occ = c.st.assignment[key]
    const fixed = slotDefOf(c, key)?.fixedMemberId ?? null
    if (c.st.guests[key] !== undefined) {
      await dropGuest(c, key, v.id)
      return
    }
    if (occ === undefined && fixed === null) throw new ServiceError('Der Slot ist frei.', 409)
    if (occ !== undefined) {
      await removeAssignment(c, occ)
      await log(c, { action: 'zeus_remove', key, memberId: occ, actorId: v.id })
      if (occ !== v.id) await notifySlot(c, 'person.slotRemoved', occ, { slot: slotLabel(c, key), von: v.callsign })
    }
    else {
      await setFixedHolder(c, key, null)
      const names = await memberNames(c.tx, [fixed!])
      await missionLog(c, 'details', `Reservierung von ${slotLabel(c, key)} für ${names.get(fixed!) ?? 'Ehemaliges Mitglied'} aufgehoben.`, v.id)
    }
  }, now)
}

/** Gruppe „bei Bedarf“ freigeben oder wieder schließen (Zeus) */
export async function setGroupOpen(db: Database, v: Viewer, missionId: number, groupKey: string, open: boolean, now = new Date()) {
  return withMission(db, missionId, async (c) => {
    requireManage(c, v)
    const g = c.st.groups.find(x => x.key === groupKey)
    if (!g) throw new ServiceError('Gruppe nicht gefunden.', 404)
    if (g.mode !== 'on_demand') throw new ServiceError('Nur Gruppen „bei Bedarf“ lassen sich freigeben.', 400)
    await c.tx.update(s.slotGroup).set({ isOpen: open }).where(eq(s.slotGroup.id, g.id!))
    await missionLog(c, 'details', `${groupShortName(g.name)} ${open ? 'freigegeben' : 'wieder geschlossen'}.`, v.id)
    // Discord „Slots geöffnet“: die freien Slots der Gruppe
    if (open && !g.isOpen && c.st.m.status === 'published') {
      const free = g.slots.map((x, i) => ({ x, key: `${g.key}:${i}` })).filter(({ key }) => c.st.assignment[key] == null)
      await queueSlotsOpened(c.tx, missionId, [{ group: groupShortName(g.name), roles: free.map(({ x }) => c.master.roleName(x.roleId)) }], c.now)
    }
  }, now)
}

/* ------------------------------------------------------------------ Slotliste bearbeiten */

/** Eingehende Slotliste säubern: nur bekannte Rollen, Bereiche und DLCs, Bedingungen normalisiert */
export function sanitizeGroups(raw: readonly StoredGroup[], master: MissionMaster): StoredGroup[] {
  const areaIds = new Set(master.areas.map(a => a.id))
  const keys = new Set<string>()
  return raw.map((g, gi) => {
    let key = (g.key || `t${gi}`).replace(/[^\w-]/g, '').slice(0, 32) || `t${gi}`
    while (keys.has(key)) key = `${key}x`
    keys.add(key)
    const squads = g.squads.filter(q => q.key).map(q => ({
      key: q.key.slice(0, 8),
      name: q.name.slice(0, 128),
      note: (q.note ?? '').slice(0, 512),
      ...(q.radio === undefined ? {} : { radio: normalizeRadioSetting(q.radio) }),
    }))
    return {
      id: g.id,
      key,
      name: g.name.trim().slice(0, 128) || 'Team',
      kind: (['fuehrung', 'gruppe', 'unterstuetzung', 'trupp', 'ausbildung'] as const).includes(g.kind) ? g.kind : 'gruppe',
      side: ['', 'BLUFOR', 'OPFOR', 'INDFOR', 'ZIVIL'].includes(g.side) ? g.side : '',
      mode: (['on', 'on_demand', 'off'] as const).includes(g.mode) ? g.mode : 'on',
      isOpen: !!g.isOpen,
      note: (g.note ?? '').slice(0, 512),
      ...(g.radio === undefined ? {} : { radio: normalizeGroupRadio(g.radio) }),
      squads,
      slots: g.slots.map((x) => {
        const role = master.roles.get(x.roleId)
        if (!role) throw new ServiceError('Unbekannte Rolle in der Slotliste.', 400)
        return {
          id: x.id,
          roleId: x.roleId,
          areaId: areaIds.has(x.areaId) ? x.areaId : role.areaId,
          condition: normalizeCondition(x.condition),
          squadKey: squads.some(q => q.key === x.squadKey) || x.squadKey === 'L' ? x.squadKey : '',
          fixedMemberId: x.fixedMemberId ?? null,
          buddyTeam: x.buddyTeam ?? null,
          note: (x.note ?? '').slice(0, 512),
          dlcIds: (x.dlcIds ?? []).filter(d => master.dlcs.has(d)),
        }
      }),
    }
  })
}

/** Neue Max-Überschreitungen gegenüber dem bisherigen Stand (ohne „Slotlimits überschreiben“, ME-11) */
function limitErrors(base: readonly GroupDef[], next: readonly GroupDef[], master: MissionMaster): string[] {
  const active = (gs: readonly GroupDef[]) => gs.filter(g => g.mode !== 'off')
  const before = new Set(checkLimits(active(base), master.limits, master.roleName).filter(v => v.max).map(v => v.key))
  return checkLimits(active(next), master.limits, master.roleName).filter(v => v.max && !before.has(v.key)).map(v => v.text)
}

export interface SlotEditInput {
  groups: StoredGroup[]
  limitsOverridden: boolean
  /** „Ohne Genehmigung“ (Spezialevent); fehlt es, bleibt der bisherige Stand */
  limitsFree?: boolean
  /** Ankündigung im Discord (bis Phase 9 nur im Missionsverlauf) */
  announce: boolean
  /** Kommentar für die Genehmigung (nur wenn die Änderung eine braucht); leer = bisheriger Kommentar bleibt */
  approvalNote?: string
}

/** Länge des Kommentars zur Genehmigung */
export const APPROVAL_NOTE_MAX = 1000

/** Vorschau „Prüfen & speichern“ (ME-20): was ändert sich, wer ist betroffen, braucht es eine Genehmigung? */
export async function previewSlotEdit(db: Database, v: Viewer, missionId: number, input: SlotEditInput) {
  return withMission(db, missionId, async (c) => {
    requireManage(c, v)
    return reviewOf(c, v, input)
  })
}

/** Wirksame Limit-Einstellung: „Ohne Genehmigung“ schließt das Überschreiben ein; Offduty (WUN-41): nur Hinweis */
function limitMode(c: Ctx, input: SlotEditInput) {
  if (limitsAdvisory(c.st.m.type)) return { free: false, overridden: false, advisory: true }
  const free = input.limitsFree ?? c.st.m.limitsFree
  return { free, overridden: input.limitsOverridden || free, advisory: false }
}

async function reviewOf(c: Ctx, v: Viewer, input: SlotEditInput) {
  const lm = limitMode(c, input)
  // Überschreiten und Spezialevent darf jede Leitung umschalten; echte Verstöße gehen über approvalIssues zur Genehmigung
  const next = sanitizeGroups(input.groups, c.master)
  const names = await memberNames(c.tx, Object.values(c.st.assignment))
  const rv = editReview(c.st.groups, c.st.assignment, next, {
    roleName: c.master.roleName,
    areaName: c.master.areaName,
    memberName: id => names.get(id) ?? 'Ehemaliges Mitglied',
    heading: c.st.m.title,
  })
  const limits = lm.overridden || lm.advisory ? [] : limitErrors(c.st.groups, next, c.master)
  // Wer selbst genehmigen darf, schaltet „Ohne Genehmigung“ ohne Genehmigungsschritt ein
  const selfFree = lm.free && !c.st.m.limitsFree && v.permissions.includes('mission.approve') && !!c.st.approval
  const st = { ...c.st, groups: next as MissionState['groups'], m: { ...c.st.m, limitsOverridden: lm.overridden, limitsFree: lm.free } }
  if (selfFree) st.approval = { ...c.st.approval!, approvedKeys: [...c.st.approval!.approvedKeys, LIMITS_FREE_KEY] }
  const after = missionPending(st, c.master)
  /* Neu gesetzte feste Inhaber: wer beim Speichern eingeteilt bzw. verdrängt wird */
  const before = new Map(c.st.groups.flatMap(g => g.slots).filter(x => x.id).map(x => [x.id!, x.fixedMemberId]))
  const moves: string[] = []
  const holders = [...new Set(next.flatMap(g => g.slots.map(x => x.fixedMemberId)).filter((x): x is number => !!x))]
  const hn = await memberNames(c.tx, holders)
  for (const g of next) {
    if (g.mode === 'off') continue
    g.slots.forEach((x) => {
      if (!x.fixedMemberId || (x.id && before.get(x.id) === x.fixedMemberId)) return
      const occ = x.id ? Object.entries(c.st.assignment).find(([k]) => c.st.slotIdOf.get(k) === x.id)?.[1] ?? null : null
      if (occ === x.fixedMemberId) return
      const label = `${groupShortName(g.name)} – ${c.master.roleName(x.roleId)}`
      moves.push(`${hn.get(x.fixedMemberId) ?? 'Mitglied'} wird fest auf ${label} eingeteilt${occ ? ` (statt ${names.get(occ) ?? 'Ehemaliges Mitglied'})` : ''}.`)
    })
  }
  // Offduty: Verstöße gegen Begrenzungen nur zur Info in der Vorschau
  const limitHints = lm.advisory ? checkLimits(next.filter(g => g.mode !== 'off'), c.master.limits, c.master.roleName).map(w => w.text) : []
  return { next, review: rv, fixedMoves: moves, limitErrors: limits, limitHints, needsApproval: after.pending, approvalIssues: after.fresh.map(i => i.text), limits: lm, selfFree }
}

/**
 * Neu gesetzter „Fester Inhaber“ sitzt nach dem Speichern auch im Slot: wer dort saß, wird verdrängt, und der
 * Inhaber verlässt einen anderen Slot dieser Mission. Unveränderte feste Inhaber bleiben, wie sie sind
 * (z. B. wenn der Zeus bewusst jemand anderen eingeteilt hat).
 */
async function placeFixedHolders(c: Ctx, v: Viewer) {
  const before = new Map(c.st.groups.flatMap(g => g.slots).filter(x => x.id).map(x => [x.id!, x.fixedMemberId]))
  c.st = (await loadMissionState(c.tx, c.st.m.id))!
  for (const g of c.st.groups) {
    if (g.mode === 'off') continue
    for (const [i, x] of g.slots.entries()) {
      const holder = x.fixedMemberId
      if (!holder || (x.id && before.get(x.id) === holder)) continue
      const key = slotKey(g.key, i)
      const prev = c.st.assignment[key] ?? null
      if (prev === holder) continue
      const [m] = await c.tx.select({ discharged: s.member.dischargedOn }).from(s.member).where(eq(s.member.id, holder))
      if (!m || m.discharged) continue
      if (prev !== null) {
        await removeAssignment(c, prev)
        await log(c, { action: 'displaced', key, memberId: prev, actorId: v.id })
        await notifySlot(c, 'person.slotRemoved', prev, { slot: slotLabel(c, key), von: v.callsign })
      }
      await removeAssignment(c, holder)
      await insertAssignment(c, key, holder, { by: v.id, zeus: true })
      await ensureYes(c, holder)
      await log(c, { action: 'zeus_assign', key, memberId: holder, previousMemberId: prev, actorId: v.id })
      if (holder !== v.id) await notifySlot(c, 'person.slotAssigned', holder, { slot: slotLabel(c, key), von: v.callsign })
    }
  }
}

/** Slotliste im Zeus-Modus speichern (ME-19 bis ME-21) */
export async function saveSlotEdit(db: Database, v: Viewer, missionId: number, input: SlotEditInput, now = new Date()) {
  return withMission(db, missionId, async (c) => {
    requireManage(c, v)
    if (c.st.m.status === 'ended' || c.st.m.status === 'cancelled') throw new ServiceError('Die Mission ist abgeschlossen.', 409)
    const r = await reviewOf(c, v, input)
    if (r.limitErrors.length) throw new ServiceError(`Begrenzung überschritten: ${r.limitErrors.join('; ')}`, 409)
    // Neue oder geänderte feste Inhaber brauchen eine Freigabe für die Rolle (ohne „Ohne Freigabe einteilen“)
    const fixedBefore = new Map(c.st.groups.flatMap(g => g.slots).filter(x => x.id).map(x => [x.id!, `${x.fixedMemberId}:${x.roleId}`]))
    await requireUnlockToAssign(c, v, r.next.filter(g => g.mode !== 'off').flatMap(g => g.slots)
      .filter(x => x.fixedMemberId && !(x.id && fixedBefore.get(x.id) === `${x.fixedMemberId}:${x.roleId}`))
      .map(x => ({ memberId: x.fixedMemberId!, roleId: x.roleId })))
    await saveSlotList(c.tx, { missionId }, r.next)
    // Discord „Slots geöffnet“: neue Slots in sichtbaren Teams und Teams, die erst jetzt sichtbar werden
    if (c.st.m.status === 'published') {
      const visible = (g: { mode: string, isOpen?: boolean }) => g.mode === 'on' || (g.mode === 'on_demand' && !!g.isOpen)
      const opened = r.next.filter(visible).map((g) => {
        const before = c.st.groups.find(x => (g.id && x.id === g.id) || x.key === g.key)
        const wasVisible = !!before && visible(before)
        const known = new Set((before?.slots ?? []).map(x => x.id).filter(Boolean))
        const fresh = wasVisible ? g.slots.filter(x => !x.id || !known.has(x.id)) : g.slots.filter(x => !x.fixedMemberId)
        return { group: groupShortName(g.name), roles: fresh.map(x => c.master.roleName(x.roleId)) }
      })
      await queueSlotsOpened(c.tx, missionId, opened, c.now)
    }
    const note = (input.approvalNote ?? '').trim().slice(0, APPROVAL_NOTE_MAX)
    // Kommentar gilt nur, solange etwas auf Genehmigung wartet
    const noteSet = r.needsApproval ? (note ? { approvalNote: note, approvalNoteById: v.id } : {}) : { approvalNote: '', approvalNoteById: null }
    await c.tx.update(s.mission).set({ limitsOverridden: r.limits.overridden, limitsFree: r.limits.free, changedById: v.id, ...noteSet }).where(eq(s.mission.id, missionId))
    if (r.selfFree) {
      await c.tx.update(s.missionApproval).set({ approvedKeys: [...c.st.approval!.approvedKeys, LIMITS_FREE_KEY] }).where(eq(s.missionApproval.missionId, missionId))
    }
    if (r.limits.free !== c.st.m.limitsFree) {
      await missionLog(c, 'slots_changed', r.limits.free
        ? `${v.callsign} hat „Spezialevent ohne Slotlimits“ eingeschaltet${r.selfFree ? ' (selbst genehmigt)' : ''}.`
        : `${v.callsign} hat „Spezialevent ohne Slotlimits“ ausgeschaltet.`, v.id)
    }
    const items = reviewLogItems(r.review)
    if (r.needsApproval && note) items.push(`Kommentar zur Genehmigung: „${note}“`)
    if (items.length) await missionLog(c, 'slots_changed', `${v.callsign} hat die Slotliste geändert${input.announce && r.review.announcement ? ' · im Discord angekündigt' : ''}:`, v.id, items)
    if (input.announce && r.review.announcement) await missionLog(c, 'announcement', r.review.announcement, v.id)
    for (const d of r.review.deleted) if (d.occupant !== null) await log(c, { action: 'slot_changed', memberId: d.occupant, actorId: v.id })
    // Gruppe auf „Aus“: Besetzung austragen, Protokoll nennt den Slot (Stand vor dem Speichern)
    for (const d of r.review.switchedOff) {
      const key = Object.entries(c.st.assignment).find(([, m]) => m === d.occupant)?.[0] ?? null
      await log(c, { action: 'group_off', key, memberId: d.occupant, actorId: v.id })
      await removeAssignment(c, d.occupant!)
    }
    // „Im Discord ankündigen“: jede betroffene Person bekommt ihre Änderung (Vorlage „Slot geändert“)
    if (input.announce && r.review.announcement) {
      const items = [
        ...r.review.changed.map(x => ({ who: x.occupant!, slot: x.label, text: `${x.change}, du bleibst eingetragen` })),
        ...r.review.deleted.filter(x => x.occupant !== null).map(x => ({ who: x.occupant!, slot: x.label, text: 'Der Slot entfällt. Bitte such dir einen neuen Slot.' })),
        ...r.review.switchedOff.map(x => ({ who: x.occupant!, slot: x.label, text: 'Das Team wurde ausgeschaltet. Bitte such dir einen neuen Slot.' })),
      ]
      for (const it of items) await notifySlot(c, 'person.slotChanged', it.who, { slot: it.slot, aenderung: it.text, von: v.callsign })
    }
    await placeFixedHolders(c, v)
    // Ausgeschaltete Teams: auch Gäste austragen
    for (const g of c.st.groups.filter(x => x.mode === 'off')) {
      for (const i of g.slots.keys()) await dropGuest(c, slotKey(g.key, i), v.id, ' (Team ausgeschaltet)')
    }
    return { needsApproval: r.needsApproval, announcement: input.announce ? r.review.announcement : '' }
  }, now)
}

/* ------------------------------------------------------------------ Genehmigung */

function snapshotOf(st: MissionState): GroupDef[] {
  return cloneGroups(st.groups)
}

export async function approveMission(db: Database, v: Viewer, missionId: number, now = new Date()) {
  if (!v.permissions.includes('mission.approve')) throw new ServiceError('Keine Berechtigung zum Genehmigen.', 403)
  return withMission(db, missionId, async (c) => {
    const ps = missionPending(c.st, c.master)
    if (!ps.pending && c.st.m.status !== 'pending_approval') throw new ServiceError('Es gibt nichts zu genehmigen.', 409)
    const keys = ps.issues.map(i => i.key)
    await c.tx.insert(s.missionApproval).values({ missionId, snapshot: snapshotOf(c.st), approvedKeys: keys, approvedById: v.id, approvedAt: c.now })
      .onDuplicateKeyUpdate({ set: { snapshot: snapshotOf(c.st), approvedKeys: keys, approvedById: v.id, approvedAt: c.now } })
    if (c.st.m.status === 'pending_approval') {
      await c.tx.update(s.mission).set({ status: 'published', publishedAt: c.now }).where(eq(s.mission.id, missionId))
      c.holds = true
      await missionLog(c, 'published', 'Mission veröffentlicht.', v.id)
    }
    await c.tx.update(s.mission).set({ approvalNote: '', approvalNoteById: null }).where(eq(s.mission.id, missionId))
    const note = c.st.m.approvalNote ? [`Kommentar: „${c.st.m.approvalNote}“`] : []
    await missionLog(c, 'approved', `${v.callsign} hat genehmigt.`, v.id, [...ps.fresh.map(i => i.text), ...note])
  }, now)
}

/**
 * Ablehnen mit Begründung (ME-16): Eine nie genehmigte Mission geht an den Ersteller zurück, sonst wird die
 * Slotliste auf den zuletzt genehmigten Stand zurückgesetzt.
 */
export async function rejectMission(db: Database, v: Viewer, missionId: number, reason: string, now = new Date()) {
  if (!v.permissions.includes('mission.approve')) throw new ServiceError('Keine Berechtigung zum Ablehnen.', 403)
  const why = reason.trim().slice(0, 1000)
  if (!why) throw new ServiceError('Bitte begründe die Ablehnung.', 400)
  return withMission(db, missionId, async (c) => {
    await c.tx.insert(s.missionRejection).values({ missionId, reason: why, rejectedById: v.id, rejectedAt: c.now })
    await c.tx.update(s.mission).set({ approvalNote: '', approvalNoteById: null }).where(eq(s.mission.id, missionId))
    if (!c.st.approval) {
      await c.tx.update(s.mission).set({ status: 'rejected' }).where(eq(s.mission.id, missionId))
      await missionLog(c, 'rejected', `${v.callsign} hat abgelehnt: „${why}“ – zurück an den Ersteller.`, v.id)
      return { reset: false }
    }
    const snap = c.st.approval.snapshot as StoredGroup[]
    await saveSlotList(c.tx, { missionId }, sanitizeGroups(snap, c.master))
    // Noch nicht genehmigtes „Ohne Genehmigung“ fällt mit zurück
    if (c.st.m.limitsFree && !c.st.approval.approvedKeys.includes(LIMITS_FREE_KEY)) {
      await c.tx.update(s.mission).set({ limitsFree: false }).where(eq(s.mission.id, missionId))
    }
    await missionLog(c, 'reset', `${v.callsign} hat eine Änderung abgelehnt („${why}“) – Slotliste auf den genehmigten Stand zurückgesetzt.`, v.id)
    return { reset: true }
  }, now)
}

/**
 * Kommentar zur Genehmigung nachträglich setzen oder ändern (Leitung der Mission), solange sie auf Genehmigung wartet,
 * z. B. warum eine Begrenzung missachtet werden soll.
 */
export async function setApprovalNote(db: Database, v: Viewer, missionId: number, raw: string, now = new Date()) {
  return withMission(db, missionId, async (c) => {
    requireManage(c, v)
    const pending = c.st.m.status === 'pending_approval' || missionPending(c.st, c.master).pending
    if (!pending) throw new ServiceError('Die Mission wartet nicht auf Genehmigung.', 409)
    const note = raw.trim().slice(0, APPROVAL_NOTE_MAX)
    await c.tx.update(s.mission).set({ approvalNote: note, approvalNoteById: note ? v.id : null }).where(eq(s.mission.id, missionId))
    await missionLog(c, 'details', note ? `${v.callsign} hat den Kommentar zur Genehmigung geändert: „${note}“` : `${v.callsign} hat den Kommentar zur Genehmigung entfernt.`, v.id)
    return { note }
  }, now)
}

/* ------------------------------------------------------------------ Vorzeitig beenden, abbrechen */

export interface EndInput {
  /** Abgebrochen statt regulär (früher) beendet */
  aborted: boolean
  /** Grund, optional */
  reason: string
  /** Stunden bei Abbruch (Vorschlag für den AAR) */
  hours: AbortHours | null
}

/**
 * Mission jetzt beenden: früher fertig, pünktlich, überzogen oder abgebrochen. Das Ende wird auf jetzt gesetzt, das
 * geplante Ende bleibt in `plannedEndsAt`, `closedAt` schließt die Mission ab; damit öffnet der AAR sofort, und die
 * Frist läuft ab dem tatsächlichen Ende. Seit 09.12.2026 auch nach dem geplanten Ende (Überziehung), weil die Leitung
 * Missionen selbst beendet (Einstellung Missionen › Einstellungen › Missionsende).
 * Bei Abbruch merkt sich die Mission Grund und Stundenregel; beides lässt sich im AAR noch ändern.
 */
export async function endMission(db: Database, v: Viewer, missionId: number, input: EndInput, now = new Date()) {
  return withMission(db, missionId, async (c) => {
    if (!canManageMission(c.st, { memberId: v.id, permissions: v.permissions })) {
      throw new ServiceError('Beenden dürfen Hauptzeus, Missionsbauer und „Alle Missionen verwalten“.', 403)
    }
    if (!canEndEarly(c.st.m, c.now)) {
      throw new ServiceError(c.now < c.st.m.startsAt ? 'Die Mission hat noch nicht begonnen.' : 'Die Mission ist schon beendet.', 409)
    }
    const type = c.st.m.type as EventType
    const options = abortHoursFor(type).map(x => x.key as AbortHours)
    const reason = input.reason.trim().slice(0, 512)
    let hours: AbortHours | null = null
    if (input.aborted && options.length) {
      if (!input.hours || !options.includes(input.hours)) throw new ServiceError('Bitte wählen, wie die Stunden gutgeschrieben werden.', 400)
      hours = input.hours
    }
    else if (input.aborted) {
      hours = 'none' // Offduty: ohnehin keine Zeiten
    }
    const end = endInstant(c.now)
    const over = overtimeMinutes(c.st.m, c.now)
    await c.tx.update(s.mission).set({
      endsAt: end,
      closedAt: end,
      plannedEndsAt: c.st.m.plannedEndsAt ?? c.st.m.endsAt,
      abortedAt: input.aborted ? end : null,
      abortReason: input.aborted ? reason : '',
      abortHours: hours,
      changedById: v.id,
    }).where(eq(s.mission.id, missionId))
    const text = input.aborted
      ? `${v.callsign} hat die Mission abgebrochen${reason ? `: „${reason}“` : ''}.${options.length && hours ? ` Stunden: ${abortHoursLabel(hours)}.` : ''}`
      : c.now < c.st.m.endsAt
        ? `${v.callsign} hat die Mission vorzeitig beendet.`
        : `${v.callsign} hat die Mission beendet${over ? ` (${overrunText(over)} überzogen)` : ''}.`
    await missionLog(c, 'ended', text, v.id)
    await freezeMissionArms(c.tx, missionId)
    await c.tx.insert(s.auditLog).values({ actorId: v.id, action: input.aborted ? 'mission.abort' : 'mission.end', entity: 'mission', entityId: String(missionId), data: { plannedEndsAt: c.st.m.endsAt, endsAt: end, hours, reason } })
    return { endsAt: end }
  }, now)
}

/** „1:05 Std.“ bzw. „23 Min.“ */
function overrunText(min: number): string {
  return min >= 60 ? `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')} Std.` : `${min} Min.`
}

/**
 * Missionsende automatisch (Job `missions:close` im Minutentakt): Ist „Automatisch abschließen“ unter
 * Missionen › Einstellungen an, schließt das Portal veröffentlichte Missionen X Minuten nach dem geplanten Ende ab.
 * Das Ende (`endsAt`) bleibt das geplante; `closedAt` ist der Zeitpunkt laut Einstellung. Ist die Einstellung aus,
 * beendet nur die Leitung („Mission beenden“).
 */
export async function closeMissionsDue(db: Database, now = new Date()): Promise<number[]> {
  const st = await loadMissionSettings(db)
  if (!st.autoClose) return []
  const open = await db.select({ id: s.mission.id, status: s.mission.status, startsAt: s.mission.startsAt, endsAt: s.mission.endsAt, closedAt: s.mission.closedAt })
    .from(s.mission)
    .where(and(eq(s.mission.status, 'published'), isNull(s.mission.closedAt), lte(s.mission.endsAt, now)))
  const closed: number[] = []
  for (const m of open) {
    const at = autoCloseAt(m, st)
    if (!at || at > now) continue
    await db.update(s.mission).set({ closedAt: at }).where(and(eq(s.mission.id, m.id), isNull(s.mission.closedAt)))
    await db.insert(s.missionLog).values({ missionId: m.id, kind: 'ended', text: 'Das Portal hat die Mission automatisch abgeschlossen.', actorId: null, at: now })
    await freezeMissionArms(db, m.id)
    closed.push(m.id)
  }
  return closed
}

/* ------------------------------------------------------------------ Briefing */

/**
 * `builder`: Feature-Schalter briefing.builder gilt für die Person. Bausteine (WUN-62) speichert nur, wer ihn hat;
 * ein im Baukasten gebautes Briefing lässt sich nicht mit dem alten Editor überschreiben (die Bausteine gingen sonst
 * verloren). Fehler der Prüfliste (z. B. Hauptevent ohne Auftrag) sperren das Speichern.
 */
/**
 * Änderungsgrund (FED-15): optional, steht mit den erkannten Änderungen im Missionsverlauf. Speichert jemand anderes
 * als der Hauptzeus, bekommt der Hauptzeus (ohne Hauptzeus der Missionsbauer) eine Nachricht in die Glocke.
 */
export async function saveBriefing(db: Database, v: Viewer, missionId: number, data: unknown, now = new Date(), opts: { builder?: boolean, reason?: string } = {}) {
  return withMission(db, missionId, async (c) => {
    const may = canManageMission(c.st, { memberId: v.id, permissions: v.permissions }) || (c.st.m.status === 'ended' && v.permissions.includes('event.edit'))
    if (!may) throw new ServiceError('Briefing bearbeiten dürfen Zeus, Missionsbauer und „Alle Missionen verwalten“.', 403)
    const mapErrors = [...briefingMapErrors((data as { map?: unknown } | null)?.map), ...briefingReadingErrors((data as { reading?: unknown } | null)?.reading)]
    if (mapErrors.length) throw new ServiceError(mapErrors.join(' '), 400)
    const hasBlocks = Array.isArray((data as { blocks?: unknown } | null)?.blocks)
    if (hasBlocks && !opts.builder) throw new ServiceError('Der Briefing-Baukasten ist für dich noch nicht freigeschaltet.', 403)
    const [cur] = await c.tx.select({ data: s.briefing.data }).from(s.briefing).where(eq(s.briefing.missionId, missionId))
    if (!hasBlocks && Array.isArray((cur?.data as { blocks?: unknown } | undefined)?.blocks)) throw new ServiceError('Dieses Briefing ist im Baukasten gebaut und lässt sich nur dort bearbeiten.', 409)
    const b = normalizeBriefing(data)
    if (b.blocks) {
      const errors = briefingIssues(b.blocks, { type: c.st.m.type }).filter(i => i.level === 'error')
      if (errors.length) throw new ServiceError(errors.map(e => e.text).join(' '), 400)
    }
    await c.tx.insert(s.briefing).values({ missionId, data: b as unknown as Record<string, unknown>, updatedById: v.id })
      .onDuplicateKeyUpdate({ set: { data: b as unknown as Record<string, unknown>, updatedById: v.id } })
    const reason = cleanBriefingReason(opts.reason)
    const prev = cur ? normalizeBriefing(cur.data) : null
    const vids = [...new Set([prev, b].flatMap(x => x?.blocks ?? []).flatMap(bl => bl.d.vehicles ?? []).map(x => x.vid).filter((x): x is number => x != null))]
    const vnames = new Map(vids.length ? (await c.tx.select({ id: s.catalogVehicle.id, name: s.catalogVehicle.name }).from(s.catalogVehicle).where(inArray(s.catalogVehicle.id, vids))).map(r => [r.id, r.name] as const) : [])
    const items = briefingChangeItems(prev, b, vnames)
    await missionLog(c, 'briefing', `${v.callsign} hat das Briefing ${cur ? 'aktualisiert' : 'angelegt'}${reason ? ` – Grund: „${reason}“` : '.'}`, v.id, items.length ? items : null)
    const head = c.st.zeusIds[0] ?? c.st.m.builderId
    if (cur && head && head !== v.id && (reason || items.length)) {
      await notifyMembers(c.tx, [head], {
        title: `Briefing geändert: ${c.st.m.title}`,
        body: [`${v.callsign} hat das Briefing deiner Mission geändert.`, reason ? `Grund: ${reason}` : 'Ohne Angabe eines Grundes.', ...items.map(i => `• ${i}`)].join('\n'),
        link: `/portal/missionen/${missionId}?tab=brief`,
      }, c.now)
    }
  }, now)
}

/** Belegung als Schlüssel → Mitglied (für Tests und Vorschau) */
export function assignmentOf(st: MissionState): Assignment {
  return { ...st.assignment }
}
