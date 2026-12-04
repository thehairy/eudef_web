/** Discord-Zuordnung per Kommandozeile gegen MySQL; ohne DATABASE_URL übersprungen. Nur erfundene Daten. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { acceptClaim, linkDiscord, listPending, rejectClaim, unlinkDiscord } from '../src/accounts.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Discord-Zuordnung', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 2 })
  const tag = `a${Date.now().toString(36)}`
  const base = BigInt(Date.now()) * 10000n
  const did = (n: number) => String(base + BigInt(n)).padStart(18, '9')
  const ids: number[] = []

  beforeAll(async () => {
    for (const name of ['Alpha', 'Bravo']) {
      const [r] = await db.insert(s.member).values({ callsign: `${tag}-${name}` })
      ids.push(r.insertId)
    }
  })

  afterAll(async () => {
    await db.delete(s.discordClaim).where(inArray(s.discordClaim.discordId, [did(1), did(2), did(3)]))
    await db.delete(s.member).where(inArray(s.member.id, ids))
    await pool.end()
  })

  it('trägt eine Discord-ID unbestätigt ein und prüft das Format', async () => {
    await expect(linkDiscord(db, { callsign: `${tag}-Alpha`, discordId: '123' })).rejects.toThrow('17 bis 20 Ziffern')
    await expect(linkDiscord(db, { callsign: `${tag}-Niemand`, discordId: did(1) })).rejects.toThrow('Keine Akte')
    await linkDiscord(db, { callsign: `${tag}-alpha`, discordId: did(1) })
    const [link] = await db.select().from(s.externalIdentity).where(eq(s.externalIdentity.memberId, ids[0]!))
    expect(link).toMatchObject({ externalId: did(1), confirmedAt: null })
    expect((await listPending(db)).unconfirmed.map(u => u.callsign)).toContain(`${tag}-Alpha`)
  })

  it('eine Discord-ID gehört nur zu einer Akte', async () => {
    await expect(linkDiscord(db, { callsign: `${tag}-Bravo`, discordId: did(1) })).rejects.toThrow(`„${tag}-Alpha“`)
  })

  it('angenommene Anfrage verbindet sofort bestätigt und landet in der Dienstakte', async () => {
    const [r] = await db.insert(s.discordClaim).values({ discordId: did(2), discordName: 'Bravo#1', requestedCallsign: `${tag}-Brvo` })
    await expect(acceptClaim(db, { claimId: r.insertId })).rejects.toThrow('Keine Akte')
    await acceptClaim(db, { claimId: r.insertId, callsign: `${tag}-Bravo` })
    const [link] = await db.select().from(s.externalIdentity).where(eq(s.externalIdentity.memberId, ids[1]!))
    expect(link?.externalId).toBe(did(2))
    expect(link?.confirmedAt).toBeInstanceOf(Date)
    const [claim] = await db.select().from(s.discordClaim).where(eq(s.discordClaim.id, r.insertId))
    expect(claim).toMatchObject({ status: 'accepted', memberId: ids[1] })
    const records = await db.select().from(s.recordEntry).where(eq(s.recordEntry.memberId, ids[1]!))
    expect(records.some(e => e.kind === 'DISCORD')).toBe(true)
  })

  it('abgelehnte Anfrage und Lösen der Verbindung', async () => {
    const [r] = await db.insert(s.discordClaim).values({ discordId: did(3), discordName: 'X', requestedCallsign: 'X' })
    await rejectClaim(db, r.insertId)
    await expect(rejectClaim(db, r.insertId)).rejects.toThrow('Keine offene Anfrage')
    await unlinkDiscord(db, `${tag}-Bravo`)
    expect(await db.select().from(s.externalIdentity).where(eq(s.externalIdentity.memberId, ids[1]!))).toHaveLength(0)
  })
})
