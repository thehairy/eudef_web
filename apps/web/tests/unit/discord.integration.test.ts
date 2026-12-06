/**
 * Discord-Sync gegen eine echte MySQL und einen nachgebauten Discord-Server (fetch-Attrappe): Rollen-Abgleich,
 * Missions-Channels mit Anmeldung/UPs/Archiv, „Server offen“, Changelog-Post, Personalankündigung, Einstellungen.
 * Ohne DATABASE_URL übersprungen. Nur erfundene Personen und IDs mit Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { applyMapping } from '../../server/lib/discord-admin.ts'
import { announceServerOpen, postChangelog } from '../../server/lib/discord-announce.ts'
import type { Fetcher } from '../../server/lib/discord-bot.ts'
import { DISCORD_SETTING_KEY, loadStoredSettings, resolveRuntime, saveDiscordSettings, type DiscordSettingsInput } from '../../server/lib/discord-settings.ts'
import { ARCHIVE_AFTER_MS, syncDiscordMissions, syncDiscordRoles } from '../../server/lib/discord-sync.ts'
import { type Actor, ServiceError } from '../../server/lib/member-admin.ts'
import { processOutbox } from '../../server/lib/outbox.ts'
import { promote } from '../../server/lib/promotions.ts'

const url = process.env.DATABASE_URL
const KEY = 'k'.repeat(40)
const GUILD = '900000000000000001'

/** Kleiner Discord-Server im Speicher; zählt Aufrufe */
function fakeDiscord() {
  const members = new Map<string, Set<string>>()
  const channels = new Map<string, { id: string, name: string, type: number, parent_id: string | null, permission_overwrites: unknown[] }>()
  const messages: { channelId: string, body: { content?: string, embeds?: { title?: string }[], allowed_mentions?: unknown } }[] = []
  let seq = 1000
  const calls: string[] = []
  const json = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  const fetcher: Fetcher = async (input, init) => {
    const u = new URL(String(input))
    const path = u.pathname.replace(/^\/api/, '')
    const method = init?.method ?? 'GET'
    calls.push(`${method} ${path}`)
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    let m: RegExpMatchArray | null
    if (method === 'GET' && path === `/guilds/${GUILD}/members`) {
      return json(200, [...members].map(([id, roles]) => ({ user: { id }, roles: [...roles] })))
    }
    if ((m = path.match(/^\/guilds\/\d+\/members\/(\d+)\/roles\/(\d+)$/))) {
      const set = members.get(m[1]!)
      if (!set) return json(404, { code: 10007, message: 'Unknown Member' })
      if (method === 'PUT') set.add(m[2]!)
      else set.delete(m[2]!)
      return json(204)
    }
    if (method === 'POST' && path === `/guilds/${GUILD}/channels`) {
      const id = `7${String(++seq).padStart(17, '0')}`
      channels.set(id, { id, name: body.name, type: 0, parent_id: body.parent_id ?? null, permission_overwrites: [] })
      return json(201, channels.get(id))
    }
    if ((m = path.match(/^\/channels\/(\d+)\/messages$/)) && method === 'POST') {
      messages.push({ channelId: m[1]!, body })
      return json(200, { id: String(++seq) })
    }
    if ((m = path.match(/^\/channels\/(\d+)$/))) {
      const ch = channels.get(m[1]!)
      if (!ch) return json(404, { code: 10003, message: 'Unknown Channel' })
      if (method === 'DELETE') {
        channels.delete(ch.id)
        return json(200, ch)
      }
      return json(200, ch)
    }
    return json(404, { message: `unbekannt ${method} ${path}` })
  }
  return { members, channels, messages, calls, fetcher }
}

describe.skipIf(!url)('Discord-Sync gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `dc${Date.now().toString(36)}`
  const pc = Math.random().toString(36).slice(2, 5).toUpperCase()
  const base = BigInt(Date.now()) * 10000n + 3000n
  const did = (n: number) => String(base + BigInt(n))
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const missions: number[] = []
  let chef: Actor
  let previousSetting: unknown = undefined
  const dc = fakeDiscord()
  const env = { clientId: '', clientSecret: '', guildId: GUILD, memberRoleIds: [], botToken: '', apiBase: 'https://discord.test/api', authorizeUrl: '' }

  const ROLE = { member: '600000000000000001', r1: '600000000000000002', r2: '600000000000000003', oe: '600000000000000004', foreign: '600000000000000099' }

  const settings = (patch: Partial<DiscordSettingsInput> = {}): DiscordSettingsInput => ({
    enabled: true,
    clientId: '',
    guildId: GUILD,
    memberRoleIds: [],
    botToken: 'bot-token-geheim',
    clientSecret: '',
    roleSync: true,
    changelog: { enabled: true, channelId: '500000000000000001', pingRoleId: '' },
    personnel: { enabled: true, channelId: '500000000000000002', pingRoleId: '', mentionMembers: true },
    missions: { enabled: true, categoryId: '', archiveChannelId: '500000000000000003', signupOpen: true, uptier: true, serverOpen: true, pingRoleId: '' },
    ...patch,
  })
  /** Veröffentlichter AAR wie aus aar.ts: Einsatz, Teilnahmen (eine anteilig), Zeus, Fehlen */
  const publishFakeAar = async (missionId: number, title: string, finalizedAt: Date) => {
    const opId = await insertId(db.insert(s.operation).values({ missionId, type: 'main_event', title, date: '2031-03-01', mapName: 'Altis', creditHours: 3, durationHours: 3 }))
    await db.insert(s.participation).values([
      { operationId: opId, memberId: ids.chef!, roleName: 'Gruppenführer', areaId: ids.area! },
      { operationId: opId, memberId: ids.muster!, roleName: 'Sanitäter', areaId: ids.area!, creditHours: 1.5, partial: true },
    ])
    await db.insert(s.operationZeus).values({ operationId: opId, position: 1, memberId: ids.chef!, displayName: `${tag}-chef` })
    const aarId = await insertId(db.insert(s.aar).values({ operationId: opId, status: 'final', result: 'fulfilled', summary: 'Ziel genommen.', creditFactor: 1, finalizedAt, authorId: ids.chef! }))
    await db.insert(s.absence).values({ aarId, memberId: ids.offen!, status: 'unexcused', kind: 'slot' })
    await db.update(s.mission).set({ status: 'ended' }).where(eq(s.mission.id, missionId))
  }
  const runtime = async () => resolveRuntime(await loadStoredSettings(db), env, KEY)

  beforeAll(async () => {
    const [prev] = await db.select().from(s.setting).where(eq(s.setting.key, DISCORD_SETTING_KEY))
    previousSetting = prev?.value
    ids.career = await insertId(db.insert(s.career).values({ name: `${tag} Mannschaft`, sort: 95 }))
    ids.group = await insertId(db.insert(s.rankGroup).values({ key: tag.slice(0, 16), name: `${tag} Gruppe`, color: '#777777', sort: 95 }))
    ids.track = await insertId(db.insert(s.rankTrack).values({ code: pc, name: `${tag} Tabelle`, careerId: ids.career, sort: 95 }))
    ids.r1 = await insertId(db.insert(s.rank).values({ trackId: ids.track, groupId: ids.group, name: `${tag} Jäger`, sort: 0 }))
    ids.r2 = await insertId(db.insert(s.rank).values({ trackId: ids.track, groupId: ids.group, name: `${tag} Gefreiter`, sort: 1 }))
    ids.oe = await insertId(db.insert(s.orgUnit).values({ name: `${tag} 1. OE`, sort: 95 }))
    ids.area = await insertId(db.insert(s.area).values({ code: tag.slice(0, 16), name: `${tag} Infanterie`, color: '#777777', sort: 95 }))
    const person = async (k: string, extra: Partial<typeof s.member.$inferInsert> = {}) => {
      ids[k] = await insertId(db.insert(s.member).values({ callsign: `${tag}-${k}`, careerId: ids.career, rankId: ids.r1, ...extra }))
    }
    await person('chef', { isSuperuser: true })
    await person('muster', { orgUnitId: ids.oe })
    await person('probe', { dischargedOn: '2026-01-01' })
    await person('offen')
    chef = { id: ids.chef!, callsign: `${tag}-chef` }
    const link = (k: string, n: number, confirmed = true) => db.insert(s.externalIdentity).values({ memberId: ids[k]!, provider: 'discord', externalId: did(n), confirmedAt: confirmed ? new Date() : null })
    await link('chef', 1)
    await link('muster', 2)
    await link('probe', 3)
    await link('offen', 4, false)
    // Auf dem Server: muster hat eine fremde Rolle, probe (entlassen) noch die Mitgliederrolle, offen (nicht bestätigt) nichts
    dc.members.set(did(1), new Set())
    dc.members.set(did(2), new Set([ROLE.foreign]))
    dc.members.set(did(3), new Set([ROLE.member, ROLE.r1]))
    dc.members.set(did(4), new Set())
    await saveDiscordSettings(db, chef, settings(), KEY)
  })

  afterAll(async () => {
    await db.delete(s.roleMapping).where(inArray(s.roleMapping.externalId, Object.values(ROLE)))
    await db.delete(s.discordRoleState).where(inArray(s.discordRoleState.discordId, [1, 2, 3, 4].map(did)))
    await db.delete(s.outbox).where(inArray(s.outbox.kind, ['discord.post', 'discord.personnel']))
    await db.delete(s.operation).where(like(s.operation.title, `${tag}%`))
    await db.delete(s.area).where(eq(s.area.id, ids.area!))
    if (missions.length) await db.delete(s.mission).where(inArray(s.mission.id, missions))
    // Channels der Attrappe, auch für fremde veröffentlichte Missionen aus anderen Tests
    await db.delete(s.discordMission).where(like(s.discordMission.channelId, '7%'))
    await db.delete(s.changelogEntry).where(like(s.changelogEntry.title, `${tag}%`))
    await db.delete(s.recordEntry).where(inArray(s.recordEntry.memberId, Object.entries(ids).filter(([k]) => ['chef', 'muster', 'probe', 'offen'].includes(k)).map(([, v]) => v)))
    await db.delete(s.externalIdentity).where(like(s.externalIdentity.externalId, `${String(base).slice(0, 10)}%`))
    await db.delete(s.member).where(like(s.member.callsign, `${tag}-%`))
    await db.delete(s.rank).where(eq(s.rank.trackId, ids.track!))
    await db.delete(s.rankTrack).where(eq(s.rankTrack.id, ids.track!))
    await db.delete(s.rankGroup).where(eq(s.rankGroup.id, ids.group!))
    await db.delete(s.career).where(eq(s.career.id, ids.career!))
    await db.delete(s.orgUnit).where(eq(s.orgUnit.id, ids.oe!))
    if (previousSetting === undefined) await db.delete(s.setting).where(eq(s.setting.key, DISCORD_SETTING_KEY))
    else await db.update(s.setting).set({ value: previousSetting }).where(eq(s.setting.key, DISCORD_SETTING_KEY))
    await pool.end()
  })

  it('speichert Token verschlüsselt und gibt es nur über den Schlüssel heraus', async () => {
    const [row] = await db.select().from(s.setting).where(eq(s.setting.key, DISCORD_SETTING_KEY))
    expect(JSON.stringify(row!.value)).not.toContain('bot-token-geheim')
    const rt = await runtime()
    expect(rt.config.botToken).toBe('bot-token-geheim')
    expect(rt.botActive).toBe(true)
    // Ohne Schlüssel: kein Token, Bot inaktiv; Speichern eines neuen Tokens scheitert
    expect(resolveRuntime(await loadStoredSettings(db), env, '').botActive).toBe(false)
    const e = await saveDiscordSettings(db, chef, settings({ botToken: 'neu' }), '').catch((x: unknown) => x)
    expect(e).toBeInstanceOf(ServiceError)
    // Leeres Feld = Token bleibt
    await saveDiscordSettings(db, chef, settings({ botToken: '' }), KEY)
    expect((await runtime()).config.botToken).toBe('bot-token-geheim')
  })

  it('gleicht Rollen nach Rang und OE ab, lässt fremde Rollen und unbestätigte Konten in Ruhe', async () => {
    await applyMapping(db, chef, { op: 'add', externalId: ROLE.member, source: { kind: 'member' } })
    await applyMapping(db, chef, { op: 'add', externalId: ROLE.r1, source: { kind: 'rank', id: ids.r1! } })
    await applyMapping(db, chef, { op: 'add', externalId: ROLE.r2, source: { kind: 'rank', id: ids.r2! } })
    await applyMapping(db, chef, { op: 'add', externalId: ROLE.oe, source: { kind: 'orgUnit', id: ids.oe! } })
    const rt = await runtime()

    const preview = await syncDiscordRoles(db, rt, { dryRun: true, fetcher: dc.fetcher })
    expect(preview.applied).toBe(0)
    expect(preview.changes.find(c => c.discordId === did(2))).toMatchObject({ add: [ROLE.member, ROLE.r1, ROLE.oe].sort(), remove: [] })
    expect(dc.members.get(did(2))).toEqual(new Set([ROLE.foreign]))

    await syncDiscordRoles(db, rt, { fetcher: dc.fetcher })
    expect(dc.members.get(did(1))).toEqual(new Set([ROLE.member, ROLE.r1]))
    expect(dc.members.get(did(2))).toEqual(new Set([ROLE.foreign, ROLE.member, ROLE.r1, ROLE.oe]))
    expect(dc.members.get(did(3))).toEqual(new Set()) // entlassen: verwaltete Rollen weg
    expect(dc.members.get(did(4))).toEqual(new Set()) // nicht bestätigt: unberührt

    // Beförderung: r1 → r2, beim nächsten Takt
    await promote(db, chef, ids.muster!, { toRankId: ids.r2!, kind: 'regular', reason: 'Test' }, { skipChecks: true, announce: true })
    const second = await syncDiscordRoles(db, rt, { fetcher: dc.fetcher })
    expect(second.applied).toBe(2)
    expect(dc.members.get(did(2))).toEqual(new Set([ROLE.foreign, ROLE.member, ROLE.r2, ROLE.oe]))
    // Nichts mehr zu tun
    expect((await syncDiscordRoles(db, rt, { fetcher: dc.fetcher })).applied).toBe(0)

    // Zuordnung gelöscht: die Rolle wird trotzdem entzogen (zuletzt gesetzt)
    const [oeMap] = await db.select().from(s.roleMapping).where(eq(s.roleMapping.externalId, ROLE.oe))
    await applyMapping(db, chef, { op: 'remove', id: oeMap!.id })
    await syncDiscordRoles(db, rt, { fetcher: dc.fetcher })
    expect(dc.members.get(did(2))!.has(ROLE.oe)).toBe(false)
    expect(dc.members.get(did(2))!.has(ROLE.foreign)).toBe(true)
  })

  it('sammelt Beförderungen und Degradierungen zu einer Personalankündigung', async () => {
    await promote(db, chef, ids.chef!, { toRankId: ids.r2!, kind: 'regular', reason: 'Test' }, { skipChecks: true, announce: true })
    await promote(db, chef, ids.muster!, { toRankId: ids.r1!, kind: 'demotion', reason: 'Test' }, { skipChecks: true, announce: true })
    const before = dc.messages.length
    const res = await processOutbox(db, await runtime(), new Date(), { fetcher: dc.fetcher })
    expect(res.sent).toBe(3)
    const posts = dc.messages.slice(before)
    expect(posts).toHaveLength(1)
    expect(posts[0]!.channelId).toBe('500000000000000002')
    // Betroffene werden erwähnt (bestätigt verknüpfte Konten), sonst pingt die Nachricht niemanden
    expect(posts[0]!.body.content).toContain(`**${tag}-muster** (<@${did(2)}>) wurde zum **${tag} Gefreiter** befördert`)
    expect(posts[0]!.body.content).toContain(`**${tag}-chef** (<@${did(1)}>) wurde zum **${tag} Gefreiter** befördert`)
    expect(posts[0]!.body.content).toContain(`**${tag}-muster** (<@${did(2)}>) wurde zum **${tag} Jäger** degradiert`)
    expect(posts[0]!.body.allowed_mentions).toEqual({ parse: [], users: expect.arrayContaining([did(1), did(2)]) })
    expect((posts[0]!.body.allowed_mentions as { users: string[] }).users).toHaveLength(2)

    // Ohne Erwähnung und für nicht bestätigte Konten: nur der Rufname
    await saveDiscordSettings(db, chef, settings({ personnel: { ...settings().personnel, mentionMembers: false } }), KEY)
    await promote(db, chef, ids.muster!, { toRankId: ids.r2!, kind: 'regular', reason: 'Test' }, { skipChecks: true, announce: true })
    await promote(db, chef, ids.offen!, { toRankId: ids.r2!, kind: 'regular', reason: 'Test' }, { skipChecks: true, announce: true })
    await processOutbox(db, await runtime(), new Date(), { fetcher: dc.fetcher })
    const plain = dc.messages.at(-1)!
    expect(plain.body.content).toContain(`**${tag}-muster** wurde zum`)
    expect(plain.body.allowed_mentions).toEqual({ parse: [] })
    await saveDiscordSettings(db, chef, settings(), KEY)
    await promote(db, chef, ids.offen!, { toRankId: ids.r1!, kind: 'demotion', reason: 'Test' }, { skipChecks: true, announce: true })
    await processOutbox(db, await runtime(), new Date(), { fetcher: dc.fetcher })
    expect(dc.messages.at(-1)!.body.content).toContain(`**${tag}-offen** wurde zum`)
    expect(dc.messages.at(-1)!.body.allowed_mentions).toEqual({ parse: [] })
  })

  it('legt Missions-Channels an, postet Anmeldung und UPs zum Zeitpunkt und archiviert nach dem Ende', async () => {
    const now = new Date('2031-03-01T18:00:00Z')
    const startsAt = new Date('2031-03-01T19:00:00Z')
    const endsAt = new Date('2031-03-01T22:00:00Z')
    const id = await insertId(db.insert(s.mission).values({ type: 'main_event', status: 'published', title: `${tag} Unternehmen Probe`, startsAt, endsAt, signupOpensAt: new Date('2031-03-01T18:30:00Z') }))
    missions.push(id)
    await db.insert(s.missionUptier).values([{ missionId: id, stage: 1, at: new Date('2031-03-01T19:30:00Z') }, { missionId: id, stage: 2, at: new Date('2031-03-01T20:00:00Z') }])
    const rt = await runtime()
    const mine = () => db.select().from(s.discordMission).where(eq(s.discordMission.missionId, id)).then(r => r[0])
    const postsIn = (ch: string) => dc.messages.filter(m => m.channelId === ch)

    await syncDiscordMissions(db, rt, 'https://portal.example', now, dc.fetcher)
    const d = (await mine())!
    expect(d.channelId).toBeTruthy()
    expect(dc.channels.get(d.channelId!)!.name).toMatch(/^01-03-.*unternehmen-probe$/)
    expect(postsIn(d.channelId!)).toHaveLength(1) // nur Vorstellung, Anmeldung erst 18:30
    expect(postsIn(d.channelId!)[0]!.body.embeds![0]!.title).toBe(`${tag} Unternehmen Probe`)

    await syncDiscordMissions(db, rt, '', new Date('2031-03-01T18:31:00Z'), dc.fetcher)
    expect(postsIn(d.channelId!).at(-1)!.body.content).toContain('Anmeldung ist offen')
    await syncDiscordMissions(db, rt, '', new Date('2031-03-01T19:31:00Z'), dc.fetcher)
    expect(postsIn(d.channelId!).at(-1)!.body.content).toContain('1st UP')
    const count = postsIn(d.channelId!).length
    await syncDiscordMissions(db, rt, '', new Date('2031-03-01T19:32:00Z'), dc.fetcher)
    expect(postsIn(d.channelId!)).toHaveLength(count) // nichts doppelt

    // „Server offen“ vom Hauptzeus-Recht, mit Sperre gegen Wiederholung
    const zeus = { ...chef, permissions: ['mission.manage'] }
    const t = new Date('2031-03-01T18:55:00Z')
    await announceServerOpen(db, zeus, id, 'TS-Kanal Einsatz', t)
    const e = await announceServerOpen(db, zeus, id, '', new Date(t.getTime() + 60_000)).catch((x: unknown) => x)
    expect((e as ServiceError).status).toBe(429)
    await expect(announceServerOpen(db, { ...chef, permissions: [] }, id, '', new Date(t.getTime() + 600_000))).rejects.toMatchObject({ status: 403 })
    await processOutbox(db, rt, t, { fetcher: dc.fetcher })
    expect(postsIn(d.channelId!).at(-1)!.body.content).toContain('Server ist offen')

    // 24 h nach Ende ohne AAR: Zusammenfassung in den Archiv-Channel, Missions-Channel gelöscht;
    // 2nd UP liegt zu lange zurück und wird nur vermerkt
    await syncDiscordMissions(db, rt, '', new Date(endsAt.getTime() + ARCHIVE_AFTER_MS + 1000), dc.fetcher)
    expect(dc.channels.has(d.channelId!)).toBe(false)
    const summary = postsIn('500000000000000003').at(-1)!.body.embeds![0]!
    expect(summary.title).toBe(`${tag} Unternehmen Probe`)
    expect(JSON.stringify(summary)).toContain('1st UP')
    expect((await mine())!.archivedAt).toBeTruthy()
    // Nichts doppelt beim nächsten Takt
    const n = dc.messages.length
    await syncDiscordMissions(db, rt, '', new Date(endsAt.getTime() + ARCHIVE_AFTER_MS + 120_000), dc.fetcher)
    expect(dc.messages.filter(m => m.channelId === '500000000000000003')).toHaveLength(postsIn('500000000000000003').length)
    expect(dc.messages.length).toBeGreaterThanOrEqual(n)

    // AAR kommt erst danach: Abschlussstatistik wird als eigener Post nachgereicht, nur einmal
    const late = new Date(endsAt.getTime() + ARCHIVE_AFTER_MS + 3_600_000)
    await publishFakeAar(id, `${tag} Unternehmen Probe`, late)
    const r = await syncDiscordMissions(db, rt, 'https://portal.example', new Date(late.getTime() + 60_000), dc.fetcher)
    expect(r.stats).toBe(1)
    const stats = postsIn('500000000000000003').at(-1)!.body.embeds![0]! as { title: string, description: string, fields: { name: string, value: string }[] }
    expect(stats.title).toBe(`Abschlussstatistik: ${tag} Unternehmen Probe`)
    expect(stats.description).toContain(`**${tag}-chef** · Gruppenführer · 3 h`)
    expect(stats.description).toContain(`**${tag}-muster** · Sanitäter · 1,5 h (anteilig)`)
    const field = (name: string) => stats.fields.find(f => f.name === name)?.value
    expect(field('Ergebnis')).toBe('Auftrag erfüllt')
    expect(field('Anwesend')).toBe('2')
    expect(field('Stunden gesamt')).toBe('4,5 h Einsatz')
    expect(field('Fehlen')).toContain('1 unentschuldigt')
    expect(field('Zeus')).toBe(`${tag}-chef`)
    expect(field('Zusammenfassung')).toBe('Ziel genommen.')
    expect((await mine())!.statsPostedAt).toBeTruthy()
    const r2 = await syncDiscordMissions(db, rt, '', new Date(late.getTime() + 120_000), dc.fetcher)
    expect(r2.stats).toBe(0)
  })

  it('mit AAR vor Ablauf der 24 h: Zusammenfassung und Abschlussstatistik in einem Post', async () => {
    const startsAt = new Date('2031-05-01T19:00:00Z')
    const endsAt = new Date('2031-05-01T22:00:00Z')
    const id = await insertId(db.insert(s.mission).values({ type: 'main_event', status: 'published', title: `${tag} Unternehmen Abschluss`, startsAt, endsAt }))
    missions.push(id)
    const rt = await runtime()
    await syncDiscordMissions(db, rt, '', new Date('2031-05-01T18:00:00Z'), dc.fetcher)
    const [d] = await db.select().from(s.discordMission).where(eq(s.discordMission.missionId, id))
    const t = new Date('2031-05-01T23:00:00Z')
    await publishFakeAar(id, `${tag} Unternehmen Abschluss`, t)
    const r = await syncDiscordMissions(db, rt, '', new Date(t.getTime() + 60_000), dc.fetcher)
    expect(r.stats).toBe(1)
    expect(dc.channels.has(d!.channelId!)).toBe(false)
    const post = dc.messages.filter(m => m.channelId === '500000000000000003').at(-1)!
    expect(post.body.embeds!.map(e => e.title)).toEqual([`${tag} Unternehmen Abschluss`, `Abschlussstatistik: ${tag} Unternehmen Abschluss`])
    expect(JSON.stringify(post.body.embeds![0])).toContain('Abgeschlossen (AAR geschrieben)')
    // Kein zweiter Post als „verspätet“
    const r2 = await syncDiscordMissions(db, rt, '', new Date(t.getTime() + 120_000), dc.fetcher)
    expect(r2.stats).toBe(0)
  })

  it('ohne Archiv-Channel: Missions-Channel nach Absage nur löschen', async () => {
    const id = await insertId(db.insert(s.mission).values({ type: 'drill', status: 'published', title: `${tag} Manöver`, startsAt: new Date('2031-04-01T19:00:00Z'), endsAt: new Date('2031-04-01T21:00:00Z') }))
    missions.push(id)
    await saveDiscordSettings(db, chef, settings({ missions: { ...settings().missions, archiveChannelId: '' } }), KEY)
    const rt = await runtime()
    const t0 = new Date('2031-03-20T12:00:00Z')
    await syncDiscordMissions(db, rt, '', t0, dc.fetcher)
    const [d] = await db.select().from(s.discordMission).where(eq(s.discordMission.missionId, id))
    expect(dc.channels.has(d!.channelId!)).toBe(true)
    await db.update(s.mission).set({ status: 'cancelled' }).where(eq(s.mission.id, id))
    const before = dc.messages.filter(m => m.channelId === '500000000000000003').length
    await syncDiscordMissions(db, rt, '', new Date(t0.getTime() + 60_000), dc.fetcher)
    expect(dc.channels.has(d!.channelId!)).toBe(false)
    expect(dc.messages.filter(m => m.channelId === '500000000000000003')).toHaveLength(before)
    await saveDiscordSettings(db, chef, settings(), KEY)
  })

  it('postet Changelog-Einträge auf Knopfdruck in den Changelog-Channel', async () => {
    const [r] = await db.insert(s.changelogEntry).values({ date: '2031-03-02', title: `${tag} Neue Funktionen`, tags: ['Portal'], items: ['Discord-Sync', 'Mehr'] })
    await postChangelog(db, chef, r.insertId, 'https://portal.example')
    const before = dc.messages.length
    await processOutbox(db, await runtime(), new Date(), { fetcher: dc.fetcher })
    const msg = dc.messages.slice(before).find(m => m.channelId === '500000000000000001')!
    expect(msg.body.embeds![0]!.title).toBe(`${tag} Neue Funktionen`)
    const [row] = await db.select().from(s.changelogEntry).where(eq(s.changelogEntry.id, r.insertId))
    expect(row!.discordPostedAt).toBeTruthy()
  })

  it('Hauptschalter aus: kein Rollen-Abgleich, keine Posts, nichts Neues in der Outbox', async () => {
    await saveDiscordSettings(db, chef, settings({ enabled: false }), KEY)
    const rt = await runtime()
    expect(rt.botActive).toBe(false)
    await promote(db, chef, ids.muster!, { toRankId: ids.r2!, kind: 'regular', reason: 'Test' }, { skipChecks: true, announce: true })
    const pending = await db.select().from(s.outbox).where(eq(s.outbox.kind, 'discord.personnel'))
    expect(pending.filter(p => p.status === 'pending')).toHaveLength(0)
    await expect(postChangelog(db, chef, 1, '')).rejects.toMatchObject({ status: 409 })
  })
})
