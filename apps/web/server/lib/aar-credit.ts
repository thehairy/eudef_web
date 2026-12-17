/**
 * Ausfüllpflicht mit Zeitstaffel (AAR Schritt 2): Einstellung lesen/speichern und gutgeschriebene Zeit je Teilnahme
 * bzw. Ausbildungsbuchung eines Events berechnen. Alle Stellen, die Einsatz- oder Ausbildungszeit zählen (Stundenkonto,
 * Beförderung, Ausbildungscenter, Event), gehen über diese Funktionen.
 */
import { and, eq, inArray, isNotNull, schema as s, sql } from '@eudef/db'
import {
  AAR_ANONYMITY_SETTING, type AarAnonymityRule, normalizeAarAnonymity,
  AAR_CREDIT_SETTING, type AarCreditRule, aarCreditError, type AbortHours, type CalcRules, type EventType, normalizeAarCredit, type ParticipationRaw, staffelApplies, tierAt, tierEnd,
} from '@eudef/domain'
import { calcOr } from './calc-rules.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { notifyMembers } from './notifications.ts'
import type { Db } from './people.ts'

export async function loadAarCredit(db: Db): Promise<AarCreditRule> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, AAR_CREDIT_SETTING)).limit(1)
  return normalizeAarCredit(row?.value)
}

/** Staffel speichern; beim Einschalten beginnt die Staffel ab jetzt (ältere AARs bleiben bei voller Zeit) */
export async function saveAarCredit(db: Db, actor: Actor, input: AarCreditRule, now = new Date()) {
  const old = await loadAarCredit(db)
  const next = normalizeAarCredit({ ...input, since: input.active ? (old.active ? old.since : now.toISOString()) : null })
  const err = aarCreditError(next)
  if (err) throw new ServiceError(err, 400)
  await db.insert(s.setting).values({ key: AAR_CREDIT_SETTING, value: next, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value: next, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'aarCredit.save', entity: 'setting', entityId: AAR_CREDIT_SETTING, data: { active: next.active, tiers: next.tiers, final: next.final } })
  return next
}

/** Anonyme Auswertung (WUN-74): ab wie vielen Abgaben die Kommentare für alle sichtbar sind */
export async function loadAarAnonymity(db: Db): Promise<AarAnonymityRule> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, AAR_ANONYMITY_SETTING)).limit(1)
  return normalizeAarAnonymity(row?.value)
}

export async function saveAarAnonymity(db: Db, actor: Actor, input: AarAnonymityRule) {
  const next = normalizeAarAnonymity(input)
  await db.insert(s.setting).values({ key: AAR_ANONYMITY_SETTING, value: next, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value: next, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'aarAnonymity.save', entity: 'setting', entityId: AAR_ANONYMITY_SETTING, data: { minCount: next.minCount } })
  return next
}

/** Rohdaten einer Teilnahme für die Rechenregel „Stunden“ aus Einsatz, AAR (falls vorhanden) und Teilnahme */
export function participationRaw(
  op: { type: EventType, creditHours: number, durationHours: number | null, startsAt: Date | null, endsAt: Date | null },
  aar: { creditFactor: number, abortHours: AbortHours | null } | null | undefined,
  p: { creditHours: number | null, arrivedAt: Date | null, leftAt: Date | null, partial: boolean },
): ParticipationRaw {
  return {
    type: op.type,
    stored: p.creditHours ?? op.creditHours,
    durationHours: op.durationHours,
    startsAt: op.startsAt,
    endsAt: op.endsAt,
    factor: aar ? aar.creditFactor : null,
    abort: aar?.abortHours ?? null,
    arrivedAt: p.arrivedAt,
    leftAt: p.leftAt,
    partial: !!p.partial,
  }
}

const storedCredit = sql<number>`COALESCE(${s.participation.creditHours}, ${s.operation.creditHours})`.mapWith(Number)

/** Staffel und Rechenregeln: ohne Angabe die gespeicherte Staffel und die Versionen, die gerade zählen */
export interface CreditOptions {
  rule?: AarCreditRule
  calc?: CalcRules
}

/**
 * Teilnahmen mehrerer Mitglieder mit Gutschrift nach Staffel: `credit` = gutgeschrieben (bzw. bei `held` der Anteil,
 * den die Person bei Abgabe jetzt bekäme), `full` = Gutschrift ohne Staffel. Beides rechnet die Rechenregel „Stunden“
 * (`calc.hours`) aus den Rohdaten.
 */
export async function creditedParticipations(db: Db, memberIds: number[], now = new Date(), opts: CreditOptions = {}) {
  if (!memberIds.length) return []
  const [r, calc, rows] = await Promise.all([
    opts.rule ?? loadAarCredit(db),
    calcOr(db, opts.calc),
    db.select({
      memberId: s.participation.memberId,
      operationId: s.operation.id,
      title: s.operation.title,
      date: s.operation.date,
      type: s.operation.type,
      role: s.participation.roleName,
      roleId: s.participation.roleId,
      areaId: s.participation.areaId,
      stored: storedCredit,
      durationHours: s.operation.durationHours,
      startsAt: s.operation.startsAt,
      endsAt: s.operation.endsAt,
      aarId: s.aar.id,
      factor: s.aar.creditFactor,
      abort: s.aar.abortHours,
      arrivedAt: s.participation.arrivedAt,
      leftAt: s.participation.leftAt,
      partial: s.participation.partial,
      required: s.aar.feedbackRequired,
      publishedAt: s.aar.finalizedAt,
      submittedAt: s.missionFeedback.submittedAt,
      percent: s.missionFeedback.creditPercent,
    }).from(s.participation)
      .innerJoin(s.operation, eq(s.operation.id, s.participation.operationId))
      .leftJoin(s.aar, eq(s.aar.operationId, s.operation.id))
      .leftJoin(s.missionFeedback, and(eq(s.missionFeedback.aarId, s.aar.id), eq(s.missionFeedback.memberId, s.participation.memberId)))
      .where(inArray(s.participation.memberId, memberIds)),
  ])
  const H = calc.hours
  return rows.filter(x => x.memberId != null).map((x) => {
    const { stored, durationHours, startsAt, endsAt, aarId, factor, abort, arrivedAt, leftAt, partial, ...rest } = x
    const full = H.participationCredit({
      type: x.type, stored, durationHours, startsAt, endsAt, factor: aarId != null ? factor : null, abort, arrivedAt, leftAt, partial: !!partial,
    })
    const c = H.feedbackCredit(r, { required: !!x.required, publishedAt: x.publishedAt, submittedAt: x.submittedAt, percent: x.percent, credit: full }, now)
    return { ...rest, memberId: x.memberId!, full, credit: H.scaledCredit(full, c.percent), held: c.held, pct: c.percent, until: c.until }
  })
}

/**
 * Ausbildungsbuchungen mehrerer Mitglieder; Buchungen eines Events (Ausbildung, Ausbilder, Zusatzzeit) folgen derselben
 * Staffel wie die Einsatzzeit der Person an diesem Event. Zurückgehaltene Buchungen haben `held`.
 */
export async function creditedTrainings(db: Db, memberIds: number[], now = new Date(), opts: CreditOptions = {}) {
  if (!memberIds.length) return []
  const [r, calc, rows] = await Promise.all([
    opts.rule ?? loadAarCredit(db),
    calcOr(db, opts.calc),
    db.select({
      memberId: s.trainingCredit.memberId,
      id: s.trainingBooking.id,
      title: s.trainingBooking.title,
      kind: s.trainingBooking.kind,
      areaId: s.trainingBooking.areaId,
      full: s.trainingBooking.hours,
      by: s.trainingBooking.trainerName,
      date: s.trainingBooking.date,
      operationId: s.trainingBooking.operationId,
    }).from(s.trainingCredit).innerJoin(s.trainingBooking, eq(s.trainingBooking.id, s.trainingCredit.bookingId))
      .where(inArray(s.trainingCredit.memberId, memberIds)),
  ])
  const ops = [...new Set(rows.map(x => x.operationId).filter((x): x is number => x != null))]
  const heads = ops.length
    ? await db.select({ operationId: s.aar.operationId, required: s.aar.feedbackRequired, publishedAt: s.aar.finalizedAt, aarId: s.aar.id })
        .from(s.aar).where(inArray(s.aar.operationId, ops))
    : []
  const fbs = heads.length
    ? await db.select({ aarId: s.missionFeedback.aarId, memberId: s.missionFeedback.memberId, submittedAt: s.missionFeedback.submittedAt, percent: s.missionFeedback.creditPercent })
        .from(s.missionFeedback).where(and(inArray(s.missionFeedback.aarId, heads.map(h => h.aarId)), isNotNull(s.missionFeedback.memberId), inArray(s.missionFeedback.memberId, memberIds)))
    : []
  const headOf = new Map(heads.map(h => [h.operationId, h]))
  const fbOf = new Map(fbs.map(f => [`${f.aarId}:${f.memberId}`, f]))
  const H = calc.hours
  return rows.map((x) => {
    const h = x.operationId != null ? headOf.get(x.operationId) : undefined
    const f = h ? fbOf.get(`${h.aarId}:${x.memberId}`) : undefined
    const c = h
      ? H.feedbackCredit(r, { required: h.required, publishedAt: h.publishedAt, submittedAt: f?.submittedAt ?? null, percent: f?.percent ?? null, credit: x.full }, now)
      : { held: false, percent: 100 }
    return { ...x, hours: H.scaledCredit(x.full, c.percent), held: c.held, pct: c.percent }
  })
}

const HOUR = 3600_000

/**
 * Erinnerung vor jedem Stufenwechsel (Glocke und Push): 24 h bevor die laufende Stufe endet, an alle, deren Bogen noch
 * offen ist. Je Person, Event und Stufe höchstens einmal (dedupeKey).
 */
export async function runFeedbackReminders(db: Db, now = new Date()) {
  const rule = await loadAarCredit(db)
  if (!rule.active || !rule.since) return 0
  const maxDays = Math.max(...rule.tiers.map(t => t.days)) + 2
  const from = new Date(Math.max(Date.parse(rule.since), now.getTime() - maxDays * 24 * HOUR))
  const aars = await db.select({ id: s.aar.id, operationId: s.aar.operationId, publishedAt: s.aar.finalizedAt, title: s.operation.title, type: s.operation.type })
    .from(s.aar).innerJoin(s.operation, eq(s.operation.id, s.aar.operationId))
    .where(and(eq(s.aar.feedbackRequired, true), isNotNull(s.aar.finalizedAt), sql`${s.aar.finalizedAt} >= ${from}`))
  let sent = 0
  for (const a of aars) {
    if (!staffelApplies(rule, { required: true, publishedAt: a.publishedAt })) continue
    const t = tierAt(rule, a.publishedAt!, now)
    if (!t.until || t.until.getTime() - now.getTime() > 24 * HOUR) continue
    const idx = rule.tiers.findIndex(x => tierEnd(a.publishedAt!, x.days).getTime() === t.until!.getTime())
    const [parts, zeus, done] = await Promise.all([
      db.select({ id: s.participation.memberId }).from(s.participation).where(eq(s.participation.operationId, a.operationId)),
      db.select({ id: s.operationZeus.memberId }).from(s.operationZeus).where(eq(s.operationZeus.operationId, a.operationId)),
      db.select({ id: s.missionFeedback.memberId }).from(s.missionFeedback).where(eq(s.missionFeedback.aarId, a.id)),
    ])
    const doneSet = new Set(done.map(d => d.id))
    const open = [...new Set([...parts, ...zeus].map(x => x.id).filter((x): x is number => x != null && !doneSet.has(x)))]
    for (const memberId of open) {
      const r = await notifyMembers(db, [memberId], {
        title: `Feedback zu „${a.title}“: noch ${t.percent} %`,
        body: `Gib deinen Feedbackbogen bis ${fmtBerlin(t.until)} Uhr ab, dann bekommst du ${t.percent} % deiner Zeit. Danach sind es ${t.next ?? rule.final} %.`,
        link: `/portal/einsaetze/${a.operationId}?feedback=1`,
        dedupeKey: `aar-tier:${a.operationId}:${memberId}:${idx}`,
      }, now)
      if (r) sent++
    }
  }
  return sent
}

const fmtBerlin = (d: Date) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(d)
