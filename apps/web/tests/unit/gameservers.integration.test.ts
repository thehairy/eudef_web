/**
 * Arma-3-Gameserver gegen MySQL: genau ein Standard, Löschen fällt auf den Standard zurück, Zugangsdaten auf der
 * Missionsseite erst ab einer Stunde vor Beginn (Leitung immer). Ohne DATABASE_URL übersprungen. Erfundene Namen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { deleteGameserver, missionServerView, saveGameserver } from '../../server/lib/gameservers.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Gameserver gegen MySQL', { timeout: 30_000 }, () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `gs${Date.now().toString(36)}`
  let actorId = 0
  let before: number[] = []
  const ids: number[] = []
  let missionId = 0
  const base = { id: null, gamePort: 2302, queryPort: null, password: '', note: '', isDefault: false, statusCheck: false, disabled: false }

  beforeAll(async () => {
    actorId = (await db.insert(s.member).values({ callsign: `${tag}-muster` }))[0].insertId
    // Bestehende Server (andere Tests, Übernahme) für die Dauer ausblenden, damit „Standard“ eindeutig ist
    before = (await db.select({ id: s.gameServer.id }).from(s.gameServer).where(eq(s.gameServer.isDefault, true))).map(x => x.id)
    if (before.length) await db.update(s.gameServer).set({ isDefault: false }).where(inArray(s.gameServer.id, before))
  })

  afterAll(async () => {
    if (missionId) await db.delete(s.mission).where(eq(s.mission.id, missionId))
    if (ids.length) await db.delete(s.gameServer).where(inArray(s.gameServer.id, ids))
    if (before.length) await db.update(s.gameServer).set({ isDefault: true }).where(inArray(s.gameServer.id, before))
    await db.delete(s.auditLog).where(eq(s.auditLog.actorId, actorId))
    await db.delete(s.member).where(eq(s.member.id, actorId))
    await pool.end()
  })

  const actor = () => ({ id: actorId, callsign: `${tag}-muster` })
  const row = async (id: number) => (await db.select().from(s.gameServer).where(eq(s.gameServer.id, id)))[0]!

  it('der erste Server wird Standard, ein neuer Standard nimmt es dem alten', async () => {
    const a = await saveGameserver(db, actor(), { ...base, name: `${tag}-Haupt`, host: '203.0.113.5', password: 'probe' })
    ids.push(a.id)
    expect(a.isDefault).toBe(true)
    const b = await saveGameserver(db, actor(), { ...base, name: `${tag}-Training`, host: '203.0.113.6', gamePort: 2402, queryPort: 2403 })
    ids.push(b.id)
    expect(b.isDefault).toBe(false)
    // Abfrage-Port = Spielport + 1 wird nicht extra gespeichert
    expect(b.queryPort).toBeNull()
    await saveGameserver(db, actor(), { ...base, id: b.id, name: b.name, host: b.host, gamePort: 2402, queryPort: null, isDefault: true })
    expect((await row(a.id)).isDefault).toBe(false)
    expect((await row(b.id)).isDefault).toBe(true)
  })

  it('Missionsseite: Zugangsdaten ab einer Stunde vor Beginn, Leitung immer', async () => {
    const startsAt = new Date('2026-12-10T19:00:00Z')
    missionId = (await db.insert(s.mission).values({ type: 'main_event', status: 'published', title: `${tag}-Einsatz`, startsAt, endsAt: new Date('2026-12-10T22:00:00Z'), gameServerId: ids[0]! }))[0].insertId
    const [m] = await db.select().from(s.mission).where(eq(s.mission.id, missionId))
    const early = await missionServerView(db, m!, { manage: false }, new Date('2026-12-10T17:00:00Z'))
    expect(early).toMatchObject({ id: ids[0], name: `${tag}-Haupt`, chosen: true, open: false, connect: null })
    const lead = await missionServerView(db, m!, { manage: true }, new Date('2026-12-10T17:00:00Z'))
    expect(lead?.connect).toMatchObject({ host: '203.0.113.5', port: 2302, password: 'probe' })
    const open = await missionServerView(db, m!, { manage: false }, new Date('2026-12-10T18:30:00Z'))
    expect(open?.open).toBe(true)
    expect(open?.connect?.url).toContain('steam://run/107410//')
  })

  it('Löschen: Mission spielt danach auf dem Standard', async () => {
    const res = await deleteGameserver(db, actor(), ids[0]!)
    expect(res.missions).toBe(1)
    ids.shift()
    const [m] = await db.select().from(s.mission).where(eq(s.mission.id, missionId))
    expect(m?.gameServerId).toBeNull()
    const view = await missionServerView(db, m!, { manage: false }, new Date('2026-12-10T18:30:00Z'))
    expect(view).toMatchObject({ id: ids[0], chosen: false })
  })
})
