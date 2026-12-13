/**
 * Slotfreigaben aus bedingten Regeln auf Discord ankündigen (WUN-56) gegen eine echte MySQL: Freigabe der
 * Bedingungsrolle und Rangänderung lösen `personnel.unlockRule` aus, nur für Verbesserungen.
 * Die Ankündigung selbst ist abgefangen (keine Abhängigkeit von den Discord-Einstellungen der Test-DB).
 * Ohne DATABASE_URL übersprungen.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDb, eq, inArray, like, schema as s } from '@eudef/db'

const calls: { key: string, memberId: number, vars: Record<string, string> }[] = []
vi.mock('../../server/lib/personnel-messages.ts', async (orig) => {
  const mod = await orig<typeof import('../../server/lib/personnel-messages.ts')>()
  return {
    ...mod,
    announcePersonnel: vi.fn(async (_db: unknown, key: string, memberId: number, vars: Record<string, string>) => {
      calls.push({ key, memberId, vars })
      return true
    }),
  }
})

const { setUnlocks } = await import('../../server/lib/member-admin.ts')
const { promote } = await import('../../server/lib/promotions.ts')

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Regel-Freigaben auf Discord (WUN-56)', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `ru${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const chef = () => ({ id: ids.chef!, callsign: `${tag}-chef`, isSuperuser: true })
  const mine = () => calls.filter(c => c.memberId === ids.muster)

  beforeAll(async () => {
    ids.area = await insertId(db.insert(s.area).values({ code: `R${tag}`.slice(0, 16), name: `${tag} R`, color: '#888888' }))
    ids.gf = await insertId(db.insert(s.role).values({ name: `${tag} Gruppenführer`, slug: `${tag}-gf`, areaId: ids.area! }))
    ids.tf = await insertId(db.insert(s.role).values({ name: `${tag} Truppführer`, slug: `${tag}-tf`, areaId: ids.area! }))
    ids.san = await insertId(db.insert(s.role).values({ name: `${tag} Sanitäter`, slug: `${tag}-san`, areaId: ids.area! }))
    ids.career = await insertId(db.insert(s.career).values({ name: `${tag} Laufbahn` }))
    ids.group = await insertId(db.insert(s.rankGroup).values({ key: tag.slice(0, 16), name: `${tag} Gruppe`, color: '#888888' }))
    ids.track = await insertId(db.insert(s.rankTrack).values({ code: tag.slice(-4), name: `${tag} Track`, careerId: ids.career! }))
    ids.r1 = await insertId(db.insert(s.rank).values({ trackId: ids.track!, groupId: ids.group!, name: `${tag} Jäger`, sort: 1 }))
    ids.r2 = await insertId(db.insert(s.rank).values({ trackId: ids.track!, groupId: ids.group!, name: `${tag} Feldwebel`, sort: 2 }))
    // Regel 1: Gruppenführer freigeschaltet → Truppführer freigeschaltet; Regel 2: Rang Feldwebel → Sanitäter 1st UP
    ids.rule1 = await insertId(db.insert(s.unlockRule).values({ ifRoleId: ids.gf!, ifLevels: 'X', thenLevel: 'X', sort: 9000 }))
    await db.insert(s.unlockRuleTarget).values({ ruleId: ids.rule1!, roleId: ids.tf! })
    ids.rule2 = await insertId(db.insert(s.unlockRule).values({ ifRoleId: null, ifLevels: '', thenLevel: '1', sort: 9001 }))
    await db.insert(s.unlockRuleTarget).values({ ruleId: ids.rule2!, roleId: ids.san! })
    await db.insert(s.unlockRuleRank).values({ ruleId: ids.rule2!, rankId: ids.r2! })
    ids.chef = await insertId(db.insert(s.member).values({ callsign: `${tag}-chef` }))
    ids.muster = await insertId(db.insert(s.member).values({ callsign: `${tag}-muster`, careerId: ids.career!, rankId: ids.r1! }))
  })

  beforeEach(() => {
    calls.length = 0
  })

  afterAll(async () => {
    const members = [ids.chef!, ids.muster!]
    await db.delete(s.unlockRule).where(inArray(s.unlockRule.id, [ids.rule1!, ids.rule2!]))
    await db.delete(s.unlock).where(inArray(s.unlock.memberId, members))
    await db.delete(s.recordEntry).where(inArray(s.recordEntry.memberId, members))
    await db.delete(s.auditLog).where(inArray(s.auditLog.actorId, members))
    await db.delete(s.member).where(inArray(s.member.id, members))
    await db.delete(s.rank).where(inArray(s.rank.id, [ids.r1!, ids.r2!]))
    await db.delete(s.rankTrack).where(eq(s.rankTrack.id, ids.track!))
    await db.delete(s.rankGroup).where(eq(s.rankGroup.id, ids.group!))
    await db.delete(s.career).where(eq(s.career.id, ids.career!))
    await db.delete(s.role).where(like(s.role.slug, `${tag}-%`))
    await db.delete(s.area).where(like(s.area.name, `${tag}%`))
    await pool.end()
  })

  it('Freigabe der Bedingungsrolle: eigene Nachricht für die Rolle, Regel-Nachricht für die Folge-Rolle', async () => {
    await setUnlocks(db, chef(), ids.muster!, [{ roleId: ids.gf!, level: 'X' }])
    const own = mine().filter(c => c.key === 'personnel.unlock')
    const rule = mine().filter(c => c.key === 'personnel.unlockRule')
    expect(own).toHaveLength(1)
    expect(own[0]!.vars.rollen).toBe(`${tag} Gruppenführer`)
    expect(rule).toHaveLength(1)
    expect(rule[0]!.vars.rollen).toBe(`${tag} Truppführer`)
    expect(rule[0]!.vars.freigaben).toBe(`• ${tag} Truppführer: Freigeschaltet`)
    expect(rule[0]!.vars.freigaben_regel).toContain(`${tag} Gruppenführer`)
    expect(rule[0]!.vars.von).toBe(`${tag}-chef`)
    // Ordnung: erst die eigene Freigabe, dann die Regel
    expect(mine().map(c => c.key)).toEqual(['personnel.unlock', 'personnel.unlockRule'])
  })

  it('Entzug der Bedingungsrolle kündigt nichts an', async () => {
    await setUnlocks(db, chef(), ids.muster!, [{ roleId: ids.gf!, level: null }])
    expect(mine()).toHaveLength(0)
  })

  it('Beförderung auf einen Rang mit Regel kündigt die neue Stufe an, ohne Ankündigung nichts', async () => {
    await promote(db, chef(), ids.muster!, { toRankId: ids.r2!, kind: 'regular', reason: 'Test', date: '2031-01-01' }, { skipChecks: true, announce: true })
    const rule = mine().filter(c => c.key === 'personnel.unlockRule')
    expect(rule).toHaveLength(1)
    expect(rule[0]!.vars.freigaben).toBe(`• ${tag} Sanitäter: Fest ab 1st UP`)
    expect(rule[0]!.vars.regeln).toContain(`${tag} Feldwebel`)

    calls.length = 0
    await promote(db, chef(), ids.muster!, { toRankId: ids.r1!, kind: 'demotion', reason: 'Test', date: '2031-01-02' }, { skipChecks: true, announce: true })
    await promote(db, chef(), ids.muster!, { toRankId: ids.r2!, kind: 'regular', reason: 'Korrektur', date: '2031-01-03' }, { skipChecks: true })
    expect(mine().filter(c => c.key === 'personnel.unlockRule')).toHaveLength(0)
  })
})
