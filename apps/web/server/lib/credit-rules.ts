/**
 * Punkteshop, Paket 2 (Teil 2): Meilenstein-Regeln und Grundstatistik. Regeln verwalten (nur Superuser), Stufen je Person
 * prüfen und auszahlen (Job nach jedem abgerechneten AAR und nachts), Fortschritt im eigenen Konto und die Grundstatistik
 * (Credits im Umlauf, Mittelwert und Median, Zu- und Abfluss je Quelle und Monat). Regeln selbst: @eudef/domain credit-rules.ts.
 *
 * Start: Was jemand beim ersten Prüfen einer Regel schon erreicht hat, zählt als erreicht und zahlt nichts (Grundstufe mit
 * paid 0). Ändern sich Bedingungen oder „wiederkehrend“, beginnt die Regel neu. Ruht eine Regel oder ist die Quelle
 * „Meilensteine“ aus, laufen die Stufen still mit, damit beim Einschalten nichts nachgezahlt wird.
 */
import { and, asc, desc, eq, inArray, schema as s, sql } from '@eudef/db'
import {
  type CreditRuleCondition, type CreditRuleDraft, creditRuleError, type CreditRuleStats, creditRuleText, creditSourceLabel,
  type EventType, longestCreditStreak, median, monthRange, normalizeRuleConditions, ruleLevel, ruleLogicChanged, ruleProgress,
  rankBonusAmount, rankBonusPct, type CreditsConfig, type StreakMark,
} from '@eudef/domain'
import { creditedParticipations } from './aar-credit.ts'
import { book, loadCreditsSettings } from './credits.ts'
import { accountsOf } from './hours.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { notifyMembers } from './notifications.ts'
import { type Db, loadRanks } from './people.ts'
import { rankHistory } from './rank-log.ts'

export const ruleRef = (ruleId: number) => `rule:${ruleId}`
const DAY = 86_400_000

/* ------------------------------------------------------------------ Stand je Person */

/** Stand aller Personen für die Regeln: Stundenkonto, Teilnahmen je Eventtyp, längste Serien, Mitgliedsdauer, Meilensteine */
export async function ruleStatsOf(db: Db, memberIds: readonly number[], now = new Date()): Promise<Map<number, CreditRuleStats>> {
  const ids = [...memberIds]
  const out = new Map<number, CreditRuleStats>()
  if (!ids.length) return out
  const [{ accounts, totals }, parts, members, ms, ops, absences] = await Promise.all([
    accountsOf(db, ids),
    creditedParticipations(db, ids, now),
    db.select({ id: s.member.id, joinedOn: s.member.joinedOn }).from(s.member).where(inArray(s.member.id, ids)),
    db.select({ memberId: s.memberMilestone.memberId, milestoneId: s.memberMilestone.milestoneId }).from(s.memberMilestone).where(inArray(s.memberMilestone.memberId, ids)),
    db.select({ id: s.operation.id, type: s.operation.type, date: s.operation.date, startsAt: s.operation.startsAt, aarId: s.aar.id })
      .from(s.operation).innerJoin(s.aar, and(eq(s.aar.operationId, s.operation.id), eq(s.aar.status, 'final'))),
    db.select({ aarId: s.absence.aarId, memberId: s.absence.memberId, status: s.absence.status }).from(s.absence).where(inArray(s.absence.memberId, ids)),
  ])
  const sorted = ops.map(o => ({ ...o, t: (o.startsAt ?? new Date(`${o.date}T12:00:00Z`)).getTime() })).sort((a, b) => a.t - b.t || a.id - b.id)
  const present = new Set(parts.map(p => `${p.memberId}|${p.operationId}`))
  const absent = new Map(absences.map(a => [`${a.memberId}|${a.aarId}`, a.status]))
  for (const id of ids) {
    const mine = parts.filter(p => p.memberId === id && !p.held)
    const typeHours = new Map<string, number>()
    const typeOps = new Map<string, number>()
    for (const p of mine) {
      typeHours.set(p.type, (typeHours.get(p.type) ?? 0) + p.credit)
      typeOps.set(p.type, (typeOps.get(p.type) ?? 0) + 1)
    }
    const marks = new Map<EventType, StreakMark[]>()
    for (const o of sorted) {
      const a = absent.get(`${id}|${o.aarId}`)
      const mark: StreakMark | null = present.has(`${id}|${o.id}`) ? 'present' : a === 'unexcused' ? 'unexcused' : a ? 'excused' : null
      if (!mark) continue
      const list = marks.get(o.type) ?? []
      list.push(mark)
      marks.set(o.type, list)
    }
    const areaHours = new Map<number, number>()
    for (const [areaId, acc] of accounts.get(id) ?? []) areaHours.set(areaId, acc.operation)
    const joined = members.find(m => m.id === id)?.joinedOn
    out.set(id, {
      hours: totals.get(id)?.operation ?? 0,
      training: totals.get(id)?.training ?? 0,
      areaHours,
      typeHours,
      ops: mine.length,
      typeOps,
      typeStreak: new Map([...marks].map(([t, seq]) => [t, longestCreditStreak(seq)])),
      memberDays: joined ? Math.max(0, Math.floor((now.getTime() - new Date(`${joined}T00:00:00Z`).getTime()) / DAY)) : 0,
      milestones: new Set(ms.filter(m => m.memberId === id).map(m => m.milestoneId)),
    })
  }
  return out
}

/* ------------------------------------------------------------------ Prüfen und auszahlen */

export interface MilestoneResult {
  checked: number
  baselined: number
  paid: number
  sum: number
}

interface RuleRow {
  id: number
  name: string
  conditions: CreditRuleCondition[]
  amount: number
  repeat: boolean
  active: boolean
}

async function loadRules(db: Db, ids?: readonly number[]): Promise<RuleRow[]> {
  const rows = await db.select().from(s.creditRule).where(ids ? inArray(s.creditRule.id, ids.length ? [...ids] : [0]) : undefined).orderBy(asc(s.creditRule.id))
  return rows.map(r => ({ id: r.id, name: r.name, conditions: normalizeRuleConditions(r.conditions), amount: r.amount, repeat: !!r.repeat, active: r.active }))
}

/** Rang-Zuschlag (WUN-70) auf einen Meilenstein-Betrag, mit dem aktuellen Rang; null = keiner */
async function milestoneRankBonus(db: Db, cfg: CreditsConfig, memberId: number, amount: number, now: Date) {
  if (!cfg.sources.rankBonus || !cfg.promotion.bonus.applies.milestone || !cfg.promotion.bonus.steps.length) return null
  const [rankAt, ranks] = await Promise.all([rankHistory(db, [memberId]), loadRanks(db)])
  const keyOfRank = (id: number) => ranks.byId.get(id)?.key
  const rankId = rankAt(memberId, now)
  const { pct } = rankBonusPct(cfg, rankId ? keyOfRank(rankId) : null, keyOfRank)
  const res = rankBonusAmount(cfg, pct, { milestone: amount })
  return res.amount ? { amount: res.amount, pct, rank: (rankId ? ranks.byId.get(rankId)?.name : null) ?? '' } : null
}

/** Höchste erreichte Stufe je Regel und Person (fehlt = noch nie geprüft) */
async function reachedLevels(db: Db, ruleIds: readonly number[], memberIds?: readonly number[]) {
  if (!ruleIds.length) return new Map<string, number>()
  const rows = await db.select({ ruleId: s.creditRuleAward.ruleId, memberId: s.creditRuleAward.memberId, level: sql<number>`MAX(${s.creditRuleAward.level})`.mapWith(Number) })
    .from(s.creditRuleAward)
    .where(and(inArray(s.creditRuleAward.ruleId, [...ruleIds]), memberIds ? inArray(s.creditRuleAward.memberId, memberIds.length ? [...memberIds] : [0]) : undefined))
    .groupBy(s.creditRuleAward.ruleId, s.creditRuleAward.memberId)
  return new Map(rows.map(r => [`${r.ruleId}|${r.memberId}`, r.level]))
}

/**
 * Stufen aller Konten prüfen. Neu erreichte Stufen zahlen Betrag × Stufen-Differenz aus (Quelle „Meilenstein“, einmal je
 * Stufe) und melden sich per Glocke. `silent` = nur Grundstufen setzen (beim Anlegen einer Regel).
 */
export async function evaluateMilestones(db: Db, now = new Date(), opts: { memberIds?: readonly number[], ruleIds?: readonly number[], silent?: boolean } = {}): Promise<MilestoneResult> {
  const out: MilestoneResult = { checked: 0, baselined: 0, paid: 0, sum: 0 }
  const settings = await loadCreditsSettings(db)
  if (!settings.enabled || !settings.since) return out
  const rules = (await loadRules(db, opts.ruleIds)).filter(r => r.conditions.length)
  if (!rules.length) return out
  const accounts = await db.select({ memberId: s.creditBalance.memberId }).from(s.creditBalance)
    .where(opts.memberIds ? inArray(s.creditBalance.memberId, opts.memberIds.length ? [...opts.memberIds] : [0]) : undefined)
  const memberIds = accounts.map(a => a.memberId)
  if (!memberIds.length) return out
  const [stats, reached] = await Promise.all([ruleStatsOf(db, memberIds, now), reachedLevels(db, rules.map(r => r.id), memberIds)])
  const pays = settings.config.sources.milestone && !opts.silent
  const awards: { ruleId: number, memberId: number, level: number, paid: number, at: Date }[] = []
  const notify = new Map<number, string[]>()
  for (const rule of rules) {
    for (const memberId of memberIds) {
      out.checked++
      const level = ruleLevel(rule, stats.get(memberId)!)
      const prev = reached.get(`${rule.id}|${memberId}`)
      if (prev === undefined) {
        awards.push({ ruleId: rule.id, memberId, level, paid: 0, at: now })
        out.baselined++
        continue
      }
      if (level <= prev) continue
      const amount = rule.active && pays ? rule.amount * (level - prev) : 0
      if (amount) {
        const id = await book(db, {
          memberId, amount, source: 'milestone', ref: ruleRef(rule.id), dedupeKey: `rule:${rule.id}:${memberId}:${level}`,
          note: `Meilenstein „${rule.name}“${rule.repeat ? ` (Stufe ${level})` : ''}`,
        }, now)
        if (id) {
          out.paid++
          out.sum += amount
          const bonus = await milestoneRankBonus(db, settings.config, memberId, amount, now)
          if (bonus) {
            const bid = await book(db, {
              memberId, amount: bonus.amount, source: 'rankBonus', ref: ruleRef(rule.id), dedupeKey: `rule:${rule.id}:${memberId}:${level}:rank`,
              note: `Rang-Zuschlag ${bonus.rank} +${bonus.pct} % – Meilenstein „${rule.name}“`,
            }, now)
            if (bid) out.sum += bonus.amount
          }
          notify.set(memberId, [...notify.get(memberId) ?? [], `„${rule.name}“${rule.repeat ? ` Stufe ${level}` : ''}: +${amount.toLocaleString('de-DE')} ${settings.currency}`])
        }
      }
      awards.push({ ruleId: rule.id, memberId, level, paid: amount, at: now })
    }
  }
  for (let i = 0; i < awards.length; i += 500) await db.insert(s.creditRuleAward).ignore().values(awards.slice(i, i + 500))
  for (const [memberId, lines] of notify) {
    await notifyMembers(db, [memberId], {
      title: lines.length === 1 ? 'Meilenstein erreicht' : `${lines.length} Meilensteine erreicht`,
      body: lines.join('\n'),
      link: '/portal/bibliothek?reiter=konto',
      dedupeKey: `credits-milestone:${memberId}:${now.toISOString()}`,
    }, now)
  }
  return out
}

/* ------------------------------------------------------------------ Verwaltung (nur Superuser) */

async function labelsOf(db: Db) {
  const [areas, milestones] = await Promise.all([
    db.select({ id: s.area.id, name: s.area.name }).from(s.area).orderBy(asc(s.area.sort), asc(s.area.name)),
    db.select({ id: s.milestone.id, name: s.milestone.name, areaId: s.milestone.areaId }).from(s.milestone).orderBy(asc(s.milestone.areaId), asc(s.milestone.sort)),
  ])
  const labels = {
    area: (id: number) => areas.find(a => a.id === id)?.name ?? 'gelöschter Bereich',
    milestone: (id: number) => milestones.find(m => m.id === id)?.name ?? 'gelöschter Meilenstein',
  }
  return { areas, milestones, labels }
}

/** Regeln mit Text, Zahl der Personen mit Auszahlung und Summe (aus dem Journal, bleibt beim Neustart), geprüfte Konten; dazu Bereiche und Meilensteine zur Auswahl */
export async function creditRulesAdmin(db: Db) {
  const [rules, settings, { areas, milestones, labels }] = await Promise.all([loadRules(db), loadCreditsSettings(db), labelsOf(db)])
  const ids = rules.map(r => r.id)
  const [paid, tracked] = ids.length
    ? await Promise.all([
        db.select({
          ref: s.creditEntry.ref,
          members: sql<number>`COUNT(DISTINCT ${s.creditEntry.memberId})`.mapWith(Number),
          paid: sql<number>`COALESCE(SUM(${s.creditEntry.amount}), 0)`.mapWith(Number),
        }).from(s.creditEntry).where(and(eq(s.creditEntry.source, 'milestone'), inArray(s.creditEntry.ref, ids.map(ruleRef)))).groupBy(s.creditEntry.ref),
        db.select({ ruleId: s.creditRuleAward.ruleId, n: sql<number>`COUNT(DISTINCT ${s.creditRuleAward.memberId})`.mapWith(Number) })
          .from(s.creditRuleAward).where(inArray(s.creditRuleAward.ruleId, ids)).groupBy(s.creditRuleAward.ruleId),
      ])
    : [[], []]
  return {
    currency: settings.currency,
    sourceOn: settings.config.sources.milestone,
    rules: rules.map((r) => {
      const p = paid.find(x => x.ref === ruleRef(r.id))
      return { ...r, text: creditRuleText(r, labels, settings.currency), members: p?.members ?? 0, paid: p?.paid ?? 0, tracked: tracked.find(x => x.ruleId === r.id)?.n ?? 0 }
    }),
    areas,
    milestones,
  }
}

/**
 * Regel anlegen oder ändern. Neue Regeln und geänderte Bedingungen beginnen bei der aktuellen Stufe aller Konten
 * (nichts rückwirkend). Name, Betrag und „aktiv“ ändern die Stufen nicht.
 */
export async function saveCreditRule(db: Db, actor: Actor, id: number | null, input: Omit<CreditRuleDraft, 'conditions'> & { conditions: unknown }, now = new Date()) {
  const draft: CreditRuleDraft = { ...input, name: input.name.trim(), conditions: normalizeRuleConditions(input.conditions) }
  const err = creditRuleError(draft)
  if (err) throw new ServiceError(err, 400)
  const { areas, milestones } = await labelsOf(db)
  for (const c of draft.conditions) {
    if (c.areaId && !areas.some(a => a.id === c.areaId)) throw new ServiceError('Diesen Bereich gibt es nicht mehr.', 400)
    if (c.milestoneId && !milestones.some(m => m.id === c.milestoneId)) throw new ServiceError('Diesen Meilenstein gibt es nicht mehr.', 400)
  }
  let ruleId = id
  let restart: boolean
  if (id == null) {
    const [{ n }] = await db.select({ n: sql<number>`COUNT(*)`.mapWith(Number) }).from(s.creditRule) as [{ n: number }]
    if (n >= 200) throw new ServiceError('Höchstens 200 Regeln.', 400)
    const [ins] = await db.insert(s.creditRule).values({
      name: draft.name, conditions: draft.conditions, amount: draft.amount, repeat: draft.repeat, active: draft.active, createdById: actor.id, createdAt: now,
    })
    ruleId = (ins as unknown as { insertId: number }).insertId
    restart = true
  }
  else {
    const [before] = await loadRules(db, [id])
    if (!before) throw new ServiceError('Diese Regel gibt es nicht mehr.', 404)
    restart = ruleLogicChanged(before, draft)
    await db.update(s.creditRule).set({ name: draft.name, conditions: draft.conditions, amount: draft.amount, repeat: draft.repeat, active: draft.active }).where(eq(s.creditRule.id, id))
    if (restart) await db.delete(s.creditRuleAward).where(eq(s.creditRuleAward.ruleId, id))
  }
  await db.insert(s.auditLog).values({
    actorId: actor.id, action: id == null ? 'credits.rule.create' : 'credits.rule.update', entity: 'credit_rule', entityId: String(ruleId),
    data: { ...draft, restart },
  })
  if (restart) await evaluateMilestones(db, now, { ruleIds: [ruleId!], silent: true })
  return { id: ruleId!, restart }
}

/** Regel löschen; gebuchte Credits bleiben im Journal */
export async function deleteCreditRule(db: Db, actor: Actor, id: number) {
  const [before] = await loadRules(db, [id])
  if (!before) throw new ServiceError('Diese Regel gibt es nicht mehr.', 404)
  await db.delete(s.creditRule).where(eq(s.creditRule.id, id))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'credits.rule.delete', entity: 'credit_rule', entityId: String(id), data: { name: before.name } })
  return { ok: true }
}

/* ------------------------------------------------------------------ Fortschritt im eigenen Konto */

/** Aktive Regeln mit eigenem Fortschritt (nur wenn die Quelle an ist) */
export async function myMilestones(db: Db, memberId: number, now = new Date()) {
  const settings = await loadCreditsSettings(db)
  if (!settings.enabled || !settings.config.sources.milestone) return []
  const rules = (await loadRules(db)).filter(r => r.active && r.conditions.length)
  if (!rules.length) return []
  const [stats, reached, { labels }, paid] = await Promise.all([
    ruleStatsOf(db, [memberId], now),
    reachedLevels(db, rules.map(r => r.id), [memberId]),
    labelsOf(db),
    db.select({ ref: s.creditEntry.ref, paid: sql<number>`COALESCE(SUM(${s.creditEntry.amount}), 0)`.mapWith(Number) })
      .from(s.creditEntry).where(and(eq(s.creditEntry.memberId, memberId), eq(s.creditEntry.source, 'milestone'))).groupBy(s.creditEntry.ref),
  ])
  const st = stats.get(memberId)!
  return rules.map((r) => {
    const level = reached.get(`${r.id}|${memberId}`) ?? ruleLevel(r, st)
    const p = ruleProgress(r, st, level)
    return {
      id: r.id,
      name: r.name,
      text: creditRuleText(r, labels, settings.currency),
      amount: r.amount,
      repeat: r.repeat,
      done: !r.repeat && level >= 1,
      pct: Math.round(p.pct * 100),
      paid: paid.find(x => x.ref === ruleRef(r.id))?.paid ?? 0,
      missing: p.parts.filter(x => x.actual < x.target).map(x => ({
        kind: x.condition.kind,
        actual: Math.round(x.actual * 10) / 10,
        target: Math.round(x.target * 10) / 10,
      })),
    }
  }).sort((a, b) => Number(a.done) - Number(b.done) || b.pct - a.pct || a.name.localeCompare(b.name, 'de'))
}

/* ------------------------------------------------------------------ Grundstatistik */

/** Credits im Umlauf, Mittelwert und Median je Konto, Zu- und Abfluss je Quelle und Monat (letzte `months` Monate) */
export async function creditStats(db: Db, now = new Date(), months = 12) {
  const settings = await loadCreditsSettings(db)
  const balances = await db.select({ balance: s.creditBalance.balance, held: s.creditBalance.held }).from(s.creditBalance)
  const values = balances.map(b => b.balance)
  const total = values.reduce((a, b) => a + b, 0)
  const to = now.toISOString().slice(0, 7)
  const fromDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1))
  const from = fromDate.toISOString().slice(0, 7)
  const month = sql<string>`DATE_FORMAT(${s.creditEntry.createdAt}, '%Y-%m')`
  const flows = await db.select({
    month,
    source: s.creditEntry.source,
    inflow: sql<number>`COALESCE(SUM(CASE WHEN ${s.creditEntry.amount} > 0 THEN ${s.creditEntry.amount} ELSE 0 END), 0)`.mapWith(Number),
    outflow: sql<number>`COALESCE(SUM(CASE WHEN ${s.creditEntry.amount} < 0 THEN -${s.creditEntry.amount} ELSE 0 END), 0)`.mapWith(Number),
    n: sql<number>`COUNT(*)`.mapWith(Number),
  }).from(s.creditEntry).where(sql`${s.creditEntry.createdAt} >= ${fromDate}`).groupBy(month, s.creditEntry.source)
  const sources = [...new Set(flows.map(f => f.source))].sort((a, b) => creditSourceLabel(a).localeCompare(creditSourceLabel(b), 'de'))
  const list = monthRange(from, to)
  const top = await db.select({ memberId: s.creditBalance.memberId, callsign: s.member.callsign, balance: s.creditBalance.balance })
    .from(s.creditBalance).innerJoin(s.member, eq(s.member.id, s.creditBalance.memberId)).orderBy(desc(s.creditBalance.balance)).limit(5)
  return {
    currency: settings.currency,
    accounts: balances.length,
    total,
    held: balances.reduce((a, b) => a + b.held, 0),
    mean: balances.length ? Math.round((total / balances.length) * 10) / 10 : 0,
    median: median(values),
    negative: values.filter(v => v < 0).length,
    top,
    months: list,
    sources: sources.map(key => ({
      key,
      label: creditSourceLabel(key),
      months: list.map((m) => {
        const f = flows.find(x => x.month === m && x.source === key)
        return { month: m, inflow: f?.inflow ?? 0, outflow: f?.outflow ?? 0, n: f?.n ?? 0 }
      }),
    })),
    totals: list.map((m) => {
      const fs = flows.filter(x => x.month === m)
      return { month: m, inflow: fs.reduce((a, f) => a + f.inflow, 0), outflow: fs.reduce((a, f) => a + f.outflow, 0) }
    }),
  }
}
