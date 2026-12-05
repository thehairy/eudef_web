/**
 * 06.2 Rollen gegen eine echte MySQL: Nutzung (Vorlage / genutzt / nie genutzt), Löschen, Deaktivieren,
 * Grundfreigabe, Bereich und Hinweis. Ohne DATABASE_URL übersprungen. Nur erfundene Rollen mit Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { and, createDb, eq, like, saveSlotList, schema as s, type StoredGroup } from '@eudef/db'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { addRole, deleteRole, roleData, setRoleDisabled, updateRole } from '../../server/lib/role-admin.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Rollen (06.2) gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `r${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const actor = () => ({ id: ids.admin!, callsign: `${tag}-admin` })

  const expectError = async (p: Promise<unknown>, status: number, text?: string) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
    if (text) expect((e as ServiceError).message).toContain(text)
  }
  const group = (roleId: number): StoredGroup => ({
    key: 'alpha', name: 'Alpha', kind: 'gruppe', side: '', mode: 'on', isOpen: false, note: '', squads: [],
    slots: [{ roleId, areaId: ids.area!, condition: null, squadKey: '', fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [] }],
  })
  const row = async (id: number) => (await roleData(db)).roles.find(r => r.id === id)!

  beforeAll(async () => {
    ids.area = await insertId(db.insert(s.area).values({ code: `A${tag}`.slice(0, 16), name: `${tag} Bereich A`, color: '#888888' }))
    ids.area2 = await insertId(db.insert(s.area).values({ code: `B${tag}`.slice(0, 16), name: `${tag} Bereich B`, color: '#888888' }))
    ids.admin = await insertId(db.insert(s.member).values({ callsign: `${tag}-admin` }))
    const role = async (name: string) => (await addRole(db, actor(), `${tag} ${name}`, ids.area)).id
    ids.tpl = await role('Vorlagenrolle')
    ids.used = await role('Genutzt')
    ids.free = await role('Frei')
    ids.target = await role('Ziel')
    // gemeinsame Vorlage → gesperrt; eigene Vorlage → genutzt
    ids.set = await insertId(db.insert(s.teamSet).values({ name: `${tag} Vorlage` }))
    await saveSlotList(db, { teamSetId: ids.set }, [group(ids.tpl)])
    ids.own = await insertId(db.insert(s.teamSet).values({ name: `${tag} Eigene`, ownerMemberId: ids.admin }))
    await saveSlotList(db, { teamSetId: ids.own }, [group(ids.used)])
    // Regel, die nur auf die freie Rolle zielt
    ids.rule = await insertId(db.insert(s.unlockRule).values({ ifRoleId: ids.target, minLevel: 'X', thenLevel: '1' }))
    await db.insert(s.unlockRuleTarget).values({ ruleId: ids.rule, roleId: ids.free })
  })

  afterAll(async () => {
    await db.delete(s.teamSet).where(like(s.teamSet.name, `${tag}%`))
    await db.delete(s.auditLog).where(eq(s.auditLog.actorId, ids.admin!))
    await db.delete(s.member).where(eq(s.member.id, ids.admin!))
    await db.delete(s.role).where(like(s.role.name, `${tag}%`))
    await db.delete(s.area).where(like(s.area.name, `${tag}%`))
    await pool.end()
  })

  it('zeigt die Nutzung: Vorlage, genutzt, nie genutzt (AD-09)', async () => {
    expect((await row(ids.tpl!)).usage).toBe('template')
    expect((await row(ids.used!)).usage).toBe('used')
    expect((await row(ids.free!)).usage).toBe('free')
  })

  it('Rolle in Vorlage: weder löschbar noch deaktivierbar (AD-09)', async () => {
    await expectError(deleteRole(db, actor(), ids.tpl!), 409, 'Slotvorlage')
    await expectError(setRoleDisabled(db, actor(), ids.tpl!, true), 409, 'Slotvorlage')
  })

  it('genutzte Rolle: nur deaktivierbar, wieder aktivierbar (AD-09)', async () => {
    await expectError(deleteRole(db, actor(), ids.used!), 409, 'deaktivieren')
    await setRoleDisabled(db, actor(), ids.used!, true)
    expect((await row(ids.used!)).disabled).toBe(true)
    await setRoleDisabled(db, actor(), ids.used!, false)
    expect((await row(ids.used!)).disabled).toBe(false)
  })

  it('nie genutzte Rolle: löschbar, leere Regeln fallen mit weg (AD-09)', async () => {
    await expectError(setRoleDisabled(db, actor(), ids.free!, true), 409, 'löschen')
    await deleteRole(db, actor(), ids.free!)
    expect(await db.select().from(s.role).where(eq(s.role.id, ids.free!))).toHaveLength(0)
    expect(await db.select().from(s.unlockRule).where(eq(s.unlockRule.id, ids.rule!))).toHaveLength(0)
  })

  it('Grundfreigabe, Bereich und Hinweis ändern; doppelter Name abgelehnt; Änderungen im audit_log (AD-08)', async () => {
    await updateRole(db, actor(), ids.target!, { baseUnlock: true, areaId: ids.area2!, hint: '  Max 1/Gruppe ' })
    const r = await row(ids.target!)
    expect(r).toMatchObject({ baseUnlock: true, areaId: ids.area2, hint: 'Max 1/Gruppe' })
    await expectError(addRole(db, actor(), `${tag}  ziel`), 409, 'gibt es schon')
    await expectError(addRole(db, actor(), '  '), 400)
    const log = await db.select({ action: s.auditLog.action }).from(s.auditLog)
      .where(and(eq(s.auditLog.actorId, ids.admin!), like(s.auditLog.action, 'roles.%')))
    expect(new Set(log.map(l => l.action))).toEqual(new Set(['roles.add', 'roles.update', 'roles.disable', 'roles.enable', 'roles.delete']))
  })
})
