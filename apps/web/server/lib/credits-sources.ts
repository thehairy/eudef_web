/**
 * Punkteshop, Paket 2: Quellen der Credits. Einsätze werden gegen einen Soll-Stand abgerechnet (reconcileCredits):
 * Teilnahme, globale Events, Rollen-Zusatz, AAR, Feedbackbogen, Anwärter-Bewertungen und Serien. Weicht das Gebuchte vom
 * Soll ab (AAR geändert, Event gelöscht, Feedback später abgegeben), wird die Differenz nachgebucht. Dazu Beförderung
 * (einmal je Rang), Strafe E10 und das Slot-Pfand als Vormerkung.
 */
import { and, eq, gt, inArray, isNotNull, like, schema as s, sql } from '@eudef/db'
import {
  type CreditSource, type CreditsConfig, eventTypeLabel, type EventType, formatCredits, OPERATION_SOURCES, operationCredits, opOfRef, opRef,
  promotionCredits, rankBonusAmount, rankBonusPct, type StreakMark, streakHits,
} from '@eudef/domain'
import { creditedParticipations } from './aar-credit.ts'
import { book, chargeHold, configsOf, ensureAccount, loadCreditsSettings, openAccounts, placeHold, releaseHold } from './credits.ts'
import type { Db } from './people.ts'
import { loadRanks } from './people.ts'
import { rankHistory } from './rank-log.ts'

const startOf = (op: { startsAt: Date | null, date: string }) => op.startsAt ?? new Date(`${op.date}T12:00:00Z`)

interface ScopedOp {
  id: number
  title: string
  type: EventType
  date: string
  start: Date
  aarId: number
  authorId: number | null
  builderId: number | null
  offDutyCounted: boolean
  missionId: number | null
}

interface Target {
  memberId: number
  source: (typeof OPERATION_SOURCES)[number]
  ref: string
  operationId: number
  amount: number
  note: string
}

/** Eingeschaltete Einsätze mit abgeschlossenem AAR seit dem Start der Credits, mit festgeschriebenem Regelstand */
async function scopedOperations(db: Db, since: Date, rev: number, now: Date) {
  const rows = await db.select({
    id: s.operation.id, title: s.operation.title, type: s.operation.type, date: s.operation.date, startsAt: s.operation.startsAt,
    aarId: s.aar.id, authorId: s.aar.authorId, builderId: s.operation.builderId, offDutyCounted: s.operation.offDutyCounted, missionId: s.operation.missionId,
    rev: s.creditOperation.rev,
  }).from(s.operation)
    .innerJoin(s.aar, and(eq(s.aar.operationId, s.operation.id), eq(s.aar.status, 'final')))
    .leftJoin(s.creditOperation, eq(s.creditOperation.operationId, s.operation.id))
    .where(sql`COALESCE(${s.operation.startsAt}, TIMESTAMP(${s.operation.date}, '12:00:00')) >= ${since}`)
  const fresh = rows.filter(r => r.rev == null)
  if (fresh.length) await db.insert(s.creditOperation).ignore().values(fresh.map(r => ({ operationId: r.id, rev, bookedAt: now })))
  const ops: (ScopedOp & { rev: number })[] = rows.map(r => ({
    id: r.id, title: r.title, type: r.type, date: r.date, start: startOf(r), aarId: r.aarId, authorId: r.authorId, builderId: r.builderId,
    offDutyCounted: r.offDutyCounted, missionId: r.missionId, rev: r.rev ?? rev,
  }))
  return ops.sort((a, b) => a.start.getTime() - b.start.getTime() || a.id - b.id)
}

export interface ReconcileResult {
  opened: number
  operations: number
  entries: number
  sum: number
  slotCharged: number
}

/**
 * Abrechnung aller Konten gegen den Soll-Stand. Läuft im Takt (credits:reconcile) und auf Knopfdruck im Adminpanel.
 * Ein Einsatz zählt für eine Person ab dem späteren von Credits-Start und Kontoeröffnung. Zurückgehaltene Stunden
 * (Feedbackbogen offen, Zeitstaffel) werden erst gebucht, wenn sie feststehen.
 */
export async function reconcileCredits(db: Db, now = new Date(), opts: { memberIds?: readonly number[] } = {}): Promise<ReconcileResult> {
  const out: ReconcileResult = { opened: 0, operations: 0, entries: 0, sum: 0, slotCharged: 0 }
  const settings = await loadCreditsSettings(db)
  if (!settings.enabled || !settings.since) return out
  out.opened = await openAccounts(db, now, opts.memberIds)
  const since = new Date(settings.since)
  const accounts = await db.select({ memberId: s.creditBalance.memberId, openedAt: s.creditBalance.openedAt }).from(s.creditBalance)
    .where(opts.memberIds ? inArray(s.creditBalance.memberId, opts.memberIds.length ? [...opts.memberIds] : [0]) : undefined)
  if (!accounts.length) return out
  const startOfMember = new Map(accounts.map(a => [a.memberId, Math.max(since.getTime(), a.openedAt.getTime())]))
  const memberIds = accounts.map(a => a.memberId)
  const ops = await scopedOperations(db, since, settings.rev, now)
  out.operations = ops.length
  const opById = new Map(ops.map(o => [o.id, o]))
  const opByAar = new Map(ops.map(o => [o.aarId, o]))
  const cfgOf = await configsOf(db, ops.map(o => o.rev), settings.config)
  const cfg = (o: { rev: number }) => cfgOf.get(o.rev) ?? settings.config
  const counts = (memberId: number, o: ScopedOp) => startOfMember.has(memberId) && o.start.getTime() >= startOfMember.get(memberId)!

  const opIds = ops.map(o => o.id)
  const aarIds = ops.map(o => o.aarId)
  const none = [0]
  const [parts, zeus, feedback, reviews, absences, master] = await Promise.all([
    creditedParticipations(db, memberIds, now),
    db.select({ operationId: s.operationZeus.operationId, memberId: s.operationZeus.memberId }).from(s.operationZeus)
      .where(and(inArray(s.operationZeus.operationId, opIds.length ? opIds : none), isNotNull(s.operationZeus.memberId))),
    db.select({ aarId: s.missionFeedback.aarId, memberId: s.missionFeedback.memberId }).from(s.missionFeedback)
      .where(and(inArray(s.missionFeedback.aarId, aarIds.length ? aarIds : none), isNotNull(s.missionFeedback.memberId))),
    db.select({ aarId: s.candidateReview.aarId, memberId: s.candidateReview.reviewerId, n: sql<number>`COUNT(*)`.mapWith(Number) }).from(s.candidateReview)
      .where(and(inArray(s.candidateReview.aarId, aarIds.length ? aarIds : none), eq(s.candidateReview.status, 'submitted')))
      .groupBy(s.candidateReview.aarId, s.candidateReview.reviewerId),
    db.select({ aarId: s.absence.aarId, memberId: s.absence.memberId, status: s.absence.status, kind: s.absence.kind }).from(s.absence)
      .where(inArray(s.absence.aarId, aarIds.length ? aarIds : none)),
    db.select({ id: s.role.id, name: s.role.name }).from(s.role),
  ])
  const roleName = (id: number) => master.find(r => r.id === id)?.name ?? `Rolle ${id}`

  const targets = new Map<string, Target>()
  /** Schlüssel, die gerade nicht feststehen (zurückgehalten): nie stornieren */
  const keep = new Set<string>()
  const keyOf = (memberId: number, source: string, ref: string) => `${memberId}|${source}|${ref}`
  const add = (t: Target) => {
    if (!t.amount) return
    const k = keyOf(t.memberId, t.source, t.ref)
    const cur = targets.get(k)
    if (cur) cur.amount += t.amount
    else targets.set(k, { ...t })
  }

  // Teilnahme, Event, Rollen-Zusatz (auch Missionsbauer und Zeus ohne Teilnahme)
  const partOf = new Map<string, (typeof parts)[number]>()
  for (const p of parts) if (opById.has(p.operationId)) partOf.set(`${p.memberId}|${p.operationId}`, p)
  const zeusOf = new Set(zeus.map(z => `${z.memberId}|${z.operationId}`))
  for (const o of ops) {
    const c = cfg(o)
    const people = new Set<number>()
    for (const id of memberIds) {
      if (partOf.has(`${id}|${o.id}`) || o.builderId === id || zeusOf.has(`${id}|${o.id}`)) people.add(id)
    }
    for (const memberId of people) {
      if (!counts(memberId, o)) continue
      const p = partOf.get(`${memberId}|${o.id}`)
      const ref = opRef(o.id)
      if (p?.held) {
        for (const src of ['participation', 'event', 'role', 'rankBonus'] as const) keep.add(keyOf(memberId, src, ref))
        continue
      }
      for (const part of operationCredits(c, {
        type: o.type, day: o.date, participated: !!p, hours: p?.credit ?? 0, offDutyOff: o.type === 'off_duty' && !o.offDutyCounted,
        roleId: p?.roleId ?? null, builder: o.builderId === memberId, zeus: zeusOf.has(`${memberId}|${o.id}`),
      }, roleName)) {
        const note = part.source === 'participation' ? `Einsatz „${o.title}“: ${part.note}` : part.source === 'event' ? `${part.note} – „${o.title}“` : `Rollen-Zusatz ${part.note} – „${o.title}“`
        add({ memberId, source: part.source, ref, operationId: o.id, amount: part.amount, note })
      }
    }
    // AAR geschrieben
    if (c.types[o.type] && c.sources.aar && c.amounts.aar && o.authorId != null && counts(o.authorId, o)) {
      add({ memberId: o.authorId, source: 'aar', ref: opRef(o.id), operationId: o.id, amount: c.amounts.aar, note: `AAR „${o.title}“ geschrieben` })
    }
  }
  for (const f of feedback) {
    const o = opByAar.get(f.aarId)
    if (!o || f.memberId == null || !counts(f.memberId, o)) continue
    const c = cfg(o)
    if (c.types[o.type] && c.sources.feedback && c.amounts.feedback) {
      add({ memberId: f.memberId, source: 'feedback', ref: opRef(o.id), operationId: o.id, amount: c.amounts.feedback, note: `Feedbackbogen „${o.title}“` })
    }
  }
  for (const r of reviews) {
    const o = opByAar.get(r.aarId)
    if (!o || !counts(r.memberId, o)) continue
    const c = cfg(o)
    if (c.types[o.type] && c.sources.review && c.amounts.review) {
      add({ memberId: r.memberId, source: 'review', ref: opRef(o.id), operationId: o.id, amount: c.amounts.review * r.n, note: `${r.n} Anwärter-Bewertung${r.n === 1 ? '' : 'en'} „${o.title}“` })
    }
  }

  // Serien je Person und Eventtyp
  const absOf = new Map(absences.map(a => [`${a.memberId}|${a.aarId}`, a.status]))
  for (const memberId of memberIds) {
    const byType = new Map<EventType, { op: (typeof ops)[number], mark: StreakMark }[]>()
    for (const o of ops) {
      if (!counts(memberId, o)) continue
      const p = partOf.has(`${memberId}|${o.id}`)
      const a = absOf.get(`${memberId}|${o.aarId}`)
      const mark: StreakMark | null = p ? 'present' : a === 'unexcused' ? 'unexcused' : a ? 'excused' : null
      if (!mark) continue
      const list = byType.get(o.type) ?? []
      list.push({ op: o, mark })
      byType.set(o.type, list)
    }
    for (const [type, seq] of byType) {
      const live = (x: { op: (typeof ops)[number] }) => {
        const c = cfg(x.op)
        return c.sources.streak && c.types[type] && c.streak[type].amount > 0 ? c.streak[type].n : 0
      }
      for (const hit of streakHits(seq, live)) {
        const c = cfg(hit.op)
        add({ memberId, source: 'streak', ref: opRef(hit.op.id), operationId: hit.op.id, amount: c.streak[type].amount, note: `Serie: ${c.streak[type].n} × ${eventTypeLabel(type)} in Folge (bis „${hit.op.title}“)` })
      }
    }
  }

  // Dauerhafter Rang-Zuschlag (WUN-70): Prozent auf die eingeschalteten Quellen dieses Einsatzes, Rang zum Beginn des Einsatzes
  const anyBonus = ops.some(o => cfg(o).sources.rankBonus && cfg(o).promotion.bonus.steps.length)
  if (anyBonus) {
    const [rankAt, ranks] = await Promise.all([rankHistory(db, memberIds), loadRanks(db)])
    const sums = new Map<string, { memberId: number, op: (typeof ops)[number], amounts: Partial<Record<CreditSource, number>> }>()
    for (const t of targets.values()) {
      const o = opById.get(t.operationId)
      if (!o) continue
      const k = `${t.memberId}|${o.id}`
      const cur = sums.get(k) ?? { memberId: t.memberId, op: o, amounts: {} }
      cur.amounts[t.source] = (cur.amounts[t.source] ?? 0) + t.amount
      sums.set(k, cur)
    }
    for (const { memberId, op: o, amounts } of sums.values()) {
      const c = cfg(o)
      if (!c.types[o.type]) continue
      const rankId = rankAt(memberId, o.start)
      const { pct } = rankBonusPct(c, rankId)
      const { amount } = rankBonusAmount(c, pct, amounts)
      if (!amount) continue
      const rank = rankId ? ranks.byId.get(rankId) : null
      add({ memberId, source: 'rankBonus', ref: opRef(o.id), operationId: o.id, amount, note: `Rang-Zuschlag ${rank?.name ?? ''} +${pct} % – „${o.title}“` })
    }
  }

  // Gebucht je Person, Quelle und Einsatz
  const booked = await db.select({
    memberId: s.creditEntry.memberId, source: s.creditEntry.source, ref: s.creditEntry.ref, sum: sql<number>`SUM(${s.creditEntry.amount})`.mapWith(Number),
  }).from(s.creditEntry)
    .where(and(inArray(s.creditEntry.memberId, memberIds), inArray(s.creditEntry.source, [...OPERATION_SOURCES]), like(s.creditEntry.ref, 'op:%')))
    .groupBy(s.creditEntry.memberId, s.creditEntry.source, s.creditEntry.ref)
  const bookedOf = new Map(booked.map(b => [keyOf(b.memberId, b.source, b.ref), b]))
  // Bezüge auf Einsätze außerhalb des Abrechnungsbereichs: nur stornieren, wenn der Einsatz gelöscht ist
  const foreign = [...new Set(booked.map(b => opOfRef(b.ref)).filter((id): id is number => id != null && !opById.has(id)))]
  const existing = new Set(foreign.length ? (await db.select({ id: s.operation.id }).from(s.operation).where(inArray(s.operation.id, foreign))).map(r => r.id) : [])

  for (const [k, t] of targets) {
    const b = bookedOf.get(k)?.sum ?? 0
    const diff = t.amount - b
    if (!diff) continue
    await book(db, { memberId: t.memberId, amount: diff, source: t.source, ref: t.ref, operationId: t.operationId, note: b ? `Nachbuchung: ${t.note}` : t.note }, now)
    out.entries++
    out.sum += diff
  }
  for (const [k, b] of bookedOf) {
    if (targets.has(k) || keep.has(k) || !b.sum) continue
    const opId = opOfRef(b.ref)
    if (opId == null) continue
    const o = opById.get(opId)
    if (!o && existing.has(opId)) continue
    await book(db, { memberId: b.memberId, amount: -b.sum, source: b.source as Target['source'], ref: b.ref, operationId: o ? o.id : null, note: o ? `Storno: „${o.title}“ geändert` : 'Storno: Einsatz gelöscht' }, now)
    out.entries++
    out.sum -= b.sum
  }

  // Slot-Pfand: Einsätze mit abgeschlossenem AAR auflösen
  out.slotCharged = await resolveSlotHolds(db, ops, absences.filter(a => startOfMember.has(a.memberId)), partOf, cfg, startOfMember, now)
  return out
}

/* ------------------------------------------------------------------ Slot-Pfand (bis FED-12 „Slot-Gebühr“) */

export const slotHoldRef = (missionId: number) => `mission:${missionId}`

/**
 * Vormerkungen des Slot-Pfands nachziehen: Wer in einer veröffentlichten, laufenden oder kommenden Mission einen Slot hat,
 * bekommt das Pfand seines Eventtyps vorgemerkt (auch bei 0 Credits), je Mission genau einmal, egal wie oft er den Slot
 * wechselt; wer vorher ausslottet, bekommt sie zurück, wer danach wieder einslottet, wieder vorgemerkt (BUG-22). Abgesagte
 * und gelöschte Missionen geben alles frei. Abgerechnet wird nach dem AAR (resolveSlotHolds), freigegeben spätestens
 * `slotHoldDays` Tage nach Missionsende. Läuft im Minutentakt und direkt nach jeder Slot-Änderung (mission-actions).
 */
export async function syncSlotHolds(db: Db, now = new Date(), opts: { missionIds?: readonly number[] } = {}): Promise<{ placed: number, released: number }> {
  const res = { placed: 0, released: 0 }
  const settings = await loadCreditsSettings(db)
  const cfg = settings.config
  const only = opts.missionIds ? (opts.missionIds.length ? [...opts.missionIds] : [0]) : null
  const maxWait = settings.slotHoldDays * 24 * 3600_000
  const [open, missions] = await Promise.all([
    db.select({ memberId: s.creditHold.memberId, ref: s.creditHold.ref }).from(s.creditHold)
      .where(and(eq(s.creditHold.kind, 'slot'), eq(s.creditHold.status, 'open'), only ? inArray(s.creditHold.ref, only.map(slotHoldRef)) : undefined)),
    settings.enabled
      ? db.select({ id: s.mission.id, type: s.mission.type, title: s.mission.title }).from(s.mission)
          // Nie geschlossene Missionen zählen nur bis slotHoldDays nach dem geplanten Ende
          .where(and(eq(s.mission.status, 'published'), sql`${s.mission.closedAt} IS NULL`, gt(s.mission.endsAt, new Date(now.getTime() - maxWait)), only ? inArray(s.mission.id, only) : undefined))
      : Promise.resolve([] as { id: number, type: EventType, title: string }[]),
  ])
  const fee = (type: EventType) => (settings.enabled && cfg.sources.slot && cfg.types[type] ? cfg.slotFee[type] : 0)
  const active = missions.filter(m => fee(m.type) > 0)
  const ids = active.map(m => m.id)
  const assigned = ids.length
    ? await db.select({ missionId: s.slotAssignment.missionId, memberId: s.slotAssignment.memberId }).from(s.slotAssignment)
        .innerJoin(s.creditBalance, eq(s.creditBalance.memberId, s.slotAssignment.memberId))
        .where(inArray(s.slotAssignment.missionId, ids))
    : []
  const want = new Set(assigned.map(a => `${a.memberId}|${slotHoldRef(a.missionId)}`))
  const byId = new Map(active.map(m => [m.id, m]))
  const have = new Set(open.map(h => `${h.memberId}|${h.ref}`))
  for (const a of assigned) {
    if (have.has(`${a.memberId}|${slotHoldRef(a.missionId)}`)) continue
    const m = byId.get(a.missionId)!
    if (await placeHold(db, { memberId: a.memberId, kind: 'slot', ref: slotHoldRef(m.id), amount: fee(m.type), note: `Slot-Pfand „${m.title}“` }, now, { reopen: true })) res.placed++
  }
  // Freigeben: ausgeslottet, Mission abgesagt/gelöscht oder Pfand abgeschaltet. Beendete Missionen wartet auf den AAR.
  const pending = open.filter(h => !want.has(`${h.memberId}|${h.ref}`))
  if (pending.length) {
    const mids = [...new Set(pending.map(h => Number(h.ref.split(':')[1])))]
    const states = await db.select({ id: s.mission.id, status: s.mission.status, closedAt: s.mission.closedAt, endsAt: s.mission.endsAt }).from(s.mission).where(inArray(s.mission.id, mids))
    const stateOf = new Map(states.map(m => [m.id, m]))
    for (const h of pending) {
      const m = stateOf.get(Number(h.ref.split(':')[1]))
      const end = m?.closedAt ?? m?.endsAt
      const ended = m && (m.status === 'ended' || m.closedAt != null || (m.status === 'published' && !!end && end <= now))
      // Beendet: auf den AAR warten, aber höchstens slotHoldDays Tage nach dem Ende (einstellbar, Standard 30)
      const stale = !!end && now.getTime() - end.getTime() > maxWait
      if (ended && !stale && settings.enabled && cfg.sources.slot) continue
      if (await releaseHold(db, h.memberId, 'slot', h.ref, now)) res.released++
    }
  }
  return res
}

/** Nach dem AAR: unentschuldigt Fehlende verlieren das Pfand (auch nach spätem Ausslotten), alle anderen bekommen es zurück */
async function resolveSlotHolds(
  db: Db, ops: readonly (ScopedOp & { rev: number })[], absences: readonly { aarId: number, memberId: number, status: string, kind: string }[],
  partOf: ReadonlyMap<string, unknown>, cfg: (o: { rev: number }) => CreditsConfig, startOfMember: ReadonlyMap<number, number>, now: Date,
): Promise<number> {
  const withMission = ops.filter(o => o.missionId != null)
  if (!withMission.length) return 0
  const refs = withMission.map(o => slotHoldRef(o.missionId!))
  const open = await db.select({ memberId: s.creditHold.memberId, ref: s.creditHold.ref }).from(s.creditHold)
    .where(and(eq(s.creditHold.kind, 'slot'), eq(s.creditHold.status, 'open'), inArray(s.creditHold.ref, refs)))
  const opOfMissionRef = new Map(withMission.map(o => [slotHoldRef(o.missionId!), o]))
  const unexcused = new Set(absences.filter(a => a.status === 'unexcused' && a.kind === 'slot').map(a => `${a.memberId}|${a.aarId}`))
  let charged = 0
  for (const h of open.filter(x => startOfMember.has(x.memberId))) {
    const o = opOfMissionRef.get(h.ref)!
    if (unexcused.has(`${h.memberId}|${o.aarId}`)) continue
    await releaseHold(db, h.memberId, 'slot', h.ref, now)
  }
  for (const a of absences) {
    if (a.status !== 'unexcused' || a.kind !== 'slot') continue
    const o = withMission.find(x => x.aarId === a.aarId)
    if (!o || partOf.has(`${a.memberId}|${o.id}`)) continue
    const start = startOfMember.get(a.memberId)
    if (start == null || o.start.getTime() < start) continue
    const c = cfg(o)
    const fee = c.sources.slot && c.types[o.type] ? c.slotFee[o.type] : 0
    const id = await chargeHold(db, { memberId: a.memberId, kind: 'slot', ref: slotHoldRef(o.missionId!), source: 'slot', operationId: o.id, note: `Slot-Pfand „${o.title}“: unentschuldigt gefehlt, einbehalten`, fallback: fee }, now)
    if (id) charged++
  }
  return charged
}

/* ------------------------------------------------------------------ Beförderung */

/** Beförderung: Betrag des neuen Rangs, einmal je Person und Rang (auch nach Degradierung und erneutem Erreichen nicht doppelt) */
export async function creditPromotion(db: Db, memberId: number, rankId: number, now = new Date()): Promise<number | null> {
  const settings = await loadCreditsSettings(db)
  if (!settings.enabled) return null
  if (!await ensureAccount(db, memberId, now)) return null
  const amount = promotionCredits(settings.config, rankId)
  if (amount <= 0) return null
  const rank = (await loadRanks(db)).byId.get(rankId)
  return book(db, { memberId, amount, source: 'promotion', ref: `rank:${rankId}`, note: `Beförderung zum ${rank?.name ?? 'neuen Rang'}`, dedupeKey: `promo:${memberId}:${rankId}` }, now)
}

/* ------------------------------------------------------------------ Strafe E10 */

/** Kann E10 gegen diese Person verhängt werden? Sonst die Begründung. */
export async function sanctionCreditsError(db: Db, memberId: number): Promise<string | null> {
  const settings = await loadCreditsSettings(db)
  if (!settings.enabled) return `${settings.currency} sind ausgeschaltet.`
  const [acc] = await db.select({ id: s.creditBalance.memberId }).from(s.creditBalance).where(eq(s.creditBalance.memberId, memberId)).limit(1)
  return acc ? null : `Diese Person hat noch kein ${settings.currency}-Konto.`
}

/** Strafe E10 „Abzug Credits“ buchen (darf ins Minus führen); null, wenn kein Konto oder Credits aus */
export async function bookSanctionCredits(db: Db, x: { memberId: number, recordId: number, penaltyId: number, code: string, amount: number, offName: string, byId: number | null }, now = new Date()) {
  if (await sanctionCreditsError(db, x.memberId)) return null
  return book(db, {
    memberId: x.memberId, amount: -Math.abs(x.amount), source: 'sanction', ref: `offense:${x.recordId}`, note: `Strafe ${x.code} – ${x.offName}`,
    byId: x.byId, dedupeKey: `sanction:${x.recordId}:${x.penaltyId}`,
  }, now)
}

/** Rücknahme einer Sanktion: den abgezogenen Betrag zurückbuchen */
export async function revokeSanctionCredits(db: Db, x: { memberId: number, recordId: number, penaltyId: number, offName: string, byId: number | null }, now = new Date()) {
  const [e] = await db.select({ amount: s.creditEntry.amount }).from(s.creditEntry).where(eq(s.creditEntry.dedupeKey, `sanction:${x.recordId}:${x.penaltyId}`)).limit(1)
  if (!e) return null
  return book(db, {
    memberId: x.memberId, amount: -e.amount, source: 'sanction', ref: `offense:${x.recordId}`, note: `Rücknahme Sanktion – ${x.offName}`,
    byId: x.byId, dedupeKey: `sanction-revoke:${x.recordId}:${x.penaltyId}`,
  }, now)
}

/** Kurztext für Sanktionen und Vorschau: „50 Credits“ */
export async function creditsLabel(db: Db, n: number) {
  return `${formatCredits(n)} ${(await loadCreditsSettings(db)).currency}`
}
