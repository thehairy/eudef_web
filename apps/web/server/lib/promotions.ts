/**
 * Beförderungen (Phase 7, ZR-07 bis ZR-17, AA-12, AA-13, DO-15, DO-24): Stand je Person, sofort befördern,
 * vormerken und aussprechen, Vorschläge aus dem AAR und ihre Freigabe, Rangsperren.
 */
import { and, asc, desc, eq, inArray, isNull, schema as s, sql } from '@eudef/db'
import {
  type AreaInfo, berlinDate, type CalcRules, DEFAULT_PROMOTION_AREA_LABELS, type PromotionAreaKey, type PromotionAreaLabels, type CareerRuleInput, countedEvents, type NextRankRow, type PromotionHours,
  type PromotionInfo, type PromotionKind, promotionKindError, promotionRecordText, type PromotionRule, type RankLockState, rankLockState,
} from '@eudef/domain'
import { announcePromotion } from './discord-announce.ts'
import { creditedParticipations } from './aar-credit.ts'
import { calcOr } from './calc-rules.ts'
import { creditPromotion } from './credits-sources.ts'
import { accountsOf } from './hours.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { notifyMembers } from './notifications.ts'
import { logRankChange } from './rank-log.ts'
import { logRecord } from './records.ts'
import { type Db, loadRanks, type RankTable, today } from './people.ts'

/* ------------------------------------------------------------------ Ø Missionsdauer (ZR-09) */

/** Ø Missionsdauer nach der Rechenregel „Beförderung“ (ohne `calc` die Version, die gerade zählt) */
export async function missionAverage(db: Db, calc?: CalcRules) {
  const [rows, C] = await Promise.all([
    db.select({ type: s.operation.type, durationHours: s.operation.durationHours, offDutyCounted: s.operation.offDutyCounted }).from(s.operation),
    calcOr(db, calc),
  ])
  return C.promotion.missionStats(rows.map(r => ({ type: r.type, durationHours: r.durationHours == null ? null : Number(r.durationHours), offDutyCounted: r.offDutyCounted })))
}

/** Setting mit den IDs der Bereiche der Voraussetzungen; wird beim Speichern in 06.2 festgehalten, damit ein neues Kürzel die Zuordnung nicht verliert */
export const PROMOTION_AREAS_SETTING = 'promotionAreas'

export type PromotionAreas = Record<PromotionAreaKey, number | null>

/**
 * Bereiche der Voraussetzungen: KI, Führung, Zugführung, Missionsunterstützung. Zuerst die festgehaltene Zuordnung
 * (`pinned`, siehe PROMOTION_AREAS_SETTING), dann das Kürzel aus der Demo, zuletzt die Position wie in der Demo.
 */
export function promotionAreas(areas: readonly (AreaInfo & { code: string })[], pinned?: Partial<Record<PromotionAreaKey, number | null>> | null): PromotionAreas {
  const by = (key: PromotionAreaKey, code: string, idx: number) => {
    const p = pinned?.[key]
    if (p != null && areas.some(a => a.id === p)) return p
    return areas.find(a => a.code.toLowerCase() === code.toLowerCase())?.id ?? areas[idx]?.id ?? null
  }
  return { ki: by('ki', 'KI', 0), lead: by('lead', 'Fhr', 2), platoonLead: by('platoonLead', 'ZgF', 3), missionSupport: by('missionSupport', 'MSupp', 8) }
}

/** Kürzel und Namen der Bereiche der Voraussetzungen, wie in 06.2 gepflegt */
export function promotionAreaLabels(areas: readonly (AreaInfo & { code: string, name: string })[], ids: PromotionAreas): PromotionAreaLabels {
  const of = (key: PromotionAreaKey) => {
    const a = areas.find(x => x.id === ids[key])
    return a ? { code: a.code, name: a.name } : DEFAULT_PROMOTION_AREA_LABELS[key]
  }
  return { ki: of('ki'), lead: of('lead'), platoonLead: of('platoonLead'), missionSupport: of('missionSupport') }
}

/** Nur die Bezeichnungen (06.4 Ränge, 05 Lexikon), ohne die übrigen Stammdaten */
export async function loadPromotionAreaLabels(db: Db): Promise<PromotionAreaLabels> {
  const [areas, pinned] = await Promise.all([
    db.select({ id: s.area.id, code: s.area.code, name: s.area.name }).from(s.area).orderBy(asc(s.area.sort)),
    db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, PROMOTION_AREAS_SETTING)),
  ])
  const list = areas.map(a => ({ ...a, transfers: [] }))
  const p = pinned[0]?.value
  return promotionAreaLabels(list, promotionAreas(list, p && typeof p === 'object' ? p as Partial<PromotionAreas> : null))
}

async function rankRows(db: Db) {
  const rows = await db.select().from(s.rank)
  return new Map(rows.map(r => [r.id, r]))
}

export function nextRankRow(r: typeof s.rank.$inferSelect | undefined): NextRankRow | null {
  if (!r) return null
  return {
    name: r.name,
    kiHours: Number(r.kiHours),
    kiTotalHours: Number(r.kiTotalHours),
    leadHours: Number(r.leadHours),
    platoonLeadHours: Number(r.platoonLeadHours),
    missionSupportHours: Number(r.missionSupportHours),
    minTimeFactor: r.minTimeFactor == null ? null : Number(r.minTimeFactor),
    fixedMinDays: r.fixedMinDays,
    fixedRegularDays: r.fixedRegularDays,
    appointment: r.appointment,
    extraRequirement: r.extraRequirement,
    func: r.func,
  }
}

export async function rankLocksOf(db: Db, memberIds: number[]) {
  if (!memberIds.length) return []
  return db.select().from(s.rankLock).where(inArray(s.rankLock.memberId, memberIds))
}

/** Eingaben für den Beförderungsstand; das AAR rechnet damit auf dem Client die Gutschrift der Mission ein */
export interface PromotionInput {
  memberId: number
  rankId: number | null
  rank: string
  track: string
  nextRankId: number | null
  next: NextRankRow | null
  hours: PromotionHours
  lastPromotionOn: string | null
  lock: RankLockState
  /** Anwärter-Bewertung (AAR Schritt 7): gewertete Events seit der letzten Beförderung, gefordert laut aktuellem Rang */
  candidate?: { have: number, need: number } | null
}

/**
 * Stand für mehrere Personen. +KI = KI-Anteil der Teilnahmen nach dem Stichtag (ohne zurückgehaltene Stunden),
 * ΣKI, Führung, Zugführung und Missionsunterstützung aus dem Stundenkonto. Ohne `calc` mit den Versionen der
 * Rechenregeln, die gerade zählen; `calc` im Ergebnis gehört zu `evaluatePromotion`.
 */
export async function promotionInputs(db: Db, memberIds: number[], now = new Date(), ranks?: RankTable, calc?: CalcRules) {
  const C = await calcOr(db, calc)
  const R = ranks ?? await loadRanks(db)
  const [rows, people, { master, accounts }, locks, avg] = await Promise.all([
    rankRows(db),
    memberIds.length ? db.select({ id: s.member.id, rankId: s.member.rankId, lastPromotionOn: s.member.lastPromotionOn }).from(s.member).where(inArray(s.member.id, memberIds)) : [],
    accountsOf(db, memberIds, C),
    rankLocksOf(db, memberIds),
    missionAverage(db, C),
  ])
  const areas = promotionAreas(master.areas, master.promotionAreaIds)
  const labels = promotionAreaLabels(master.areas, areas)
  const parts = await creditedParticipations(db, memberIds, now, { calc: C })
  /* Anwärter-Bewertung: Ränge mit geforderter Anzahl gewerteter Events */
  const candidateNeed = new Map((await db.select({ id: s.rank.id, form: s.rank.candidateForm, events: s.rank.candidateEvents }).from(s.rank))
    .filter(r => r.form !== 'none' && r.events).map(r => [r.id, r.events!]))
  const candidateIds = people.filter(p => p.rankId != null && candidateNeed.has(p.rankId)).map(p => p.id)
  const verdicts = candidateIds.length
    ? await db.select({ candidateId: s.candidateVerdict.candidateId, counts: s.candidateVerdict.counts, date: s.operation.date })
        .from(s.candidateVerdict).innerJoin(s.aar, eq(s.aar.id, s.candidateVerdict.aarId)).innerJoin(s.operation, eq(s.operation.id, s.aar.operationId))
        .where(inArray(s.candidateVerdict.candidateId, candidateIds))
    : []
  const out = new Map<number, PromotionInput>()
  for (const p of people) {
    const acc = accounts.get(p.id)
    const h = (id: number | null) => (id != null ? acc?.get(id)?.operation ?? 0 : 0)
    const step = C.promotion.step({
      lastPromotionOn: p.lastPromotionOn,
      participations: parts.filter(y => y.memberId === p.id),
      areas: master.areas,
      kiAreaId: areas.ki,
      distribute: C.hours.distribute,
    })
    const cur = p.rankId ? R.byId.get(p.rankId) : null
    const nx = R.next(p.rankId)
    out.set(p.id, {
      memberId: p.id,
      rankId: p.rankId,
      rank: cur?.name ?? '—',
      track: cur?.trackName ?? '—',
      nextRankId: nx?.id ?? null,
      next: nx ? nextRankRow(rows.get(nx.id)) : null,
      hours: { step, ki: h(areas.ki), lead: h(areas.lead), platoonLead: h(areas.platoonLead), missionSupport: h(areas.missionSupport) },
      lastPromotionOn: p.lastPromotionOn,
      lock: rankLockState(locks.filter(l => l.memberId === p.id).map(l => ({ until: l.until.getTime(), noEarly: l.noEarly, lastPromotionOn: l.lastPromotionOn, revoked: !!l.revokedAt })), p.lastPromotionOn, now.getTime()),
      candidate: p.rankId != null && candidateNeed.has(p.rankId)
        ? { have: countedEvents(verdicts.filter(x => x.candidateId === p.id), p.lastPromotionOn), need: candidateNeed.get(p.rankId)! }
        : null,
    })
  }
  return { inputs: out, avg: avg.avg, areas, labels, master, calc: C }
}

/** Stand der nächsten Beförderung nach der Rechenregel `rule` (aus `promotionInputs(…).calc.promotion`) */
export function evaluatePromotion(input: PromotionInput, avg: number, now: Date, labels: PromotionAreaLabels | undefined, rule: PromotionRule): PromotionInfo & { rank: string, track: string, nextRankId: number | null } {
  const info = rule.info({ next: input.next, hours: input.hours, lastPromotionOn: input.lastPromotionOn, today: today(now), avgMissionHours: avg, lock: input.lock, dayOf: ms => berlinDate(new Date(ms)), labels, candidate: input.candidate, rankDays: rule.rankDays })
  return { ...info, rank: input.rank, track: input.track, nextRankId: input.nextRankId }
}

export async function promotionInfoOf(db: Db, memberId: number, now = new Date(), calc?: CalcRules) {
  const { inputs, avg, labels, calc: C } = await promotionInputs(db, [memberId], now, undefined, calc)
  const i = inputs.get(memberId)
  return i ? evaluatePromotion(i, avg, now, labels, C.promotion) : null
}

/* ------------------------------------------------------------------ Rang ändern (ZR-14, ZR-16) */

export interface PromoteInput {
  toRankId: number
  kind: PromotionKind
  reason: string
  /** Wirksam ab (auch rückwirkend), Standard heute */
  date?: string
  /** Text vor „: alt → neu“ (z. B. „Rücknahme der Degradierung“) */
  label?: string
  /** „durch X“; null = ohne */
  by?: string | null
  /** Kind des Akteneintrags (Standard: DEGRADIERUNG bzw. BEFÖRDERUNG) */
  /** Begründung für die Personalankündigung (nur Beförderungen) mit Verfasser; ohne Angabe ohne Begründung */
  announceReason?: { text: string, by: string | null }
}

/** Rang setzen und neuen Stichtag, Akteneintrag; prüft Richtung und Begründung */
/**
 * `announce`: Rangänderung in die Personalankündigung auf Discord stellen, wenn dort eingeschaltet: Beförderung oder
 * Degradierung nach `kind`, 'revert' = Rücknahme einer Degradierung. Ohne Angabe keine Ankündigung (Import, Korrekturen).
 */
export async function promote(db: Db, actor: Actor | null, memberId: number, input: PromoteInput, opts: { skipChecks?: boolean, announce?: boolean | 'revert' } = {}) {
  const ranks = await loadRanks(db)
  const [m] = await db.select({ id: s.member.id, rankId: s.member.rankId, dischargedOn: s.member.dischargedOn }).from(s.member).where(eq(s.member.id, memberId))
  if (!m) throw new ServiceError('Mitglied nicht gefunden.', 404)
  const to = ranks.byId.get(input.toRankId)
  if (!to) throw new ServiceError('Unbekannter Rang.', 400)
  const from = m.rankId ? ranks.byId.get(m.rankId) : null
  const reason = input.reason.trim()
  if (!opts.skipChecks) {
    const err = promotionKindError(input.kind, { reason, fromKey: from?.key ?? null, toKey: to.key, sameRank: m.rankId === to.id })
    if (err) throw new ServiceError(err, 400)
  }
  else if (m.rankId === to.id) return null
  const day = input.date ?? today()
  const setRank = async () => {
    await db.update(s.member).set({ rankId: to.id, lastPromotionOn: day }).where(eq(s.member.id, memberId))
    await logRankChange(db, memberId, m.rankId, to.id)
  }
  if (opts.announce && !m.dischargedOn) {
    // Regeln mit Rang-Bedingung, die jetzt greifen, auf Discord ankündigen (WUN-56)
    const { withRuleAnnouncements } = await import('./rule-unlocks.ts')
    await withRuleAnnouncements(db, [memberId], input.by ?? actor?.callsign ?? 'Portal', setRank)
  }
  else {
    await setRank()
  }
  const by = input.by === undefined ? actor?.callsign : input.by
  await logRecord(db, memberId, input.kind === 'demotion' ? 'DEGRADIERUNG' : 'BEFÖRDERUNG',
    promotionRecordText(input.kind, { from: from?.name ?? '—', to: to.name, reason, by: by ?? undefined, label: input.label }), actor, day)
  if (actor) await db.insert(s.auditLog).values({ actorId: actor.id, action: 'member.rank', entity: 'member', entityId: String(memberId), data: { from: from?.id ?? null, to: to.id, kind: input.kind } })
  // Punkteshop: Credits beim Erreichen eines höheren Rangs (einmal je Rang; nicht bei Rücknahme einer Degradierung)
  if (input.kind !== 'demotion' && opts.announce !== 'revert' && !m.dischargedOn && (!from || to.key > from.key)) await creditPromotion(db, memberId, to.id)
  // Systemnachricht im Benachrichtigungscenter (nicht bei Entlassenen)
  if (!m.dischargedOn) {
    await notifyMembers(db, [memberId], {
      title: input.kind === 'demotion' ? `Rangänderung: ${to.name}` : `Beförderung zum ${to.name}`,
      body: `Dein Rang wurde geändert: ${from?.name ?? '—'} → ${to.name}. Details stehen in deiner Dienstakte.`,
      link: '/portal/profil',
    })
  }
  if (opts.announce && !m.dischargedOn) {
    const [who] = await db.select({ callsign: s.member.callsign }).from(s.member).where(eq(s.member.id, memberId))
    const kind = opts.announce === 'revert' ? 'revert' : input.kind === 'demotion' ? 'demotion' : 'promotion'
    const why = kind === 'promotion' ? input.announceReason?.text.trim() : ''
    await announcePromotion(db, { memberId, callsign: who?.callsign ?? '—', from: from?.name ?? '—', to: to.name, kind, ...(why ? { reason: why, ...(input.announceReason?.by ? { reasonBy: input.announceReason.by } : {}) } : {}) })
  }
  return { from: from?.name ?? '—', to: to.name, fromRankId: from?.id ?? null }
}

/* ------------------------------------------------------------------ Vormerken und aussprechen (ZR-15, AA-13) */

export async function planPromotion(db: Db, actor: Actor, memberId: number, input: { toRankId: number, kind: PromotionKind, reason: string }) {
  const ranks = await loadRanks(db)
  const [m] = await db.select({ rankId: s.member.rankId }).from(s.member).where(eq(s.member.id, memberId))
  if (!m) throw new ServiceError('Mitglied nicht gefunden.', 404)
  const to = ranks.byId.get(input.toRankId)
  if (!to) throw new ServiceError('Unbekannter Rang.', 400)
  const from = m.rankId ? ranks.byId.get(m.rankId) : null
  const err = promotionKindError(input.kind, { reason: input.reason, fromKey: from?.key ?? null, toKey: to.key, sameRank: m.rankId === to.id })
  if (err) throw new ServiceError(err, 400)
  const [open] = await db.select({ id: s.promotionPlan.id }).from(s.promotionPlan).where(and(eq(s.promotionPlan.memberId, memberId), eq(s.promotionPlan.status, 'planned')))
  if (open) throw new ServiceError('Für diese Person ist schon eine Rangänderung vorgemerkt – erst zurückziehen.', 409)
  await db.insert(s.promotionPlan).values({ memberId, toRankId: to.id, kind: input.kind, reason: input.reason.trim().slice(0, 512), createdById: actor.id })
  return { to: to.name }
}

export async function withdrawPlan(db: Db, actor: Actor, planId: number) {
  const res = await db.update(s.promotionPlan).set({ status: 'withdrawn' }).where(and(eq(s.promotionPlan.id, planId), eq(s.promotionPlan.status, 'planned')))
  if (!res[0].affectedRows) throw new ServiceError('Keine offene Vormerkung gefunden.', 404)
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'promotion.withdraw', entity: 'promotion_plan', entityId: String(planId), data: {} })
}

/** Vorgemerkte Rangänderung aussprechen (Zeus bei der Mission oder „Jetzt aussprechen“) */
export async function pronouncePlan(db: Db, actor: Actor, planId: number, where: string, opts: { operationId?: number | null, date?: string, now?: Date } = {}) {
  const [q] = await db.select({ id: s.promotionPlan.id, memberId: s.promotionPlan.memberId, toRankId: s.promotionPlan.toRankId, kind: s.promotionPlan.kind, reason: s.promotionPlan.reason, status: s.promotionPlan.status, by: s.member.callsign })
    .from(s.promotionPlan).leftJoin(s.member, eq(s.member.id, s.promotionPlan.createdById)).where(eq(s.promotionPlan.id, planId))
  if (!q || q.status !== 'planned') throw new ServiceError('Keine offene Vormerkung gefunden.', 404)
  const now = opts.now ?? new Date()
  const res = await promote(db, null, q.memberId, {
    toRankId: q.toRankId,
    kind: q.kind,
    reason: `${q.reason ? `${q.reason} – ` : ''}vorgemerkt von ${q.by ?? '—'}, ausgesprochen ${where} durch ${actor.callsign}`,
    date: opts.date ?? today(now),
    by: null,
    announceReason: { text: q.reason ?? '', by: q.by },
  }, { skipChecks: true, announce: true })
  await db.update(s.promotionPlan).set({ status: 'pronounced', pronouncedAt: now, pronouncedById: actor.id, pronouncedOperationId: opts.operationId ?? null }).where(eq(s.promotionPlan.id, planId))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'promotion.pronounce', entity: 'promotion_plan', entityId: String(planId), data: { where } })
  return res
}

/* ------------------------------------------------------------------ Vorschläge aus dem AAR (AA-12, ZR-13) */

export async function requestPromotion(db: Db, actor: Actor, operationId: number, memberId: number, toRankId: number) {
  const [dup] = await db.select({ id: s.promotionRequest.id }).from(s.promotionRequest)
    .where(and(eq(s.promotionRequest.operationId, operationId), eq(s.promotionRequest.memberId, memberId), eq(s.promotionRequest.toRankId, toRankId), eq(s.promotionRequest.status, 'pending')))
  if (dup) return null
  const [m] = await db.select({ rankId: s.member.rankId }).from(s.member).where(eq(s.member.id, memberId))
  if (!m || m.rankId === toRankId) return null
  const [res] = await db.insert(s.promotionRequest).values({ operationId, memberId, fromRankId: m.rankId, toRankId, proposedById: actor.id })
  return (res as { insertId: number }).insertId
}

/** Freigeben oder ablehnen (promo.approve), Begründung optional */
export async function decidePromotion(db: Db, actor: Actor, requestId: number, approve: boolean, reason: string, now = new Date()) {
  const [q] = await db.select({ id: s.promotionRequest.id, memberId: s.promotionRequest.memberId, toRankId: s.promotionRequest.toRankId, status: s.promotionRequest.status, title: s.operation.title })
    .from(s.promotionRequest).leftJoin(s.operation, eq(s.operation.id, s.promotionRequest.operationId)).where(eq(s.promotionRequest.id, requestId))
  if (!q || q.status !== 'pending') throw new ServiceError('Kein offener Vorschlag gefunden.', 404)
  const why = reason.trim().slice(0, 512)
  await db.update(s.promotionRequest).set({ status: approve ? 'approved' : 'rejected', decidedById: actor.id, decidedAt: now, decisionReason: why }).where(eq(s.promotionRequest.id, requestId))
  if (approve) {
    await promote(db, null, q.memberId, {
      toRankId: q.toRankId,
      kind: 'regular',
      reason: `vorgeschlagen im AAR „${q.title ?? 'Einsatz'}“, freigegeben durch ${actor.callsign}${why ? ` – ${why}` : ''}`,
      date: today(now),
      by: null,
      announceReason: { text: why, by: actor.callsign },
    }, { skipChecks: true, announce: true })
  }
  await db.insert(s.auditLog).values({ actorId: actor.id, action: approve ? 'promotion.approve' : 'promotion.reject', entity: 'promotion_request', entityId: String(requestId), data: { reason: why } })
}

const fmtDay = (d: Date | string | null) => {
  if (!d) return ''
  const iso = typeof d === 'string' ? d : berlinDate(d)
  const [y, m, dd] = iso.split('-')
  return `${dd}.${m}.${y}`
}

/** Vorschläge mit Namen und Rängen; `operationId` = nur dieses Event, `status` = nur offene */
export async function promotionRequests(db: Db, opts: { operationId?: number, pendingOnly?: boolean } = {}) {
  const ranks = await loadRanks(db)
  const where = [opts.operationId ? eq(s.promotionRequest.operationId, opts.operationId) : undefined, opts.pendingOnly ? eq(s.promotionRequest.status, 'pending') : undefined].filter(Boolean)
  const proposer = sql<string>`(select callsign from member p where p.id = ${s.promotionRequest.proposedById})`
  const decider = sql<string>`(select callsign from member d where d.id = ${s.promotionRequest.decidedById})`
  const rows = await db.select({
    id: s.promotionRequest.id,
    operationId: s.promotionRequest.operationId,
    event: s.operation.title,
    missionId: s.operation.missionId,
    memberId: s.promotionRequest.memberId,
    name: s.member.callsign,
    fromRankId: s.promotionRequest.fromRankId,
    toRankId: s.promotionRequest.toRankId,
    status: s.promotionRequest.status,
    by: proposer,
    at: s.promotionRequest.proposedAt,
    decidedBy: decider,
    decidedAt: s.promotionRequest.decidedAt,
    reason: s.promotionRequest.decisionReason,
  }).from(s.promotionRequest)
    .innerJoin(s.member, eq(s.member.id, s.promotionRequest.memberId))
    .leftJoin(s.operation, eq(s.operation.id, s.promotionRequest.operationId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(s.promotionRequest.proposedAt), desc(s.promotionRequest.id))
  return rows.map(r => ({
    id: r.id,
    operationId: r.operationId,
    event: r.event ?? '',
    memberId: r.memberId,
    name: r.name,
    from: r.fromRankId ? ranks.byId.get(r.fromRankId)?.name ?? '—' : '—',
    to: ranks.byId.get(r.toRankId)?.name ?? '—',
    status: r.status,
    by: r.by ?? '—',
    at: fmtDay(r.at),
    decision: r.status === 'pending' ? '' : `${r.status === 'approved' ? 'Freigegeben' : 'Abgelehnt'} von ${r.decidedBy ?? '—'} am ${fmtDay(r.decidedAt)}${r.reason ? ` – ${r.reason}` : ''}`,
  }))
}

/** Offene Vormerkungen (Dashboard, Dossier, AAR) */
export async function promotionPlans(db: Db, opts: { memberId?: number } = {}) {
  const ranks = await loadRanks(db)
  const by = sql<string>`(select callsign from member c where c.id = ${s.promotionPlan.createdById})`
  const rows = await db.select({
    id: s.promotionPlan.id,
    memberId: s.promotionPlan.memberId,
    name: s.member.callsign,
    rankId: s.member.rankId,
    toRankId: s.promotionPlan.toRankId,
    kind: s.promotionPlan.kind,
    reason: s.promotionPlan.reason,
    by,
    createdAt: s.promotionPlan.createdAt,
  }).from(s.promotionPlan).innerJoin(s.member, eq(s.member.id, s.promotionPlan.memberId))
    .where(and(eq(s.promotionPlan.status, 'planned'), isNull(s.member.dischargedOn), opts.memberId ? eq(s.promotionPlan.memberId, opts.memberId) : undefined))
    .orderBy(asc(s.promotionPlan.createdAt))
  return rows.map(r => ({
    id: r.id,
    memberId: r.memberId,
    name: r.name,
    from: r.rankId ? ranks.byId.get(r.rankId)?.name ?? '—' : '—',
    to: ranks.byId.get(r.toRankId)?.name ?? '—',
    kind: r.kind,
    reason: r.reason,
    by: r.by ?? '—',
    created: fmtDay(r.createdAt),
  }))
}

/* ------------------------------------------------------------------ Wechselbereit (ZR-06, AD-21) */

export async function careerRules(db: Db, ranks?: RankTable) {
  const R = ranks ?? await loadRanks(db)
  const [rules, careers] = await Promise.all([
    db.select().from(s.careerRule),
    db.select({ id: s.career.id, name: s.career.name, sort: s.career.sort }).from(s.career),
  ])
  return rules.map((r): CareerRuleInput & { minRankId: number | null } => ({
    careerId: r.careerId,
    sort: careers.find(c => c.id === r.careerId)?.sort ?? 0,
    minRankId: r.minRankId,
    minRankKey: r.minRankId ? R.byId.get(r.minRankId)?.key ?? null : null,
    operationHours: r.operationHours == null ? null : Number(r.operationHours),
    operationAreaId: r.operationAreaId,
    trainingHours: r.trainingHours == null ? null : Number(r.trainingHours),
    trainingAreaId: r.trainingAreaId,
    serviceDays: r.serviceDays,
  }))
}

/** Laufbahnen, für die eine Person wechselbereit ist (für mehrere Personen); ohne `calc` mit den zählenden Rechenregeln */
export async function careerReadyMap(db: Db, memberIds: number[], now = new Date(), calc?: CalcRules) {
  const C = await calcOr(db, calc)
  const ranks = await loadRanks(db)
  const [rules, careers, people, { accounts }] = await Promise.all([
    careerRules(db, ranks),
    db.select({ id: s.career.id, name: s.career.name, sort: s.career.sort }).from(s.career),
    memberIds.length ? db.select({ id: s.member.id, careerId: s.member.careerId, rankId: s.member.rankId, joinedOn: s.member.joinedOn, dischargedOn: s.member.dischargedOn }).from(s.member).where(inArray(s.member.id, memberIds)) : [],
    accountsOf(db, memberIds, C),
  ])
  const out = new Map<number, { id: number, name: string }[]>()
  const day = today(now)
  for (const p of people) {
    if (p.dischargedOn) continue
    const cur = careers.find(c => c.id === p.careerId)
    const acc = accounts.get(p.id) ?? new Map()
    const ids = C.promotion.careerReadiness({
      current: { careerId: p.careerId, sort: cur?.sort ?? null, fixed: cur?.name === 'Anwärter' || cur?.name === 'Reservist' },
      rankKey: p.rankId ? ranks.byId.get(p.rankId)?.key ?? -1 : -1,
      operation: new Map([...acc.entries()].map(([k, v]) => [k, v.operation])),
      training: new Map([...acc.entries()].map(([k, v]) => [k, v.training])),
      serviceDays: p.joinedOn ? Math.floor((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${p.joinedOn}T00:00:00Z`)) / 864e5) : 0,
      rules,
    })
    if (ids.length) out.set(p.id, ids.map(id => ({ id, name: careers.find(c => c.id === id)?.name ?? '' })))
  }
  return out
}
