/**
 * 06.2 Rollen gegen eine echte MySQL: Nutzung (Vorlage / genutzt / nie genutzt), Löschen, Deaktivieren,
 * Grundfreigabe, Bereich, Hinweis und Umbenennen. Ohne DATABASE_URL übersprungen. Nur erfundene Rollen mit Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { and, createDb, eq, inArray, like, saveSlotList, schema as s, type StoredGroup } from '@eudef/db'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { loadMaster, loadUnlockCodes } from '../../server/lib/mission-data.ts'
import { deriveUnlock, type UnlockCode, type UnlockContext } from '@eudef/domain'
import { addRole, capRoleUnlocks, deleteRole, lockRoleForAll, renameRole, roleData, saveRules, setRoleDisabled, updateRole } from '../../server/lib/role-admin.ts'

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
    ids.rule = await insertId(db.insert(s.unlockRule).values({ ifRoleId: ids.target, ifLevels: 'X', thenLevel: '1' }))
    await db.insert(s.unlockRuleTarget).values({ ruleId: ids.rule, roleId: ids.free })
  })

  afterAll(async () => {
    await db.delete(s.teamSet).where(like(s.teamSet.name, `${tag}%`))
    await db.delete(s.auditLog).where(eq(s.auditLog.actorId, ids.admin!))
    await db.delete(s.member).where(like(s.member.callsign, `${tag}-%`))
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

  it('umbenennen: Schlüssel bleibt, Name gilt überall; Kollisionen mit Name oder altem Schlüssel abgelehnt', async () => {
    const id = (await addRole(db, actor(), `${tag} Alter Name`, ids.area)).id
    const [before] = await db.select().from(s.role).where(eq(s.role.id, id))
    await renameRole(db, actor(), id, `  ${tag}   Neuer  Name `)
    const [after] = await db.select().from(s.role).where(eq(s.role.id, id))
    expect(after).toMatchObject({ name: `${tag} Neuer Name`, slug: before!.slug })
    expect((await row(id)).name).toBe(`${tag} Neuer Name`)
    // gleicher Name wie eine andere Rolle (auch in anderer Schreibweise) → abgelehnt
    await expectError(renameRole(db, actor(), id, `${tag} ZIEL`), 409, 'gibt es schon')
    // neue Rolle mit dem alten Namen würde beim Import mit der umbenannten Rolle verschmelzen → abgelehnt
    await expectError(addRole(db, actor(), `${tag} Alter Name`), 409, `${tag} Neuer Name`)
    await expectError(addRole(db, actor(), `${tag} neuer name`), 409, 'gibt es schon')
    await expectError(renameRole(db, actor(), id, ' - '), 400)
    // zurück auf den alten Namen ist erlaubt (eigener Schlüssel)
    await renameRole(db, actor(), id, `${tag} Alter Name`)
    expect((await row(id)).name).toBe(`${tag} Alter Name`)
    const log = await db.select({ data: s.auditLog.data }).from(s.auditLog)
      .where(and(eq(s.auditLog.actorId, ids.admin!), eq(s.auditLog.action, 'roles.rename'), eq(s.auditLog.entityId, String(id))))
    expect(log).toHaveLength(2)
    expect(log[0]!.data).toMatchObject({ from: `${tag} Alter Name`, name: `${tag} Neuer Name` })
    await deleteRole(db, actor(), id)
  })

  it('bedingte Freigaben speichern (mit Schutz vor gleichzeitiger Bearbeitung): Ketten wirken live, „verboten“ gewinnt, Herabstufung nimmt Folgefreigaben (AD-10, SR-31)', async () => {
    const { rules: before, rulesVersion: v0 } = await roleData(db)
    const c = (await addRole(db, actor(), `${tag} Kette`, ids.area)).id
    try {
      await expectError(saveRules(db, actor(), [{ ifRoleId: ids.tpl!, ifLevels: [], thenRoleIds: [ids.used!], thenLevel: '1' }]), 400, 'Stufe')
      await expectError(saveRules(db, actor(), [{ ifRoleId: ids.tpl!, ifLevels: ['X'], thenRoleIds: [ids.tpl!], thenLevel: '1' }]), 400, 'Folge-Rolle')
      // tpl (frei) → used mindestens 1st UP → c mindestens 2nd UP
      await saveRules(db, actor(), [
        { ifRoleId: ids.tpl!, ifLevels: ['X'], thenRoleIds: [ids.used!, ids.used!], thenLevel: '1' },
        { ifRoleId: ids.used!, ifLevels: ['X', '1'], thenRoleIds: [c], thenLevel: '2' },
      ])
      const { rules, rulesVersion: v1 } = await roleData(db)
      expect(rules).toHaveLength(2)
      // Stand von vor dem Speichern → abgelehnt, statt still zu überschreiben
      await expectError(saveRules(db, actor(), before, v0), 409, 'inzwischen')
      await saveRules(db, actor(), rules, v1)
      expect(rules[0]).toMatchObject({ ifRoleId: ids.tpl, ifLevels: ['X'], thenRoleIds: [ids.used], thenLevel: '1' })
      const ctx = (own: [number, UnlockCode][]): UnlockContext => ({
        own: new Map(own), baseRoleIds: new Set(), rules,
      })
      expect(deriveUnlock(ctx([[ids.tpl!, 'X']]), c).code).toBe('2')
      expect(deriveUnlock(ctx([[ids.tpl!, 'X'], [c, 'N']]), c).code).toBe('N')
      expect(deriveUnlock(ctx([[ids.tpl!, '2']]), c).code).toBe('-')
      const log = await db.select({ action: s.auditLog.action }).from(s.auditLog)
        .where(and(eq(s.auditLog.actorId, ids.admin!), eq(s.auditLog.action, 'roles.rules.save')))
      expect(log).toHaveLength(2)
    }
    finally {
      await saveRules(db, actor(), before)
      await db.delete(s.role).where(eq(s.role.id, c))
    }
  })

  it('bedingte Freigaben mit Rang: nur Rang, Rolle UND/ODER Rang; wirkt mit dem aktuellen Rang der Akte', async () => {
    const { rules: before } = await roleData(db)
    const career = await insertId(db.insert(s.career).values({ name: `${tag} Laufbahn` }))
    const track = await insertId(db.insert(s.rankTrack).values({ code: tag.slice(-4), name: `${tag} Tabelle`, careerId: career }))
    const grp = await insertId(db.insert(s.rankGroup).values({ key: tag.slice(-16), name: `${tag} Gruppe`, color: '#888888' }))
    const rk = async (name: string, sort: number) => insertId(db.insert(s.rank).values({ trackId: track, groupId: grp, name: `${tag} ${name}`, sort }))
    const [low, high] = [await rk('Niedrig', 1), await rk('Hoch', 2)]
    const x = (await addRole(db, actor(), `${tag} Rangziel`, ids.area)).id
    const y = (await addRole(db, actor(), `${tag} Rangziel 2`, ids.area)).id
    const m = async (n: string, rankId: number | null) => insertId(db.insert(s.member).values({ callsign: `${tag}-${n}`, rankId }))
    const [a, b, c] = [await m('rang-hoch', high), await m('rang-niedrig', low), await m('rang-ohne', null)]
    await db.insert(s.unlock).values({ memberId: b, roleId: ids.tpl!, level: 'X' })
    try {
      await expectError(saveRules(db, actor(), [{ ifRoleId: null, ifLevels: [], thenRoleIds: [x], thenLevel: 'X' }]), 400, 'Rang')
      await expectError(saveRules(db, actor(), [{ ifRoleId: null, ifLevels: [], rankIds: [999999999], thenRoleIds: [x], thenLevel: 'X' }]), 400, 'Rang')
      await saveRules(db, actor(), [
        // nur Rang: „Hoch“ → x frei
        { ifRoleId: null, ifLevels: ['X'], rankIds: [high, high], rankMode: 'or', thenRoleIds: [x], thenLevel: 'X' },
        // Rolle UND Rang: tpl frei und „Niedrig“ oder „Hoch“ → y 1st UP
        { ifRoleId: ids.tpl!, ifLevels: ['X'], rankIds: [low, high], thenRoleIds: [y], thenLevel: '1' },
      ])
      const { rules, rulesVersion: v } = await roleData(db)
      // ohne Rolle wird die Stufenliste geleert und der Modus auf UND gesetzt
      expect(rules[0]).toMatchObject({ ifRoleId: null, ifLevels: [], rankIds: [high], rankMode: 'and', thenRoleIds: [x] })
      expect(rules[1]).toMatchObject({ ifRoleId: ids.tpl, rankIds: [low, high].sort((p, q) => p - q), rankMode: 'and' })
      const ranks = (await roleData(db)).ranks.filter(r => r.trackId === track)
      expect(ranks.map(r => r.id)).toEqual([low, high])
      // Rangfolge über alle Laufbahnen für „ab Rang …“
      expect(ranks[1]!.key).toBeGreaterThan(ranks[0]!.key)
      const codes = async () => {
        const f = await loadUnlockCodes(db, await loadMaster(db), [a, b, c])
        return [[f(a, x), f(b, x), f(c, x)], [f(a, y), f(b, y), f(c, y)]]
      }
      expect(await codes()).toEqual([['X', '-', '-'], ['-', '1', '-']])
      // ODER: Rolle genügt auch ohne Rang, Rang genügt auch ohne Rolle
      await saveRules(db, actor(), [{ ...rules[1]!, rankIds: [high], rankMode: 'or' }], v)
      expect(await codes()).toEqual([['-', '-', '-'], ['1', '1', '-']])
      // Regeltext im Profil nennt den Rang
      const master = await loadMaster(db)
      expect(master.rankName(high)).toBe(`${tag} Hoch`)
      // Rang gelöscht → Rang-Bedingung fällt weg, Rolle bleibt
      await db.update(s.member).set({ rankId: low }).where(eq(s.member.id, a))
      await db.delete(s.rank).where(eq(s.rank.id, high))
      const after = (await roleData(db)).rules
      expect(after[0]).toMatchObject({ ifRoleId: ids.tpl, rankIds: [] })
      expect(await codes()).toEqual([['-', '-', '-'], ['-', '1', '-']])
    }
    finally {
      await saveRules(db, actor(), before)
      await db.delete(s.member).where(inArray(s.member.id, [a, b, c]))
      await db.delete(s.role).where(inArray(s.role.id, [x, y]))
      await db.delete(s.rank).where(eq(s.rank.trackId, track))
      await db.delete(s.rankTrack).where(eq(s.rankTrack.id, track))
      await db.delete(s.rankGroup).where(eq(s.rankGroup.id, grp))
      await db.delete(s.career).where(eq(s.career.id, career))
    }
  })

  it('Einzelverbote in Sperre für alle umwandeln: Ausnahmen bleiben, Aufheben gibt die Rolle wieder frei', async () => {
    const id = (await addRole(db, actor(), `${tag} Gesperrt`, ids.area)).id
    const m = async (n: string) => insertId(db.insert(s.member).values({ callsign: `${tag}-${n}` }))
    const [a, b, c, d] = [await m('a'), await m('b'), await m('c'), await m('d')]
    await db.insert(s.member).values({ callsign: `${tag}-weg`, dischargedOn: '2026-01-01' })
    await db.insert(s.unlock).values([
      { memberId: a, roleId: id, level: 'N', source: 'NE' },
      { memberId: b, roleId: id, level: 'N', source: null },
      { memberId: c, roleId: id, level: '1', source: null },
    ])
    try {
      const before = await row(id)
      expect(before).toMatchObject({ lockedAll: false, banned: 2, granted: 1 })
      await updateRole(db, actor(), id, { baseUnlock: true })
      const codes = async () => {
        const f = await loadUnlockCodes(db, await loadMaster(db), [a, c, d])
        return [f(a, id), f(c, id), f(d, id)]
      }
      expect(await codes()).toEqual(['N', '1', 'X'])

      expect(await lockRoleForAll(db, actor(), id)).toEqual({ removed: 2 })
      expect(await row(id)).toMatchObject({ lockedAll: true, baseUnlock: false, banned: 0, granted: 1 })
      expect(await db.select().from(s.unlock).where(eq(s.unlock.roleId, id))).toHaveLength(1)
      // gesperrt: ohne eigene Freigabe verboten (auch d ohne Eintrag), c ist die Ausnahme
      expect(await codes()).toEqual(['N', '1', 'N'])
      // nochmal: nichts mehr zu entfernen
      expect(await lockRoleForAll(db, actor(), id)).toEqual({ removed: 0 })

      // Sperre aufheben: wieder jeder nach seinen eigenen Freigaben, niemand bleibt einzeln verboten
      await updateRole(db, actor(), id, { lockedAll: false })
      expect(await codes()).toEqual(['-', '1', '-'])
      // Grundfreigabe und Sperre schließen sich aus
      await updateRole(db, actor(), id, { lockedAll: true })
      await updateRole(db, actor(), id, { baseUnlock: true })
      expect(await row(id)).toMatchObject({ lockedAll: false, baseUnlock: true })
      await updateRole(db, actor(), id, { lockedAll: true })
      expect(await row(id)).toMatchObject({ lockedAll: true, baseUnlock: false })

      const [log] = await db.select({ data: s.auditLog.data }).from(s.auditLog)
        .where(and(eq(s.auditLog.actorId, ids.admin!), eq(s.auditLog.action, 'roles.lockAll'), eq(s.auditLog.entityId, String(id))))
      expect(log!.data).toMatchObject({ removed: 2, wasLocked: false })
    }
    finally {
      await db.delete(s.role).where(eq(s.role.id, id))
    }
  })

  it('Freigaben begrenzen (BUG-26): darüber auf die Stufe, Verbote nur mit Haken, Entlassene bleiben, Akte + Protokoll', async () => {
    const eod = (await addRole(db, actor(), `${tag} EOD`, ids.area)).id
    const trupp = (await addRole(db, actor(), `${tag} Trupp`, ids.area)).id
    const grp = (await addRole(db, actor(), `${tag} Grp`, ids.area)).id
    const m = async (n: string, dischargedOn?: string) => insertId(db.insert(s.member).values({ callsign: `${tag}-cap-${n}`, dischargedOn }))
    const [a, b, c, d, e, f, weg] = [await m('a'), await m('b'), await m('c'), await m('d'), await m('e'), await m('f'), await m('weg', '2026-01-01')]
    await db.insert(s.unlock).values([
      { memberId: a, roleId: eod, level: 'X', source: null },
      { memberId: b, roleId: eod, level: '1', source: 'rule' },
      { memberId: c, roleId: eod, level: '2', source: null },
      { memberId: d, roleId: eod, level: 'N', source: 'NE' },
      { memberId: f, roleId: eod, level: '2', source: null },
      { memberId: f, roleId: grp, level: 'X', source: null },
      { memberId: weg, roleId: eod, level: 'X', source: null },
    ])
    // Grp Frei → EOD 1st UP (hebt f über die Grenze); EOD mindestens 1st → Trupp 2nd UP (fällt für a und b weg)
    const r1 = await insertId(db.insert(s.unlockRule).values({ ifRoleId: grp, ifLevels: 'X', thenLevel: '1' }))
    await db.insert(s.unlockRuleTarget).values({ ruleId: r1, roleId: eod })
    const r2 = await insertId(db.insert(s.unlockRule).values({ ifRoleId: eod, ifLevels: 'X,1', thenLevel: '2' }))
    await db.insert(s.unlockRuleTarget).values({ ruleId: r2, roleId: trupp })
    const level = async (memberId: number) => (await db.select({ l: s.unlock.level }).from(s.unlock)
      .where(and(eq(s.unlock.memberId, memberId), eq(s.unlock.roleId, eod))))[0]?.l ?? '-'
    try {
      const opts = { cap: '2' as const, overrideBans: false, dropBase: false, note: '' }
      const p = await capRoleUnlocks(db, actor(), eod, opts)
      const mine = (x: { callsign: string }) => x.callsign.startsWith(`${tag}-cap-`)
      expect(p.changes.filter(mine).map(x => [x.callsign.slice(-1), x.from, x.to])).toEqual([['a', 'X', '2'], ['b', '1', '2']])
      expect(p.stillAbove.names.filter(n => n.startsWith(`${tag}-cap-`))).toEqual([`${tag}-cap-f`])
      expect(p.knockOn).toContainEqual({ role: `${tag} Trupp`, count: 2 })
      // Vorschau ändert nichts
      expect(await level(a)).toBe('X')

      const res = await capRoleUnlocks(db, actor(), eod, { ...opts, overrideBans: true, note: 'Baum überarbeitet' }, true)
      expect(res.applied).toBeGreaterThanOrEqual(3)
      expect([await level(a), await level(b), await level(c), await level(d), await level(e), await level(weg)]).toEqual(['2', '2', '2', '2', '-', 'X'])
      const recs = await db.select({ text: s.recordEntry.text }).from(s.recordEntry).where(eq(s.recordEntry.memberId, d))
      expect(recs.map(x => x.text)).toEqual([`Slotfreigaben: ${tag} EOD: Verboten → Fest ab 2nd UP (Sammelbegrenzung auf höchstens 2nd UP) – Baum überarbeitet`])
      const [log] = await db.select({ data: s.auditLog.data }).from(s.auditLog)
        .where(and(eq(s.auditLog.action, 'roles.capUnlocks'), eq(s.auditLog.entityId, String(eod))))
      expect((log!.data as { changes: unknown[] }).changes).toContainEqual([d, 'N', '2', 'NE'])

      // höchstens keine: Einträge weg; bei Grundfreigabe nur zusammen mit Abschalten
      await updateRole(db, actor(), eod, { baseUnlock: true })
      await expectError(capRoleUnlocks(db, actor(), eod, { ...opts, cap: '-' }, true), 400, 'Grundfreigabe')
      const none = await capRoleUnlocks(db, actor(), eod, { ...opts, cap: '-', dropBase: true }, true)
      expect(none.applied).toBeGreaterThanOrEqual(4)
      expect([await level(a), await level(f)]).toEqual(['-', '-'])
      expect(await row(eod)).toMatchObject({ baseUnlock: false })

      // Grundfreigabe abschalten mit Stufe: alle ohne Eintrag bekommen sie
      await updateRole(db, actor(), eod, { baseUnlock: true })
      await capRoleUnlocks(db, actor(), eod, { ...opts, cap: '1', dropBase: true }, true)
      expect([await level(e), await level(weg)]).toEqual(['1', 'X'])
      expect(await row(eod)).toMatchObject({ baseUnlock: false })
    }
    finally {
      await db.delete(s.unlockRule).where(inArray(s.unlockRule.id, [r1, r2]))
      await db.delete(s.recordEntry).where(inArray(s.recordEntry.memberId, [a, b, c, d, e, f, weg]))
      await db.delete(s.role).where(inArray(s.role.id, [eod, trupp, grp]))
    }
  })
})
