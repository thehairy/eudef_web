/**
 * Discord-Nachrichten zu Personalereignissen gegen eine echte MySQL: Reserve, Urlaub, Zeitgutschrift als
 * Direktnachricht; Ankündigungen (Freigabe, OE) ohne Discord-Konto nur im Channel; Sanktionen mit Wartezeit.
 * Ohne DATABASE_URL übersprungen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { addSpecialTime } from '../../server/lib/hours.ts'
import { decideLeave, setUnlocks, updateAssignment } from '../../server/lib/member-admin.ts'
import { deliverSanctionMessage, queueSanctionMessage } from '../../server/lib/personnel-messages.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Personal-Nachrichten gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `pm${Date.now().toString(36)}`
  const base = BigInt(Date.now()) * 10000n + 8000n
  const did = (n: number) => String(base + BigInt(n))
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const chef = () => ({ id: ids.chef!, callsign: `${tag}-chef`, isSuperuser: true })
  const mine = async () => (await db.select().from(s.outbox).where(inArray(s.outbox.kind, ['discord.dm', 'discord.sanction'])))
    .filter(r => (r.payload as { discordId?: string, memberId?: number }).discordId === did(1) || (r.payload as { memberId?: number }).memberId === ids.muster)
  const dmTexts = async () => (await mine()).filter(r => r.kind === 'discord.dm').map(r => (r.payload as { message: { content?: string } }).message.content ?? '')

  beforeAll(async () => {
    ids.area = await insertId(db.insert(s.area).values({ code: `P${tag}`.slice(0, 16), name: `${tag} P`, color: '#888888' }))
    ids.role = await insertId(db.insert(s.role).values({ name: `${tag} Funker`, slug: `${tag}-funker`, areaId: ids.area! }))
    ids.career = await insertId(db.insert(s.career).values({ name: `${tag} Laufbahn` }))
    ids.oe = await insertId(db.insert(s.orgUnit).values({ name: `${tag} 1. OE`, kind: 'oe' }))
    ids.res = await insertId(db.insert(s.orgUnit).values({ name: `${tag} Reserve`, kind: 'reserve' }))
    ids.chef = await insertId(db.insert(s.member).values({ callsign: `${tag}-chef` }))
    ids.muster = await insertId(db.insert(s.member).values({ callsign: `${tag}-muster`, careerId: ids.career!, orgUnitId: ids.oe! }))
    await db.insert(s.externalIdentity).values({ memberId: ids.muster!, provider: 'discord', externalId: did(1), confirmedAt: new Date() })
  })

  afterAll(async () => {
    const list = (await mine()).map(r => r.id)
    if (list.length) await db.delete(s.outbox).where(inArray(s.outbox.id, list))
    const members = [ids.chef!, ids.muster!]
    await db.delete(s.auditLog).where(inArray(s.auditLog.actorId, members))
    await db.delete(s.externalIdentity).where(inArray(s.externalIdentity.memberId, members))
    await db.delete(s.member).where(inArray(s.member.id, members))
    await db.delete(s.orgUnit).where(like(s.orgUnit.name, `${tag}%`))
    await db.delete(s.career).where(eq(s.career.id, ids.career!))
    await db.delete(s.role).where(like(s.role.slug, `${tag}-%`))
    await db.delete(s.area).where(like(s.area.name, `${tag}%`))
    await pool.end()
  })

  it('Reserve, Urlaub und Zeitgutschrift gehen als Direktnachricht ohne Erwähnung', async () => {
    await updateAssignment(db, chef(), ids.muster!, { careerId: ids.career!, postIds: [], orgUnitId: ids.res! })
    let texts = await dmTexts()
    expect(texts).toHaveLength(1)
    expect(texts[0]).toBe(`Du wurdest von ${tag}-chef in die Reserve versetzt.`)

    await updateAssignment(db, chef(), ids.muster!, { careerId: ids.career!, postIds: [], orgUnitId: ids.oe! })
    texts = await dmTexts()
    expect(texts.at(-1)).toContain('aus der Reserve zurückgeholt (')

    const [l] = await db.insert(s.leave).values({ memberId: ids.muster!, fromOn: '2031-01-10', toOn: '2031-01-20', status: 'pending', requestedAt: new Date() })
    await decideLeave(db, chef(), l.insertId, true)
    texts = await dmTexts()
    expect(texts.at(-1)).toContain(`wurde von ${tag}-chef **bestätigt**`)

    await addSpecialTime(db, chef(), ids.muster!, { kind: 'operation', areaId: ids.area!, hours: 4, reason: 'Nachtrag' })
    texts = await dmTexts()
    expect(texts.at(-1)).toContain('**+4')
    expect(texts.at(-1)).toContain('Grund: Nachtrag')
    expect(texts.every(t => !t.includes('<@'))).toBe(true)
    await db.delete(s.specialTime).where(eq(s.specialTime.memberId, ids.muster!))
    await db.delete(s.recordEntry).where(eq(s.recordEntry.memberId, ids.muster!))
    await db.delete(s.leave).where(eq(s.leave.memberId, ids.muster!))
  })

  it('Freigabe: nur Verbesserungen werden angekündigt, als Channel-Post (nicht als Direktnachricht)', async () => {
    const before = (await dmTexts()).length
    await setUnlocks(db, chef(), ids.muster!, [{ roleId: ids.role!, level: 'X' }])
    await setUnlocks(db, chef(), ids.muster!, [{ roleId: ids.role!, level: null }])
    expect(await dmTexts()).toHaveLength(before)
    const posts = (await db.select().from(s.outbox).where(eq(s.outbox.kind, 'discord.post')))
      .map(r => JSON.stringify(r.payload)).filter(p => p.includes(`${tag} Funker`))
    // Ohne Personal-Channel nichts; mit genau ein Post (Entzug wird nicht angekündigt)
    expect(posts.length).toBeLessThanOrEqual(1)
    if (posts.length) expect(posts[0]).toContain(`<@${did(1)}>`)
    await db.delete(s.unlock).where(eq(s.unlock.memberId, ids.muster!))
  })

  it('Sanktion: automatisch erst nach der Wartezeit ab Einsatzende, von Hand sofort; zurückgenommen = nichts', async () => {
    const now = new Date('2031-05-10T12:00:00Z')
    const end = new Date('2031-05-09T22:00:00Z')
    await queueSanctionMessage(db, { memberId: ids.muster!, recordId: 999_999_001, auto: true, eventEnd: end }, now)
    await queueSanctionMessage(db, { memberId: ids.muster!, recordId: 999_999_002, auto: false }, now)
    const rows = (await mine()).filter(r => r.kind === 'discord.sanction').sort((a, b) => a.id - b.id)
    expect(rows).toHaveLength(2)
    // Standard: 2 Tage
    expect(rows[0]!.runAfter.toISOString()).toBe('2031-05-11T22:00:00.000Z')
    expect(rows[1]!.runAfter.toISOString()).toBe(now.toISOString())
    // Eintrag gibt es nicht (mehr): keine Nachricht
    expect(await deliverSanctionMessage(db, { memberId: ids.muster!, recordId: 999_999_001 }, now)).toBe('revoked')
  })
})
