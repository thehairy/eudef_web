/**
 * Arsenale je Rolle gegen MySQL (lib/arsenal-roles.ts): Zuordnung speichern („Gleich wie“ eine Ebene, Hinweis),
 * „Für alle Rollen“, Übersicht fürs Adminpanel mit Klassen aus der Arma-DB, Umbenennen einer Klasse oder eines Arsenals
 * zieht mit, Spieleransicht mit eigenem Rang (Sonderstufe = Rang_Zahl mit Haken Rang_Zahl_Custom) und eigenen Rollen laut
 * Slotfreigaben.
 * Ohne DATABASE_URL übersprungen. Nur erfundene Namen und Klassen, Arsenale MB_Alpha/MB_Bravo.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { ARSENAL_DEFAULTS, ARSENAL_ROLES_KEY, armaManagedTables, type ArsenalSettings, arsenalListTable, arsenalUserTable } from '@eudef/domain'
import { runArmaSetup } from '../../server/lib/arma-sync.ts'
import { changeListGroup } from '../../server/lib/arsenal-lists.ts'
import { changeLoadout, LOADOUTS_SETTING_KEY, saveLoadout } from '../../server/lib/arsenal-loadouts.ts'
import { arsenalRolesAdmin, forgetArsenalContent, loadArsenalRoles, memberArsenal, saveArsenalRole, saveArsenalRolesAll } from '../../server/lib/arsenal-roles.ts'
import type { ArmaCtx } from '../../server/lib/arsenal-tables.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Arsenale je Rolle gegen MySQL', { timeout: 60_000 }, () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `ar${Date.now().toString(36)}`
  const prefix = `t${tag}_`
  const settings: ArsenalSettings = { ...ARSENAL_DEFAULTS, prefix, structure: 'v2' }
  const ctx: ArmaCtx = { settings, pool }
  const actor = { id: 0, callsign: `${tag}-Waffenwart` }
  const ids: Record<string, number> = {}
  const steam = `7656119${String(Date.now()).slice(-10)}`
  // Klassen mit eigenem Präfix, damit sie mit keinem anderen Test kollidieren
  const W = `${tag}_Std`
  const I = `Items_${tag}`
  const saved: Record<string, unknown> = {}
  const t = (n: string) => `\`${n}\``

  beforeAll(async () => {
    for (const k of [ARSENAL_ROLES_KEY, LOADOUTS_SETTING_KEY]) saved[k] = (await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, k)))[0]?.value ?? null
    await db.delete(s.setting).where(inArray(s.setting.key, [ARSENAL_ROLES_KEY, LOADOUTS_SETTING_KEY]))
    ids.career = (await db.insert(s.career).values({ name: `${tag} Laufbahn` }))[0].insertId
    ids.group = (await db.insert(s.rankGroup).values({ key: tag.slice(0, 16), name: `${tag} Gruppe`, color: '#888888' }))[0].insertId
    ids.track = (await db.insert(s.rankTrack).values({ code: tag.slice(-4), name: `${tag} Track`, careerId: ids.career }))[0].insertId
    // Kürzel OGefr → Rang_Zahl 2 laut Standard-Zuordnung
    ids.rank = (await db.insert(s.rank).values({ trackId: ids.track, groupId: ids.group, name: `${tag} Obergefreiter`, abbr: 'OGefr' }))[0].insertId
    ids.member = (await db.insert(s.member).values({ callsign: `${tag}-Muster`, careerId: ids.career, rankId: ids.rank }))[0].insertId
    actor.id = ids.member
    ids.area = (await db.insert(s.area).values({ code: tag.slice(-8), name: `${tag} Bereich`, color: '#3366aa', sort: 999 }))[0].insertId
    ids.lead = (await db.insert(s.role).values({ name: `${tag} Führer`, slug: `${tag}fhr`, areaId: ids.area, sort: 1 }))[0].insertId
    ids.deputy = (await db.insert(s.role).values({ name: `${tag} Stv Führer`, slug: `${tag}stv`, areaId: ids.area, sort: 2 }))[0].insertId
    ids.medic = (await db.insert(s.role).values({ name: `${tag} Sanitäter`, slug: `${tag}san`, areaId: ids.area, sort: 3 }))[0].insertId
    ids.off = (await db.insert(s.role).values({ name: `${tag} Alt`, slug: `${tag}alt`, areaId: ids.area, sort: 4, disabled: true }))[0].insertId
    await db.insert(s.unlock).values([{ memberId: ids.member, roleId: ids.medic, level: 'X' }, { memberId: ids.member, roleId: ids.deputy, level: '2' }])
    await db.insert(s.externalIdentity).values({ memberId: ids.member, provider: 'steam', externalId: steam, via: 'Test', confirmedAt: new Date() })

    const setup = await runArmaSetup(db, actor, pool, settings)
    expect(setup.failed).toBeNull()
    await pool.query(`INSERT INTO ${t(arsenalListTable(prefix, 'weapons'))} (Klasse, Waffe, Beschreibung, Stufe) VALUES (?, 'muster_pistol', 'Muster-Pistole', 0), (?, 'muster_rifle', 'Muster-Gewehr', 2), (?, 'muster_dmr', NULL, 6), ('Keine', 'muster_map', 'Karte', 0)`, [W, W, W])
    await pool.query(`INSERT INTO ${t(arsenalListTable(prefix, 'items'))} (Klasse, Item, Beschreibung) VALUES (?, 'muster_bandage', 'Verband'), (?, 'muster_kit', NULL)`, [I, I])
    forgetArsenalContent()
  })

  afterAll(async () => {
    for (const [k, v] of Object.entries(saved)) {
      await db.delete(s.setting).where(eq(s.setting.key, k))
      if (v !== null) await db.insert(s.setting).values({ key: k, value: v as Record<string, unknown> })
    }
    const tables = armaManagedTables(prefix)
    for (const x of tables) await pool.query(`DROP TABLE IF EXISTS \`${x}\``)
    await db.delete(s.auditLog).where(inArray(s.auditLog.entityId, [...tables, prefix, ARSENAL_ROLES_KEY]))
    if (ids.member) {
      await db.delete(s.auditLog).where(eq(s.auditLog.actorId, ids.member))
      await db.delete(s.member).where(eq(s.member.id, ids.member))
    }
    await db.delete(s.role).where(inArray(s.role.id, [ids.lead, ids.deputy, ids.medic, ids.off].filter(Boolean) as number[]))
    if (ids.area) await db.delete(s.area).where(eq(s.area.id, ids.area))
    if (ids.rank) await db.delete(s.rank).where(eq(s.rank.id, ids.rank))
    if (ids.track) await db.delete(s.rankTrack).where(eq(s.rankTrack.id, ids.track))
    if (ids.group) await db.delete(s.rankGroup).where(eq(s.rankGroup.id, ids.group))
    if (ids.career) await db.delete(s.career).where(eq(s.career.id, ids.career))
    await pool.end()
  })

  it('Zuordnung speichern, „Gleich wie“ eine Ebene, „Für alle Rollen“, Übersicht mit Klassen aus der Arma-DB', async () => {
    const r = await saveArsenalRole(db, actor, ids.lead!, { weapons: [W], items: [I], same: null, note: ' Nur mit Funk ' })
    expect(r.entry).toEqual({ weapons: [W], items: [I], same: null, note: 'Nur mit Funk' })
    const d = await saveArsenalRole(db, actor, ids.deputy!, { weapons: ['Gibtsnicht'], items: [], same: ids.lead!, note: '' })
    // mit „Gleich wie“ bleiben die eigenen Klassen leer gespeichert, wirksam ist die gewählte Rolle
    expect(d.entry).toEqual({ weapons: [], items: [], same: ids.lead, note: '' })
    expect(d.effective).toEqual({ weapons: [W], items: [I], from: ids.lead, note: 'Nur mit Funk' })
    await expect(saveArsenalRole(db, actor, ids.medic!, { weapons: [], items: [], same: ids.deputy!, note: '' })).rejects.toThrow('nur eine Ebene tief')
    await expect(saveArsenalRole(db, actor, ids.lead!, { weapons: [], items: [], same: ids.medic!, note: '' })).rejects.toThrow(`${tag} Stv Führer übernimmt von ${tag} Führer`)
    await expect(saveArsenalRole(db, actor, ids.medic!, { weapons: [], items: [], same: ids.medic!, note: '' })).rejects.toThrow('sie selbst')
    await expect(saveArsenalRole(db, actor, ids.medic!, { weapons: ['mit Leerzeichen'], items: [], same: null, note: '' })).rejects.toThrow('kein gültiger Name')
    await expect(saveArsenalRole(db, actor, 999_999_999, { weapons: [], items: [], same: null, note: '' })).rejects.toThrow('gibt es nicht')
    await saveArsenalRole(db, actor, ids.medic!, { weapons: [W, 'Fehlt_Noch'], items: [I], same: null, note: '' })

    expect(await saveArsenalRolesAll(db, actor, { weapons: ['Keine'], items: [], arsenals: ['MB_Alpha'] })).toEqual({ all: { weapons: ['Keine'], items: [], arsenals: ['MB_Alpha'] } })
    await saveLoadout(db, actor, 'MB_Alpha', '')

    const admin = await arsenalRolesAdmin(db, null, { ctx })
    expect(admin.reason).toBeNull()
    expect(admin.all).toEqual({ weapons: ['Keine'], items: [], arsenals: ['MB_Alpha'] })
    expect(admin.map[ids.lead!]).toMatchObject({ weapons: [W], note: 'Nur mit Funk' })
    expect(admin.classes!.weapons).toEqual(expect.arrayContaining([{ name: W, count: 3 }, { name: 'Keine', count: 1 }]))
    expect(admin.classes!.items).toEqual([{ name: I, count: 2 }])
    expect(admin.arsenals).toContain('MB_Alpha')
    expect(admin.roles.find(x => x.id === ids.off)).toMatchObject({ disabled: true })
    // eine Zeile im Protokoll je Speichern
    const log = await db.select({ action: s.auditLog.action }).from(s.auditLog).where(eq(s.auditLog.entityId, ARSENAL_ROLES_KEY))
    expect(log.filter(l => l.action === 'arsenal.role.save').length).toBeGreaterThanOrEqual(3)
  })

  it('Umbenennen einer Waffen-/Itemklasse oder eines Arsenals zieht in Rollen und „Für alle“ mit', async () => {
    const W2 = `${W}_Neu`
    const r = await changeListGroup(db, ctx, actor, 'weapons', W, { action: 'rename', to: W2 })
    expect(r).toMatchObject({ changed: 3, roles: 2 })
    await changeListGroup(db, ctx, actor, 'items', I, { action: 'rename', to: `${I}_Neu` })
    await changeLoadout(db, ctx, actor, 'MB_Alpha', { action: 'rename', to: 'MB_Bravo' })
    const st = await loadArsenalRoles(db)
    expect(st.roles[ids.lead!]).toMatchObject({ weapons: [W2], items: [`${I}_Neu`] })
    expect(st.roles[ids.medic!]!.weapons).toEqual([W2, 'Fehlt_Noch'])
    expect(st.all.arsenals).toEqual(['MB_Bravo'])
    // zurück für den nächsten Test
    await changeListGroup(db, ctx, actor, 'weapons', W2, { action: 'rename', to: W })
    await changeListGroup(db, ctx, actor, 'items', `${I}_Neu`, { action: 'rename', to: I })
  })

  it('Spieleransicht: Rang mit Stufe, Sonderstufe mit Haken Rang_Zahl_Custom, eigene Rollen, Inhalte je Klasse', async () => {
    let me = await memberArsenal(db, null, ids.member!, new Date(), { ctx })
    expect(me).toMatchObject({ rank: `${tag} Obergefreiter`, rangZahl: 2, custom: null, stage: 2, steamLinked: true, reason: null })
    expect(me.mine).toEqual([{ id: ids.deputy, level: '2' }, { id: ids.medic, level: 'X' }])
    // deaktivierte Rollen fehlen, „Gleich wie“ ist aufgelöst
    expect(me.roles.some(r => r.id === ids.off)).toBe(false)
    expect(me.roles.find(r => r.id === ids.deputy)).toMatchObject({ weapons: [W], items: [I], from: ids.lead, note: 'Nur mit Funk' })
    expect(me.content!.weapons[W]!.map(w => [w.name, w.stage])).toEqual([['muster_pistol', 0], ['muster_rifle', 2], ['muster_dmr', 6]])
    expect(me.content!.items[I]).toEqual([{ name: 'muster_bandage', label: 'Verband' }, { name: 'muster_kit', label: null }])

    // Rang_Zahl ohne Haken zählt nicht als Sonderstufe (der Abgleich schreibt sie gleich zurück)
    const users = t(arsenalUserTable(prefix))
    await pool.query(`INSERT INTO ${users} (SteamID, Name, Rang_Zahl, Rang_Zahl_Custom) VALUES (?, 'Spielername', 9, 0)`, [steam])
    me = await memberArsenal(db, null, ids.member!, new Date(), { ctx })
    expect(me).toMatchObject({ rangZahl: 2, custom: null, stage: 2 })
    // Mit Haken gilt Rang_Zahl von Hand vor dem Portal-Rang; gleicher Wert = keine Sonderstufe
    await pool.query(`UPDATE ${users} SET Rang_Zahl_Custom = 1 WHERE SteamID = ?`, [steam])
    me = await memberArsenal(db, null, ids.member!, new Date(), { ctx })
    expect(me).toMatchObject({ rangZahl: 2, custom: 9, stage: 7 })
    await pool.query(`UPDATE ${users} SET Rang_Zahl = 2 WHERE SteamID = ?`, [steam])
    expect(await memberArsenal(db, null, ids.member!, new Date(), { ctx })).toMatchObject({ rangZahl: 2, custom: null, stage: 2 })

    // ohne Verbindung: Zuordnung ja, Inhalte nein, mit Grund
    const off = await memberArsenal(db, null, ids.member!, new Date(), { ctx: { settings, pool: null } })
    expect(off.content).toBeNull()
    expect(off.reason).toContain('nicht eingerichtet')
    expect(off.roles.find(r => r.id === ids.lead)!.weapons).toEqual([W])
    const v1 = await memberArsenal(db, null, ids.member!, new Date(), { ctx: { settings: { ...settings, structure: 'v1' }, pool } })
    expect(v1.reason).toContain('neue Struktur')
  })
})
