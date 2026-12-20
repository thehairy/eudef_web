/**
 * Gesprächstermine für Anwärter gegen eine echte MySQL. Ohne DATABASE_URL übersprungen.
 * Nur erfundene Daten mit Lauf-Präfix; feste Uhrzeit weit in der Zukunft, damit echte Daten nicht stören.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { berlinDateTimeToUtc } from '@eudef/domain'
import {
  cancelByCandidate, cancelInterview, candidateView, declineInterview, interviewerView, openInterviewCount, purgeInterviewRequests,
  notifyNoSlots, requestInterview, saveAvailability, scheduleInterview,
} from '../../server/lib/interviews.ts'
import { type Actor, ServiceError } from '../../server/lib/member-admin.ts'
import { DEFAULT_SETTINGS, resolveRuntime } from '../../server/lib/discord-settings.ts'
import { processOutbox } from '../../server/lib/outbox.ts'
import { dashboardTasks } from '../../server/lib/dashboard.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Gesprächstermine gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `iv${Date.now().toString(36)}`
  const base = BigInt(Date.now()) * 10000n + 7000n
  const did = (n: number) => String(base + BigInt(n))
  const at = (d: string, t: string) => berlinDateTimeToUtc(d, t)
  // Mittwoch, 02.01.2030, 10:00 Berlin
  const now = at('2030-01-02', '10:00')
  const fri1630 = at('2030-01-04', '16:30')
  const fri1700 = at('2030-01-04', '17:00')
  const members: number[] = []
  let chief: Actor
  let second: Actor
  let plain: number

  const expectError = async (p: Promise<unknown>, status: number, text?: string) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
    if (text) expect((e as ServiceError).message).toContain(text)
  }

  beforeAll(async () => {
    const add = async (callsign: string, isSuperuser: boolean) => {
      const [r] = await db.insert(s.member).values({ callsign, isSuperuser })
      members.push(r.insertId)
      return r.insertId
    }
    chief = { id: await add(`${tag}-Chef`, true), callsign: `${tag}-Chef` }
    second = { id: await add(`${tag}-Zweit`, true), callsign: `${tag}-Zweit` }
    plain = await add(`${tag}-Ohne`, false)
    await db.insert(s.externalIdentity).values({ memberId: chief.id, provider: 'discord', externalId: did(1), confirmedAt: now })
    await db.insert(s.externalIdentity).values({ memberId: second.id, provider: 'discord', externalId: did(2), confirmedAt: now })
  })

  afterAll(async () => {
    await db.delete(s.interviewRequest).where(like(s.interviewRequest.discordName, `${tag}%`))
    await db.delete(s.outbox).where(eq(s.outbox.kind, 'discord.dm'))
    await db.delete(s.setting).where(eq(s.setting.key, 'interviews.noSlotsNotice'))
    if (members.length) {
      await db.delete(s.externalIdentity).where(inArray(s.externalIdentity.memberId, members))
      await db.delete(s.member).where(inArray(s.member.id, members))
    }
    await pool.end()
  })

  it('prüft und speichert die Anwesenheit', async () => {
    await expectError(saveAvailability(db, chief.id, { windows: [{ weekday: 5, startMinute: 990, endMinute: 1005 }], blockedDays: [] }, now), 400, 'mindestens 30 Minuten')
    await saveAvailability(db, chief.id, { windows: [{ weekday: 5, startMinute: 990, endMinute: 1080 }], blockedDays: ['2030-01-11', '2029-12-01'] }, now)
    await saveAvailability(db, second.id, { windows: [{ weekday: 5, startMinute: 1020, endMinute: 1080 }], blockedDays: [] }, now)
    // Ohne Recht zählt die Anwesenheit nicht
    await saveAvailability(db, plain, { windows: [{ weekday: 3, startMinute: 1200, endMinute: 1260 }], blockedDays: [] }, now)
    const blocks = await db.select().from(s.interviewBlock).where(eq(s.interviewBlock.memberId, chief.id))
    expect(blocks.map(b => b.day)).toEqual(['2030-01-11'])
  })

  it('zeigt Anwärtern die freien Termine aller Prüfer', async () => {
    const v = await candidateView(db, did(10), now)
    expect(v.request).toBeNull()
    const times = v.slots.map(x => [x.at, x.free])
    expect(times).toContainEqual([fri1630.toISOString(), 1])
    expect(times).toContainEqual([at('2030-01-04', '17:30').toISOString(), 2])
    // 11.01.: Chef gesperrt, nur der Zweite ab 17:00
    expect(times).not.toContainEqual([at('2030-01-11', '16:30').toISOString(), 1])
    expect(times).toContainEqual([at('2030-01-11', '17:00').toISOString(), 1])
    // Mittwoch des Mitglieds ohne Recht taucht nicht auf
    expect(v.slots.some(x => new Date(x.at).getUTCDay() === 3)).toBe(false)
  })

  it('nimmt Wunschtermine an, aber nur freie und nur eine Anfrage', async () => {
    await expectError(requestInterview(db, { discordId: did(10), discordName: `${tag} Neuling` }, { options: [at('2030-01-04', '15:00').toISOString()], note: '' }, now), 409, 'nicht mehr frei')
    const id = await requestInterview(db, { discordId: did(10), discordName: `${tag} Neuling` }, { options: [fri1630.toISOString(), fri1700.toISOString()], note: 'ab 16 Uhr' }, now)
    expect(id).toBeGreaterThan(0)
    await expectError(requestInterview(db, { discordId: did(10), discordName: `${tag} Neuling` }, { options: [fri1700.toISOString()], note: '' }, now), 409, 'schon eine offene')
    const v = await candidateView(db, did(10), now)
    expect(v.request?.status).toBe('open')
    expect(v.request?.active).toBe(true)
    expect(v.slots).toEqual([])
    expect(await openInterviewCount(db, now)).toBeGreaterThanOrEqual(1)
  })

  it('neue Anfrage: DM an die Prüfer, die an einem Wunsch Zeit haben', async () => {
    const dms = (await db.select().from(s.outbox).where(eq(s.outbox.kind, 'discord.dm')))
      .map(d => d.payload as { discordId: string, message: { content?: string } })
    const toChief = dms.find(d => d.discordId === did(1) && JSON.stringify(d.message).includes(`${tag} Neuling`))
    const toSecond = dms.find(d => d.discordId === did(2) && JSON.stringify(d.message).includes(`${tag} Neuling`))
    expect(toChief).toBeDefined()
    expect(toSecond).toBeDefined()
    // Der Zweite hat erst ab 17:00 Zeit: nur dieser Wunsch steht als „Du hast Zeit“ drin
    const text = JSON.stringify(toSecond!.message)
    expect(text).toContain('17:00')
    expect(text).not.toMatch(/Du hast Zeit: [^\\]*16:30/)
    expect(text).toContain('ab 16 Uhr')
  })

  it('keine Termine frei: alle Prüfer bekommen höchstens einmal am Tag eine DM', async () => {
    const who = { discordId: did(20), discordName: `${tag} Ohne-Termin` }
    const mine = async () => (await db.select().from(s.outbox).where(eq(s.outbox.kind, 'discord.dm')))
      .filter(d => JSON.stringify(d.payload).includes(`${tag} Ohne-Termin`))
    expect(await notifyNoSlots(db, who, now)).toBe(true)
    const first = await mine()
    expect(first.map(d => (d.payload as { discordId: string }).discordId)).toEqual(expect.arrayContaining([did(1), did(2)]))
    expect(await notifyNoSlots(db, who, new Date(now.getTime() + 3_600_000))).toBe(true)
    expect((await mine()).length).toBe(first.length)
    await notifyNoSlots(db, who, new Date(now.getTime() + 25 * 3_600_000))
    expect((await mine()).length).toBe(first.length * 2)
  })

  it('zeigt Prüfern die Anfrage mit eigener Verfügbarkeit', async () => {
    const v = await interviewerView(db, second.id, now)
    const r = v.open.find(x => x.name === `${tag} Neuling`)!
    expect(r.note).toBe('ab 16 Uhr')
    expect(r.options.map(o => [o.at, o.mine, o.free])).toEqual([
      [fri1630.toISOString(), false, 1],
      [fri1700.toISOString(), true, 2],
    ])
    const dash = await dashboardTasks(db, { memberId: second.id, permissions: ['member.onboard'], isSuperuser: true }, now)
    expect(dash.interviews.open).toBeGreaterThanOrEqual(1)
    const none = await dashboardTasks(db, { memberId: plain, permissions: [], isSuperuser: false }, now)
    expect(none.interviews).toEqual({ open: 0, next: null })
  })

  it('bestätigt einen Wunschtermin, schickt eine DM und blockiert den Prüfer', async () => {
    const [r] = await db.select().from(s.interviewRequest).where(eq(s.interviewRequest.discordId, did(10)))
    await expectError(scheduleInterview(db, chief, r!.id, at('2030-01-04', '17:30').toISOString(), now), 400, 'keiner der Wunschtermine')
    await scheduleInterview(db, chief, r!.id, fri1630.toISOString(), now)
    await expectError(scheduleInterview(db, second, r!.id, fri1700.toISOString(), now), 409, 'nicht mehr offen')

    const v = await candidateView(db, did(10), now)
    expect(v.request).toMatchObject({ status: 'scheduled', scheduledAt: fri1630.toISOString(), interviewer: chief.callsign })
    const dms = await db.select().from(s.outbox).where(eq(s.outbox.kind, 'discord.dm'))
    expect(dms.some(d => (d.payload as { discordId: string }).discordId === did(10))).toBe(true)

    // Der Chef ist um 16:30 belegt: ein anderer Anwärter sieht nur noch den zweiten Prüfer ab 17:00
    const other = await candidateView(db, did(11), now)
    expect(other.slots.map(x => x.at)).not.toContain(fri1630.toISOString())
    const dash = await dashboardTasks(db, { memberId: chief.id, permissions: ['member.onboard'], isSuperuser: true }, now)
    expect(dash.interviews.next).toEqual({ at: fri1630.toISOString(), name: `${tag} Neuling` })
  })

  it('Absage durch den Anwärter benachrichtigt den Prüfer', async () => {
    await cancelByCandidate(db, did(10), 'krank', now)
    const v = await candidateView(db, did(10), now)
    expect(v.request).toMatchObject({ status: 'cancelled', active: false, byCandidate: true })
    expect(v.slots.length).toBeGreaterThan(0)
    const dms = await db.select().from(s.outbox).where(eq(s.outbox.kind, 'discord.dm'))
    expect(dms.some(d => (d.payload as { discordId: string, content: string }).discordId === did(1))).toBe(true)
    await expectError(cancelByCandidate(db, did(10), '', now), 404)
  })

  it('Prüfer lehnen ab oder sagen ab, immer mit Grund', async () => {
    const a = await requestInterview(db, { discordId: did(12), discordName: `${tag} Zweiter` }, { options: [fri1700.toISOString()], note: '' }, now)
    await expectError(declineInterview(db, chief, a, '  ', now), 400, 'Grund')
    await declineInterview(db, chief, a, 'Bitte erst dem Discord beitreten.', now)
    expect((await candidateView(db, did(12), now)).request).toMatchObject({ status: 'declined', reason: 'Bitte erst dem Discord beitreten.' })

    const b = await requestInterview(db, { discordId: did(12), discordName: `${tag} Zweiter` }, { options: [fri1700.toISOString()], note: '' }, now)
    await scheduleInterview(db, second, b, fri1700.toISOString(), now)
    await cancelInterview(db, chief, b, 'Prüfer fällt aus', now)
    const view = await interviewerView(db, chief.id, now)
    expect(view.closed.find(x => x.id === b)).toMatchObject({ status: 'cancelled', by: chief.callsign, reason: 'Prüfer fällt aus' })
  })

  it('eine Anfrage ohne künftige Wünsche verfällt', async () => {
    const later = at('2030-01-05', '10:00')
    const v = await candidateView(db, did(13), now)
    const slot = v.slots.find(x => new Date(x.at) < later)!
    await requestInterview(db, { discordId: did(13), discordName: `${tag} Dritter` }, { options: [slot.at], note: '' }, now)
    const after = await candidateView(db, did(13), later)
    expect(after.request?.status).toBe('expired')
    expect((await interviewerView(db, chief.id, later)).open.some(x => x.name === `${tag} Dritter`)).toBe(false)
  })

  it('verschickt DMs nur mit Bot-Token und verwirft alte', async () => {
    const cfg = { clientId: '', clientSecret: '', guildId: '', memberRoleIds: [], botToken: '', apiBase: 'http://127.0.0.1:9', authorizeUrl: '' }
    const sent: string[] = []
    const fake = async (_c: unknown, id: string) => {
      sent.push(id)
    }
    const rt = (c: typeof cfg) => resolveRuntime(DEFAULT_SETTINGS, c, '')
    const none = await processOutbox(db, rt(cfg), now, { send: fake })
    expect(none.sent).toBe(0)
    // Hauptschalter aus: trotz Token nichts
    const off = await processOutbox(db, { ...rt({ ...cfg, botToken: 'x' }), botActive: false }, now, { send: fake })
    expect(off.sent).toBe(0)
    const res = await processOutbox(db, rt({ ...cfg, botToken: 'x' }), now, { send: fake })
    expect(res.sent).toBeGreaterThan(0)
    expect(sent).toContain(did(10))
    // Ohne Token verfallen DMs nach einem Tag
    await db.insert(s.outbox).values({ kind: 'discord.dm', payload: { discordId: did(14), content: 'x' }, runAfter: now, createdAt: now })
    const stale = await processOutbox(db, rt(cfg), new Date(now.getTime() + 2 * 86_400_000), { send: fake })
    expect(stale.failed).toBeGreaterThanOrEqual(1)
  })

  it('löscht Anfragen nach 90 Tagen', async () => {
    const before = await db.select().from(s.interviewRequest).where(like(s.interviewRequest.discordName, `${tag}%`))
    expect(before.length).toBeGreaterThan(0)
    expect(await purgeInterviewRequests(db, new Date(now.getTime() + 60 * 86_400_000))).toBe(0)
    await purgeInterviewRequests(db, new Date(now.getTime() + 100 * 86_400_000))
    const after = await db.select().from(s.interviewRequest).where(like(s.interviewRequest.discordName, `${tag}%`))
    expect(after).toEqual([])
  })
})
