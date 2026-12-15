/**
 * Arsenal-Abgleich gegen MySQL: Die „Arma-DB“ sind Tabellen mit eigenem Präfix in der Test-Datenbank, angelegt wie der
 * heutige Ist-Stand (Nutzer mit SteamID TEXT und Rang-ENUM, DMR mit Rang-ENUM, Allgemein ohne Stufe).
 * Geprüft: „Tabellen einrichten“ (Plan, Ausführung, Wiederholung ohne Schritte), Rang-Abgleich (neu, Beförderung,
 * Austritt, Steam-Wechsel mit Umzug der Spieler-Items, Lösen, gelöschte Akte), nächtlicher Abgleich und Wartezeit nach
 * einem Verbindungsfehler, Haken Rang_Zahl_Custom (Rang_Zahl von Hand bleibt). Ohne DATABASE_URL übersprungen. Nur erfundene Namen, Klassennamen und SteamIDs.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { ARSENAL_CLASSES, ARSENAL_DEFAULTS, type ArsenalSettings, armaSetupPlan, arsenalTable, arsenalUserTable } from '@eudef/domain'
import {
  ARSENAL_SETTING_KEY, ARSENAL_STATE_KEY, type ArmaEnv, inspectArma, loadArsenalSettings, loadSyncState, rankNumberTable, runArmaReconcile, runArmaSetup, runArmaSync,
} from '../../server/lib/arma-sync.ts'
import { updateArsenalSettings } from '../../server/lib/arsenal-admin.ts'
import { setUserRank } from '../../server/lib/arsenal-tables.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Arsenal-Abgleich gegen MySQL', { timeout: 60_000 }, () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `ar${Date.now().toString(36)}`
  const prefix = `t${tag}_`
  const settings: ArsenalSettings = { ...ARSENAL_DEFAULTS, prefix, syncEnabled: true }
  const env: ArmaEnv = { url: url ?? '', roUrl: '', secretKey: '' }
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const base = 76561190000000000n + BigInt(Date.now() % 1_000_000_000) * 100n
  const sid = (n: number) => String(base + BigInt(n))
  const users = `\`${arsenalUserTable(prefix)}\``
  const players = `\`${arsenalTable(prefix, 'Spieler')}\``
  const dmr = `\`${arsenalTable(prefix, 'DMR')}\``
  const scope = () => [ids.a!, ids.b!, ids.c!]
  let savedState: unknown

  const rowsOf = async <T>(sql: string, params: unknown[] = []) => (await pool.query(sql, params))[0] as T[]
  const nutzer = async (steamId: string) => (await rowsOf<{ Rang: string | null, Rang_Zahl: number, Name: string | null }>(`SELECT Rang, Rang_Zahl, Name FROM ${users} WHERE SteamID = ?`, [steamId]))[0]
  const link = (memberId: number, steamId: string) => db.insert(s.externalIdentity).values({ memberId, provider: 'steam', externalId: steamId, via: 'Test', confirmedAt: new Date() })
  const sync = (now = new Date(), extra: Partial<Parameters<typeof runArmaSync>[3]> = {}) => runArmaSync(db, env, now, { pool, settings, scope: scope(), force: true, ...extra })

  beforeAll(async () => {
    savedState = (await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, ARSENAL_STATE_KEY)))[0]?.value
    await db.delete(s.setting).where(eq(s.setting.key, ARSENAL_STATE_KEY))
    // Ist-Stand wie in der echten Arma-DB (NocoDB): Nutzer mit TEXT-SteamID, Rang-ENUM und Sicherungsspalte
    await pool.query(`CREATE TABLE ${users} (id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NULL, created_by VARCHAR(255), updated_by VARCHAR(255), nc_order DECIMAL(10,2), __nc_deleted TINYINT(1) DEFAULT 0, SteamID TEXT, Name TEXT, Rang ENUM('Soldat','Gefr','OGefr'), Letzter_Login DATETIME NULL, Erstellt_von TEXT, Rang_backup_1 TEXT)`)
    await pool.query(`INSERT INTO ${users} (SteamID, Name, Rang, Rang_backup_1) VALUES ('_SP_PLAYER_', 'Einzelspieler', NULL, 'alt'), (?, 'Fremder Spieler', 'Gefr', NULL), (?, 'Spielername A', NULL, NULL)`, [sid(90), sid(1)])
    await pool.query(`CREATE TABLE ${dmr} (id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NULL, nc_order DECIMAL(10,2), __nc_deleted TINYINT(1) DEFAULT 0, Bezeichnung TEXT, Klassenname TEXT, created_by VARCHAR(255), Rang ENUM('Kein','Gefreiter','Obergefreiter','Hauptgefreiter','Stabsgefreiter','Oberstabsgefreiter','Korporal','Stabskorporal'))`)
    await pool.query(`INSERT INTO ${dmr} (Bezeichnung, Klassenname, Rang) VALUES ('Muster A', 'muster_item_a', 'Gefreiter'), ('Muster B', 'muster_item_b', 'Korporal'), (NULL, NULL, NULL)`)
    await pool.query(`CREATE TABLE \`${arsenalTable(prefix, 'Allgemein')}\` (id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NULL, created_by VARCHAR(255), updated_by VARCHAR(255), nc_order DECIMAL(10,2), __nc_deleted TINYINT(1) DEFAULT 0, Bezeichnung TEXT, Klassenname TEXT)`)

    ids.career = await insertId(db.insert(s.career).values({ name: `${tag} Laufbahn` }))
    ids.group = await insertId(db.insert(s.rankGroup).values({ key: tag.slice(0, 16), name: `${tag} Gruppe`, color: '#888888' }))
    ids.track = await insertId(db.insert(s.rankTrack).values({ code: tag.slice(-4), name: `${tag} Track`, careerId: ids.career }))
    ids.gefr = await insertId(db.insert(s.rank).values({ trackId: ids.track, groupId: ids.group, name: `${tag} Gefreiter`, abbr: 'Gefr' }))
    ids.korp = await insertId(db.insert(s.rank).values({ trackId: ids.track, groupId: ids.group, name: `${tag} Korporal`, abbr: 'Korp' }))
    ids.a = await insertId(db.insert(s.member).values({ callsign: `${tag}-Muster`, careerId: ids.career, rankId: ids.gefr }))
    ids.b = await insertId(db.insert(s.member).values({ callsign: `${tag}-Probe`, careerId: ids.career, rankId: ids.korp }))
    ids.c = await insertId(db.insert(s.member).values({ callsign: `${tag}-Ehemalig`, careerId: ids.career, rankId: ids.korp, dischargedOn: '2026-11-30' }))
    await link(ids.a, sid(1))
    await link(ids.b, sid(2))
    await link(ids.c, sid(3))
  })

  afterAll(async () => {
    const tables = [...ARSENAL_CLASSES.map(c => arsenalTable(prefix, c.key)), arsenalTable(prefix, 'Spieler'), arsenalUserTable(prefix)]
    for (const t of tables) await pool.query(`DROP TABLE IF EXISTS \`${t}\``)
    const mine = [ids.a, ids.b, ids.c].filter((x): x is number => Boolean(x))
    await db.delete(s.armaPlayer).where(inArray(s.armaPlayer.memberId, mine))
    await db.delete(s.auditLog).where(eq(s.auditLog.entityId, settings.connection))
    await db.delete(s.member).where(inArray(s.member.id, mine))
    if (ids.korp) await db.delete(s.rank).where(inArray(s.rank.id, [ids.gefr!, ids.korp]))
    if (ids.track) await db.delete(s.rankTrack).where(eq(s.rankTrack.id, ids.track))
    if (ids.group) await db.delete(s.rankGroup).where(eq(s.rankGroup.id, ids.group))
    if (ids.career) await db.delete(s.career).where(eq(s.career.id, ids.career))
    await db.delete(s.setting).where(eq(s.setting.key, ARSENAL_STATE_KEY))
    if (savedState !== undefined) await db.insert(s.setting).values({ key: ARSENAL_STATE_KEY, value: savedState as Record<string, unknown> })
    await pool.end()
  })

  it('plant die Einrichtung aus dem Ist-Stand und führt sie aus, wiederholbar', async () => {
    const plan = armaSetupPlan(await inspectArma(pool, prefix), prefix)
    const sql = plan.steps.map(st => st.sql).join('\n')
    expect(plan.steps.filter(st => st.sql.startsWith('CREATE TABLE')).length).toBe(9) // 8 Waffenklassen + Spieler
    expect(sql).toContain(`MODIFY COLUMN \`SteamID\` VARCHAR(32)`)
    expect(sql).toContain(`MODIFY COLUMN \`Rang\` VARCHAR(16)`)
    expect(sql).toContain(`ADD COLUMN \`Rang_Zahl\``)
    expect(sql).toContain(`DROP COLUMN \`Rang\``)
    expect(sql).not.toContain('Rang_backup_1')
    // DMR: „Klassenname“ ist doppelt NULL, zählt nicht als Duplikat
    expect(plan.notes).toEqual([])

    const res = await runArmaSetup(db, { id: ids.a!, callsign: 'Test' }, pool, settings)
    expect(res.failed).toBeNull()
    expect(res.plan.steps).toEqual([])
    expect(res.plan.notes).toEqual([])
    // Stufe aus dem alten Rang-ENUM, _SP_PLAYER_ mit 7, Sicherungsspalte unverändert
    expect(await rowsOf(`SELECT Klassenname, Stufe FROM ${dmr} WHERE Klassenname IS NOT NULL ORDER BY Klassenname`)).toEqual([{ Klassenname: 'muster_item_a', Stufe: 1 }, { Klassenname: 'muster_item_b', Stufe: 6 }])
    expect(await rowsOf(`SELECT Rang_Zahl, Rang_backup_1 FROM ${users} WHERE SteamID = '_SP_PLAYER_'`)).toEqual([{ Rang_Zahl: 7, Rang_backup_1: 'alt' }])
    expect(armaSetupPlan(await inspectArma(pool, prefix), prefix).steps).toEqual([])
  })

  it('schreibt Rang und Rang_Zahl je SteamID, nach Austritt leer und 0', async () => {
    const res = await sync()
    expect(res).toMatchObject({ written: 3, failed: 0 })
    expect(await nutzer(sid(1))).toMatchObject({ Rang: 'Gefr', Rang_Zahl: 1, Name: 'Spielername A' })
    // Noch nie auf dem Server: neue Zeile mit dem Callsign als Name
    expect(await nutzer(sid(2))).toMatchObject({ Rang: 'Korp', Rang_Zahl: 6, Name: `${tag}-Probe` })
    expect(await nutzer(sid(3))).toMatchObject({ Rang: null, Rang_Zahl: 0 })
    expect(await sync()).toMatchObject({ planned: 0, written: 0 })
  })

  it('Beförderung kommt beim nächsten Abgleich an', async () => {
    await db.update(s.member).set({ rankId: ids.korp }).where(eq(s.member.id, ids.a!))
    expect(await sync()).toMatchObject({ written: 1 })
    expect(await nutzer(sid(1))).toMatchObject({ Rang: 'Korp', Rang_Zahl: 6 })
  })

  it('Steam-Wechsel: Spieler-Items ziehen um, alte SteamID fällt auf 0', async () => {
    await pool.query(`INSERT INTO ${players} (SteamID, Spieler, Klassenname, Alle, Herkunft) VALUES (?, 'A', 'muster_item_c', 1, 'Vergeben')`, [sid(1)])
    await db.update(s.externalIdentity).set({ externalId: sid(4) }).where(eq(s.externalIdentity.memberId, ids.a!))
    expect(await sync()).toMatchObject({ moved: 1, reset: 1, written: 1 })
    expect(await rowsOf(`SELECT SteamID FROM ${players} WHERE Klassenname = 'muster_item_c'`)).toEqual([{ SteamID: sid(4) }])
    expect(await nutzer(sid(1))).toMatchObject({ Rang: null, Rang_Zahl: 0 })
    expect(await nutzer(sid(4))).toMatchObject({ Rang: 'Korp', Rang_Zahl: 6 })
  })

  it('Lösen setzt zurück, gelöschte Akte löscht die Zeilen', async () => {
    await db.delete(s.externalIdentity).where(eq(s.externalIdentity.memberId, ids.b!))
    await pool.query(`INSERT INTO ${players} (SteamID, Klassenname, Alle, Herkunft) VALUES (?, 'muster_item_d', 1, 'Vergeben')`, [sid(3)])
    await db.delete(s.member).where(eq(s.member.id, ids.c!))
    expect(await sync()).toMatchObject({ reset: 1, purged: 1 })
    expect(await nutzer(sid(2))).toMatchObject({ Rang: null, Rang_Zahl: 0 })
    expect(await nutzer(sid(3))).toBeUndefined()
    expect(await rowsOf(`SELECT id FROM ${players} WHERE SteamID = ?`, [sid(3)])).toEqual([])
    expect(await db.select().from(s.armaPlayer).where(inArray(s.armaPlayer.memberId, [ids.b!, ids.c!]))).toEqual([])
  })

  it('nächtlicher Abgleich: Handänderung zurück, fremde Ränge auf 0, abgelaufene Spieler-Items weg', async () => {
    await pool.query(`UPDATE ${users} SET Rang_Zahl = 20 WHERE SteamID = ?`, [sid(4)])
    await pool.query(`INSERT INTO ${players} (SteamID, Klassenname, Alle, Herkunft, Gueltig_bis) VALUES (?, 'muster_item_e', 1, 'Vergeben', '2026-01-01 00:00:00')`, [sid(4)])
    const res = await runArmaReconcile(db, env, new Date(), { pool, settings, scope: scope() })
    expect(res).toMatchObject({ rewritten: 1, expired: 1 })
    expect(res.reset).toBeGreaterThanOrEqual(1)
    expect(res.sync).toMatchObject({ written: 1 })
    expect(await nutzer(sid(4))).toMatchObject({ Rang: 'Korp', Rang_Zahl: 6 })
    expect(await nutzer(sid(90))).toMatchObject({ Rang: null, Rang_Zahl: 0 })
    expect(await rowsOf(`SELECT Rang_Zahl FROM ${users} WHERE SteamID = '_SP_PLAYER_'`)).toEqual([{ Rang_Zahl: 7 }])
    expect((await loadSyncState(db)).lastReconcile).toMatchObject({ rewritten: 1, expired: 1 })
  })

  it('Ausfall der Arma-DB: Fehler, dann Wartezeit; der Unterschied bleibt offen', async () => {
    const { pool: dead } = createDb({ url: 'mysql://x:y@127.0.0.1:1/x', connectionLimit: 1 })
    await db.update(s.member).set({ rankId: ids.gefr }).where(eq(s.member.id, ids.a!))
    const now = new Date()
    await expect(sync(now, { pool: dead, force: false })).rejects.toThrow('nicht erreichbar')
    const st = await loadSyncState(db)
    expect(st.failures).toBe(1)
    expect(new Date(st.nextTryAt!).getTime()).toBe(now.getTime() + 60_000)
    expect(await sync(new Date(now.getTime() + 30_000), { pool: dead, force: false })).toMatchObject({ skipped: 'wait', planned: 0 })
    await dead.end()
    // Wieder erreichbar: nach der Wartezeit wird geschrieben, der Fehlerzähler fällt zurück
    expect(await sync(new Date(now.getTime() + 61_000), { force: false })).toMatchObject({ written: 1 })
    expect(await nutzer(sid(4))).toMatchObject({ Rang: 'Gefr', Rang_Zahl: 1 })
    expect((await loadSyncState(db)).failures).toBe(0)
  })

  it('Haken Rang_Zahl_Custom: kein Abgleich ändert Rang_Zahl, Rang schon; Haken weg = Portal-Rang zurück', async () => {
    await pool.query(`ALTER TABLE ${users} ADD COLUMN Rang_Zahl_Custom TINYINT(1) NOT NULL DEFAULT 0`)
    try {
      await pool.query(`UPDATE ${users} SET Rang_Zahl = 15, Rang_Zahl_Custom = 1 WHERE SteamID = ?`, [sid(4)])
      // Beförderung: Rang kommt an, Rang_Zahl von Hand bleibt
      await db.update(s.member).set({ rankId: ids.korp }).where(eq(s.member.id, ids.a!))
      expect(await sync()).toMatchObject({ written: 1 })
      expect(await nutzer(sid(4))).toMatchObject({ Rang: 'Korp', Rang_Zahl: 15 })
      // Nachts: kein Zurückschreiben; Gäste ohne Portal-Konto mit Haken behalten Rang_Zahl, ein alter Rang wird geleert
      await pool.query(`INSERT INTO ${users} (SteamID, Name, Rang, Rang_Zahl, Rang_Zahl_Custom) VALUES (?, 'Gast A', NULL, 9, 1), (?, 'Gast B', 'Gefr', 8, 1)`, [sid(91), sid(92)])
      const res = await runArmaReconcile(db, env, new Date(), { pool, settings, scope: scope() })
      expect(res).toMatchObject({ rewritten: 0, reset: 1 })
      expect(res.sync).toMatchObject({ planned: 0 })
      expect(await nutzer(sid(4))).toMatchObject({ Rang: 'Korp', Rang_Zahl: 15 })
      expect(await nutzer(sid(91))).toMatchObject({ Rang: null, Rang_Zahl: 9 })
      expect(await nutzer(sid(92))).toMatchObject({ Rang: null, Rang_Zahl: 8 })
      // Haken weg (Adminpanel): der nächste Abgleich schreibt wieder den Portal-Rang
      const [row] = await rowsOf<{ id: number }>(`SELECT id FROM ${users} WHERE SteamID = ?`, [sid(4)])
      await setUserRank(db, { settings, pool }, { id: ids.a!, callsign: 'Test' }, row!.id, { custom: false })
      expect(await sync()).toMatchObject({ written: 1 })
      expect(await nutzer(sid(4))).toMatchObject({ Rang: 'Korp', Rang_Zahl: 6 })
    }
    finally {
      await pool.query(`DELETE FROM ${users} WHERE SteamID IN (?, ?)`, [sid(91), sid(92)])
      await pool.query(`ALTER TABLE ${users} DROP COLUMN Rang_Zahl_Custom`)
      await db.delete(s.auditLog).where(eq(s.auditLog.entityId, arsenalUserTable(prefix)))
    }
  })

  it('Zuordnung Rang → Zahl und Stufennamen speichern; der Abgleich schreibt die neue Zahl', async () => {
    const before = (await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, ARSENAL_SETTING_KEY)))[0]?.value
    try {
      const names = ['Keine', 'Eins', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Alles']
      await updateArsenalSettings(db, env, { id: ids.a!, callsign: 'Test' }, { ranks: [{ id: ids.korp!, number: 9 }], stageNames: names })
      const saved = await loadArsenalSettings(db)
      expect(saved.rankNumbers.Korp).toBe(9)
      expect(saved.rankNumbers.Gefr).toBe(1) // Rest bleibt
      expect(saved.stageNames).toEqual(names)
      await db.update(s.member).set({ rankId: ids.korp }).where(eq(s.member.id, ids.a!))
      await sync(new Date(), { settings: { ...settings, rankNumbers: saved.rankNumbers } })
      expect(await nutzer(sid(4))).toMatchObject({ Rang: 'Korp', Rang_Zahl: 9 })
      await expect(updateArsenalSettings(db, env, { id: ids.a!, callsign: 'Test' }, { ranks: [{ id: 999_999_999, number: 1 }] })).rejects.toThrow(/gibt es nicht/)
    }
    finally {
      await db.delete(s.setting).where(eq(s.setting.key, ARSENAL_SETTING_KEY))
      if (before !== undefined) await db.insert(s.setting).values({ key: ARSENAL_SETTING_KEY, value: before as Record<string, unknown> })
      await db.delete(s.auditLog).where(eq(s.auditLog.entityId, ARSENAL_SETTING_KEY))
    }
  })

  it('Reiter Ränge: Rangfolge wie in der Mitgliederliste, nicht nach Position je Rangtabelle', async () => {
    // Zwei Rangtabellen derselben Gruppe mit je zwei Rängen: früher kamen erst beide Positionen 0, dann beide Positionen 1
    const upper = await insertId(db.insert(s.rankGroup).values({ key: `${tag}o`.slice(-16), name: `${tag} Obere`, color: '#888888', sort: 60_001 }))
    const lower = await insertId(db.insert(s.rankGroup).values({ key: `${tag}u`.slice(-16), name: `${tag} Untere`, color: '#888888', sort: 60_000 }))
    const t1 = await insertId(db.insert(s.rankTrack).values({ code: `${tag}`.slice(-3) + '1', name: `${tag} Track 1`, careerId: ids.career!, sort: 60_000 }))
    const t2 = await insertId(db.insert(s.rankTrack).values({ code: `${tag}`.slice(-3) + '2', name: `${tag} Track 2`, careerId: ids.career!, sort: 60_001 }))
    const r = (trackId: number, groupId: number, name: string, sort: number) => insertId(db.insert(s.rank).values({ trackId, groupId, name: `${tag} ${name}`, sort }))
    const made = [
      await r(t2, upper, 'Hauptmann', 1),
      await r(t1, lower, 'Soldat', 0),
      await r(t2, upper, 'Leutnant', 0),
      await r(t1, lower, 'Gefreiter', 1),
    ]
    try {
      const names = (await rankNumberTable(db, settings)).filter(x => made.includes(x.id)).map(x => x.name.slice(tag.length + 1))
      expect(names).toEqual(['Soldat', 'Gefreiter', 'Leutnant', 'Hauptmann'])
    }
    finally {
      await db.delete(s.rank).where(inArray(s.rank.id, made))
      await db.delete(s.rankTrack).where(inArray(s.rankTrack.id, [t1, t2]))
      await db.delete(s.rankGroup).where(inArray(s.rankGroup.id, [upper, lower]))
    }
  })

  it('ausgeschaltet: nichts passiert', async () => {
    expect(await runArmaSync(db, env, new Date(), { pool, settings: { ...settings, syncEnabled: false } })).toMatchObject({ skipped: 'off' })
  })
})
