/**
 * Entwicklerportal › 10 Rechenregeln (nur Superuser): Version je Regel umschalten, zählende Version gegen die
 * Vergleichsversion (Schatten bzw. Rückfall) je Person vergleichen und die einmaligen Folgen eines Umschaltens zeigen
 * (Entscheidung thehairy 08.12.2026: Folgen vorher zeigen, nicht aufhalten). Den Stand liest calc-rules.ts.
 */
import { and, asc, desc, eq, inArray, isNull, schema as s } from '@eudef/db'
import {
  accountDiffs, activeVersions, CALC_RULE_CLEANUP_DAYS, CALC_RULE_KEYS, CALC_RULES_SETTING, type CalcRuleDef, type CalcRuleKey, type CalcRuleRegistry, type CalcRules,
  calcRuleState, calcRuleStates, calcRulesFor, type HoursField, isCalcRuleKey, listDiff, promotionChip, type PromotionDiff, promotionDiff, totalsDiffs, UNLOCK_LABELS,
} from '@eudef/domain'
import { calcRegistry, dropCalcRulesCache, readCalcRulesStored } from './calc-rules.ts'
import { accountsOf } from './hours.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { type Db, loadRanks } from './people.ts'
import { careerReadyMap, evaluatePromotion, promotionInputs } from './promotions.ts'
import { skilltreeReportsDue } from './skilltree-reports.ts'
import { pendingTrainingGrants } from './training.ts'
import { z } from 'zod'

/** Version umschalten (nur Superuser); wirkt sofort für alle, steht im Audit-Log */
export async function switchCalcRule(db: Db, actor: Actor, key: CalcRuleKey, version: string, now = new Date(), registry: CalcRuleRegistry = calcRegistry()) {
  const def = registry[key] as CalcRuleDef<unknown>
  if (!def.versions.some(v => v.version === version)) throw new ServiceError(`Version ${version} gibt es für „${def.title}“ nicht.`, 400)
  const stored = await readCalcRulesStored(db)
  const from = calcRuleState(key, def, stored[key], now).active
  if (from === version) return { changed: false }
  const next = { ...stored, [key]: { version, at: now.toISOString(), by: actor.id } }
  await db.transaction(async (tx) => {
    await tx.insert(s.setting).values({ key: CALC_RULES_SETTING, value: next, updatedById: actor.id })
      .onDuplicateKeyUpdate({ set: { value: next, updatedById: actor.id } })
    await tx.insert(s.auditLog).values({ actorId: actor.id, action: 'calcRule.switch', entity: 'calc-rule', entityId: key, data: { from, to: version } })
  })
  dropCalcRulesCache()
  return { changed: true }
}

const r2 = (n: number) => Math.round(n * 100) / 100

/** Je Person: Kennzahlen beider Versionen und was sich unterscheidet; `a` = zählt, `b` = Vergleichsversion */
export interface CalcCompareRow {
  id: number
  callsign: string
  rank: string
  changed: boolean
  /** Einsatzzeit gesamt (ohne Weitergabe) und Ausbildungszeit gesamt */
  operation: { a: number, b: number }
  training: { a: number, b: number }
  /** Beförderungsstand als Chip-Text */
  promotion: { a: string, b: string, changed: boolean }
  areas: { code: string, name: string, color: string, field: HoursField, a: number, b: number }[]
  reqs: PromotionDiff['reqs']
  /** Laufbahnen (Wechselregeln), nur in a bzw. nur in b */
  careers: { onlyA: string[], onlyB: string[] }
  /** Würde beim Umschalten auf b sofort vergeben bzw. ans LMS gemeldet */
  grants: string[]
  reports: string[]
}

export interface CalcComparison {
  key: CalcRuleKey
  /** zählt */
  a: string
  /** Vergleich (Schatten oder Rückfall) */
  b: string
  members: number
  changed: number
  /** Folgen beim Umschalten auf b: Personen mit anderem Beförderungsstand, Freigaben, LMS-Meldungen */
  consequences: { promotion: number, grants: number, reports: number, careers: number }
  rows: CalcCompareRow[]
}

/**
 * Vergleich einer Regel: zählende Version gegen Vergleichsversion (Schatten bzw. Rückfall) für alle aktiven Mitglieder.
 * Die andere Regel rechnet in beiden Fällen mit ihrer zählenden Version. Dazu die einmaligen Folgen, die ein Umschalten
 * sofort auslöst (Freigaben aus dem Ausbildungscenter, LMS-Meldungen); null = keine Vergleichsversion.
 */
export async function compareCalcRule(db: Db, key: CalcRuleKey, now = new Date(), registry: CalcRuleRegistry = calcRegistry()): Promise<CalcComparison | null> {
  const states = calcRuleStates(await readCalcRulesStored(db), now, registry)
  const st = states[key]
  if (!st.compare) return null
  const base = activeVersions(states)
  const A = calcRulesFor(base, registry)
  const B = calcRulesFor({ ...base, [key]: st.compare }, registry)
  const [people, ranks] = await Promise.all([
    db.select({ id: s.member.id, callsign: s.member.callsign, rankId: s.member.rankId }).from(s.member)
      .where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn))).orderBy(asc(s.member.callsign)),
    loadRanks(db),
  ])
  const ids = people.map(p => p.id)
  const side = async (C: CalcRules) => {
    const [acc, promo, careers, grants, reports] = await Promise.all([
      accountsOf(db, ids, C),
      promotionInputs(db, ids, now, ranks, C),
      careerReadyMap(db, ids, now, C),
      key === 'hours' ? pendingTrainingGrants(db, { memberIds: ids, calc: C }) : null,
      key === 'hours' ? skilltreeReportsDue(db, C) : [],
    ])
    const info = new Map(ids.map((id) => {
      const i = promo.inputs.get(id)
      return [id, i ? evaluatePromotion(i, promo.avg, now, promo.labels, C.promotion) : null] as const
    }))
    return { acc, info, careers, grants, reports }
  }
  const [a, b] = await Promise.all([side(A), side(B)])
  const master = a.acc.master
  const area = (id: number) => master.areas.find(x => x.id === id)
  const grantKey = (g: { roleId: number, level: string }) => `${g.roleId}:${g.level}`
  const rows = people.map((p): CalcCompareRow => {
    const ta = a.acc.totals.get(p.id)
    const tb = b.acc.totals.get(p.id)
    const pa = a.info.get(p.id) ?? null
    const pb = b.info.get(p.id) ?? null
    const pd = promotionDiff(pa, pb)
    const ca = (a.careers.get(p.id) ?? []).map(c => c.name)
    const cb = (b.careers.get(p.id) ?? []).map(c => c.name)
    const have = new Set((a.grants?.pending.get(p.id) ?? []).map(grantKey))
    const grants = (b.grants?.pending.get(p.id) ?? []).filter(g => !have.has(grantKey(g)))
      .map(g => `${b.grants!.master!.roleName(g.roleId)}: ${UNLOCK_LABELS[g.level]}`)
    const sentA = new Set(a.reports.filter(r => r.memberId === p.id).map(r => r.reportId))
    const reports = b.reports.filter(r => r.memberId === p.id && !sentA.has(r.reportId)).map(r => r.name)
    const areas = accountDiffs(a.acc.accounts.get(p.id), b.acc.accounts.get(p.id)).map((d) => {
      const x = area(d.areaId)
      return { code: x?.code ?? '?', name: x?.name ?? 'Unbekannter Bereich', color: x?.color ?? '#9AA3B2', field: d.field, a: r2(d.a), b: r2(d.b) }
    })
    const careers = listDiff(ca, cb)
    const totals = totalsDiffs(ta, tb)
    const chip = (i: typeof pa) => (i ? promotionChip(i) : '—')
    return {
      id: p.id,
      callsign: p.callsign,
      rank: p.rankId ? ranks.byId.get(p.rankId)?.abbr ?? '' : '',
      changed: !!(areas.length || totals.length || pd || careers.onlyA.length || careers.onlyB.length || grants.length || reports.length),
      operation: { a: ta?.operation ?? 0, b: tb?.operation ?? 0 },
      training: { a: ta?.training ?? 0, b: tb?.training ?? 0 },
      promotion: { a: chip(pa), b: chip(pb), changed: !!pd?.status },
      areas,
      reqs: pd?.reqs ?? [],
      careers,
      grants,
      reports,
    }
  })
  return {
    key,
    a: st.active,
    b: st.compare,
    members: rows.length,
    changed: rows.filter(r => r.changed).length,
    consequences: {
      promotion: rows.filter(r => r.promotion.changed).length,
      grants: rows.reduce((n, r) => n + r.grants.length, 0),
      reports: rows.reduce((n, r) => n + r.reports.length, 0),
      careers: rows.filter(r => r.careers.onlyB.length).length,
    },
    rows,
  }
}

const HISTORY = 12

/** Eingabe zum Umschalten */
export const CalcRuleSwitch = z.object({
  key: z.string().refine(isCalcRuleKey, 'Unbekannte Rechenregel'),
  version: z.string().trim().min(1).max(16),
})
export type CalcRuleSwitch = z.infer<typeof CalcRuleSwitch>

/** Seite 10 Rechenregeln: je Regel Versionen, Zustand, Vergleich und der Verlauf der Umschaltungen */
export async function loadCalcRulesPage(db: Db, now = new Date(), registry: CalcRuleRegistry = calcRegistry()) {
  const states = calcRuleStates(await readCalcRulesStored(db), now, registry)
  const [history, people, comparisons] = await Promise.all([
    db.select({ at: s.auditLog.at, entityId: s.auditLog.entityId, data: s.auditLog.data, by: s.member.callsign })
      .from(s.auditLog).leftJoin(s.member, eq(s.member.id, s.auditLog.actorId))
      .where(and(eq(s.auditLog.entity, 'calc-rule'), eq(s.auditLog.action, 'calcRule.switch')))
      .orderBy(desc(s.auditLog.at), desc(s.auditLog.id)).limit(HISTORY),
    db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member)
      .where(inArray(s.member.id, CALC_RULE_KEYS.map(k => states[k].by).filter((x): x is number => x != null).concat(0))),
    Promise.all(CALC_RULE_KEYS.map(k => compareCalcRule(db, k, now, registry))),
  ])
  return {
    rules: CALC_RULE_KEYS.map((key, i) => {
      const def = registry[key] as CalcRuleDef<unknown>
      const st = states[key]
      return {
        key,
        title: def.title,
        description: def.description,
        stable: def.stable,
        versions: def.versions.map(v => ({ version: v.version, title: v.title, description: v.description, pr: v.pr ?? null })),
        state: { ...st, byName: st.by != null ? people.find(p => p.id === st.by)?.callsign ?? 'Gelöschtes Mitglied' : null },
        comparison: comparisons[i] ?? null,
      }
    }),
    history: history.map((h) => {
      const d = (h.data ?? {}) as { from?: string, to?: string }
      const key = h.entityId ?? ''
      return { at: h.at.toISOString(), by: h.by ?? 'Gelöschtes Mitglied', key, title: isCalcRuleKey(key) ? registry[key].title : key, from: d.from ?? '?', to: d.to ?? '?' }
    }),
    cleanupDays: CALC_RULE_CLEANUP_DAYS,
  }
}

/** Kachel der Übersicht: je Regel Modus und Hinweis; Abweichungen nur, wenn eine Vergleichsversion rechnet */
export async function loadCalcRulesSummary(db: Db, now = new Date(), registry: CalcRuleRegistry = calcRegistry()) {
  const states = calcRuleStates(await readCalcRulesStored(db), now, registry)
  const compared = await Promise.all(CALC_RULE_KEYS.map(k => (states[k].compare ? compareCalcRule(db, k, now, registry) : null)))
  return {
    rules: CALC_RULE_KEYS.map((key, i) => ({
      key,
      title: registry[key].title,
      mode: states[key].mode,
      active: states[key].active,
      compare: states[key].compare,
      cleanup: states[key].cleanup,
      missing: states[key].missing,
      changed: compared[i]?.changed ?? 0,
    })),
  }
}
