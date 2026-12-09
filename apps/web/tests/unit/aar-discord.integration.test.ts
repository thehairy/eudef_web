/**
 * Discord rund ums Feedback gegen eine echte MySQL: „Feedback offen“ an Teilnehmer und Zeus (ohne die, die schon
 * abgegeben haben), Feedback-Ergebnis mit Vergleich zur letzten Mission derselben Art (ab 3 Bewertern).
 * Ohne DATABASE_URL übersprungen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { feedbackResultDue, feedbackResultVars, notifyFeedbackOpen } from '../../server/lib/aar-discord.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Feedback-Nachrichten gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `fb${Date.now().toString(36)}`
  const base = BigInt(Date.now()) * 10000n + 9000n
  const did = (n: number) => String(base + BigInt(n))
  const ids: Record<string, number> = {}
  const ops: number[] = []
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const PEOPLE = ['a', 'b', 'c', 'd']

  /** Einsatz mit AAR; `ratings` = Sterne für die Frage „mission“ je Person a, b, c … */
  const event = async (title: string, date: string, ratings: number[]) => {
    const opId = await insertId(db.insert(s.operation).values({ type: 'main_event', title: `${tag} ${title}`, date, mapName: 'Testinsel', creditHours: 3, durationHours: 3 }))
    ops.push(opId)
    await db.insert(s.participation).values(PEOPLE.map(k => ({ operationId: opId, memberId: ids[k]!, roleName: 'Schütze', areaId: ids.area! })))
    const aarId = await insertId(db.insert(s.aar).values({ operationId: opId, status: 'final', result: 'fulfilled', summary: '', creditFactor: 1, finalizedAt: new Date(`${date}T23:00:00Z`), authorId: ids.a!, feedbackRequired: true }))
    for (const [i, v] of ratings.entries()) {
      const fb = await insertId(db.insert(s.missionFeedback).values({ aarId, memberId: ids[PEOPLE[i]!]! }))
      await db.insert(s.aarAnswer).values({ feedbackId: fb, questionId: ids.q!, value: v, label: 'Mission' })
    }
    return opId
  }

  beforeAll(async () => {
    ids.area = await insertId(db.insert(s.area).values({ code: `F${tag}`.slice(0, 16), name: `${tag} F`, color: '#888888' }))
    const [q] = await db.select({ id: s.aarQuestion.id }).from(s.aarQuestion).where(eq(s.aarQuestion.key, 'mission'))
    ids.q = q!.id
    for (const [i, k] of PEOPLE.entries()) {
      ids[k] = await insertId(db.insert(s.member).values({ callsign: `${tag}-${k}` }))
      await db.insert(s.externalIdentity).values({ memberId: ids[k]!, provider: 'discord', externalId: did(i + 1), confirmedAt: new Date() })
    }
  })

  afterAll(async () => {
    const members = PEOPLE.map(k => ids[k]!)
    const dms = (await db.select().from(s.outbox).where(eq(s.outbox.kind, 'discord.dm')))
      .filter(r => PEOPLE.map((_, i) => did(i + 1)).includes((r.payload as { discordId: string }).discordId)).map(r => r.id)
    if (dms.length) await db.delete(s.outbox).where(inArray(s.outbox.id, dms))
    if (ops.length) await db.delete(s.operation).where(inArray(s.operation.id, ops))
    await db.delete(s.externalIdentity).where(inArray(s.externalIdentity.memberId, members))
    await db.delete(s.member).where(inArray(s.member.id, members))
    await db.delete(s.area).where(like(s.area.name, `${tag}%`))
    await pool.end()
  })

  it('Feedback-Ergebnis mit Gesamtbewertung und Vergleich zur letzten Mission derselben Art', async () => {
    await event('Erste', '2032-02-01', [4, 4, 4])
    const second = await event('Zweite', '2032-02-08', [3, 4, 3, 4])
    const v = await feedbackResultVars(db, second)
    expect(v).not.toBeNull()
    expect(v!.gesamt).toBe(`3,5 (${tag} Erste: 4,0)`)
    expect(v!.bewertungen).toContain(`Mission insgesamt: 3,5 /5 (${tag} Erste: 4,0 /5)`)
    expect(v!.abgaben).toBe('4 von 4')
    expect(v!.vorher).toBe(`${tag} Erste`)

    // Unter 3 Bewertern: keine Aussage
    const third = await event('Dritte', '2032-02-15', [5, 5])
    expect(await feedbackResultVars(db, third)).toBeNull()

    // Ohne Staffel: 7 Tage nach dem AAR fällig
    const due = await feedbackResultDue(db, { feedbackRequired: true, finalizedAt: new Date('2032-02-15T23:00:00Z') })
    expect(due.toISOString()).toBe('2032-02-22T23:00:00.000Z')
  })

  it('„Feedback offen“ an alle, die noch nicht abgegeben haben, als Direktnachricht', async () => {
    const opId = await event('Offen', '2032-03-01', [4])
    expect(await notifyFeedbackOpen(db, opId)).toBe(3)
    const texts = (await db.select().from(s.outbox).where(eq(s.outbox.kind, 'discord.dm')))
      .filter(r => [2, 3, 4].map(did).includes((r.payload as { discordId: string }).discordId))
      .map(r => (r.payload as { message: { content?: string } }).message.content ?? '')
    expect(texts.filter(t => t.includes(`**${tag} Offen**`) || t.includes('Feedback abgeben'))).toHaveLength(3)
    expect(texts[0]).toContain('Das Feedback ist Pflicht.')
  })
})
