/**
 * Schreibt den Importplan aus erfundenen Daten in eine echte MySQL 8.4.
 * Achtung: Der Import ersetzt die Historie (Einsätze, Ausbildungen, Freigaben) der Datenbank. Deshalb läuft
 * der Test nur mit IMPORT_TEST_DATABASE_URL (in der CI gesetzt), nie mit der normalen DATABASE_URL.
 */
import { createDb, schema as s } from '@eudef/db'
import { eq, inArray, like } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { buildPlan } from '../src/resolve.ts'
import { readDemo } from '../src/sources/demo.ts'
import { readMemberList } from '../src/sources/member-list.ts'
import { REMARK_PREFIX, UNLOCK_LOG_ACTION, writePlan } from '../src/write.ts'
import { ALIASES, buildMemberList, DEMO_HTML, roundTrip } from './fixture.ts'

const url = process.env.IMPORT_TEST_DATABASE_URL

describe.skipIf(!url)('Import in MySQL', async () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 2 })
  const plan = buildPlan(readDemo(DEMO_HTML), readMemberList(await roundTrip(buildMemberList())), ALIASES)
  const callsigns = plan.members.map(m => m.callsign)

  afterAll(async () => {
    await db.delete(s.operation)
    await db.delete(s.trainingBooking)
    await db.delete(s.importAlias)
    await db.delete(s.auditLog).where(eq(s.auditLog.action, UNLOCK_LOG_ACTION))
    await db.delete(s.member).where(inArray(s.member.callsign, callsigns))
    await pool.end()
  })

  const members = () => db.select().from(s.member).where(inArray(s.member.callsign, callsigns))

  it('schreibt Stammdaten, Mitglieder und Historie', async () => {
    const result = await writePlan(db, plan)
    expect(result).toMatchObject({ Mitglieder: 3, Einsätze: 2, Teilnahmen: 4, Ausbildungen: 1, Slotfreigaben: 5 })

    const rows = await members()
    expect(rows.map(m => m.callsign).sort()).toEqual(['Alpha', 'Bravo', 'Charlie'])
    const bravo = rows.find(m => m.callsign === 'Bravo')!
    const [rank] = await db.select({ name: s.rank.name, track: s.rankTrack.code }).from(s.rank).innerJoin(s.rankTrack, eq(s.rank.trackId, s.rankTrack.id)).where(eq(s.rank.id, bravo.rankId!))
    expect(rank).toEqual({ name: 'Unteroffizier', track: 'T' })
    expect(bravo.lastPromotionOn).toBe('2024-06-01')

    const parts = await db.select().from(s.participation)
    expect(parts).toHaveLength(4)
    expect(parts.filter(p => p.memberId == null).map(p => p.displayName)).toEqual(['Ehemaliges Mitglied'])

    const unlocks = await db.select().from(s.unlock)
    expect(unlocks.filter(u => u.source === 'NE').map(u => u.level)).toEqual(['N'])

    const notes = await db.select().from(s.note).where(like(s.note.text, `${REMARK_PREFIX}%`))
    expect(notes.map(n => n.text)).toEqual([`${REMARK_PREFIX}Erfundene Bemerkung`])

    const credits = await db.select().from(s.trainingCredit)
    expect(credits).toHaveLength(2)
  })

  it('ist wiederholbar: gleiche Mitglieds-IDs, keine doppelten Einträge', async () => {
    const before = await members()
    await writePlan(db, plan)
    const after = await members()
    expect(after.map(m => [m.callsign, m.id]).sort()).toEqual(before.map(m => [m.callsign, m.id]).sort())
    expect(await db.select().from(s.operation)).toHaveLength(2)
    expect(await db.select().from(s.note).where(like(s.note.text, `${REMARK_PREFIX}%`))).toHaveLength(1)
    expect(await db.select().from(s.auditLog).where(eq(s.auditLog.action, UNLOCK_LOG_ACTION))).toHaveLength(1)
  })
})
