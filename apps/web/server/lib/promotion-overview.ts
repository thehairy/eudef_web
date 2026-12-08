/**
 * 03.3 Beförderungen (Wunsch 06.12.2026, Vorlage: Reiter „Beförderungen“ der alten Demo): Stand aller Mitglieder
 * zur nächsten Beförderung, was noch fehlt, und die Entscheidung „vormerken“ oder „ablehnen mit Begründung“.
 * Eine Ablehnung ist ein entschiedener Vorschlag ohne Event (promotion_request, operation_id NULL, Status rejected)
 * und gilt für genau den nächsten Rang: Nach einer Beförderung oder beim Aufheben ist sie weg.
 */
import { and, desc, eq, inArray, isNull, schema as s } from '@eudef/db'
import { berlinDate, promotionChip, type PromotionRequirement, type PromotionStatus } from '@eudef/domain'
import { type Actor, ServiceError } from './member-admin.ts'
import { loadOrgUnits, loadPeople, loadRanks, orgUnitView, rankView, today } from './people.ts'
import { evaluatePromotion, planPromotion, promotionInputs, promotionPlans, promotionRequests, withdrawPlan } from './promotions.ts'
import type { Db } from './people.ts'

/** Stufen, bei denen jemand entscheiden kann (Demo: fällig, Ernennung, prüfen) */
export const ACTIONABLE: readonly PromotionStatus[] = ['faellig', 'ernennung', 'pruefen']

const de = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 })

/** „+KI 4,5 h“ bzw. „T 12 Tage“ für jede offene, messbare Anforderung */
export function missingParts(reqs: readonly PromotionRequirement[]): string[] {
  return reqs.filter(q => !q.manual && !q.met && q.need != null).map((q) => {
    const tag = q.tag ?? q.short.split(' ')[0]
    if (q.have == null) return `${tag} ohne Stichtag`
    const gap = Math.max(0, q.need! - q.have)
    return q.unit === 'd' ? `${tag} ${Math.ceil(gap)} ${Math.ceil(gap) === 1 ? 'Tag' : 'Tage'}` : `${tag} ${de(Math.ceil(gap * 10) / 10)} h`
  })
}

const fmtDay = (d: Date | null) => {
  if (!d) return ''
  const [y, m, dd] = berlinDate(d).split('-')
  return `${dd}.${m}.${y}`
}

/** Ablehnungen aus 03.3, die für den nächsten Rang noch gelten (je Person die neueste) */
async function rejectionsOf(db: Db, memberIds: number[]) {
  if (!memberIds.length) return new Map<number, { id: number, toRankId: number, reason: string, by: string, at: string, decidedAt: Date | null }>()
  const rows = await db.select({
    id: s.promotionRequest.id,
    memberId: s.promotionRequest.memberId,
    toRankId: s.promotionRequest.toRankId,
    reason: s.promotionRequest.decisionReason,
    decidedAt: s.promotionRequest.decidedAt,
    by: s.member.callsign,
  }).from(s.promotionRequest)
    .leftJoin(s.member, eq(s.member.id, s.promotionRequest.decidedById))
    .where(and(isNull(s.promotionRequest.operationId), eq(s.promotionRequest.status, 'rejected'), inArray(s.promotionRequest.memberId, memberIds)))
    .orderBy(desc(s.promotionRequest.decidedAt), desc(s.promotionRequest.id))
  const out = new Map<number, { id: number, toRankId: number, reason: string, by: string, at: string, decidedAt: Date | null }>()
  for (const r of rows) {
    if (!out.has(r.memberId)) out.set(r.memberId, { id: r.id, toRankId: r.toRankId, reason: r.reason, by: r.by ?? '—', at: fmtDay(r.decidedAt), decidedAt: r.decidedAt })
  }
  return out
}

/** Alle Mitglieder außer Entlassenen und Anwärtern (deren nächster Schritt ist die Übernahme, 03 Mitglieder) */
export async function promotionOverview(db: Db, now = new Date()) {
  const ranks = await loadRanks(db)
  const people = (await loadPeople(db, { today: today(now), ranks })).filter(p => !p.dischargedOn && p.career !== 'Anwärter')
  const ids = people.map(p => p.id)
  const [{ inputs, avg, labels, calc }, plans, rejections, aar, units] = await Promise.all([
    promotionInputs(db, ids, now, ranks),
    promotionPlans(db),
    rejectionsOf(db, ids),
    promotionRequests(db, { pendingOnly: true }),
    loadOrgUnits(db),
  ])
  const rows = people.flatMap((p) => {
    const input = inputs.get(p.id)
    if (!input) return []
    const info = evaluatePromotion(input, avg, now, labels, calc.promotion)
    const plan = plans.find(x => x.memberId === p.id)
    const rej = rejections.get(p.id)
    /* Ablehnung gilt nur für den Rang, um den es ging, und nur seit der letzten Beförderung */
    const rejected = rej && rej.toRankId === info.nextRankId && (!p.lastPromotionOn || !rej.decidedAt || berlinDate(rej.decidedAt) >= p.lastPromotionOn) ? rej : null
    const request = aar.find(q => q.memberId === p.id)
    return [{
      id: p.id,
      callsign: p.callsign,
      career: p.career,
      track: info.track,
      orgUnit: orgUnitView(units.find(u => u.id === p.orgUnitId)),
      rank: rankView(p.rankId ? ranks.byId.get(p.rankId) : null),
      next: rankView(info.nextRankId ? ranks.byId.get(info.nextRankId) : null),
      status: info.status,
      chip: promotionChip(info),
      appointment: info.appointment,
      reqs: info.reqs.map(q => ({ short: q.short, label: q.label, met: q.met, manual: q.manual })),
      missing: missingParts(info.reqs),
      earliest: info.earliest,
      regular: info.regular,
      lastPromotionOn: p.lastPromotionOn,
      plan: plan ? { id: plan.id, to: plan.to, kind: plan.kind, by: plan.by, created: plan.created } : null,
      rejection: rejected ? { id: rejected.id, reason: rejected.reason, by: rejected.by, at: rejected.at } : null,
      aarRequest: request ? { operationId: request.operationId, event: request.event, to: request.to, by: request.by } : null,
    }]
  })
  return { rows, avgMissionHours: avg, labels }
}

export type OverviewRow = Awaited<ReturnType<typeof promotionOverview>>['rows'][number]

/* ------------------------------------------------------------------ Entscheidungen */

async function current(db: Db, memberId: number, now: Date) {
  const { rows } = await promotionOverview(db, now)
  const row = rows.find(r => r.id === memberId)
  if (!row) throw new ServiceError('Mitglied nicht in der Beförderungsübersicht.', 404)
  return row
}

/** „Ja“: reguläre Beförderung zum nächsten Rang vormerken (wie „Vormerken“ in der Verwaltung des Profils) */
export async function planFromOverview(db: Db, actor: Actor, memberId: number, opts: { reason?: string, now?: Date } = {}) {
  const now = opts.now ?? new Date()
  const row = await current(db, memberId, now)
  if (!row.next) throw new ServiceError('Kein weiterer Rang in dieser Laufbahn.', 400)
  if (!ACTIONABLE.includes(row.status)) throw new ServiceError('Die Voraussetzungen sind noch nicht erfüllt. Außer der Reihe geht nur über die Verwaltung im Profil.', 400)
  const reason = opts.reason?.trim() || (row.appointment ? 'Ernennung' : 'Voraussetzungen erfüllt')
  const res = await planPromotion(db, actor, memberId, { toRankId: row.next.id, kind: 'regular', reason: `${reason} (03.3 Beförderungen)` })
  if (row.rejection) await db.delete(s.promotionRequest).where(eq(s.promotionRequest.id, row.rejection.id))
  return { text: `Vorgemerkt: ${row.callsign} → ${res.to}. Der Zeus spricht sie bei einer Mission aus.` }
}

/** „Nein“ mit Pflicht-Begründung; gilt bis zur nächsten Beförderung oder bis jemand sie aufhebt */
export async function rejectFromOverview(db: Db, actor: Actor, memberId: number, reason: string, now = new Date()) {
  const why = reason.trim().slice(0, 512)
  if (!why) throw new ServiceError('Bitte eine Begründung für die Ablehnung angeben.', 400)
  const row = await current(db, memberId, now)
  if (!row.next) throw new ServiceError('Kein weiterer Rang in dieser Laufbahn.', 400)
  if (row.plan) throw new ServiceError('Für diese Person ist schon eine Beförderung vorgemerkt – erst zurückziehen.', 409)
  if (row.rejection) await db.delete(s.promotionRequest).where(eq(s.promotionRequest.id, row.rejection.id))
  const [m] = await db.select({ rankId: s.member.rankId }).from(s.member).where(eq(s.member.id, memberId))
  const [res] = await db.insert(s.promotionRequest).values({
    operationId: null,
    memberId,
    fromRankId: m?.rankId ?? null,
    toRankId: row.next.id,
    proposedById: actor.id,
    status: 'rejected',
    decidedById: actor.id,
    decidedAt: now,
    decisionReason: why,
  })
  const id = (res as { insertId: number }).insertId
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'promotion.review.reject', entity: 'promotion_request', entityId: String(id), data: { memberId, toRankId: row.next.id, reason: why } })
  return { text: `Beförderung von ${row.callsign} zum ${row.next.name} abgelehnt.` }
}

/** Ablehnung aufheben: Die Person erscheint wieder unter „Handlungsbedarf“ */
export async function clearRejection(db: Db, actor: Actor, memberId: number, now = new Date()) {
  const row = await current(db, memberId, now)
  if (!row.rejection) throw new ServiceError('Keine Ablehnung gefunden.', 404)
  await db.delete(s.promotionRequest).where(eq(s.promotionRequest.id, row.rejection.id))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'promotion.review.clear', entity: 'promotion_request', entityId: String(row.rejection.id), data: { memberId, reason: row.rejection.reason } })
  return { text: `Ablehnung für ${row.callsign} aufgehoben.` }
}

/** Vormerkung zurückziehen (reguläre auch ohne „Ränge ändern“, damit ein versehentliches „Ja“ rückgängig zu machen ist) */
export async function withdrawFromOverview(db: Db, actor: Actor, memberId: number, planId: number, opts: { direct: boolean }) {
  const [p] = await db.select({ memberId: s.promotionPlan.memberId, kind: s.promotionPlan.kind }).from(s.promotionPlan).where(eq(s.promotionPlan.id, planId))
  if (!p || p.memberId !== memberId) throw new ServiceError('Keine offene Vormerkung gefunden.', 404)
  /* Außerordentliche Beförderungen und Degradierungen bleiben bei „Ränge ändern“ */
  if (p.kind !== 'regular' && !opts.direct) throw new ServiceError('Diese Vormerkung kann nur zurückziehen, wer „Ränge ändern“ hat.', 403)
  await withdrawPlan(db, actor, planId)
  return { text: 'Vormerkung zurückgezogen.' }
}
