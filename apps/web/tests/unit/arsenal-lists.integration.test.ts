/**
 * Neue Arsenal-Struktur gegen MySQL (lib/arsenal-lists.ts): Waffenklassen, Itemklassen und Arsenal mit eigenem Präfix
 * in der Test-Datenbank. Geprüft: Übersicht je Klasse, Filter (mehrere Klassen, Suche, Stufe, Doppelte, Arsenal),
 * Sortierung, Einfügen mit Doppelten, Ändern und Klassenwechsel, Sammelaktionen, Klasse umbenennen/kopieren/löschen,
 * Zuordnung im Arsenal. Ohne DATABASE_URL übersprungen. Nur erfundene Klassennamen, Arsenale MB_Alpha/MB_Bravo.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { ARSENAL_DEFAULTS, armaManagedTables, type ArsenalSettings } from '@eudef/domain'
import { runArmaSetup } from '../../server/lib/arma-sync.ts'
import {
  addListRows, bulkListRows, changeListGroup, listOverview, listRows, splitZuordnung, updateListRow,
} from '../../server/lib/arsenal-lists.ts'
import { changeLoadout, LOADOUTS_SETTING_KEY, loadLoadoutList, loadoutOverview, saveLoadout, setTypeLoadout, whereIs } from '../../server/lib/arsenal-loadouts.ts'
import type { ArmaCtx } from '../../server/lib/arsenal-tables.ts'

const url = process.env.DATABASE_URL

describe('Zuordnung lesen', () => {
  it('Komma trennt, Leerzeichen und Doppelte fallen weg', () => {
    expect(splitZuordnung(' MB_Alpha, MB_Bravo,,mb_alpha ,Basis')).toEqual(['MB_Alpha', 'MB_Bravo', 'Basis'])
    expect(splitZuordnung(null)).toEqual([])
  })
})

describe.skipIf(!url)('Neue Arsenal-Tabellen gegen MySQL', { timeout: 60_000 }, () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `al${Date.now().toString(36)}`
  const prefix = `t${tag}_`
  const settings: ArsenalSettings = { ...ARSENAL_DEFAULTS, prefix, structure: 'v2' }
  const ctx: ArmaCtx = { settings, pool }
  const actor = { id: 0, callsign: `${tag}-Waffenwart` }
  const ids: Record<string, number> = {}
  const idOf = async (kind: 'weapons' | 'items' | 'loadouts', name: string, group?: string) => {
    const r = await listRows(ctx, kind, { q: name, groups: group ? [group] : [] })
    return r.rows.find(x => x.name === name)!.id
  }

  beforeAll(async () => {
    ids.career = (await db.insert(s.career).values({ name: `${tag} Laufbahn` }))[0].insertId
    ids.member = (await db.insert(s.member).values({ callsign: `${tag}-Muster`, careerId: ids.career }))[0].insertId
    actor.id = ids.member
    const setup = await runArmaSetup(db, actor, pool, settings)
    expect(setup.failed).toBeNull()
  })

  let savedList: unknown
  beforeAll(async () => {
    savedList = (await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, LOADOUTS_SETTING_KEY)))[0]?.value ?? null
  })

  afterAll(async () => {
    // Namensliste ist ein Portal-Setting: alten Stand wiederherstellen
    if (savedList === null) await db.delete(s.setting).where(eq(s.setting.key, LOADOUTS_SETTING_KEY))
    else await db.update(s.setting).set({ value: savedList as Record<string, unknown> }).where(eq(s.setting.key, LOADOUTS_SETTING_KEY))
    const tables = armaManagedTables(prefix)
    for (const t of tables) await pool.query(`DROP TABLE IF EXISTS \`${t}\``)
    await db.delete(s.auditLog).where(inArray(s.auditLog.entityId, [...tables, prefix, 'arma']))
    if (ids.member) {
      await db.delete(s.auditLog).where(eq(s.auditLog.actorId, ids.member))
      await db.delete(s.member).where(eq(s.member.id, ids.member))
    }
    if (ids.career) await db.delete(s.career).where(eq(s.career.id, ids.career))
    await pool.end()
  })

  it('Waffenklassen: einfügen, Doppelte je Klasse überspringen, Übersicht, Filter, Sortierung', async () => {
    expect(await addListRows(db, ctx, actor, 'weapons', 'Standard', [
      { name: 'muster_rifle', beschreibung: 'Muster-Gewehr', stufe: 2 },
      { name: 'muster_scope', stufe: 0 },
      { name: 'MUSTER_RIFLE', stufe: 5 },
    ])).toEqual({ added: 2, skipped: ['MUSTER_RIFLE'] })
    expect(await addListRows(db, ctx, actor, 'weapons', 'DMR', [{ name: 'muster_rifle', stufe: 6 }, { name: 'probe_dmr', stufe: 7 }])).toEqual({ added: 2, skipped: [] })
    await expect(addListRows(db, ctx, actor, 'weapons', 'Neue Klasse', [{ name: 'x', stufe: 0 }])).rejects.toThrow('kein gültiger Name')
    await expect(addListRows(db, ctx, actor, 'weapons', 'DMR', [{ name: 'mit leer', stufe: 0 }])).rejects.toThrow('kein gültiger Klassenname')

    const ov = await listOverview(ctx, 'weapons')
    expect(ov.groups).toEqual([{ name: 'DMR', count: 2 }, { name: 'Standard', count: 2 }])
    expect(ov.hasStage).toBe(true)

    const all = await listRows(ctx, 'weapons', {})
    expect(all.total).toBe(4)
    expect(all.rows.find(r => r.group === 'Standard' && r.name === 'muster_rifle')).toMatchObject({ beschreibung: 'Muster-Gewehr', stufe: 2, alsoIn: ['DMR'], createdBy: actor.callsign })
    expect((await listRows(ctx, 'weapons', { groups: ['DMR'] })).rows.map(r => r.name)).toEqual(['muster_rifle', 'probe_dmr'])
    expect((await listRows(ctx, 'weapons', { stage: 7 })).rows.map(r => r.name)).toEqual(['probe_dmr'])
    expect((await listRows(ctx, 'weapons', { dup: true })).rows.map(r => r.group)).toEqual(['DMR', 'Standard'])
    expect((await listRows(ctx, 'weapons', { q: 'gewehr' })).rows.map(r => r.name)).toEqual(['muster_rifle'])
    expect((await listRows(ctx, 'weapons', { sort: 'stage', desc: true })).rows.map(r => r.stufe)).toEqual([7, 6, 2, 0])
    expect((await listRows(ctx, 'weapons', { sort: 'name' })).rows.map(r => r.name)).toEqual(['muster_rifle', 'muster_rifle', 'muster_scope', 'probe_dmr'])
  })

  it('Zeile ändern und Klasse wechseln, Doppelte abgelehnt', async () => {
    const scope = await idOf('weapons', 'muster_scope', 'Standard')
    await updateListRow(db, ctx, actor, 'weapons', scope, { beschreibung: 'Zielfernrohr', stufe: 3 })
    expect((await listRows(ctx, 'weapons', { q: 'muster_scope' })).rows[0]).toMatchObject({ beschreibung: 'Zielfernrohr', stufe: 3, updatedBy: actor.callsign })
    const rifle = await idOf('weapons', 'muster_rifle', 'Standard')
    await expect(updateListRow(db, ctx, actor, 'weapons', rifle, { group: 'DMR' })).rejects.toThrow('gibt es in DMR schon')
    await updateListRow(db, ctx, actor, 'weapons', scope, { group: 'Sniper' })
    expect((await listOverview(ctx, 'weapons')).groups.map(g => g.name)).toEqual(['DMR', 'Sniper', 'Standard'])
  })

  it('Sammelaktionen: Stufe, verschieben, kopieren mit Doppelten, löschen', async () => {
    const ids2 = (await listRows(ctx, 'weapons', { groups: ['DMR'] })).rows.map(r => r.id)
    expect(await bulkListRows(db, ctx, actor, 'weapons', ids2, { action: 'stage', stufe: 4 })).toMatchObject({ changed: 2 })
    expect((await listRows(ctx, 'weapons', { groups: ['DMR'] })).rows.every(r => r.stufe === 4)).toBe(true)
    // nach Standard kopieren: muster_rifle gibt es dort schon
    expect(await bulkListRows(db, ctx, actor, 'weapons', ids2, { action: 'copy', group: 'Standard' })).toEqual({ changed: 1, skipped: ['muster_rifle'] })
    expect((await listRows(ctx, 'weapons', { groups: ['Standard'] })).rows.map(r => [r.name, r.stufe])).toEqual([['muster_rifle', 2], ['probe_dmr', 4]])
    // verschieben nach LAT
    expect(await bulkListRows(db, ctx, actor, 'weapons', ids2, { action: 'move', group: 'LAT' })).toMatchObject({ changed: 2 })
    expect((await listOverview(ctx, 'weapons')).groups.find(g => g.name === 'DMR')).toBeUndefined()
    expect(await bulkListRows(db, ctx, actor, 'weapons', ids2, { action: 'delete' })).toMatchObject({ changed: 2 })
    expect((await listOverview(ctx, 'weapons')).total).toBe(3)
  })

  it('Klasse umbenennen, kopieren, löschen', async () => {
    // eigene Namen: Umbenennen einer Waffenklasse stellt auch Shop-Limitierungen in der Test-Datenbank um
    const KA = `Ka${tag}`
    const KB = `Kb${tag}`
    await expect(changeListGroup(db, ctx, actor, 'weapons', 'Standard', { action: 'rename', to: 'Sniper' })).rejects.toThrow('gibt es schon')
    expect(await changeListGroup(db, ctx, actor, 'weapons', 'Standard', { action: 'copy', to: KA })).toEqual({ changed: 2 })
    expect(await changeListGroup(db, ctx, actor, 'weapons', KA, { action: 'copy', to: 'Standard' })).toEqual({ changed: 0 })
    expect(await changeListGroup(db, ctx, actor, 'weapons', KA, { action: 'rename', to: KB })).toEqual({ changed: 2, refs: { products: 0, items: 0, requests: 0, gifts: 0, players: 0 } })
    const k3 = (await listRows(ctx, 'weapons', { groups: [KB] })).rows
    expect(k3.map(r => [r.name, r.stufe])).toEqual([['muster_rifle', 2], ['probe_dmr', 4]])
    expect(await changeListGroup(db, ctx, actor, 'weapons', KB, { action: 'delete' })).toEqual({ changed: 2 })
    await expect(changeListGroup(db, ctx, actor, 'weapons', KB, { action: 'delete' })).rejects.toThrow('keine Zeilen')
  })

  it('Itemklassen: ohne Stufe, gleiche Items in verschiedenen Klassen', async () => {
    expect(await addListRows(db, ctx, actor, 'items', 'Items_DMR', [{ name: 'probe_kit', beschreibung: 'Werkzeug' }, { name: 'probe_map' }])).toMatchObject({ added: 2 })
    expect(await addListRows(db, ctx, actor, 'items', 'Attire_DMR', [{ name: 'probe_kit' }])).toMatchObject({ added: 1 })
    const r = await listRows(ctx, 'items', { q: 'probe_kit' })
    expect(r.hasStage).toBe(false)
    expect(r.rows.map(x => [x.group, x.stufe, x.alsoIn])).toEqual([['Attire_DMR', null, ['Items_DMR']], ['Items_DMR', null, ['Attire_DMR']]])
  })

  it('Arsenal: Item_ID eindeutig, Zuordnung filtern und per Sammelaktion ändern', async () => {
    expect(await addListRows(db, ctx, actor, 'loadouts', 'Grenades', [
      { name: 'probe_grenade', zuordnung: ['MB_Alpha'] },
      { name: 'probe_smoke', zuordnung: ['MB_Alpha', 'MB_Bravo'] },
    ])).toMatchObject({ added: 2 })
    expect(await addListRows(db, ctx, actor, 'loadouts', 'Weapons', [{ name: 'PROBE_GRENADE' }, { name: 'probe_launcher' }])).toEqual({ added: 1, skipped: ['PROBE_GRENADE'] })
    await expect(addListRows(db, ctx, actor, 'loadouts', 'Weapons', [{ name: 'probe_x', zuordnung: ['MB Alpha'] }])).rejects.toThrow('kein gültiger Arsenal-Name')
    expect((await listRows(ctx, 'loadouts', { loadout: 'MB_Bravo' })).rows.map(r => r.name)).toEqual(['probe_smoke'])
    expect((await listRows(ctx, 'loadouts', { loadout: '-' })).rows.map(r => r.name)).toEqual(['probe_launcher'])
    expect((await listRows(ctx, 'loadouts', { q: 'mb_bravo' })).rows.map(r => r.name)).toEqual(['probe_smoke'])

    const all = (await listRows(ctx, 'loadouts', {})).rows.map(r => r.id)
    expect(await bulkListRows(db, ctx, actor, 'loadouts', all, { action: 'loadout-add', loadout: 'MB_Bravo' })).toMatchObject({ changed: 2 })
    expect((await listRows(ctx, 'loadouts', { loadout: 'MB_Bravo' })).total).toBe(3)
    expect(await bulkListRows(db, ctx, actor, 'loadouts', all, { action: 'loadout-remove', loadout: 'MB_Alpha' })).toMatchObject({ changed: 2 })
    const rows = (await listRows(ctx, 'loadouts', { sort: 'name' })).rows
    expect(rows.map(r => [r.name, r.zuordnung])).toEqual([['probe_grenade', ['MB_Bravo']], ['probe_launcher', ['MB_Bravo']], ['probe_smoke', ['MB_Bravo']]])
    await expect(bulkListRows(db, ctx, actor, 'loadouts', all, { action: 'copy', group: 'Weapons' })).rejects.toThrow('kopieren geht hier nicht')
    await updateListRow(db, ctx, actor, 'loadouts', rows[0]!.id, { group: 'Weapons', zuordnung: [] })
    expect((await listRows(ctx, 'loadouts', { loadout: '-' })).rows.map(r => [r.name, r.group])).toEqual([['probe_grenade', 'Weapons']])
  })

  it('Arsenale: Übersicht mit Matrix, Namensliste, Typ zuordnen, umbenennen, kopieren, löschen', async () => {
    await db.delete(s.setting).where(eq(s.setting.key, LOADOUTS_SETTING_KEY))
    await addListRows(db, ctx, actor, 'loadouts', 'Grenades', [{ name: 'probe_flare', zuordnung: ['MB_Alpha', 'Tippfehler_X'] }])
    await saveLoadout(db, actor, 'MB_Alpha', 'Missionsbau A')
    await saveLoadout(db, actor, 'MB_Leer', '')
    let ov = await loadoutOverview(db, ctx)
    expect(ov.loadouts.map(l => [l.name, l.count, l.listed])).toEqual([['MB_Alpha', 1, true], ['MB_Bravo', 2, false], ['MB_Leer', 0, true], ['Tippfehler_X', 1, false]])
    expect(ov.types).toEqual([
      { name: 'Grenades', total: 2, counts: { MB_Bravo: 1, MB_Alpha: 1, Tippfehler_X: 1 } },
      { name: 'Weapons', total: 2, counts: { MB_Bravo: 1 } },
    ])
    expect(ov.unassigned).toBe(1)

    expect(await setTypeLoadout(db, ctx, actor, 'Weapons', 'MB_Leer', true)).toEqual({ changed: 2 })
    expect(await setTypeLoadout(db, ctx, actor, 'Weapons', 'MB_Leer', true)).toEqual({ changed: 0 })
    expect(await setTypeLoadout(db, ctx, actor, 'Grenades', 'MB_Bravo', false)).toEqual({ changed: 1 })

    await expect(changeLoadout(db, ctx, actor, 'Tippfehler_X', { action: 'rename', to: 'MB_Alpha' })).rejects.toThrow('gibt es schon')
    expect(await changeLoadout(db, ctx, actor, 'Tippfehler_X', { action: 'rename', to: 'MB_Charlie' })).toEqual({ changed: 1 })
    expect(await changeLoadout(db, ctx, actor, 'MB_Alpha', { action: 'copy', to: 'MB_Delta' })).toEqual({ changed: 1 })
    expect(await changeLoadout(db, ctx, actor, 'MB_Leer', { action: 'delete' })).toEqual({ changed: 2 })
    expect((await loadLoadoutList(db)).map(e => [e.name, e.note])).toEqual([['MB_Alpha', 'Missionsbau A'], ['MB_Charlie', ''], ['MB_Delta', 'Missionsbau A']])
    ov = await loadoutOverview(db, ctx)
    expect(ov.loadouts.map(l => [l.name, l.count, l.listed])).toEqual([['MB_Alpha', 1, true], ['MB_Bravo', 1, false], ['MB_Charlie', 1, true], ['MB_Delta', 1, true]])
    const flare = (await listRows(ctx, 'loadouts', { q: 'probe_flare' })).rows[0]!
    expect(flare.zuordnung).toEqual(['MB_Alpha', 'MB_Charlie', 'MB_Delta'])
  })

  it('Wo steckt dieses Item? Treffer aus allen drei Tabellen, genaue zuerst', async () => {
    await addListRows(db, ctx, actor, 'weapons', 'Standard', [{ name: 'probe_kit', stufe: 1 }])
    const res = await whereIs(ctx, 'probe_kit')
    expect(res.hits.map(h => [h.kind, h.group, h.stufe])).toEqual([['weapons', 'Standard', 1], ['items', 'Attire_DMR', null], ['items', 'Items_DMR', null]])
    const flare = await whereIs(ctx, 'flare')
    expect(flare.hits).toEqual([expect.objectContaining({ kind: 'loadouts', name: 'probe_flare', group: 'Grenades', zuordnung: ['MB_Alpha', 'MB_Charlie', 'MB_Delta'] })])
    expect((await whereIs(ctx, 'x')).hits).toEqual([])
  })
})
