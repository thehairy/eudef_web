/**
 * Inaktive anschreiben und „Zuletzt aktiv“ (Rückmeldung zählt, Als aktiv markieren) gegen eine echte MySQL.
 * Ohne DATABASE_URL übersprungen. Nur erfundene Daten mit Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { DISCORD_SETTING_KEY, saveDiscordSettings } from '../../server/lib/discord-settings.ts'
import { loadDossier } from '../../server/lib/dossier.ts'
import { ACTIVITY_CONTACT, contactInactive, inactiveWork, markActive, setActivityExempt } from '../../server/lib/member-activity.ts'
import { type Actor, ServiceError } from '../../server/lib/member-admin.ts'
import { loadPerson, today } from '../../server/lib/people.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Inaktive & Zuletzt aktiv gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `ia${Date.now().toString(36)}`
  const base = BigInt(Date.now()) * 10000n + 7000n
  const did = (n: number) => String(base + BigInt(n))
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  let chef: Actor
  let previousSetting: unknown
  const now = new Date()
  const day = today(now)

  beforeAll(async () => {
    const [prev] = await db.select().from(s.setting).where(eq(s.setting.key, DISCORD_SETTING_KEY))
    previousSetting = prev?.value
    ids.career = await insertId(db.insert(s.career).values({ name: `${tag} Mannschaft`, sort: 96 }))
    const person = async (k: string, extra: Partial<typeof s.member.$inferInsert> = {}) => {
      ids[k] = await insertId(db.insert(s.member).values({ callsign: `${tag}-${k}`, careerId: ids.career, ...extra }))
    }
    await person('chef')
    await person('alt', { lastActiveOn: '2020-01-01' })
    await person('nein', { lastActiveOn: '2020-01-01' })
    await person('ohne')
    await db.insert(s.externalIdentity).values([
      { memberId: ids.alt!, provider: 'discord', externalId: did(1), confirmedAt: now },
      { memberId: ids.nein!, provider: 'discord', externalId: did(2), confirmedAt: now },
    ])
    chef = { id: ids.chef!, callsign: `${tag}-chef` }
    ids.mission = await insertId(db.insert(s.mission).values({ type: 'main_event', status: 'published', title: `${tag} Probe`, startsAt: new Date(now.getTime() + 86_400_000), endsAt: new Date(now.getTime() + 90_000_000) }))
    // „Nein“ zählt als Aktivität, Reserve nicht
    await db.insert(s.signup).values([
      { missionId: ids.mission, memberId: ids.nein!, status: 'no' },
      { missionId: ids.mission, memberId: ids.ohne!, status: 'reserve' },
    ])
  })

  afterAll(async () => {
    await db.delete(s.setting).where(eq(s.setting.key, DISCORD_SETTING_KEY))
    if (previousSetting !== undefined) await db.insert(s.setting).values({ key: DISCORD_SETTING_KEY, value: previousSetting })
    const people = (await db.select({ id: s.member.id }).from(s.member).where(like(s.member.callsign, `${tag}%`))).map(p => p.id)
    await db.delete(s.outbox).where(eq(s.outbox.kind, 'discord.dm'))
    await db.delete(s.auditLog).where(inArray(s.auditLog.entityId, people.map(String)))
    await db.delete(s.mission).where(eq(s.mission.id, ids.mission!))
    await db.delete(s.member).where(inArray(s.member.id, people))
    await db.delete(s.career).where(eq(s.career.id, ids.career!))
    await pool.end()
  })

  it('Rückmeldung Ja/Später/Nein zählt als zuletzt aktiv, Reserve nicht', async () => {
    const nein = await loadPerson(db, ids.nein!)
    expect(nein).toMatchObject({ lastActiveOn: day, lastActiveVia: 'signup', status: 'Aktiv' })
    const ohne = await loadPerson(db, ids.ohne!)
    expect(ohne).toMatchObject({ lastActiveOn: null, lastActiveVia: null, status: 'Inaktiv' })
    const work = await inactiveWork(db, now)
    const mine = work.members.filter(m => m.id === ids.alt || m.id === ids.ohne || m.id === ids.nein).map(m => m.callsign)
    expect(mine).toEqual([`${tag}-ohne`, `${tag}-alt`])
    expect(work.members.find(m => m.id === ids.alt)).toMatchObject({ discord: true, lastActiveOn: '2020-01-01', lastContact: null })
  })

  it('anschreiben braucht eingeschalteten Bot, überspringt Personen ohne Discord und merkt sich den Versand', async () => {
    const bot = (enabled: boolean) => saveDiscordSettings(db, chef, {
      enabled, clientId: '', guildId: '700000000000000001', memberRoleIds: [], botToken: 'bot-token', clientSecret: '', roleSync: false,
      changelog: { enabled: false, channelId: '', pingRoleId: '' },
      personnel: { enabled: false, channelId: '', pingRoleId: '', mentionMembers: false },
      missions: { enabled: false, categoryId: '', placement: 'top', placementAnchorId: '', archiveChannelId: '', archiveTagDone: '', archiveTagCancelled: '', signupOpen: false, uptier: false, serverOpen: false, pingRoleId: '' },
    }, 'k'.repeat(40))
    await bot(false)
    const off = await contactInactive(db, chef, [ids.alt!], '', now).catch((e: unknown) => e)
    expect(off).toBeInstanceOf(ServiceError)
    expect((off as ServiceError).message).toContain('Bot')
    await bot(true)

    const r = await contactInactive(db, chef, [ids.alt!, ids.ohne!], 'Samstag ist Kampagnenstart.', now)
    expect(r).toEqual({ sent: [`${tag}-alt`], skipped: [`${tag}-ohne`] })
    const dms = await db.select({ payload: s.outbox.payload }).from(s.outbox).where(eq(s.outbox.kind, 'discord.dm'))
    const mine = dms.map(d => d.payload as { discordId: string, message: { content?: string } }).filter(p => p.discordId === did(1))
    expect(mine).toHaveLength(1)
    expect(mine[0]!.message.content).toContain(`Hallo ${tag}-alt`)
    expect(mine[0]!.message.content).toContain('01.01.2020')
    expect(mine[0]!.message.content).toContain('Samstag ist Kampagnenstart.')
    expect(mine[0]!.message.content).toContain(`– ${tag}-chef`)

    const logged = await db.select().from(s.auditLog).where(eq(s.auditLog.action, ACTIVITY_CONTACT))
    expect(logged.filter(l => l.entityId === String(ids.alt))).toHaveLength(1)
    const work = await inactiveWork(db, now)
    expect(work.members.find(m => m.id === ids.alt)?.lastContact?.by).toBe(`${tag}-chef`)
  })

  it('ausklammern: Status Ausgeklammert, nicht in der Liste, wird nicht angeschrieben, zurücknehmbar', async () => {
    await setActivityExempt(db, chef, ids.ohne!, true, 'Auslandseinsatz', now)
    expect(await loadPerson(db, ids.ohne!)).toMatchObject({ status: 'Ausgeklammert', activityExempt: { reason: 'Auslandseinsatz', byId: ids.chef } })
    const work = await inactiveWork(db, now)
    expect(work.members.some(m => m.id === ids.ohne)).toBe(false)
    expect(work.exempted).toBeGreaterThanOrEqual(1)
    const r = await contactInactive(db, chef, [ids.ohne!], '', now)
    expect(r).toEqual({ sent: [], skipped: [`${tag}-ohne`] })
    const seen = await loadDossier(db, { memberId: ids.chef!, permissions: ['person.activity'] }, ids.ohne!, now)
    expect(seen?.header.activity.exempt).toMatchObject({ reason: 'Auslandseinsatz', by: `${tag}-chef` })
    const plain = await loadDossier(db, { memberId: ids.chef!, permissions: [] }, ids.ohne!, now)
    expect(plain?.header.activity.exempt).toMatchObject({ reason: '', by: null })
    await setActivityExempt(db, chef, ids.ohne!, false, '', now)
    expect(await loadPerson(db, ids.ohne!)).toMatchObject({ status: 'Inaktiv', activityExempt: null })
  })

  it('als aktiv markieren setzt heute, das Profil zeigt „von Hand“', async () => {
    await expect(markActive(db, chef, ids.alt!, now)).resolves.toEqual({ lastActiveOn: day })
    expect(await loadPerson(db, ids.alt!)).toMatchObject({ lastActiveOn: day, lastActiveVia: 'entry', status: 'Aktiv' })
    const dossier = await loadDossier(db, { memberId: ids.chef!, permissions: ['person.activity'] }, ids.alt!, now)
    expect(dossier?.header.activity).toMatchObject({ via: 'entry', canManage: true, discord: true, marked: { by: `${tag}-chef` } })
    const plain = await loadDossier(db, { memberId: ids.chef!, permissions: [] }, ids.alt!, now)
    expect(plain?.header.activity).toMatchObject({ canManage: false, lastContact: null, template: null })
  })
})
