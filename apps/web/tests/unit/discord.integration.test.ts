/**
 * Discord-Sync gegen eine echte MySQL und einen nachgebauten Discord-Server (fetch-Attrappe): Rollen-Abgleich,
 * Missions-Channels mit Anmeldung/UPs/Archiv, „Server offen“, Changelog-Post, Personalankündigung, Einstellungen.
 * Ohne DATABASE_URL übersprungen. Nur erfundene Personen und IDs mit Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { applyMapping } from '../../server/lib/discord-admin.ts'
import { postChangelogToDiscord } from '../../server/lib/changelog.ts'
import { announceServerOpen } from '../../server/lib/discord-announce.ts'
import type { Fetcher } from '../../server/lib/discord-bot.ts'
import { DISCORD_SETTING_KEY, loadStoredSettings, resolveRuntime, saveDiscordSettings, type DiscordSettingsInput } from '../../server/lib/discord-settings.ts'
import { defaultMessageConfigs } from '@eudef/domain'
import { DISCORD_MESSAGES_KEY, saveMessageConfigs, sendPersonal } from '../../server/lib/discord-messages.ts'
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
  const channels = new Map<string, { id: string, name: string, topic?: string, type: number, parent_id: string | null, position: number, permission_overwrites: unknown[], available_tags?: { id: string, name: string }[] }>()
  const messages: { id: string, channelId: string, body: { content?: string, embeds?: { title?: string }[], allowed_mentions?: unknown, flags?: number, components?: unknown[] } }[] = []
  const edits: { channelId: string, messageId: string, body: { components?: unknown[], content?: string, embeds?: unknown[], flags?: number } }[] = []
  const threads: { forumId: string, id: string, body: { name: string, applied_tags?: string[], message: { flags?: number, components?: unknown[] } } }[] = []
  const reorders: { id: string, position: number }[][] = []
  const deleted: string[] = []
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
      // Discord hängt neue Channels hinten an
      const pos = Math.max(0, ...[...channels.values()].map(c => c.position)) + 1
      channels.set(id, { id, name: body.name, topic: body.topic, type: 0, parent_id: body.parent_id ?? null, position: pos, permission_overwrites: [] })
      return json(201, channels.get(id))
    }
    if (method === 'GET' && path === `/guilds/${GUILD}/channels`) return json(200, [...channels.values()])
    if (method === 'PATCH' && path === `/guilds/${GUILD}/channels`) {
      reorders.push(body)
      for (const p of body as { id: string, position: number }[]) channels.get(p.id)!.position = p.position
      return json(204)
    }
    if ((m = path.match(/^\/channels\/(\d+)\/messages$/)) && method === 'POST') {
      const id = String(++seq)
      messages.push({ id, channelId: m[1]!, body })
      return json(200, { id })
    }
    if ((m = path.match(/^\/channels\/(\d+)\/messages\/(\d+)$/)) && method === 'PATCH') {
      // Wie Discord: Components V2 lässt sich nicht zurück in eine Textnachricht verwandeln
      const orig = messages.find(x => x.id === m![2])
      if (orig?.body.flags === 1 << 15 && !body.components) return json(400, { code: 50035, message: 'Invalid Form Body' })
      edits.push({ channelId: m[1]!, messageId: m[2]!, body })
      return json(200, { id: m[2] })
    }
    if ((m = path.match(/^\/channels\/(\d+)\/messages\/(\d+)$/)) && method === 'DELETE') {
      deleted.push(m[2]!)
      return json(204)
    }
    if (method === 'POST' && path === '/users/@me/channels') return json(200, { id: `9${String(body.recipient_id).slice(-17)}` })
    if ((m = path.match(/^\/channels\/(\d+)\/threads$/)) && method === 'POST') {
      const forum = channels.get(m[1]!)
      if (!forum || forum.type !== 15) return json(400, { code: 50024, message: 'Cannot execute action on this channel type' })
      const id = `8${String(++seq).padStart(17, '0')}`
      threads.push({ forumId: m[1]!, id, body })
      return json(201, { id, name: body.name, type: 11, parent_id: m[1] })
    }
    if ((m = path.match(/^\/channels\/(\d+)$/))) {
      const ch = channels.get(m[1]!)
      if (!ch) return json(404, { code: 10003, message: 'Unknown Channel' })
      if (method === 'DELETE') {
        channels.delete(ch.id)
        return json(200, ch)
      }
      if (method === 'PATCH') {
        Object.assign(ch, body)
        return json(200, ch)
      }
      return json(200, ch)
    }
    return json(404, { message: `unbekannt ${method} ${path}` })
  }
  // Archiv-Channel aus den Einstellungen als Text-Channel
  channels.set('500000000000000003', { id: '500000000000000003', name: 'events', type: 0, parent_id: null, position: 0, permission_overwrites: [] })
  return { members, channels, messages, edits, threads, reorders, calls, fetcher, deleted }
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
    missions: { enabled: true, categoryId: '', placement: 'top', placementAnchorId: '', archiveChannelId: '500000000000000003', archiveTagDone: '', archiveTagCancelled: '', signupOpen: true, uptier: true, serverOpen: true, pingRoleId: '' },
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
    await db.delete(s.setting).where(eq(s.setting.key, DISCORD_MESSAGES_KEY))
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
    await promote(db, chef, ids.chef!, { toRankId: ids.r2!, kind: 'extraordinary', reason: 'Test', announceReason: { text: 'Starke Führung', by: 'Probe' } }, { skipChecks: true, announce: true })
    // Degradierung: Begründung nie in der Ankündigung
    await promote(db, chef, ids.muster!, { toRankId: ids.r1!, kind: 'demotion', reason: 'Test', announceReason: { text: 'Geheim', by: 'Probe' } }, { skipChecks: true, announce: true })
    const before = dc.messages.length
    const res = await processOutbox(db, await runtime(), new Date(), { fetcher: dc.fetcher })
    // Andere Testdateien legen parallel eigene Aufträge in dieselbe Outbox: nur die eigenen zählen
    expect(res.sent).toBeGreaterThanOrEqual(3)
    const posts = dc.messages.slice(before).filter(m => JSON.stringify(m.body).includes(tag))
    expect(posts).toHaveLength(1)
    expect(posts[0]!.channelId).toBe('500000000000000002')
    // Betroffene werden erwähnt (bestätigt verknüpfte Konten), sonst pingt die Nachricht niemanden
    expect(posts[0]!.body.content).toContain(`**${tag}-muster** (<@${did(2)}>) wurde zum **${tag} Gefreiter** befördert`)
    expect(posts[0]!.body.content).toContain(`**${tag}-chef** (<@${did(1)}>) wurde zum **${tag} Gefreiter** befördert (Starke Führung – von Probe) (bisher ${tag} Jäger).`)
    expect(posts[0]!.body.content).not.toContain('Geheim')
    expect(posts[0]!.body.content).toContain(`**${tag}-muster** (<@${did(2)}>) wurde zum **${tag} Jäger** degradiert`)
    // Standard-Ping der Personalankündigung: @everyone
    expect(posts[0]!.body.content).toMatch(/^@everyone /)
    expect(posts[0]!.body.allowed_mentions).toEqual({ parse: ['everyone'], users: expect.arrayContaining([did(1), did(2)]) })
    expect((posts[0]!.body.allowed_mentions as { users: string[] }).users).toHaveLength(2)

    // Ohne Erwähnung und für nicht bestätigte Konten: nur der Rufname
    await saveDiscordSettings(db, chef, settings({ personnel: { ...settings().personnel, mentionMembers: false } }), KEY)
    await promote(db, chef, ids.muster!, { toRankId: ids.r2!, kind: 'regular', reason: 'Test' }, { skipChecks: true, announce: true })
    await promote(db, chef, ids.offen!, { toRankId: ids.r2!, kind: 'regular', reason: 'Test' }, { skipChecks: true, announce: true })
    await processOutbox(db, await runtime(), new Date(), { fetcher: dc.fetcher })
    const plain = dc.messages.at(-1)!
    expect(plain.body.content).toContain(`**${tag}-muster** wurde zum`)
    expect(plain.body.allowed_mentions).toEqual({ parse: ['everyone'] })
    await saveDiscordSettings(db, chef, settings(), KEY)
    await promote(db, chef, ids.offen!, { toRankId: ids.r1!, kind: 'demotion', reason: 'Test' }, { skipChecks: true, announce: true })
    await processOutbox(db, await runtime(), new Date(), { fetcher: dc.fetcher })
    expect(dc.messages.at(-1)!.body.content).toContain(`**${tag}-offen** wurde zum`)
    expect(dc.messages.at(-1)!.body.allowed_mentions).toEqual({ parse: ['everyone'] })
  })

  it('legt Missions-Channels an, postet Anmeldung und UPs zum Zeitpunkt und archiviert nach dem Ende', async () => {
    const now = new Date('2031-03-01T18:00:00Z')
    const startsAt = new Date('2031-03-01T19:00:00Z')
    const endsAt = new Date('2031-03-01T22:00:00Z')
    const id = await insertId(db.insert(s.mission).values({ type: 'main_event', status: 'published', title: `${tag} Unternehmen Probe`, startsAt, endsAt, closedAt: endsAt, signupOpensAt: new Date('2031-03-01T18:30:00Z') }))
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
    const intro = postsIn(d.channelId!)[0]!.body
    expect(intro.flags).toBe(1 << 15)
    expect(intro.content).toBeUndefined()
    expect(JSON.stringify(intro.components)).toContain(`## ${tag} Unternehmen Probe`)
    expect(JSON.stringify(intro.components)).toContain('https://portal.example/portal/missionen/')
    expect(d.introMessageId).toBe(postsIn(d.channelId!)[0]!.id)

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
    // Frühestens eine Stunde vor Beginn; wer die Mission erstellt hat, darf auch ohne Leitungsrecht
    await expect(announceServerOpen(db, zeus, id, '', new Date('2031-03-01T17:59:00Z'))).rejects.toMatchObject({ status: 409 })
    await db.update(s.mission).set({ createdById: chef.id }).where(eq(s.mission.id, id))
    await announceServerOpen(db, { ...chef, permissions: [] }, id, '', new Date(t.getTime() + 600_000))
    await processOutbox(db, rt, t, { fetcher: dc.fetcher })
    expect(postsIn(d.channelId!).at(-1)!.body.content).toContain('Server ist offen')

    // 24 h nach Ende ohne AAR: Zusammenfassung in den Archiv-Channel, Missions-Channel gelöscht;
    // 2nd UP liegt zu lange zurück und wird nur vermerkt
    await syncDiscordMissions(db, rt, '', new Date(endsAt.getTime() + ARCHIVE_AFTER_MS + 1000), dc.fetcher)
    expect(dc.channels.has(d.channelId!)).toBe(false)
    const summary = JSON.stringify(postsIn('500000000000000003').at(-1)!.body.components)
    expect(summary).toContain(`## ${tag} Unternehmen Probe`)
    expect(summary).toContain('1st UP')
    expect(summary).toContain('**Beendet**')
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
    const stats = postsIn('500000000000000003').at(-1)!.body.embeds![0]! as { title: string, description: string, color: number, url: string }
    expect(stats.title).toBe(`Abschlussstatistik: ${tag} Unternehmen Probe`)
    expect(stats.description).toContain(`**${tag}-chef** · Gruppenführer · 3 h`)
    expect(stats.description).toContain(`**${tag}-muster** · Sanitäter · 1,5 h (anteilig)`)
    expect(stats.description).toContain('**Ergebnis:** Auftrag erfüllt')
    expect(stats.description).toContain('**Anwesend:** 2')
    expect(stats.description).toContain('**Stunden gesamt:** 4,5 h Einsatz')
    expect(stats.description).toContain('**Fehlen:** 1 unentschuldigt')
    expect(stats.description).toContain(`**Zeus:** ${tag}-chef`)
    expect(stats.description).toContain('Ziel genommen.')
    // Leere Angaben fallen weg, Farbe „automatisch“ = Ergebnis
    expect(stats.description).not.toContain('Abgebrochen')
    expect(stats.color).toBe(0x3BA55C)
    expect(stats.url).toMatch(/^https:\/\/portal\.example\/portal\/einsaetze\/\d+$/)
    expect((await mine())!.statsPostedAt).toBeTruthy()
    const r2 = await syncDiscordMissions(db, rt, '', new Date(late.getTime() + 120_000), dc.fetcher)
    expect(r2.stats).toBe(0)
  })

  it('mit AAR vor Ablauf der 24 h: Zusammenfassung und Abschlussstatistik in einem Post', async () => {
    const startsAt = new Date('2031-05-01T19:00:00Z')
    const endsAt = new Date('2031-05-01T22:00:00Z')
    const id = await insertId(db.insert(s.mission).values({ type: 'main_event', status: 'published', title: `${tag} Unternehmen Abschluss`, startsAt, endsAt, closedAt: endsAt }))
    missions.push(id)
    const rt = await runtime()
    await syncDiscordMissions(db, rt, '', new Date('2031-05-01T18:00:00Z'), dc.fetcher)
    const [d] = await db.select().from(s.discordMission).where(eq(s.discordMission.missionId, id))
    const t = new Date('2031-05-01T23:00:00Z')
    await publishFakeAar(id, `${tag} Unternehmen Abschluss`, t)
    const r = await syncDiscordMissions(db, rt, '', new Date(t.getTime() + 60_000), dc.fetcher)
    expect(r.stats).toBe(1)
    expect(dc.channels.has(d!.channelId!)).toBe(false)
    const [summary, statsPost] = dc.messages.filter(m => m.channelId === '500000000000000003').slice(-2)
    expect(JSON.stringify(summary!.body.components)).toContain('Abgeschlossen (AAR geschrieben)')
    expect(statsPost!.body.embeds!.map(e => e.title)).toEqual([`Abschlussstatistik: ${tag} Unternehmen Abschluss`])
    // Kein zweiter Post als „verspätet“
    const r2 = await syncDiscordMissions(db, rt, '', new Date(t.getTime() + 120_000), dc.fetcher)
    expect(r2.stats).toBe(0)
  })

  it('eigener Channel in der Nachricht: Statistik und Personalankündigung dorthin statt in die Einstellungs-Channels', async () => {
    const cfgs = defaultMessageConfigs()
    cfgs['mission.stats'] = { ...cfgs['mission.stats'], channelId: '500000000000000011' }
    cfgs['person.personnel'] = { ...cfgs['person.personnel'], channelId: '500000000000000012' }
    await saveMessageConfigs(db, chef, { messages: cfgs })
    const startsAt = new Date('2031-05-08T19:00:00Z')
    const id = await insertId(db.insert(s.mission).values({ type: 'main_event', status: 'published', title: `${tag} Unternehmen Eigenkanal`, startsAt, endsAt: new Date('2031-05-08T22:00:00Z') }))
    missions.push(id)
    const rt = await runtime()
    await syncDiscordMissions(db, rt, '', new Date('2031-05-08T18:00:00Z'), dc.fetcher)
    const t = new Date('2031-05-08T23:00:00Z')
    await publishFakeAar(id, `${tag} Unternehmen Eigenkanal`, t)
    const before = dc.messages.length
    const r = await syncDiscordMissions(db, rt, '', new Date(t.getTime() + 60_000), dc.fetcher)
    expect(r.stats).toBe(1)
    const posts = dc.messages.slice(before)
    // Zusammenfassung weiter ins Archiv, Statistik in den eigenen Channel
    expect(posts.filter(m => m.channelId === '500000000000000003')).toHaveLength(1)
    expect(posts.find(m => m.channelId === '500000000000000011')!.body.embeds!.map(e => e.title)).toEqual([`Abschlussstatistik: ${tag} Unternehmen Eigenkanal`])

    await db.update(s.member).set({ rankId: ids.r1! }).where(eq(s.member.id, ids.muster!))
    await promote(db, chef, ids.muster!, { toRankId: ids.r2!, kind: 'regular', reason: 'Test' }, { skipChecks: true, announce: true })
    const b2 = dc.messages.length
    await processOutbox(db, rt, new Date(), { fetcher: dc.fetcher })
    const own = dc.messages.slice(b2).filter(m => JSON.stringify(m.body).includes(tag))
    expect(own.map(m => m.channelId)).toEqual(['500000000000000012'])
    await db.update(s.member).set({ rankId: ids.r1! }).where(eq(s.member.id, ids.muster!))
    await db.delete(s.setting).where(eq(s.setting.key, DISCORD_MESSAGES_KEY))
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

  it('sortiert neue Missions-Channels oben bzw. unter einem Channel ein und bearbeitet die erste Nachricht bei Änderungen', async () => {
    const CAT = '510000000000000001'
    const A = '510000000000000002'
    const B = '510000000000000003'
    dc.channels.set(CAT, { id: CAT, name: 'Missionen', type: 4, parent_id: null, position: 1, permission_overwrites: [] })
    dc.channels.set(A, { id: A, name: 'regeln', type: 0, parent_id: CAT, position: 2, permission_overwrites: [] })
    dc.channels.set(B, { id: B, name: 'plauderei', type: 0, parent_id: CAT, position: 3, permission_overwrites: [] })
    const order = () => [...dc.channels.values()].filter(c => c.parent_id === CAT).sort((x, y) => x.position - y.position || (x.id < y.id ? -1 : 1)).map(c => c.id)
    await saveDiscordSettings(db, chef, settings({ missions: { ...settings().missions, categoryId: CAT } }), KEY)
    let rt = await runtime()
    const mk = (title: string) => insertId(db.insert(s.mission).values({ type: 'main_event', status: 'published', title: `${tag} ${title}`, startsAt: new Date('2031-06-01T19:00:00Z'), endsAt: new Date('2031-06-01T22:00:00Z') }))
    const t0 = new Date('2031-05-20T12:00:00Z')
    const first = await mk('Oben')
    missions.push(first)
    await syncDiscordMissions(db, rt, '', t0, dc.fetcher)
    const chOf = async (id: number) => (await db.select().from(s.discordMission).where(eq(s.discordMission.missionId, id)))[0]!
    const c1 = (await chOf(first)).channelId!
    expect(order()).toEqual([c1, A, B])

    // Unter einem bestimmten Channel
    await saveDiscordSettings(db, chef, settings({ missions: { ...settings().missions, categoryId: CAT, placement: 'below', placementAnchorId: A } }), KEY)
    rt = await runtime()
    const second = await mk('Unter Regeln')
    missions.push(second)
    await syncDiscordMissions(db, rt, '', t0, dc.fetcher)
    const c2 = (await chOf(second)).channelId!
    expect(order()).toEqual([c1, A, c2, B])

    // Mission geändert: erste Nachricht wird bearbeitet, nur einmal
    const introId = (await chOf(first)).introMessageId!
    await db.update(s.mission).set({ title: `${tag} Oben neu` }).where(eq(s.mission.id, first))
    const r = await syncDiscordMissions(db, rt, '', t0, dc.fetcher)
    expect(r.edited).toBe(1)
    expect(dc.edits.at(-1)).toMatchObject({ channelId: c1, messageId: introId })
    expect(JSON.stringify(dc.edits.at(-1)!.body.components)).toContain(`## ${tag} Oben neu`)
    expect((await syncDiscordMissions(db, rt, '', t0, dc.fetcher)).edited).toBe(0)

    // Neuer Titel benennt den Channel um und passt das Thema an (BUG-20), danach nicht noch einmal
    const slug = tag.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    expect(dc.channels.get(c1)).toMatchObject({ name: `01-06-${slug}-oben-neu`, topic: `${tag} Oben neu · ` })
    const patches = () => dc.calls.filter(c => c === `PATCH /channels/${c1}`).length
    const n = patches()
    expect((await syncDiscordMissions(db, rt, '', t0, dc.fetcher)).renamed).toBe(0)
    expect(patches()).toBe(n)
    // Neues Datum ebenso
    await db.update(s.mission).set({ startsAt: new Date('2031-06-02T19:00:00Z'), endsAt: new Date('2031-06-02T22:00:00Z') }).where(eq(s.mission.id, first))
    expect((await syncDiscordMissions(db, rt, '', t0, dc.fetcher)).renamed).toBe(1)
    expect(dc.channels.get(c1)!.name).toBe(`02-06-${slug}-oben-neu`)

    // Eigene Vorlage: alle offenen Missions-Nachrichten werden angepasst; leere Zeilen fallen weg
    const cfgs = defaultMessageConfigs()
    cfgs['mission.intro'].components = [{ type: 10, content: 'Neu: {titel}\n**Karte:** {karte}' }]
    cfgs['mission.archive'].components = [{ type: 10, content: '{status}: {titel}' }]
    await saveMessageConfigs(db, chef, { messages: cfgs })
    const r2 = await syncDiscordMissions(db, rt, '', t0, dc.fetcher)
    expect(r2.edited).toBeGreaterThanOrEqual(2)
    const mine = dc.edits.filter(e => e.channelId === c1).at(-1)!
    expect(mine.body.components).toEqual([{ type: 10, content: `Neu: ${tag} Oben neu` }])
    expect(mine.body).toMatchObject({ content: '', embeds: [], flags: 1 << 15 })

    // Umstellen auf eine normale Nachricht: Bearbeiten lehnt Discord ab, also alte löschen und neu senden
    cfgs['mission.intro'] = { ...cfgs['mission.intro'], format: 'text', text: 'Text: {titel}' }
    await saveMessageConfigs(db, chef, { messages: cfgs })
    const oldIntro = (await chOf(first)).introMessageId!
    await syncDiscordMissions(db, rt, '', t0, dc.fetcher)
    expect(dc.deleted).toContain(oldIntro)
    const fresh = (await chOf(first)).introMessageId!
    expect(fresh).not.toBe(oldIntro)
    expect(dc.messages.find(x => x.id === fresh)!.body.content).toBe(`Text: ${tag} Oben neu`)
    expect((await syncDiscordMissions(db, rt, '', t0, dc.fetcher)).edited).toBe(0)

    // Erste Nachricht ausgeschaltet: neue Missions-Channels bleiben ohne Vorstellung
    cfgs['mission.intro'].enabled = false
    await saveMessageConfigs(db, chef, { messages: cfgs })
    const third = await mk('Ohne Vorstellung')
    missions.push(third)
    await syncDiscordMissions(db, rt, '', t0, dc.fetcher)
    const c3 = (await chOf(third)).channelId!
    expect((await chOf(third)).introMessageId).toBeNull()
    expect(dc.messages.filter(x => x.channelId === c3).map(x => x.body.content)).toEqual([expect.stringContaining('Anmeldung ist offen')])
    await db.delete(s.setting).where(eq(s.setting.key, DISCORD_MESSAGES_KEY))

    // Channels aus der Zeit vor den Vorlagen: keine zweite erste Nachricht
    await db.update(s.discordMission).set({ introMessageId: null, introHash: 'legacy' }).where(eq(s.discordMission.missionId, second))
    const before = dc.messages.filter(m => m.channelId === c2).length
    await syncDiscordMissions(db, rt, '', t0, dc.fetcher)
    expect(dc.messages.filter(m => m.channelId === c2)).toHaveLength(before)
    await db.update(s.mission).set({ status: 'cancelled' }).where(inArray(s.mission.id, [first, second, third]))
    await syncDiscordMissions(db, await runtime(), '', t0, dc.fetcher)
    await saveDiscordSettings(db, chef, settings(), KEY)
  })

  it('Archiv als Forum: neuer Beitrag je Mission mit Tag, Statistik im Beitrag', async () => {
    const FORUM = '520000000000000001'
    dc.channels.set(FORUM, { id: FORUM, name: 'einsatzarchiv', type: 15, parent_id: null, position: 9, permission_overwrites: [], available_tags: [{ id: '520000000000000011', name: 'Abgeschlossen' }, { id: '520000000000000012', name: 'Abgesagt' }] })
    await saveDiscordSettings(db, chef, settings({ missions: { ...settings().missions, archiveChannelId: FORUM, archiveTagDone: '520000000000000011', archiveTagCancelled: '520000000000000012' } }), KEY)
    const rt = await runtime()
    const startsAt = new Date('2031-07-01T19:00:00Z')
    const endsAt = new Date('2031-07-01T22:00:00Z')
    const id = await insertId(db.insert(s.mission).values({ type: 'main_event', status: 'published', title: `${tag} Unternehmen Forum`, startsAt, endsAt, closedAt: endsAt }))
    missions.push(id)
    await syncDiscordMissions(db, rt, '', new Date('2031-07-01T18:00:00Z'), dc.fetcher)
    // 24 h nach Ende ohne AAR: Beitrag im Forum, kein Post in einem Text-Channel
    const t = new Date(endsAt.getTime() + ARCHIVE_AFTER_MS + 1000)
    const r = await syncDiscordMissions(db, rt, '', t, dc.fetcher)
    expect(r.archived).toBeGreaterThanOrEqual(1)
    const thread = dc.threads.find(x => x.body.name.includes(`${tag} Unternehmen Forum`))!
    expect(thread.forumId).toBe(FORUM)
    expect(thread.body.name).toBe(`01.07.2031 · ${tag} Unternehmen Forum`)
    expect(thread.body.applied_tags).toEqual(['520000000000000011'])
    expect(thread.body.message.flags).toBe(1 << 15)
    expect(JSON.stringify(thread.body.message.components)).toContain(`## ${tag} Unternehmen Forum`)
    const [d] = await db.select().from(s.discordMission).where(eq(s.discordMission.missionId, id))
    expect(d!.archiveThreadId).toBe(thread.id)
    // AAR kommt später: Statistik in den Beitrag
    const late = new Date(t.getTime() + 3_600_000)
    await publishFakeAar(id, `${tag} Unternehmen Forum`, late)
    const r2 = await syncDiscordMissions(db, rt, '', new Date(late.getTime() + 60_000), dc.fetcher)
    expect(r2.stats).toBe(1)
    expect(dc.messages.at(-1)!.channelId).toBe(thread.id)
    expect(dc.messages.at(-1)!.body.embeds![0]!.title).toBe(`Abschlussstatistik: ${tag} Unternehmen Forum`)
    await saveDiscordSettings(db, chef, settings(), KEY)
  })

  it('postet Changelog-Einträge auf Knopfdruck in den Changelog-Channel', async () => {
    const [r] = await db.insert(s.changelogEntry).values({ date: '2031-03-02', title: `${tag} Neue Funktionen`, tags: ['Portal'], items: [
      'Discord-Sync',
      { type: 'fixed', area: 'Profil', text: 'Mehr in [Konto](/portal/konto)', visibility: 'all', prs: [] },
      { type: 'new', area: 'Adminpanel', text: 'Geheim', visibility: 'admin', prs: [] },
    ], edition: '2031.03-1' })
    await postChangelogToDiscord(db, chef, r.insertId, 'https://portal.example')
    const before = dc.messages.length
    await processOutbox(db, await runtime(), new Date(), { fetcher: dc.fetcher })
    const msg = dc.messages.slice(before).find(m => m.channelId === '500000000000000001')!
    expect(msg.body.embeds![0]!.title).toBe(`${tag} Neue Funktionen`)
    // Nach Art gruppiert, Portal-Links absolut, Punkte nur für das Adminpanel fehlen
    const emb = msg.body.embeds![0]! as { description: string, footer: { text: string } }
    expect(emb.description).toBe('**Neu**\n• Portal: Discord-Sync\n\n**Behoben**\n• Profil: Mehr in [Konto](https://portal.example/portal/konto)')
    expect(emb.footer.text).toBe('Ausgabe 2031.03-1 · 02.03.2031')
    const [row] = await db.select().from(s.changelogEntry).where(eq(s.changelogEntry.id, r.insertId))
    expect(row!.discordPostedAt).toBeTruthy()
  })

  it('persönliche Nachrichten: Direktnachricht, Channel mit Erwähnung, ausgeschaltet nichts', async () => {
    const cfgs = defaultMessageConfigs()
    // Personalankündigung als Direktnachricht mit eigenem Text
    cfgs['person.personnel'] = { ...cfgs['person.personnel'], delivery: 'dm', text: '{name}: {art} zum {rang_neu} (bisher {rang_alt})' }
    cfgs['person.slotRemoved'] = { ...cfgs['person.slotRemoved'], enabled: true, delivery: 'channel', channelId: '500000000000000009', format: 'v2', components: [{ type: 10, content: '{erwaehnung} raus aus {slot}' }] }
    await saveMessageConfigs(db, chef, { messages: cfgs })
    const rt = await runtime()
    await db.update(s.member).set({ rankId: ids.r1! }).where(eq(s.member.id, ids.muster!))
    const before = dc.messages.length
    await promote(db, chef, ids.muster!, { toRankId: ids.r2!, kind: 'regular', reason: 'Test' }, { skipChecks: true, announce: true })
    expect(await sendPersonal(db, 'person.slotRemoved', { discordId: did(2) }, { slot: 'Alpha · Sanitäter' })).toBe(true)
    // Ohne Discord-Konto oder ausgeschaltet: nichts
    expect(await sendPersonal(db, 'person.slotRemoved', { discordId: null }, {})).toBe(false)
    expect(await sendPersonal(db, 'person.slotAssigned', { discordId: did(2) }, {})).toBe(false)
    await processOutbox(db, rt, new Date(), { fetcher: dc.fetcher })
    const posts = dc.messages.slice(before)
    const dm = posts.find(x => x.channelId === `9${did(2).slice(-17)}`)!
    expect(dm.body.content).toBe(`${tag}-muster: befördert zum ${tag} Gefreiter (bisher ${tag} Jäger)`)
    expect(dc.calls).toContain('POST /users/@me/channels')
    // Components V2: Ping als eigene Nachricht davor, die V2-Nachricht selbst pingt nicht
    const inCh = posts.filter(x => x.channelId === '500000000000000009')
    expect(inCh).toHaveLength(2)
    expect(inCh[0]!.body).toEqual({ content: `<@${did(2)}>`, allowed_mentions: { parse: [], users: [did(2)] } })
    const ch = inCh[1]!
    expect(ch.body.flags).toBe(1 << 15)
    expect(ch.body.components).toEqual([{ type: 10, content: `<@${did(2)}> raus aus Alpha · Sanitäter` }])
    expect(ch.body.allowed_mentions).toEqual({ parse: [] })
    await db.update(s.member).set({ rankId: ids.r1! }).where(eq(s.member.id, ids.muster!))
    await db.delete(s.setting).where(eq(s.setting.key, DISCORD_MESSAGES_KEY))
  })

  it('Erinnerung aus der Mission je UP: eine Vorlage, {erinnerung} beim 2nd UP aus dem eigenen Feld', async () => {
    const id = await insertId(db.insert(s.mission).values({ type: 'main_event', status: 'published', title: `${tag} Erinnerung je UP`, startsAt: new Date('2031-09-01T19:00:00Z'), endsAt: new Date('2031-09-01T22:00:00Z'), reminderNote: 'Erst Sanis slotten', reminder2Note: 'Jetzt alle rein' }))
    missions.push(id)
    await db.insert(s.missionUptier).values([{ missionId: id, stage: 1, at: new Date('2031-09-01T17:00:00Z') }, { missionId: id, stage: 2, at: new Date('2031-09-01T18:00:00Z') }])
    const rt = await runtime()
    await syncDiscordMissions(db, rt, '', new Date('2031-09-01T17:01:00Z'), dc.fetcher)
    const [d] = await db.select().from(s.discordMission).where(eq(s.discordMission.missionId, id))
    const last = () => dc.messages.filter(x => x.channelId === d!.channelId).at(-1)!.body.content
    expect(last()).toContain('1st UP')
    expect(last()).toContain('Erst Sanis slotten')
    await syncDiscordMissions(db, rt, '', new Date('2031-09-01T18:01:00Z'), dc.fetcher)
    expect(last()).toContain('2nd UP')
    expect(last()).toContain('Jetzt alle rein')
    expect(last()).not.toContain('Erst Sanis slotten')
    await db.update(s.mission).set({ status: 'cancelled' }).where(eq(s.mission.id, id))
    await syncDiscordMissions(db, rt, '', new Date('2031-09-01T18:02:00Z'), dc.fetcher)
  })

  it('2nd UP mit eigenem Text (Haken bei 1st UP / 2nd UP)', async () => {
    const cfgs = defaultMessageConfigs()
    cfgs['mission.uptier'] = { ...cfgs['mission.uptier'], split: true, text: 'EINS {up} {erinnerung}' }
    cfgs['mission.uptier2'] = { ...cfgs['mission.uptier2'], text: 'ZWEI {up} {erinnerung}' }
    await saveMessageConfigs(db, chef, { messages: cfgs })
    // Erinnerung des Missionserstellers je UP: {erinnerung} ist im Post zum 2nd UP die zum 2nd UP
    const id = await insertId(db.insert(s.mission).values({ type: 'main_event', status: 'published', title: `${tag} Zwei UPs`, startsAt: new Date('2031-08-01T19:00:00Z'), endsAt: new Date('2031-08-01T22:00:00Z'), reminderNote: 'R1', reminder2Note: 'R2' }))
    missions.push(id)
    await db.insert(s.missionUptier).values([{ missionId: id, stage: 1, at: new Date('2031-08-01T17:00:00Z') }, { missionId: id, stage: 2, at: new Date('2031-08-01T18:00:00Z') }])
    const rt = await runtime()
    await syncDiscordMissions(db, rt, '', new Date('2031-08-01T17:01:00Z'), dc.fetcher)
    const [d] = await db.select().from(s.discordMission).where(eq(s.discordMission.missionId, id))
    const posts = () => dc.messages.filter(x => x.channelId === d!.channelId).map(x => x.body.content)
    expect(posts()).toContain('EINS 1st UP R1')
    await syncDiscordMissions(db, rt, '', new Date('2031-08-01T18:01:00Z'), dc.fetcher)
    expect(posts()).toContain('ZWEI 2nd UP R2')
    expect(posts().filter(x => x?.startsWith('EINS'))).toHaveLength(1)
    await db.update(s.mission).set({ status: 'cancelled' }).where(eq(s.mission.id, id))
    await syncDiscordMissions(db, rt, '', new Date('2031-08-01T18:02:00Z'), dc.fetcher)
    await db.delete(s.setting).where(eq(s.setting.key, DISCORD_MESSAGES_KEY))
  })

  it('Schalter aus dem Reiter Nachrichten: Anmeldung offen aus, Server offen ohne Knopf', async () => {
    const cfgs = defaultMessageConfigs()
    cfgs['mission.signup'].enabled = false
    cfgs['mission.serverOpen'].enabled = false
    await saveMessageConfigs(db, chef, { messages: cfgs })
    const id = await insertId(db.insert(s.mission).values({ type: 'main_event', status: 'published', title: `${tag} Ohne Anmeldung`, startsAt: new Date('2031-07-01T19:00:00Z'), endsAt: new Date('2031-07-01T22:00:00Z') }))
    missions.push(id)
    const rt = await runtime()
    await syncDiscordMissions(db, rt, '', new Date('2031-06-30T12:00:00Z'), dc.fetcher)
    const [d] = await db.select().from(s.discordMission).where(eq(s.discordMission.missionId, id))
    // Nur die erste Nachricht, keine „Anmeldung offen“ (wie früher mit dem Haken unter Einstellungen)
    expect(dc.messages.filter(x => x.channelId === d!.channelId)).toHaveLength(1)
    expect(d!.signupPostedAt).toBeNull()
    await expect(announceServerOpen(db, { ...chef, permissions: ['mission.manage'] }, id, '', new Date('2031-07-01T18:50:00Z'))).rejects.toMatchObject({ status: 409 })
    await db.update(s.mission).set({ status: 'cancelled' }).where(eq(s.mission.id, id))
    await syncDiscordMissions(db, rt, '', new Date('2031-06-30T12:01:00Z'), dc.fetcher)
    await db.delete(s.setting).where(eq(s.setting.key, DISCORD_MESSAGES_KEY))
  })

  it('Hauptschalter aus: kein Rollen-Abgleich, keine Posts, nichts Neues in der Outbox', async () => {
    await saveDiscordSettings(db, chef, settings({ enabled: false }), KEY)
    const rt = await runtime()
    expect(rt.botActive).toBe(false)
    await promote(db, chef, ids.muster!, { toRankId: ids.r2!, kind: 'regular', reason: 'Test' }, { skipChecks: true, announce: true })
    const pending = await db.select().from(s.outbox).where(eq(s.outbox.kind, 'discord.personnel'))
    expect(pending.filter(p => p.status === 'pending')).toHaveLength(0)
    const [cl] = await db.insert(s.changelogEntry).values({ date: '2031-03-03', title: `${tag} Aus`, tags: [], items: ['x'] })
    await expect(postChangelogToDiscord(db, chef, cl.insertId, '')).rejects.toMatchObject({ status: 409 })
  })
})
