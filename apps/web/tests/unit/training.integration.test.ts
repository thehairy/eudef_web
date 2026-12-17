/**
 * Ausbildungscenter gegen eine echte MySQL: Meilensteine pflegen, Regeln mit Stunden-/Meilenstein-Bedingungen speichern,
 * einmalige Vergabe (bleibt bei Abzug, kommt nach Senken von Hand nicht wieder), Akteneintrag, Löschschutz.
 * Ohne DATABASE_URL übersprungen. Nur erfundene Namen mit Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { and, createDb, eq, like, schema as s } from '@eudef/db'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { addMilestone, deleteMilestone, milestoneList } from '../../server/lib/milestones.ts'
import { addRole, capRoleUnlocks, deleteRole, roleData, saveRules } from '../../server/lib/role-admin.ts'
import { loadMaster, loadUnlockCodes } from '../../server/lib/mission-data.ts'
import { applyTrainingGrants, memberTraining, setMemberMilestone, trainingProgress } from '../../server/lib/training.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Ausbildungscenter gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `t${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const actor = () => ({ id: ids.admin!, callsign: `${tag}-admin` })
  const level = async (roleId: number) => (await db.select().from(s.unlock).where(and(eq(s.unlock.memberId, ids.muster!), eq(s.unlock.roleId, roleId))))[0]?.level ?? null
  let savedRules: Awaited<ReturnType<typeof roleData>>['rules'] = []

  beforeAll(async () => {
    savedRules = (await roleData(db)).rules
    ids.area = await insertId(db.insert(s.area).values({ code: `A${tag}`.slice(0, 16), name: `${tag} Infanterie`, color: '#888888' }))
    ids.admin = await insertId(db.insert(s.member).values({ callsign: `${tag}-admin` }))
    ids.muster = await insertId(db.insert(s.member).values({ callsign: `${tag}-muster` }))
    ids.schuetze = (await addRole(db, actor(), `${tag} Schütze`, ids.area)).id
    ids.grenadier = (await addRole(db, actor(), `${tag} Grenadier`, ids.area)).id
    ids.spaeher = (await addRole(db, actor(), `${tag} Späher`, ids.area)).id
    ids.op = await insertId(db.insert(s.operation).values({ type: 'main_event', title: `${tag} Einsatz`, date: '2025-01-10', creditHours: 12 }))
    await db.insert(s.participation).values({ operationId: ids.op, memberId: ids.muster, roleId: ids.schuetze, roleName: 'Schütze', areaId: ids.area })
  })

  afterAll(async () => {
    await saveRules(db, actor(), savedRules.map(({ id: _id, ...r }) => r))
    await db.delete(s.operation).where(like(s.operation.title, `${tag}%`))
    await db.delete(s.auditLog).where(eq(s.auditLog.actorId, ids.admin!))
    await db.delete(s.member).where(like(s.member.callsign, `${tag}-%`))
    await db.delete(s.role).where(like(s.role.name, `${tag}%`))
    await db.delete(s.area).where(like(s.area.name, `${tag}%`))
    await pool.end()
  })

  it('Meilensteine anlegen, doppelt abgelehnt, Reihenfolge', async () => {
    ids.ms1 = (await addMilestone(db, actor(), ids.area!, 'Abschluss Stufe I')).id
    ids.ms2 = (await addMilestone(db, actor(), ids.area!, 'Abschluss Stufe II')).id
    await expect(addMilestone(db, actor(), ids.area!, 'abschluss stufe i')).rejects.toBeInstanceOf(ServiceError)
    const list = (await milestoneList(db)).filter(m => m.areaId === ids.area)
    expect(list.map(m => m.name)).toEqual(['Abschluss Stufe I', 'Abschluss Stufe II'])
  })

  it('Regel speichern; vergibt erst, wenn alle Bedingungen erfüllt sind, mit Akteneintrag', async () => {
    const rules = (await roleData(db)).rules.map(({ id: _id, ...r }) => r)
    await saveRules(db, actor(), [...rules, {
      ifRoleId: null, ifLevels: [], rankIds: [], rankMode: 'and', thenRoleIds: [ids.grenadier!], thenLevel: 'X',
      conditions: [{ kind: 'roleHours', roleId: ids.schuetze!, hours: 10 }, { kind: 'milestone', milestoneId: ids.ms2! }],
    }])
    const saved = (await roleData(db)).rules.find(r => r.thenRoleIds.includes(ids.grenadier!))
    expect(saved?.conditions).toHaveLength(2)
    expect(saved?.conditions.some(c => c.or)).toBe(false)

    expect(await applyTrainingGrants(db, { memberIds: [ids.muster!] })).toBe(0)
    expect(await level(ids.grenadier!)).toBeNull()

    const res = await setMemberMilestone(db, actor(), ids.muster!, ids.ms2!, { achieved: true, date: '2025-01-11', note: 'gut' })
    expect(res).toEqual({ changed: true, granted: 1 })
    expect(await level(ids.grenadier!)).toBe('X')
    const records = await db.select().from(s.recordEntry).where(eq(s.recordEntry.memberId, ids.muster!))
    expect(records.map(r => r.text).join('\n')).toContain('Meilenstein erreicht: Abschluss Stufe II')
    expect(records.map(r => r.text).join('\n')).toContain('Slotfreigabe aus dem Ausbildungscenter')
  })

  it('bleibt bei Stundenabzug und Zurücknehmen; nach Senken von Hand keine erneute Vergabe', async () => {
    await db.update(s.participation).set({ creditHours: 0 }).where(eq(s.participation.operationId, ids.op!))
    await setMemberMilestone(db, actor(), ids.muster!, ids.ms2!, { achieved: false })
    expect(await applyTrainingGrants(db, { memberIds: [ids.muster!] })).toBe(0)
    expect(await level(ids.grenadier!)).toBe('X')

    await db.update(s.participation).set({ creditHours: null }).where(eq(s.participation.operationId, ids.op!))
    await setMemberMilestone(db, actor(), ids.muster!, ids.ms2!, { achieved: true })
    await db.update(s.unlock).set({ level: '2' }).where(and(eq(s.unlock.memberId, ids.muster!), eq(s.unlock.roleId, ids.grenadier!)))
    expect(await applyTrainingGrants(db, { memberIds: [ids.muster!] })).toBe(0)
    expect(await level(ids.grenadier!)).toBe('2')
  })

  it('ODER-Verknüpfung wird gespeichert und geladen', async () => {
    const rules = (await roleData(db)).rules.map(({ id: _id, ...r }) => r)
    await saveRules(db, actor(), [...rules, {
      ifRoleId: null, ifLevels: [], rankIds: [], rankMode: 'and', thenRoleIds: [ids.spaeher!], thenLevel: '2',
      // „or“ an der ersten Bedingung wird beim Speichern verworfen
      conditions: [{ kind: 'milestone', milestoneId: ids.ms1!, or: true }, { kind: 'roleHours', roleId: ids.schuetze!, hours: 500, or: true }],
    }])
    const saved = (await roleData(db)).rules.find(r => r.thenRoleIds.includes(ids.spaeher!))!
    expect(saved.conditions.map(c => !!c.or)).toEqual([false, true])
    await setMemberMilestone(db, actor(), ids.muster!, ids.ms1!, { achieved: true, date: '2025-01-12' })
    expect(await level(ids.spaeher!)).toBe('2')
    const goal = (await memberTraining(db, ids.muster!, false))!.goals.find(g => g.roleId === ids.spaeher)!
    expect(goal.parts.map(p => [p.or, p.met])).toEqual([[false, true], [true, false]])
  })

  it('Einsätze im Bereich: gezählt je Bereich der Rolle, gespeichert und geladen', async () => {
    const { progress } = await trainingProgress(db, [ids.muster!])
    expect(progress.get(ids.muster!)!.areaEvents!.get(ids.area!)).toBe(1)
    const before = (await roleData(db)).rules.map(({ id: _id, ...r }) => r)
    await saveRules(db, actor(), [...before, {
      ifRoleId: null, ifLevels: [], rankIds: [], rankMode: 'and', thenRoleIds: [ids.grenadier!], thenLevel: 'X',
      conditions: [{ kind: 'areaEvents', areaId: ids.area!, count: 3 }],
    }])
    const saved = (await roleData(db)).rules.find(r => r.conditions.some(c => c.kind === 'areaEvents'))!
    expect(saved.conditions).toEqual([{ kind: 'areaEvents', areaId: ids.area, count: 3 }])
    await expect(saveRules(db, actor(), [...before, { ...saved, conditions: [{ kind: 'areaEvents', areaId: ids.area!, count: 0 }] }])).rejects.toBeInstanceOf(ServiceError)
    await saveRules(db, actor(), before)
  })

  it('Profil-Reiter: Stand und Fortschritt', async () => {
    const t = await memberTraining(db, ids.muster!, false)
    const area = t!.areas.find(a => a.id === ids.area)!
    expect(area.milestones.map(m => !!m.achieved)).toEqual([true, true])
    expect(area.operationHours).toBe(12)
    const goal = t!.goals.find(g => g.roleId === ids.grenadier)!
    expect(goal.status).toBe('granted')
    expect(goal.parts.map(p => [p.have, p.need, p.met])).toEqual([[12, 10, true], [null, null, true]])
  })

  it('BUG-27: „Rolle hat Freigabe“ als Bedingung, Regel live statt fest, Kette zu fester Regel', async () => {
    const funker = (await addRole(db, actor(), `${tag} Funker`, ids.area)).id
    const mg = (await addRole(db, actor(), `${tag} MG`, ids.area)).id
    const before = (await roleData(db)).rules.map(({ id: _id, ...r }) => r)
    const base = { ifRoleId: null, ifLevels: [], rankIds: [], rankMode: 'and' as const }
    await saveRules(db, actor(), [...before,
      { ...base, thenRoleIds: [funker], thenLevel: '1', live: true, conditions: [{ kind: 'roleUnlock', roleId: ids.spaeher!, levels: ['2', '-'] }, { kind: 'milestone', milestoneId: ids.ms1! }] },
      { ...base, thenRoleIds: [mg], thenLevel: '2', conditions: [{ kind: 'roleUnlock', roleId: funker, levels: ['1', 'X'] }] },
    ])
    const saved = (await roleData(db)).rules.find(r => r.thenRoleIds.includes(funker))!
    expect(saved.live).toBe(true)
    expect(saved.conditions[0]).toEqual({ kind: 'roleUnlock', roleId: ids.spaeher, levels: ['2', '-'] })
    expect((await roleData(db)).rules.find(r => r.thenRoleIds.includes(mg))!.live).toBeUndefined()

    const code = async (roleId: number) => (await loadUnlockCodes(db, await loadMaster(db), [ids.muster!]))(ids.muster!, roleId)
    // Späher 2nd (fest aus dem ODER-Test) + Meilenstein I → Funker 1st UP live, ohne eigene Freigabe
    expect(await code(funker)).toBe('1')
    expect(await level(funker)).toBeNull()
    const goal = (await memberTraining(db, ids.muster!, false))!.goals.find(g => g.roleId === funker)!
    expect([goal.status, goal.live]).toEqual(['rule', true])
    // Kette: die feste Regel für MG sieht die live berechnete Funker-Stufe
    expect(await applyTrainingGrants(db, { memberIds: [ids.muster!] })).toBe(1)
    expect(await level(mg)).toBe('2')

    // Bedingung fällt weg → Regel greift nicht mehr; die feste MG-Freigabe bleibt
    await setMemberMilestone(db, actor(), ids.muster!, ids.ms1!, { achieved: false })
    expect(await code(funker)).toBe('-')
    expect(await level(mg)).toBe('2')
    await setMemberMilestone(db, actor(), ids.muster!, ids.ms1!, { achieved: true, date: '2025-01-12' })
    await saveRules(db, actor(), before)
    await deleteRole(db, actor(), funker).catch(() => {})
    await deleteRole(db, actor(), mg).catch(() => {})
  })

  it('BUG-27: Vorstufe der eigenen Rolle als Bedingung; nach Sammelbegrenzung vergibt die Regel wieder', async () => {
    const mun = (await addRole(db, actor(), `${tag} Munition`, ids.area)).id
    const before = (await roleData(db)).rules.map(({ id: _id, ...r }) => r)
    const base = { ifRoleId: null, ifLevels: [], rankIds: [], rankMode: 'and' as const }
    // 2nd UP → 1st UP, wenn die eigene Vorstufe erreicht ist und Meilenstein I
    await saveRules(db, actor(), [...before,
      { ...base, thenRoleIds: [mun], thenLevel: '1', conditions: [{ kind: 'roleUnlock', roleId: mun, levels: ['2'] }, { kind: 'milestone', milestoneId: ids.ms1! }] },
    ])
    expect(await applyTrainingGrants(db, { memberIds: [ids.muster!] })).toBe(0)
    await db.insert(s.unlock).values({ memberId: ids.muster!, roleId: mun, level: '2' })
    expect(await applyTrainingGrants(db, { memberIds: [ids.muster!] })).toBe(1)
    expect(await level(mun)).toBe('1')

    // Einmal zurücksetzen (BUG-26), danach vergibt die Regel regulär wieder
    await capRoleUnlocks(db, actor(), mun, { cap: '2', overrideBans: false, dropBase: false, note: '' }, true)
    expect(await level(mun)).toBe('2')
    expect(await applyTrainingGrants(db, { memberIds: [ids.muster!] })).toBe(1)
    expect(await level(mun)).toBe('1')
    await saveRules(db, actor(), before)
    await db.delete(s.unlock).where(eq(s.unlock.roleId, mun))
    await deleteRole(db, actor(), mun).catch(() => {})
  })

  it('Löschen: Meilenstein nur mit Bestätigung, Regeln mit ihm fallen weg; Rolle löscht Regeln mit Stunden auf sie', async () => {
    const e = await deleteMilestone(db, actor(), ids.ms2!).then(() => null, (err: unknown) => err)
    expect((e as ServiceError).status).toBe(409)
    expect((e as ServiceError).confirm).toHaveLength(2)
    await deleteMilestone(db, actor(), ids.ms2!, true)
    expect((await roleData(db)).rules.some(r => r.thenRoleIds.includes(ids.grenadier!))).toBe(false)
    expect(await level(ids.grenadier!)).toBe('2')

    const rules = (await roleData(db)).rules.map(({ id: _id, ...r }) => r)
    await saveRules(db, actor(), [...rules, {
      ifRoleId: null, ifLevels: [], rankIds: [], rankMode: 'and', thenRoleIds: [ids.grenadier!], thenLevel: 'X',
      conditions: [{ kind: 'roleHours', roleId: ids.spaeher!, hours: 5 }],
    }])
    await deleteRole(db, actor(), ids.spaeher!)
    expect((await roleData(db)).rules.some(r => r.thenRoleIds.includes(ids.grenadier!))).toBe(false)
  })
})
