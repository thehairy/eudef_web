/**
 * Neue Arsenal-Struktur, Teil 4 gegen MySQL: Import aus dem Arsenal-Script (ergänzen/ersetzen, Namensliste),
 * Waffenklassen für Shop und Spieler-Items aus der Tabelle, Umbenennen zieht Shop-Limitierungen und Spieler-Items mit,
 * Rang_Zahl von Hand mit Haken Rang_Zahl_Custom in der Nutzertabelle. Eigener Präfix in der Test-Datenbank, ohne DATABASE_URL übersprungen.
 * Nur erfundene Namen (Arsenale MB_Alpha/MB_Bravo, Klassen mit Test-Kennung).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { ARSENAL_DEFAULTS, armaManagedTables, type ArsenalSettings, arsenalTable, arsenalUserTable, parseScriptFiles, planScriptImport, WEAPON_POOLS } from '@eudef/domain'
import { runArmaSetup } from '../../server/lib/arma-sync.ts'
import { changeListGroup, listOverview, listRows } from '../../server/lib/arsenal-lists.ts'
import { LOADOUTS_SETTING_KEY, loadLoadoutList } from '../../server/lib/arsenal-loadouts.ts'
import { importScriptTables, type ScriptImportRow } from '../../server/lib/arsenal-script-import.ts'
import { type ArmaCtx, grantPlayerItem, listArmaUsers, listPlayerItems, setUserRank } from '../../server/lib/arsenal-tables.ts'
import { forgetWeaponClasses, renameInList, weaponClassList, weaponClassUsage } from '../../server/lib/weapon-classes.ts'

const url = process.env.DATABASE_URL

describe('Waffenklasse in einer Liste umbenennen', () => {
  it('ersetzt nur ganze Namen, Groß/Klein egal, Doppelte einmal', () => {
    expect(renameInList('Standard, MG;standard_x', 'standard', 'Sturm')).toBe('Sturm,MG,standard_x')
    expect(renameInList('MG,Sturm,Standard', 'Standard', 'Sturm')).toBe('MG,Sturm')
    expect(renameInList(null, 'A', 'B')).toBe('')
  })
})

describe.skipIf(!url)('Arsenal-Script-Import und Waffenklassen gegen MySQL', { timeout: 60_000 }, () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `as${Date.now().toString(36)}`
  const prefix = `t${tag}_`
  const settings: ArsenalSettings = { ...ARSENAL_DEFAULTS, prefix, structure: 'v2' }
  const ctx: ArmaCtx = { settings, pool }
  const actor = { id: 0, callsign: `${tag}-Waffenwart` }
  const ids: Record<string, number> = {}
  const K = `K${tag}`
  const steam = `7656119${String(Date.now()).slice(-10)}`

  const files = [
    { path: `Klassen/${K}/fn_Klasse_${K}_None.sqf`, text: '["muster_rifle", "muster_pistol" // Grundausstattung\n]' },
    { path: `Klassen/${K}/fn_Klasse_${K}_Korporal.sqf`, text: '["muster_rifle", "muster_dmr"]' },
    { path: 'Klassen/Items/fn_Klasse_Items_San.sqf', text: '["muster_band"]' },
    { path: 'Klassen/Attire/fn_Klasse_Attire_DMR.sqf', text: '["muster_ghillie"]' },
    { path: 'Content/Ammo.hpp', text: '"muster_mag", "muster_shared"' },
    { path: 'Content/LimitedItems.hpp', text: '"muster_limited", "muster_shared"' },
    { path: 'fn_Arsenal_MB_Alpha.sqf', text: '#include "Content\\Ammo.hpp"\n#include "Content\\LimitedItems.hpp"' },
    { path: 'fn_Arsenal_MB_Bravo.sqf', text: '#include "Content\\Ammo.hpp"' },
  ]
  const plan = planScriptImport(parseScriptFiles(files))
  const rows = (kind: 'weapons' | 'items' | 'loadouts'): ScriptImportRow[] => plan[kind].rows.map(r => ({ ...r }))

  let savedList: unknown
  beforeAll(async () => {
    savedList = (await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, LOADOUTS_SETTING_KEY)))[0]?.value ?? null
    // Namensliste leer beginnen (afterAll stellt sie wieder her)
    await db.delete(s.setting).where(eq(s.setting.key, LOADOUTS_SETTING_KEY))
    ids.career = (await db.insert(s.career).values({ name: `${tag} Laufbahn` }))[0].insertId
    ids.member = (await db.insert(s.member).values({ callsign: `${tag}-Muster`, careerId: ids.career }))[0].insertId
    actor.id = ids.member
    const setup = await runArmaSetup(db, actor, pool, settings)
    expect(setup.failed).toBeNull()
  })

  afterAll(async () => {
    if (savedList === null) await db.delete(s.setting).where(eq(s.setting.key, LOADOUTS_SETTING_KEY))
    else await db.update(s.setting).set({ value: savedList as Record<string, unknown> }).where(eq(s.setting.key, LOADOUTS_SETTING_KEY))
    const tables = armaManagedTables(prefix)
    for (const t of tables) await pool.query(`DROP TABLE IF EXISTS \`${t}\``)
    if (ids.product) await db.delete(s.shopProduct).where(eq(s.shopProduct.id, ids.product))
    await db.delete(s.auditLog).where(inArray(s.auditLog.entityId, [...tables, prefix]))
    if (ids.member) {
      await db.delete(s.auditLog).where(eq(s.auditLog.actorId, ids.member))
      await db.delete(s.member).where(eq(s.member.id, ids.member))
    }
    if (ids.career) await db.delete(s.career).where(eq(s.career.id, ids.career))
    forgetWeaponClasses()
    await pool.end()
  })

  it('Import ergänzen: drei Tabellen füllen, Arsenale in die Namensliste', async () => {
    const r = await importScriptTables(db, ctx, actor, { mode: 'add', weapons: rows('weapons'), items: rows('items'), loadouts: rows('loadouts'), arsenals: ['MB_Alpha', 'MB_Bravo'] })
    expect(r.parts.map(p => [p.kind, p.inserted, p.skipped, p.deleted])).toEqual([['weapons', 3, 0, 0], ['items', 2, 0, 0], ['loadouts', 3, 0, 0]])
    expect(r.arsenalsAdded).toEqual(['MB_Alpha', 'MB_Bravo'])
    expect((await loadLoadoutList(db)).filter(e => ['MB_Alpha', 'MB_Bravo'].includes(e.name)).map(e => e.note)).toEqual(['Aus dem Script importiert', 'Aus dem Script importiert'])

    const weapons = await listRows(ctx, 'weapons', { groups: [K] })
    expect(weapons.rows.map(x => [x.name, x.stufe, x.beschreibung, x.createdBy])).toEqual([
      ['muster_pistol', 0, 'Grundausstattung', actor.callsign],
      ['muster_rifle', 0, 'Grundausstattung', actor.callsign],
      ['muster_dmr', 6, null, actor.callsign],
    ])
    expect((await listOverview(ctx, 'items')).groups).toEqual([{ name: 'Attire_DMR', count: 1 }, { name: 'Items_San', count: 1 }])
    const shared = (await listRows(ctx, 'loadouts', { q: 'muster_shared' })).rows[0]!
    expect([shared.group, shared.zuordnung]).toEqual(['Ammo', ['MB_Alpha', 'MB_Bravo']])

    // zweites Mal ergänzen: alles schon da, nichts doppelt
    const again = await importScriptTables(db, ctx, actor, { mode: 'add', weapons: rows('weapons'), loadouts: rows('loadouts'), arsenals: ['MB_Alpha'] })
    expect(again.parts.map(p => [p.kind, p.inserted, p.skipped])).toEqual([['weapons', 0, 3], ['loadouts', 0, 3]])
    expect(again.arsenalsAdded).toEqual([])
  })

  it('Import ersetzen: Tabelle leeren und neu füllen, ungültige Zeilen abgelehnt', async () => {
    await expect(importScriptTables(db, ctx, actor, { mode: 'add' })).rejects.toThrow('mindestens eine Tabelle')
    await expect(importScriptTables(db, ctx, actor, { mode: 'add', items: [{ group: 'Items San', name: 'x' }] })).rejects.toThrow('kein gültiger Name')
    await expect(importScriptTables(db, ctx, actor, { mode: 'add', loadouts: [{ group: 'Ammo', name: 'x', zuordnung: ['MB Alpha'] }] })).rejects.toThrow('Arsenal-Name')
    const r = await importScriptTables(db, ctx, actor, { mode: 'replace', items: [{ group: 'Items_San', name: 'muster_band' }, { group: 'Items_San', name: 'MUSTER_BAND' }, { group: 'Items_San', name: 'muster_neu', beschreibung: ' Neu ' }] })
    expect(r.parts).toEqual([{ kind: 'items', table: `${prefix}Itemklassen`, deleted: 2, inserted: 2, skipped: 1 }])
    expect((await listRows(ctx, 'items', {})).rows.map(x => [x.group, x.name, x.beschreibung])).toEqual([['Items_San', 'muster_band', null], ['Items_San', 'muster_neu', 'Neu']])
  })

  it('Import in Blöcken: ein großes Arsenal auf einmal', async () => {
    const many = Array.from({ length: 2500 }, (_, i) => ({ group: i % 2 ? 'Ammo' : 'Uniforms', name: `muster_bulk_${i}`, zuordnung: ['MB_Alpha'] }))
    const r = await importScriptTables(db, ctx, actor, { mode: 'replace', loadouts: many })
    expect(r.parts[0]).toMatchObject({ kind: 'loadouts', deleted: 3, inserted: 2500, skipped: 0 })
    expect((await listOverview(ctx, 'loadouts')).total).toBe(2500)
  })

  it('Waffenklassen für Shop und Spieler-Items kommen aus der Tabelle', async () => {
    forgetWeaponClasses()
    expect(await weaponClassList(db, null, { pool, settings })).toEqual({ classes: [K], source: 'db' })
    expect(await weaponClassList(db, null, { pool, settings: { ...settings, structure: 'v1' } })).toEqual({ classes: [...WEAPON_POOLS], source: 'fixed' })
    // Arma-DB weg: letzter Stand bleibt
    const broken = { query: () => Promise.reject(new Error('weg')) } as unknown as typeof pool
    forgetWeaponClasses()
    expect((await weaponClassList(db, null, { pool: broken, settings })).source).toBe('fallback')
    await weaponClassList(db, null, { pool, settings })
    expect(await weaponClassList(db, null, { pool: broken, settings, now: Date.now() + 120_000 })).toEqual({ classes: [K], source: 'cache' })

    await expect(grantPlayerItem(db, ctx, actor, { steamId: steam, klassenname: 'muster_x', scope: 'nur', classes: ['Standard'] })).rejects.toThrow('Unbekannte Waffenklasse „Standard“')
    await grantPlayerItem(db, ctx, actor, { steamId: steam, klassenname: 'muster_x', scope: 'nur', classes: [K] })
    expect((await listPlayerItems(db, ctx, {})).pools).toEqual([K])
  })

  it('Umbenennen zieht Shop-Limitierung und Spieler-Items mit; Nutzung vor dem Löschen', async () => {
    ids.product = (await db.insert(s.shopProduct).values({ name: `${tag} Muster`, description: '', type: 'permanent', price: 10, scope: 'nur', scopeClasses: `MG,${K}` }))[0].insertId
    expect(await weaponClassUsage(db, pool, settings, K)).toEqual({ products: 1, items: 0, requests: 0, gifts: 0, players: 1 })

    const to = `${K}_Neu`
    const r = await changeListGroup(db, ctx, actor, 'weapons', K, { action: 'rename', to })
    expect(r).toEqual({ changed: 3, refs: { products: 1, items: 0, requests: 0, gifts: 0, players: 1 } })
    const [p] = await db.select({ scopeClasses: s.shopProduct.scopeClasses }).from(s.shopProduct).where(eq(s.shopProduct.id, ids.product))
    expect(p!.scopeClasses).toBe(`MG,${to}`)
    const [player] = await pool.query(`SELECT Nur_Waffenklassen AS nur, updated_by AS by_ FROM \`${arsenalTable(prefix, 'Spieler')}\` WHERE SteamID = ?`, [steam]) as unknown as [{ nur: string, by_: string }[]]
    expect(player[0]).toEqual({ nur: to, by_: actor.callsign })
    expect((await weaponClassList(db, null, { pool, settings })).classes).toEqual([to])
    expect(await weaponClassUsage(db, pool, settings, K)).toEqual({ products: 0, items: 0, requests: 0, gifts: 0, players: 0 })

    // Itemklassen umbenennen fasst den Shop nicht an
    expect(await changeListGroup(db, ctx, actor, 'items', 'Items_San', { action: 'rename', to: 'Items_Sani' })).toEqual({ changed: 2 })
  })

  it('Rang_Zahl von Hand setzt den Haken Custom; Haken weg markiert den Spiegel, der Rest der Zeile bleibt', async () => {
    const users = arsenalUserTable(prefix)
    await pool.query(`INSERT INTO \`${users}\` (SteamID, Name, Rang, Rang_Zahl) VALUES (?, 'Spielername', 'Gefr', 3)`, [steam])
    await db.insert(s.armaPlayer).values({ memberId: ids.member, steamId: steam, rang: 'Gefr', rangZahl: 3, syncedAt: new Date() })
    const before = await listArmaUsers(db, ctx, {})
    expect(before.customKind).toBe('flag')
    const row = before.rows.find(x => x.steamId === steam)!
    expect(row).toMatchObject({ rangZahl: 3, custom: false })

    expect(await setUserRank(db, ctx, actor, row.id, { rangZahl: 12 })).toEqual({ id: row.id, rangZahl: 12, custom: true })
    expect((await listArmaUsers(db, ctx, {})).rows.find(x => x.id === row.id)).toMatchObject({ rangZahl: 12, rang: 'Gefr', custom: true })
    await expect(setUserRank(db, ctx, actor, row.id, { rangZahl: 21 })).rejects.toThrow('0 bis 20')
    await expect(setUserRank(db, ctx, actor, 999_999, { rangZahl: 1 })).rejects.toThrow('gibt es nicht mehr')
    await expect(setUserRank(db, ctx, actor, row.id, {})).rejects.toThrow('Nichts zu ändern')

    // Haken weg: Wert bleibt bis zum Abgleich, Spiegel veraltet (−1), damit der nächste Abgleich den Portal-Rang schreibt
    expect(await setUserRank(db, ctx, actor, row.id, { custom: false })).toEqual({ id: row.id, rangZahl: 12, custom: false })
    expect((await listArmaUsers(db, ctx, {})).rows.find(x => x.id === row.id)).toMatchObject({ rangZahl: 12, custom: false })
    const [mirror] = await db.select({ rangZahl: s.armaPlayer.rangZahl }).from(s.armaPlayer).where(eq(s.armaPlayer.memberId, ids.member))
    expect(mirror?.rangZahl).toBe(-1)
    // Haken ohne neuen Wert: friert den jetzigen Wert ein
    expect(await setUserRank(db, ctx, actor, row.id, { custom: true })).toEqual({ id: row.id, rangZahl: 12, custom: true })
    await db.delete(s.armaPlayer).where(eq(s.armaPlayer.memberId, ids.member))
  })
})
