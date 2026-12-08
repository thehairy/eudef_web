/**
 * Rechenregeln in Versionen gegen eine echte MySQL: eine erfundene Version 2 der Stundenberechnung (rechnet die
 * Gutschrift aus Dauer × Faktor neu) im Schatten, Vergleich je Person mit Folgen-Vorschau (Freigabe aus dem
 * Ausbildungscenter), erfundene Version 2 der Beförderungsregel (anderer Stand), Umschalten mit Verlauf, Rückfall auf
 * `stable`, wenn die gespeicherte Version im Code fehlt. Ohne DATABASE_URL übersprungen. Nur erfundene Namen mit
 * Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, like, schema as s } from '@eudef/db'
import { CALC_RULES, CALC_RULES_SETTING, type CalcRuleRegistry, calcRulesFor, HOURS_V1, type HoursRule, PROMOTION_V1, type PromotionRule } from '@eudef/domain'
import { activeCalcRules, dropCalcRulesCache, loadCalcRuleStates } from '../../server/lib/calc-rules.ts'
import { compareCalcRule, loadCalcRulesPage, switchCalcRule } from '../../server/lib/calc-rules-page.ts'
import { accountsOf, memberHours } from '../../server/lib/hours.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { addRole, roleData, saveRules } from '../../server/lib/role-admin.ts'
import { applyTrainingGrants } from '../../server/lib/training.ts'

const url = process.env.DATABASE_URL

/** Erfundene Version 2: Gutschrift = Dauer × Faktor aus dem AAR, ohne AAR der gespeicherte Wert */
const HOURS_V2: HoursRule = {
  ...HOURS_V1,
  participationCredit: x => (x.factor != null && x.durationHours != null ? Math.round(x.durationHours * x.factor * 100) / 100 : x.stored),
}
const registry: CalcRuleRegistry = {
  hours: { ...CALC_RULES.hours, versions: [...CALC_RULES.hours.versions, { version: '2', title: 'Probe', description: 'Dauer × Faktor', rule: HOURS_V2 }] },
  promotion: CALC_RULES.promotion,
}

/** Erfundene Version 2 der Beförderungsregel: +KI seit der letzten Beförderung gilt immer als erfüllt (99 h) */
const PROMOTION_V2: PromotionRule = { ...PROMOTION_V1, step: () => 99 }
const registryP: CalcRuleRegistry = {
  hours: CALC_RULES.hours,
  promotion: { ...CALC_RULES.promotion, versions: [...CALC_RULES.promotion.versions, { version: '2', title: 'Probe', description: '+KI immer erfüllt', rule: PROMOTION_V2 }] },
}

describe.skipIf(!url)('Rechenregeln gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `r${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const actor = () => ({ id: ids.admin!, callsign: `${tag}-admin` })
  const now = new Date()
  let savedRules: Awaited<ReturnType<typeof roleData>>['rules'] = []
  let oldSetting: unknown

  beforeAll(async () => {
    const [cur] = await db.select().from(s.setting).where(eq(s.setting.key, CALC_RULES_SETTING))
    oldSetting = cur?.value
    await db.delete(s.setting).where(eq(s.setting.key, CALC_RULES_SETTING))
    dropCalcRulesCache()
    savedRules = (await roleData(db)).rules
    ids.area = await insertId(db.insert(s.area).values({ code: `R${tag}`.slice(0, 16), name: `${tag} Bereich`, color: '#888888' }))
    ids.admin = await insertId(db.insert(s.member).values({ callsign: `${tag}-admin` }))
    ids.muster = await insertId(db.insert(s.member).values({ callsign: `${tag}-muster` }))
    ids.gleich = await insertId(db.insert(s.member).values({ callsign: `${tag}-gleich` }))
    ids.schuetze = (await addRole(db, actor(), `${tag} Schütze`, ids.area)).id
    ids.grenadier = (await addRole(db, actor(), `${tag} Grenadier`, ids.area)).id
    // Mit AAR (Faktor 2): gespeichert 4 h, Version 2 rechnet 4 h × 2 = 8 h
    ids.op = await insertId(db.insert(s.operation).values({ type: 'main_event', title: `${tag} Einsatz`, date: '2025-02-01', creditHours: 4, durationHours: 4 }))
    await db.insert(s.aar).values({ operationId: ids.op, status: 'final', creditFactor: 2, finalizedAt: new Date('2025-02-02T10:00:00Z') })
    // Ohne AAR (Import): beide Versionen nehmen die gespeicherten 3 h
    ids.imp = await insertId(db.insert(s.operation).values({ type: 'main_event', title: `${tag} Import`, date: '2025-01-01', creditHours: 3, durationHours: 3 }))
    await db.insert(s.participation).values([
      { operationId: ids.op, memberId: ids.muster, roleId: ids.schuetze, roleName: 'Schütze', areaId: ids.area },
      { operationId: ids.imp, memberId: ids.gleich, roleId: ids.schuetze, roleName: 'Schütze', areaId: ids.area },
    ])
    // Beförderung: nächster Rang braucht 5 h +KI, die „stufe“ nicht hat (Version 1: in Arbeit, Version 2: fällig)
    ids.career = await insertId(db.insert(s.career).values({ name: `${tag} Laufbahn`, sort: 90 }))
    ids.group = await insertId(db.insert(s.rankGroup).values({ key: tag.slice(0, 16), name: `${tag} Gruppe`, color: '#777777', sort: 90 }))
    ids.track = await insertId(db.insert(s.rankTrack).values({ code: Math.random().toString(36).slice(2, 5).toUpperCase(), name: `${tag} Tabelle`, careerId: ids.career, sort: 90 }))
    ids.r0 = await insertId(db.insert(s.rank).values({ trackId: ids.track, groupId: ids.group, name: `${tag} Schütze`, sort: 0, kiHours: 0 }))
    ids.r1 = await insertId(db.insert(s.rank).values({ trackId: ids.track, groupId: ids.group, name: `${tag} Gefreiter`, sort: 1, kiHours: 5 }))
    const day = (offset: number) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10)
    ids.stufe = await insertId(db.insert(s.member).values({ callsign: `${tag}-stufe`, careerId: ids.career, rankId: ids.r0, lastPromotionOn: day(-100), joinedOn: day(-200) }))
    // Freigabe Grenadier ab 6 h als Schütze: nur mit Version 2 erfüllt
    const rules = savedRules.map(({ id: _id, ...r }) => r)
    await saveRules(db, actor(), [...rules, {
      ifRoleId: null, ifLevels: [], rankIds: [], rankMode: 'and', thenRoleIds: [ids.grenadier], thenLevel: 'X',
      conditions: [{ kind: 'roleHours', roleId: ids.schuetze, hours: 6 }],
    }])
  })

  afterAll(async () => {
    if (oldSetting === undefined) await db.delete(s.setting).where(eq(s.setting.key, CALC_RULES_SETTING))
    else await db.update(s.setting).set({ value: oldSetting }).where(eq(s.setting.key, CALC_RULES_SETTING))
    dropCalcRulesCache()
    await saveRules(db, actor(), savedRules.map(({ id: _id, ...r }) => r))
    await db.delete(s.operation).where(like(s.operation.title, `${tag}%`))
    await db.delete(s.auditLog).where(eq(s.auditLog.actorId, ids.admin!))
    await db.delete(s.member).where(like(s.member.callsign, `${tag}-%`))
    await db.delete(s.rank).where(eq(s.rank.trackId, ids.track!))
    await db.delete(s.rankTrack).where(eq(s.rankTrack.id, ids.track!))
    await db.delete(s.rankGroup).where(eq(s.rankGroup.id, ids.group!))
    await db.delete(s.career).where(eq(s.career.id, ids.career!))
    await db.delete(s.role).where(like(s.role.name, `${tag}%`))
    await db.delete(s.area).where(like(s.area.name, `${tag}%`))
    await pool.end()
  })

  it('ohne Eintrag zählt Version 1; alle Stundenquellen rechnen mit der übergebenen Version', async () => {
    expect((await activeCalcRules(db)).versions).toEqual({ hours: '1', promotion: '1' })
    const v1 = await accountsOf(db, [ids.muster!, ids.gleich!])
    const v2 = await accountsOf(db, [ids.muster!, ids.gleich!], calcRulesFor({ hours: '2' }, registry))
    expect(v1.accounts.get(ids.muster!)!.get(ids.area!)!.operation).toBe(4)
    expect(v2.accounts.get(ids.muster!)!.get(ids.area!)!.operation).toBe(8)
    expect(v2.totals.get(ids.muster!)!.operation).toBe(8)
    expect(v2.accounts.get(ids.gleich!)!.get(ids.area!)!.operation).toBe(3)
    const h = await memberHours(db, ids.muster!, { calc: calcRulesFor({ hours: '2' }, registry) })
    expect(h.totals.operation).toBe(8)
    expect(h.areas.find(a => a.id === ids.area)!.roles[0]!.missions[0]!.hours).toBe(8)
  })

  it('Schatten: Vergleich je Person mit Folgen-Vorschau, ohne etwas zu vergeben', async () => {
    const c = (await compareCalcRule(db, 'hours', now, registry))!
    expect(c).toMatchObject({ a: '1', b: '2' })
    const muster = c.rows.find(r => r.id === ids.muster)!
    expect(muster).toMatchObject({ changed: true, operation: { a: 4, b: 8 } })
    expect(muster.areas).toContainEqual(expect.objectContaining({ field: 'operation', a: 4, b: 8 }))
    expect(muster.grants).toEqual([`${tag} Grenadier: Freigeschaltet`])
    expect(c.rows.find(r => r.id === ids.gleich)!.changed).toBe(false)
    expect(c.consequences.grants).toBeGreaterThanOrEqual(1)
    // Version 2 zählt nicht: Die Vergabe läuft mit Version 1 und gibt nichts
    expect(await applyTrainingGrants(db, { memberIds: [ids.muster!] })).toBe(0)
    // Nur eine Version der Beförderungsregel: kein Vergleich
    expect(await compareCalcRule(db, 'promotion', now, registry)).toBeNull()
  })

  it('Beförderungsregel im Schatten: anderer Stand je Person zählt als einmalige Folge', async () => {
    const c = (await compareCalcRule(db, 'promotion', now, registryP))!
    expect(c).toMatchObject({ a: '1', b: '2' })
    const stufe = c.rows.find(r => r.id === ids.stufe)!
    expect(stufe.changed).toBe(true)
    expect(stufe.promotion.changed).toBe(true)
    expect(stufe.promotion.a).not.toBe(stufe.promotion.b)
    expect(stufe.reqs.length).toBeGreaterThan(0)
    // Stunden bleiben gleich: Die Stundenregel rechnet auf beiden Seiten mit ihrer zählenden Version
    expect(stufe.operation).toEqual({ a: 0, b: 0 })
    expect(c.consequences.promotion).toBeGreaterThanOrEqual(1)
    expect(c.consequences.grants).toBe(0)
  })

  it('Umschalten: wirkt mit Verlauf, gleiche Version ändert nichts, unbekannte Version abgelehnt', async () => {
    await expect(switchCalcRule(db, actor(), 'hours', '9', now, registry)).rejects.toBeInstanceOf(ServiceError)
    expect(await switchCalcRule(db, actor(), 'hours', '2', now, registry)).toEqual({ changed: true })
    expect(await switchCalcRule(db, actor(), 'hours', '2', now, registry)).toEqual({ changed: false })
    const page = await loadCalcRulesPage(db, now, registry)
    const hours = page.rules.find(r => r.key === 'hours')!
    expect(hours.state).toMatchObject({ active: '2', compare: '1', mode: 'switched', cleanup: false, byName: `${tag}-admin` })
    expect(page.history[0]).toMatchObject({ by: `${tag}-admin`, key: 'hours', from: '1', to: '2' })
    // Rückfall-Vergleich: zählt 2, Version 1 rechnet mit; beim Zurückschalten würde nichts vergeben
    const muster = hours.comparison!.rows.find(r => r.id === ids.muster)!
    expect(muster).toMatchObject({ operation: { a: 8, b: 4 }, grants: [] })
  })

  it('gespeicherte Version fehlt im Code: es zählt stable, Hinweis', async () => {
    // Das echte Verzeichnis kennt Version 2 nicht
    dropCalcRulesCache()
    const st = await loadCalcRuleStates(db, now)
    expect(st.hours).toMatchObject({ active: '1', missing: '2' })
    expect((await activeCalcRules(db)).hours).toBe(HOURS_V1)
    expect((await accountsOf(db, [ids.muster!])).accounts.get(ids.muster!)!.get(ids.area!)!.operation).toBe(4)
  })
})
