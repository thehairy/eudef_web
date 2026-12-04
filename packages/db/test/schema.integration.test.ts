/**
 * Prüft die Garantien des Schemas gegen eine echte MySQL 8.4 (lokal per `pnpm db:up`, in der CI als Service).
 * Ohne DATABASE_URL werden die Tests übersprungen.
 */
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb } from '../src/client.ts'
import * as s from '../src/schema/index.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Schema gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const ids: Record<string, number> = {}

  const insertId = async (query: Promise<[{ insertId: number }, unknown]>) => (await query)[0].insertId

  beforeAll(async () => {
    // Jeder Lauf mit eigenem Präfix, damit wiederholte Läufe auf derselben Datenbank nicht kollidieren.
    const tag = `t${Date.now().toString(36)}`
    ids.area = await insertId(db.insert(s.area).values({ code: `${tag}KI`, name: 'Kern-Infanterie', color: '#8DB8E8' }))
    ids.role = await insertId(db.insert(s.role).values({ name: `${tag} Schütze`, slug: `${tag}schuetze`, areaId: ids.area }))
    ids.career = await insertId(db.insert(s.career).values({ name: `${tag} Mannschaft` }))
    ids.a = await insertId(db.insert(s.member).values({ callsign: `${tag}-Alpha`, careerId: ids.career }))
    ids.b = await insertId(db.insert(s.member).values({ callsign: `${tag}-Bravo`, careerId: ids.career }))
    ids.mission = await insertId(db.insert(s.mission).values({
      type: 'main_event',
      title: 'Testmission',
      startsAt: new Date('2026-12-04T18:00:00Z'),
      endsAt: new Date('2026-12-04T22:00:00Z'),
    }))
    ids.group = await insertId(db.insert(s.slotGroup).values({ missionId: ids.mission, key: 'alpha', name: 'Alpha', kind: 'gruppe' }))
    ids.slot1 = await insertId(db.insert(s.slot).values({ groupId: ids.group, roleId: ids.role, areaId: ids.area, sort: 0 }))
    ids.slot2 = await insertId(db.insert(s.slot).values({ groupId: ids.group, roleId: ids.role, areaId: ids.area, sort: 1 }))
  })

  afterAll(async () => {
    await db.delete(s.mission).where(eq(s.mission.id, ids.mission!))
    await db.delete(s.member).where(sql`${s.member.id} IN (${ids.a}, ${ids.b})`)
    await db.delete(s.role).where(eq(s.role.id, ids.role!))
    await db.delete(s.area).where(eq(s.area.id, ids.area!))
    await db.delete(s.career).where(eq(s.career.id, ids.career!))
    await pool.end()
  })

  it('Zeichensatz utf8mb4 mit Callsigns in Sonderzeichen und Emoji', async () => {
    const callsign = `Jäger-Ölß 🎖️ ${Date.now()}`
    const id = await insertId(db.insert(s.member).values({ callsign }))
    const [row] = await db.select().from(s.member).where(eq(s.member.id, id))
    expect(row?.callsign).toBe(callsign)
    await db.delete(s.member).where(eq(s.member.id, id))
  })

  it('ein Slot kann nie doppelt belegt werden, auch bei gleichzeitigen Klicks', async () => {
    const results = await Promise.allSettled([
      db.insert(s.slotAssignment).values({ missionId: ids.mission!, slotId: ids.slot1!, memberId: ids.a! }),
      db.insert(s.slotAssignment).values({ missionId: ids.mission!, slotId: ids.slot1!, memberId: ids.b! }),
    ])
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    const rows = await db.select().from(s.slotAssignment).where(eq(s.slotAssignment.slotId, ids.slot1!))
    expect(rows).toHaveLength(1)
  })

  it('niemand hat zwei Slots in derselben Mission', async () => {
    const [holder] = await db.select().from(s.slotAssignment).where(eq(s.slotAssignment.slotId, ids.slot1!))
    await expect(
      db.insert(s.slotAssignment).values({ missionId: ids.mission!, slotId: ids.slot2!, memberId: holder!.memberId }),
    ).rejects.toThrow()
  })

  it('Löschen einer Mission entfernt Slotliste und Belegung (ON DELETE CASCADE)', async () => {
    const missionId = await insertId(db.insert(s.mission).values({
      type: 'drill',
      title: 'Wegwerf-Mission',
      startsAt: new Date('2026-12-05T18:00:00Z'),
      endsAt: new Date('2026-12-05T20:00:00Z'),
    }))
    const groupId = await insertId(db.insert(s.slotGroup).values({ missionId, key: 'bravo', name: 'Bravo', kind: 'gruppe' }))
    const slotId = await insertId(db.insert(s.slot).values({ groupId, roleId: ids.role!, areaId: ids.area! }))
    await db.insert(s.slotAssignment).values({ missionId, slotId, memberId: ids.b! })

    await db.delete(s.mission).where(eq(s.mission.id, missionId))

    expect(await db.select().from(s.slotGroup).where(eq(s.slotGroup.id, groupId))).toHaveLength(0)
    expect(await db.select().from(s.slot).where(eq(s.slot.id, slotId))).toHaveLength(0)
    expect(await db.select().from(s.slotAssignment).where(eq(s.slotAssignment.slotId, slotId))).toHaveLength(0)
  })

  it('eine Rechtevergabe hat genau ein Ziel (CHECK)', async () => {
    const permId = await insertId(db.insert(s.permission).values({ key: `test.${Date.now()}`, name: 'Test', area: 'Test' }))
    await expect(
      db.insert(s.permissionGrant).values({ permissionId: permId, careerId: ids.career!, memberId: ids.a! }),
    ).rejects.toThrow()
    await expect(db.insert(s.permissionGrant).values({ permissionId: permId })).rejects.toThrow()
    await db.insert(s.permissionGrant).values({ permissionId: permId, memberId: ids.a! })
    const grants = await db.select().from(s.permissionGrant).where(eq(s.permissionGrant.permissionId, permId))
    expect(grants).toHaveLength(1)
    await db.delete(s.permission).where(eq(s.permission.id, permId))
  })

  it('Zeitpunkte gehen als UTC hin und zurück, Kalendertage als Text', async () => {
    const [m] = await db.select().from(s.mission).where(eq(s.mission.id, ids.mission!))
    expect(m?.startsAt.toISOString()).toBe('2026-12-04T18:00:00.000Z')
    await db.update(s.member).set({ joinedOn: '2020-08-26' }).where(eq(s.member.id, ids.a!))
    const [a] = await db.select().from(s.member).where(eq(s.member.id, ids.a!))
    expect(a?.joinedOn).toBe('2020-08-26')
  })
})
