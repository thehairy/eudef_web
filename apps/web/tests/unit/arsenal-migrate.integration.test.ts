/**
 * Umstellung auf Waffenklassen/Itemklassen/Arsenal gegen MySQL (lib/arsenal-migrate.ts): Die „Arma-DB“ sind Tabellen
 * mit eigenem Präfix in der Test-Datenbank. Erst die alte Struktur einrichten und füllen, dann umstellen: Kopie mit
 * Allgemein → Keine, Doppelte einmal, angelegt/geändert (ohne NocoDB-Reste), Wiederholen, Zählvergleich, Haken
 * Rang_Zahl_Custom, alte Tabellen löschen. Außerdem eine von Hand angelegte Waffenklassen-Tabelle mit TEXT-Spalten und die alte Zahlenspalte
 * Rang_Zahl_Custom (Werte wandern nach Rang_Zahl). Ohne DATABASE_URL übersprungen.
 * Nur erfundene Klassennamen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { ARSENAL_DEFAULTS, armaManagedTables, type ArsenalSettings, arsenalListTable, arsenalTable, arsenalUserTable } from '@eudef/domain'
import { inspectArma, runArmaSetup } from '../../server/lib/arma-sync.ts'
import { copyLegacyTables, dropLegacyWith, statusOf } from '../../server/lib/arsenal-migrate.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Arsenal-Umstellung gegen MySQL', { timeout: 60_000 }, () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `am${Date.now().toString(36)}`
  const prefix = `t${tag}_`
  const hand = `h${tag}_`
  const settings: ArsenalSettings = { ...ARSENAL_DEFAULTS, prefix }
  const actor = { id: 0, callsign: `${tag}-Waffenwart` }
  const ids: Record<string, number> = {}
  const t = (name: string) => `\`${name}\``
  const weapons = t(arsenalListTable(prefix, 'weapons'))
  const rows = async <T>(sql: string, params: unknown[] = []) => (await pool.query(sql, params))[0] as T[]

  beforeAll(async () => {
    ids.career = (await db.insert(s.career).values({ name: `${tag} Laufbahn` }))[0].insertId
    ids.member = (await db.insert(s.member).values({ callsign: `${tag}-Muster`, careerId: ids.career }))[0].insertId
    actor.id = ids.member
    await runArmaSetup(db, actor, pool, settings)
    // Alte Tabellen ohne Schlüssel (wie vor dem Einrichten), damit Doppelte möglich sind
    await pool.query(`ALTER TABLE ${t(arsenalTable(prefix, 'Standard'))} DROP INDEX uq_klassenname`)
    // NocoDB-Rest wie in den echten alten Tabellen (das Portal legt ihn nicht mehr an und kopiert ihn nicht)
    await pool.query(`ALTER TABLE ${t(arsenalTable(prefix, 'Standard'))} ADD COLUMN __nc_deleted TINYINT(1) DEFAULT 0`)
    await pool.query(`INSERT INTO ${t(arsenalTable(prefix, 'Standard'))} (Klassenname, Bezeichnung, Stufe, created_by, __nc_deleted) VALUES
      ('muster_rifle', 'Muster-Gewehr', 2, 'Probe', 0), (' MUSTER_RIFLE ', 'doppelt', 5, 'Probe', 0), ('muster_scope', NULL, 0, NULL, 1), ('', 'leer', 0, NULL, 0), (NULL, 'ohne', 0, NULL, 0)`)
    await pool.query(`INSERT INTO ${t(arsenalTable(prefix, 'Allgemein'))} (Klassenname, Bezeichnung, Stufe) VALUES ('probe_map', 'Karte', 0), ('probe_radio', NULL, 1)`)
    await pool.query(`INSERT INTO ${t(arsenalTable(prefix, 'DMR'))} (Klassenname, Stufe) VALUES ('probe_dmr', 7)`)
  })

  afterAll(async () => {
    const tables = [...armaManagedTables(prefix), ...armaManagedTables(hand)]
    for (const name of tables) await pool.query(`DROP TABLE IF EXISTS ${t(name)}`)
    await db.delete(s.auditLog).where(inArray(s.auditLog.entityId, [...tables, prefix, 'arma']))
    if (ids.member) {
      await db.delete(s.auditLog).where(eq(s.auditLog.actorId, ids.member))
      await db.delete(s.member).where(eq(s.member.id, ids.member))
    }
    if (ids.career) await db.delete(s.career).where(eq(s.career.id, ids.career))
    await pool.end()
  })

  it('vor der Umstellung: neue Tabellen fehlen, Vergleich zählt die alten Zeilen', async () => {
    const st = await statusOf(pool, settings)
    expect(st.listsReady).toBe(false)
    expect(st.complete).toBe(false)
    expect(st.tables.every(x => !x.exists)).toBe(true)
    const std = st.legacy.find(l => l.key === 'Standard')!
    expect(std).toMatchObject({ exists: true, rows: 3, distinct: 2, target: 0 })
    expect(st.plan.steps.some(x => x.table === arsenalListTable(prefix, 'weapons'))).toBe(true)
  })

  it('Umstellung: Tabellen anlegen, kopieren, Doppelte einmal, angelegt von bleibt, NocoDB-Reste nicht', async () => {
    const res = await copyLegacyTables(db, actor, pool, settings)
    expect(res.setup.failed).toBeNull()
    expect(res.copied).toMatchObject({ Standard: 2, Allgemein: 2, DMR: 1, Sniper: 0 })
    expect(res.status.complete).toBe(true)
    expect(res.status.tables.find(x => x.kind === 'weapons')?.rows).toBe(5)

    const list = await rows<{ Klasse: string, Waffe: string, Beschreibung: string | null, Stufe: number, created_by: string | null }>(
      `SELECT Klasse, Waffe, Beschreibung, Stufe, created_by FROM ${weapons} ORDER BY Klasse, Waffe`)
    expect(list).toEqual([
      { Klasse: 'DMR', Waffe: 'probe_dmr', Beschreibung: null, Stufe: 7, created_by: null },
      { Klasse: 'Keine', Waffe: 'probe_map', Beschreibung: 'Karte', Stufe: 0, created_by: null },
      { Klasse: 'Keine', Waffe: 'probe_radio', Beschreibung: null, Stufe: 1, created_by: null },
      { Klasse: 'Standard', Waffe: 'muster_rifle', Beschreibung: 'Muster-Gewehr', Stufe: 2, created_by: 'Probe' },
      // __nc_deleted zählt nicht: die Zeile kommt mit
      { Klasse: 'Standard', Waffe: 'muster_scope', Beschreibung: null, Stufe: 0, created_by: null },
    ])
    const cols = (await rows<{ c: string }>('SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION', [arsenalListTable(prefix, 'weapons')])).map(r => r.c)
    expect(cols).toEqual(['id', 'created_at', 'updated_at', 'created_by', 'updated_by', 'Klasse', 'Waffe', 'Beschreibung', 'Stufe'])
    const info = await inspectArma(pool, prefix)
    expect(info.get(arsenalUserTable(prefix))?.columns.find(c => c.name === 'Rang_Zahl_Custom')).toMatchObject({ columnType: 'tinyint(1)', nullable: false })
    expect(info.get(arsenalListTable(prefix, 'loadouts'))?.uniqueKeys).toContainEqual(['Item_ID'])
    expect(info.get(arsenalListTable(prefix, 'weapons'))?.uniqueKeys).toContainEqual(['Klasse', 'Waffe'])
  })

  it('wiederholen kopiert nur Fehlendes; geänderte Stufen bleiben', async () => {
    await pool.query(`UPDATE ${weapons} SET Stufe = 4 WHERE Waffe = 'muster_rifle'`)
    await pool.query(`DELETE FROM ${weapons} WHERE Waffe = 'probe_radio'`)
    const before = await statusOf(pool, settings)
    expect(before.complete).toBe(false)
    expect(before.legacy.find(l => l.key === 'Allgemein')).toMatchObject({ missingCount: 1, missing: ['probe_radio'] })

    const res = await copyLegacyTables(db, actor, pool, { ...settings, structure: 'v2' })
    expect(res.setup.done).toBe(0)
    expect(res.copied).toMatchObject({ Standard: 0, Allgemein: 1, DMR: 0 })
    expect(res.status.complete).toBe(true)
    const [rifle] = await rows<{ Stufe: number }>(`SELECT Stufe FROM ${weapons} WHERE Waffe = 'muster_rifle'`)
    expect(rifle?.Stufe).toBe(4)
  })

  it('Einrichten in v2 lässt die alten Tabellen in Ruhe und hat nichts mehr zu tun', async () => {
    const res = await runArmaSetup(db, actor, pool, { ...settings, structure: 'v2' })
    expect(res.done).toEqual([])
    expect(res.plan.steps).toEqual([])
  })

  it('alte Tabellen löschen: nur bei vollständigem Vergleich, Spieler-Items und Nutzer bleiben', async () => {
    await pool.query(`INSERT INTO ${t(arsenalTable(prefix, 'MG'))} (Klassenname, Stufe) VALUES ('probe_mg', 3)`)
    await expect(dropLegacyWith(db, actor, pool, settings)).rejects.toThrow('fehlen noch Einträge')
    await copyLegacyTables(db, actor, pool, settings)
    const res = await dropLegacyWith(db, actor, pool, settings)
    expect(res.dropped).toHaveLength(10)
    const st = await statusOf(pool, settings)
    expect(st.legacyExists).toBe(false)
    expect(st.complete).toBe(true)
    const info = await inspectArma(pool, prefix)
    expect(info.has(arsenalTable(prefix, 'Spieler'))).toBe(true)
    expect(info.has(arsenalUserTable(prefix))).toBe(true)
  })

  it('alte Zahlenspalte Rang_Zahl_Custom (Stand 14.12.) wird zum Haken, gesetzte Werte wandern nach Rang_Zahl', async () => {
    const users = t(arsenalUserTable(prefix))
    await pool.query(`ALTER TABLE ${users} DROP COLUMN Rang_Zahl_Custom`)
    await pool.query(`ALTER TABLE ${users} ADD COLUMN Rang_Zahl_Custom TINYINT UNSIGNED NULL`)
    await pool.query(`INSERT INTO ${users} (SteamID, Name, Rang_Zahl, Rang_Zahl_Custom) VALUES ('${tag}1', 'Probe A', 3, 12), ('${tag}2', 'Probe B', 4, NULL), ('${tag}3', 'Probe C', 5, 0)`)
    const res = await runArmaSetup(db, actor, pool, { ...settings, structure: 'v2' })
    expect(res.failed).toBeNull()
    expect(res.done.map(d => d.sql.split(' ')[0])).toEqual(['ALTER', 'ALTER', 'UPDATE', 'ALTER'])
    expect(res.plan.steps).toEqual([])
    expect(await rows(`SELECT SteamID, Rang_Zahl, Rang_Zahl_Custom FROM ${users} WHERE SteamID LIKE '${tag}%' ORDER BY SteamID`)).toEqual([
      { SteamID: `${tag}1`, Rang_Zahl: 12, Rang_Zahl_Custom: 1 },
      { SteamID: `${tag}2`, Rang_Zahl: 4, Rang_Zahl_Custom: 0 },
      { SteamID: `${tag}3`, Rang_Zahl: 0, Rang_Zahl_Custom: 1 },
    ])
    const cols = (await inspectArma(pool, prefix)).get(arsenalUserTable(prefix))!.columns
    expect(cols.some(c => c.name === 'Rang_Zahl_Custom_alt')).toBe(false)
    expect(cols.find(c => c.name === 'Rang_Zahl_Custom')).toMatchObject({ columnType: 'tinyint(1)', nullable: false })
  })

  it('von Hand angelegte Waffenklassen (TEXT, ohne Schlüssel) werden umgestellt', async () => {
    const name = t(arsenalListTable(hand, 'weapons'))
    await pool.query(`CREATE TABLE ${name} (id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, Klasse TEXT NULL, Waffe TEXT NULL, Beschreibung TEXT NULL, Stufe TINYINT UNSIGNED NOT NULL DEFAULT 0) DEFAULT CHARSET=utf8mb4`)
    await pool.query(`INSERT INTO ${name} (Klasse, Waffe, Stufe) VALUES ('Standard', 'probe_a', 1), ('Standard', 'probe_b', 2)`)
    const res = await runArmaSetup(db, actor, pool, { ...settings, prefix: hand, structure: 'v2' })
    expect(res.failed).toBeNull()
    const info = await inspectArma(pool, hand)
    const w = info.get(arsenalListTable(hand, 'weapons'))!
    expect(w.columns.find(c => c.name === 'Waffe')?.columnType).toBe('varchar(255)')
    expect(w.uniqueKeys).toContainEqual(['Klasse', 'Waffe'])
    expect(w.columns.some(c => c.name === 'created_at')).toBe(true)
    await expect(pool.query(`INSERT INTO ${name} (Klasse, Waffe) VALUES ('standard', 'PROBE_A')`)).rejects.toThrow(/Duplicate/)
  })
})
