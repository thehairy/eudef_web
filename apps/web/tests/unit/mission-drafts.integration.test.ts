/**
 * Missionsentwürfe (automatisch gespeicherter Stand von „Mission erstellen“) gegen eine echte MySQL.
 * Ohne DATABASE_URL übersprungen. Nur erfundene Personen mit Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, inArray, schema as s } from '@eudef/db'
import { copyDraft, deleteDraft, type DraftData, getDraft, listDrafts, MAX_DRAFTS, saveDraft } from '../../server/lib/mission-drafts.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Missionsentwürfe gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 2 })
  const tag = `md${Date.now().toString(36)}`
  const members: number[] = []
  let owner = 0
  let other = 0
  const data = (title: string, date = ''): DraftData => ({
    details: { type: 'main_event', title, date, start: '19:00', end: '23:00' },
    teamSetId: null,
    groups: [{ key: 'A', name: 'Alpha', slots: [] }],
    limitsOverridden: false,
    useFixed: true,
    briefing: { lage: 'Probe' },
  })
  const status = (p: Promise<unknown>) => p.then(() => 0, (e: unknown) => (e instanceof ServiceError ? e.status : -1))

  beforeAll(async () => {
    for (const n of ['Planer', 'Fremd']) {
      const [r] = await db.insert(s.member).values({ callsign: `${tag}-${n}` })
      members.push(r.insertId)
    }
    ;[owner, other] = members as [number, number]
  })

  afterAll(async () => {
    if (members.length) await db.delete(s.member).where(inArray(s.member.id, members))
    await pool.end()
  })

  it('legt an, überschreibt und listet mit Titel und Tag für die Übersicht', async () => {
    const a = await saveDraft(db, owner, null, data(''))
    expect((await listDrafts(db, owner)).map(d => d.id)).toEqual([a.id])
    await saveDraft(db, owner, a.id, data('  Kampagne Teil 1 ', '2030-03-01'))
    const [row] = await listDrafts(db, owner)
    expect(row).toMatchObject({ id: a.id, title: 'Kampagne Teil 1', day: '2030-03-01', type: 'main_event' })
    const full = await getDraft(db, owner, a.id)
    expect(full.data.briefing).toEqual({ lage: 'Probe' })
    expect(full.data.details.title).toBe('  Kampagne Teil 1 ')
  })

  it('ein ungültiges Datum landet nicht in der Übersicht', async () => {
    const d = await saveDraft(db, owner, null, data('Ohne Tag', '2030-0'))
    expect((await getDraft(db, owner, d.id)).data.details.date).toBe('2030-0')
    expect((await listDrafts(db, owner)).find(x => x.id === d.id)?.day).toBe('')
    await deleteDraft(db, owner, d.id)
  })

  it('fremde Entwürfe sind weder lesbar noch änderbar noch löschbar', async () => {
    const [mine] = await listDrafts(db, owner)
    expect(await listDrafts(db, other)).toEqual([])
    expect(await status(getDraft(db, other, mine!.id))).toBe(404)
    expect(await status(saveDraft(db, other, mine!.id, data('Fremd')))).toBe(404)
    expect(await status(copyDraft(db, other, mine!.id))).toBe(404)
    expect(await deleteDraft(db, other, mine!.id)).toBe(false)
    expect((await getDraft(db, owner, mine!.id)).data.details.title).toContain('Kampagne')
  })

  it('kopiert einen Entwurf für die nächste Mission', async () => {
    const [mine] = await listDrafts(db, owner)
    const c = await copyDraft(db, owner, mine!.id)
    const copy = await getDraft(db, owner, c.id)
    expect(copy.data.details.title).toBe('  Kampagne Teil 1  (Kopie)')
    expect(copy.data.groups).toEqual(data('').groups)
    expect(await deleteDraft(db, owner, c.id)).toBe(true)
  })

  it('begrenzt die Anzahl je Person', async () => {
    const have = (await listDrafts(db, owner)).length
    await db.insert(s.missionDraft).values(Array.from({ length: MAX_DRAFTS - have }, () => ({ memberId: owner, type: 'drill' as const, data: data('Füller') })))
    expect(await status(saveDraft(db, owner, null, data('Zu viel')))).toBe(409)
    expect(await saveDraft(db, other, null, data('Andere Person'))).toHaveProperty('id')
  })

  it('Entwürfe verschwinden mit der Person (DSGVO-Löschung)', async () => {
    const [r] = await db.insert(s.member).values({ callsign: `${tag}-Weg` })
    await saveDraft(db, r.insertId, null, data('Weg'))
    await db.delete(s.member).where(inArray(s.member.id, [r.insertId]))
    expect(await listDrafts(db, r.insertId)).toEqual([])
  })
})
