/**
 * Arsenal-Seite gegen MySQL (lib/arsenal-tables.ts): Die „Arma-DB“ sind Tabellen mit eigenem Präfix in der
 * Test-Datenbank, angelegt über „Tabellen einrichten“. Geprüft: Waffenklassen (hinzufügen, Doppelte, Zusatzspalten,
 * ändern, verschieben, löschen, Suche über alle), Spieler-Items (vergeben, ändern, entziehen), Nutzertabelle mit
 * _SP_PLAYER_ und der Import (leeren und neu füllen, Doppelte zusammengeführt, Schlüssel danach gesetzt).
 * Ohne DATABASE_URL übersprungen. Nur erfundene Namen, Klassennamen und SteamIDs.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { ARSENAL_CLASSES, ARSENAL_DEFAULTS, type ArsenalSettings, arsenalTable, arsenalUserTable } from '@eudef/domain'
import { inspectArma, runArmaSetup } from '../../server/lib/arma-sync.ts'
import {
  addClassRows, type ArmaCtx, arsenalClassOverview, deleteClassRow, grantPlayerItem, importArsenal, listArmaUsers, listClassRows,
  listPlayerItems, revokePlayerItem, setSpPlayerRank, updateClassRow, updatePlayerItem,
} from '../../server/lib/arsenal-tables.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Arsenal-Seite gegen MySQL', { timeout: 60_000 }, () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `at${Date.now().toString(36)}`
  const prefix = `t${tag}_`
  const settings: ArsenalSettings = { ...ARSENAL_DEFAULTS, prefix }
  const ctx: ArmaCtx = { settings, pool }
  const actor = { id: 0, callsign: `${tag}-Waffenwart` }
  const ids: Record<string, number> = {}
  const steam = `7656119${String(Date.now()).slice(-10)}`
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const std = `\`${arsenalTable(prefix, 'Standard')}\``

  beforeAll(async () => {
    ids.career = await insertId(db.insert(s.career).values({ name: `${tag} Laufbahn` }))
    ids.member = await insertId(db.insert(s.member).values({ callsign: `${tag}-Muster`, careerId: ids.career }))
    actor.id = ids.member
    await db.insert(s.externalIdentity).values({ memberId: ids.member, provider: 'steam', externalId: steam, via: 'Test', confirmedAt: new Date() })
    await runArmaSetup(db, actor, pool, settings)
    // NocoDB-Reste (wie in der echten DB) zählen nicht als Zusatzspalten und werden nicht beschrieben
    await pool.query(`ALTER TABLE ${std} ADD COLUMN Hinweis VARCHAR(64) NULL, ADD COLUMN Art ENUM('Gewehr','Optik') NULL, ADD COLUMN __nc_deleted TINYINT(1) DEFAULT 0, ADD COLUMN Stufe_backup_1 TEXT NULL`)
  })

  afterAll(async () => {
    const tables = [...ARSENAL_CLASSES.map(c => arsenalTable(prefix, c.key)), arsenalTable(prefix, 'Spieler'), arsenalUserTable(prefix)]
    for (const t of tables) await pool.query(`DROP TABLE IF EXISTS \`${t}\``)
    await db.delete(s.auditLog).where(inArray(s.auditLog.entityId, [...tables, prefix, 'arma']))
    if (ids.member) {
      await db.delete(s.auditLog).where(eq(s.auditLog.actorId, ids.member))
      await db.delete(s.member).where(eq(s.member.id, ids.member))
    }
    if (ids.career) await db.delete(s.career).where(eq(s.career.id, ids.career))
    await pool.end()
  })

  it('Waffenklassen: hinzufügen, Doppelte überspringen, Zusatzspalten, ändern, Suche über alle', async () => {
    const res = await addClassRows(db, ctx, actor, 'Standard', [
      { klassenname: 'muster_rifle', bezeichnung: 'Muster-Gewehr', stufe: 2, extra: { Hinweis: 'neu', Art: 'Gewehr' } },
      { klassenname: 'muster_scope', stufe: 0 },
      { klassenname: 'MUSTER_RIFLE', stufe: 5 },
    ])
    expect(res).toEqual({ added: 2, skipped: ['MUSTER_RIFLE'] })
    await expect(addClassRows(db, ctx, actor, 'Standard', [{ klassenname: 'muster rifle', stufe: 1 }])).rejects.toThrow('kein gültiger Klassenname')
    await expect(addClassRows(db, ctx, actor, 'Standard', [{ klassenname: 'muster_x', stufe: 1, extra: { Art: 'Panzer' } }])).rejects.toThrow('erlaubt nur')

    const list = await listClassRows(db, ctx, 'Standard', {})
    expect(list.total).toBe(2)
    expect(list.extra.map(c => c.name)).toEqual(['Hinweis', 'Art'])
    const rifle = list.rows.find(r => r.klassenname === 'muster_rifle')!
    expect(rifle).toMatchObject({ bezeichnung: 'Muster-Gewehr', stufe: 2, createdBy: actor.callsign, extra: { Hinweis: 'neu', Art: 'Gewehr' } })

    await updateClassRow(db, ctx, actor, 'Standard', rifle.id, { stufe: 3, extra: { Hinweis: null } })
    const [row] = (await pool.query(`SELECT Stufe, Hinweis, updated_by FROM ${std} WHERE id = ?`, [rifle.id]))[0] as { Stufe: number, Hinweis: string | null, updated_by: string }[]
    expect(row).toEqual({ Stufe: 3, Hinweis: null, updated_by: actor.callsign })
    const scope = list.rows.find(r => r.klassenname === 'muster_scope')!
    await expect(updateClassRow(db, ctx, actor, 'Standard', scope.id, { klassenname: 'Muster_Rifle' })).rejects.toThrow('gibt es in Standard schon')

    // Stufenfilter und Suche über alle Waffenklassen, mit Hinweis „auch in“
    await addClassRows(db, ctx, actor, 'DMR', [{ klassenname: 'muster_scope', stufe: 4 }])
    expect((await listClassRows(db, ctx, 'Standard', { stage: 3 })).rows.map(r => r.klassenname)).toEqual(['muster_rifle'])
    const all = await listClassRows(db, ctx, null, { q: 'muster_sc' })
    expect(all.rows.map(r => `${r.key}:${r.klassenname}`).sort()).toEqual(['DMR:muster_scope', 'Standard:muster_scope'])
    expect(all.rows.find(r => r.key === 'Standard')!.alsoIn).toEqual(['DMR'])
  })

  it('verschieben (gleicher Name im Ziel verboten) und löschen', async () => {
    const list = await listClassRows(db, ctx, 'Standard', {})
    const scope = list.rows.find(r => r.klassenname === 'muster_scope')!
    await expect(updateClassRow(db, ctx, actor, 'Standard', scope.id, { moveTo: 'DMR' })).rejects.toThrow('gibt es in DMR schon')
    const rifle = list.rows.find(r => r.klassenname === 'muster_rifle')!
    const moved = await updateClassRow(db, ctx, actor, 'Standard', rifle.id, { moveTo: 'Sniper', stufe: 6 })
    expect(moved).toMatchObject({ moved: true, key: 'Sniper' })
    expect((await listClassRows(db, ctx, 'Sniper', {})).rows.map(r => [r.klassenname, r.stufe, r.createdBy])).toEqual([['muster_rifle', 6, actor.callsign]])
    expect((await listClassRows(db, ctx, 'Standard', {})).total).toBe(1)

    await deleteClassRow(db, ctx, actor, 'Standard', scope.id)
    expect((await listClassRows(db, ctx, 'Standard', {})).total).toBe(0)
    await expect(deleteClassRow(db, ctx, actor, 'Standard', scope.id)).rejects.toThrow('gibt es nicht mehr')
    const overview = await arsenalClassOverview(db, ctx)
    expect(overview.classes.find(c => c.key === 'Sniper')).toMatchObject({ ready: true, count: 1 })
  })

  it('Spieler-Items: vergeben, Doppelte verboten, ändern, abgelaufene ausblenden, entziehen', async () => {
    const { id } = await grantPlayerItem(db, ctx, actor, { memberId: ids.member, klassenname: 'muster_special', scope: 'nur', classes: ['DMR', 'Sniper'], immerErlaubt: true })
    await expect(grantPlayerItem(db, ctx, actor, { steamId: steam, klassenname: 'muster_special', scope: 'alle' })).rejects.toThrow('schon')
    await expect(grantPlayerItem(db, ctx, actor, { steamId: '123', klassenname: 'muster_x', scope: 'alle' })).rejects.toThrow('17 Ziffern')
    await expect(grantPlayerItem(db, ctx, actor, { memberId: ids.member, klassenname: 'muster_x', scope: 'nur', classes: [] })).rejects.toThrow('mindestens eine')
    await expect(grantPlayerItem(db, ctx, actor, { memberId: ids.member, klassenname: 'muster_x', scope: 'nur', classes: ['Panzer'] })).rejects.toThrow('Unbekannte Waffenklasse')

    let list = await listPlayerItems(db, ctx, {})
    const item = list.rows.find(r => r.id === id)!
    expect(item).toMatchObject({ steamId: steam, spieler: `${tag}-Muster`, member: { id: ids.member }, scope: 'nur', classes: ['DMR', 'Sniper'], immerErlaubt: true, herkunft: 'Vergeben', expired: false })
    expect(list.members.some(m => m.id === ids.member && m.steamId === steam)).toBe(true)

    await updatePlayerItem(db, ctx, actor, id, { scope: 'ausser', classes: ['MG'], gueltigBis: '2020-01-31' })
    list = await listPlayerItems(db, ctx, {})
    expect(list.rows.some(r => r.id === id)).toBe(false)
    list = await listPlayerItems(db, ctx, { expired: true, q: 'special' })
    expect(list.rows.find(r => r.id === id)).toMatchObject({ scope: 'ausser', classes: ['MG'], expired: true })

    await revokePlayerItem(db, ctx, actor, id)
    expect((await listPlayerItems(db, ctx, { expired: true })).rows.some(r => r.id === id)).toBe(false)
  })

  it('Nutzertabelle: _SP_PLAYER_ setzen, Mitglied aufgelöst', async () => {
    await pool.query(`INSERT INTO \`${arsenalUserTable(prefix)}\` (SteamID, Name, Rang, Rang_Zahl) VALUES (?, 'Spielername', 'Gefr', 1)`, [steam])
    await setSpPlayerRank(db, ctx, actor, 9)
    await expect(setSpPlayerRank(db, ctx, actor, 21)).rejects.toThrow('0 bis 20')
    const users = await listArmaUsers(db, ctx, {})
    expect(users.rows.find(r => r.sp)).toMatchObject({ rangZahl: 9 })
    expect(users.rows.find(r => r.steamId === steam)).toMatchObject({ name: 'Spielername', member: { id: ids.member }, rang: 'Gefr' })
  })

  it('Import: gewählte Waffenklassen leeren und neu füllen, Doppelte zusammengeführt, Rest bleibt', async () => {
    await addClassRows(db, ctx, actor, 'Standard', [{ klassenname: 'alt_von_hand', stufe: 1 }])
    const res = await importArsenal(db, ctx, actor, {
      classes: ['Standard', 'LAT'],
      entries: [
        { key: 'Standard', stage: 0, klassenname: 'imp_a' },
        { key: 'Standard', stage: 4, klassenname: 'imp_b' },
        { key: 'Standard', stage: 2, klassenname: 'IMP_B' },
        { key: 'LAT', stage: 1, klassenname: 'imp_lat' },
        { key: 'MG', stage: 1, klassenname: 'nicht_gewaehlt' },
      ],
    })
    expect(res.classes).toEqual([{ key: 'Standard', deleted: 1, inserted: 2 }, { key: 'LAT', deleted: 0, inserted: 1 }])
    const rows = (await listClassRows(db, ctx, 'Standard', {})).rows
    expect(rows.map(r => [r.klassenname, r.stufe, r.createdBy])).toEqual([['imp_a', 0, 'Import SQF'], ['imp_b', 2, 'Import SQF']])
    expect((await listClassRows(db, ctx, 'MG', {})).total).toBe(0)
    expect((await listClassRows(db, ctx, 'DMR', {})).total).toBe(1) // nicht gewählt, bleibt
    // eindeutiger Schlüssel auf Klassenname steht
    expect((await inspectArma(pool, prefix)).get(arsenalTable(prefix, 'Standard'))!.unique).toContain('Klassenname')
    await expect(importArsenal(db, ctx, actor, { classes: ['Standard'], entries: [{ key: 'Standard', stage: 9, klassenname: 'x' }] })).rejects.toThrow('Stufe')
  })
})
