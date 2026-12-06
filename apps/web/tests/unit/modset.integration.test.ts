/**
 * 05.1 Modset, 05 Lexikon (Guides) und 07 Changelog gegen eine echte MySQL. Ohne DATABASE_URL übersprungen.
 * Das Modset ist eine einzige Zeile: Der Test merkt sich den Stand vorher und stellt ihn danach wieder her.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, loadStoredModset, saveStoredModset, schema as s, type StoredModset } from '@eudef/db'
import { addChangelog, deleteChangelog, loadChangelog, updateChangelog } from '../../server/lib/changelog.ts'
import { DEFAULT_GUIDES, GUIDES_KEY, lexiconData, loadGuides, saveGuides } from '../../server/lib/lexicon.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { deleteModsetVersion, loadModset, loadModsetAt, modsetVersions, saveModset } from '../../server/lib/modset.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Modset, Lexikon und Changelog gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `ms${Date.now().toString(36)}`
  let actor = { id: 0, callsign: `${tag}-admin` }
  let before: Awaited<ReturnType<typeof loadStoredModset>> = null
  let guidesBefore: unknown = undefined
  let versionsBefore: (typeof s.modsetVersion.$inferSelect)[] = []
  const changelogIds: number[] = []

  const sample = (): StoredModset => ({
    version: 'v1.0.0', coreName: `${tag} Core`, additionalName: `${tag} Additional`,
    core: [{ name: 'Kern A', workshopId: '200' }, { name: 'Kern B', workshopId: '300' }],
    dlcs: [{ name: 'DLC Eins', appId: '9000', compatId: '100', compatName: 'Compat Eins' }],
    groups: [{ name: 'Komfort', exactlyOne: false, options: [{ name: 'Option X', workshopId: '400', description: 'Info', warning: '', defaultOn: false, deps: [{ name: 'Abh. Y', workshopId: '500' }] }] }],
  })
  const expectError = async (p: Promise<unknown>, status: number, text: string) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
    expect((e as ServiceError).message).toContain(text)
  }

  beforeAll(async () => {
    before = await loadStoredModset(db)
    versionsBefore = await db.select().from(s.modsetVersion)
    await db.delete(s.modsetVersion)
    const [g] = await db.select().from(s.setting).where(eq(s.setting.key, GUIDES_KEY))
    guidesBefore = g?.value
    const [res] = await db.insert(s.member).values({ callsign: actor.callsign })
    actor = { id: res.insertId, callsign: actor.callsign }
    await db.transaction(tx => saveStoredModset(tx, sample(), { updatedOn: '2026-12-01', updatedById: null }))
  })

  afterAll(async () => {
    await db.transaction(async (tx) => {
      if (before) await saveStoredModset(tx, before, { updatedOn: before.updatedOn, updatedById: before.updatedById })
      else {
        await tx.delete(s.modsetOption)
        await tx.delete(s.modsetGroup)
        await tx.delete(s.modsetItem)
        await tx.delete(s.modset)
      }
      await tx.delete(s.modsetVersion)
      if (versionsBefore.length) await tx.insert(s.modsetVersion).values(versionsBefore)
    })
    if (guidesBefore === undefined) await db.delete(s.setting).where(eq(s.setting.key, GUIDES_KEY))
    else await db.update(s.setting).set({ value: guidesBefore }).where(eq(s.setting.key, GUIDES_KEY))
    if (changelogIds.length) await db.delete(s.changelogEntry).where(inArray(s.changelogEntry.id, changelogIds))
    await db.delete(s.grantLog).where(eq(s.grantLog.actorId, actor.id))
    await db.delete(s.auditLog).where(eq(s.auditLog.actorId, actor.id))
    await db.delete(s.member).where(eq(s.member.id, actor.id))
    await pool.end()
  })

  it('liest das Modset vollständig zurück', async () => {
    const m = await loadModset(db)
    expect(m).toMatchObject({ ...sample(), exists: true, updatedOn: '2026-12-01', updatedBy: null })
  })

  it('speichert mit SemVer und vermerkt die Änderung im Protokoll (LX-10, LX-13)', async () => {
    const next = { ...sample(), baseVersion: 'v1.0.0', core: [...sample().core, { name: 'Kern C', workshopId: '600' }] }
    expect(await saveModset(db, actor, next, new Date('2026-12-05T12:00:00Z'))).toEqual({ version: 'v1.1.0', from: 'v1.0.0' })
    const m = await loadModset(db)
    expect(m).toMatchObject({ version: 'v1.1.0', updatedOn: '2026-12-05', updatedBy: actor.callsign })
    expect(m.core.map(c => c.workshopId)).toEqual(['200', '300', '600'])
    const log = await db.select().from(s.grantLog).where(eq(s.grantLog.actorId, actor.id))
    expect(log.map(l => l.text)).toContain('Modset aktualisiert: v1.0.0 → v1.1.0 (Minor: 1 neu) · 3 Kern-Mods, 1 optionale')
  })

  it('Hand-Version hat Vorrang; Änderungen an optionalen Mods erhöhen nicht', async () => {
    const cur = await loadModset(db)
    const onlyOptional = { ...cur, baseVersion: cur.version, groups: [] }
    expect((await saveModset(db, actor, onlyOptional)).version).toBe('v1.1.0')
    const manual = { ...cur, baseVersion: cur.version, version: 'v3.0.0' }
    expect((await saveModset(db, actor, manual)).version).toBe('v3.0.0')
  })

  it('archiviert jede Version: ältere bleiben ladbar, die aktuelle steht zuerst', async () => {
    const list = await modsetVersions(db)
    expect(list.map(v => [v.version, v.current])).toEqual([['v3.0.0', true], ['v1.1.0', false], ['v1.0.0', false]])
    const old = await loadModsetAt(db, 'v1.0.0')
    expect(old).toMatchObject({ version: 'v1.0.0', coreName: `${tag} Core`, exists: true })
    expect(old!.core.map(c => c.workshopId)).toEqual(['200', '300'])
    expect(await loadModsetAt(db, 'v9.9.9')).toBeNull()
    expect((await loadModsetAt(db, ''))!.version).toBe('v3.0.0')
  })

  it('eine Hand-Version, die es im Archiv schon gibt, wird abgelehnt', async () => {
    const cur = await loadModset(db)
    await expectError(saveModset(db, actor, { ...cur, baseVersion: cur.version, version: 'v1.0.0' }), 409, 'gibt es schon im Archiv')
  })

  it('speichert Warnung und Standard je optionaler Mod, auch im Archiv', async () => {
    const cur = await loadModset(db)
    const groups = [{ name: 'Bau', exactlyOne: false, options: [{ name: 'Editor-Mod', workshopId: '700', description: '', warning: ' Nur für den Missionsbau. ', defaultOn: true, deps: [] }] }]
    await saveModset(db, actor, { ...cur, baseVersion: cur.version, groups })
    const opt = (await loadModset(db)).groups[0]!.options[0]!
    expect(opt).toMatchObject({ warning: 'Nur für den Missionsbau.', defaultOn: true })
    const arch = await db.select().from(s.modsetVersion).where(eq(s.modsetVersion.version, cur.version))
    expect(JSON.stringify(arch[0]!.content)).toContain('Nur für den Missionsbau.')
  })

  it('löscht ältere Versionen, nicht die aktuelle', async () => {
    await expectError(deleteModsetVersion(db, actor, 'v3.0.0'), 409, 'aktuelle Version')
    await deleteModsetVersion(db, actor, 'v1.1.0')
    expect((await modsetVersions(db)).map(v => v.version)).toEqual(['v3.0.0', 'v1.0.0'])
    await expectError(deleteModsetVersion(db, actor, 'v1.1.0'), 404, 'nicht gefunden')
  })

  it('erkennt gleichzeitige Änderungen und lehnt unvollständige Einträge ab', async () => {
    const cur = await loadModset(db)
    await expectError(saveModset(db, actor, { ...cur, baseVersion: 'v0.9.0' }), 409, 'inzwischen geändert')
    await expectError(saveModset(db, actor, { ...cur, baseVersion: cur.version, core: [{ name: 'X', workshopId: 'abc' }] }), 400, 'Kern-Mod „X“')
  })

  it('Guides: Vorgabe aus der Demo, speicherbar (LX-02)', async () => {
    await db.delete(s.setting).where(eq(s.setting.key, GUIDES_KEY))
    expect(await loadGuides(db)).toEqual(DEFAULT_GUIDES)
    const guides = [{ code: 'ACE', title: 'Sanitätsdienst', url: 'https://example.org/ace' }]
    await saveGuides(db, actor, guides)
    expect((await lexiconData(db)).guides).toEqual(guides)
  })

  it('Lexikon: Bereiche mit Weitergabe und Rangordnung je Laufbahn (LX-03, LX-05)', async () => {
    const lex = await lexiconData(db)
    for (const a of lex.areas) expect(a.rules).toMatch(/^(gibt weiter: |keine Weitergabe)/)
    expect(lex.stats.avgText).toMatch(/ h$/)
    for (const t of lex.tracks) expect(t.rows.length).toBeGreaterThan(0)
  })

  it('Changelog: neueste zuerst, ändern und löschen (CL-01)', async () => {
    const a = await addChangelog(db, actor, { date: '2026-12-01', title: `${tag} älter`, tags: ['Portal'], items: ['Eins'] })
    const b = await addChangelog(db, actor, { date: '2026-12-05', title: `${tag} neu`, tags: ['Portal', 'Portal', 'Modset'], items: ['Zwei', 'Drei'] })
    const c = await addChangelog(db, actor, { date: '2026-12-05', title: `${tag} neuer`, tags: [], items: ['Vier'] })
    changelogIds.push(a.id, b.id, c.id)
    const mine = (await loadChangelog(db)).filter(e => e.title.startsWith(tag))
    expect(mine.map(e => e.title)).toEqual([`${tag} neuer`, `${tag} neu`, `${tag} älter`])
    expect(mine[1]!.tags).toEqual(['Portal', 'Modset'])
    await updateChangelog(db, actor, a.id, { date: '2026-12-06', title: `${tag} geändert`, tags: [], items: ['Eins'] })
    expect((await loadChangelog(db)).find(e => e.id === a.id)).toMatchObject({ date: '2026-12-06', title: `${tag} geändert` })
    await deleteChangelog(db, actor, c.id)
    expect((await loadChangelog(db)).some(e => e.id === c.id)).toBe(false)
    await expectError(deleteChangelog(db, actor, c.id), 404, 'nicht gefunden')
  })
})
