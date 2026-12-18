/**
 * TeamSpeak-Abgleich gegen MySQL und die ServerQuery-Attrappe: Verknüpfen per Code, Servergruppen nach Rang und
 * Zuordnung, Beförderung, Entlassung, Trennen, gelöschte Zuordnung, Online-/In-Game-Stand. Ohne DATABASE_URL
 * übersprungen. Nur erfundene Namen mit Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { and, createDb, eq, inArray, like, notInArray, schema as s } from '@eudef/db'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { addTsMapping, autoMapRanks, deleteTsMapping, testTsConnection, tsAdminData } from '../../server/lib/teamspeak/admin.ts'
import { saveTsChannels, saveTsConnection, TS_PRESENCE_KEY, TS_SETTING_KEY, type TsEnvDefaults } from '../../server/lib/teamspeak/config.ts'
import { confirmLinkCode, myTeamspeak, onlineForLinking, sendLinkCode, unlinkTeamspeak } from '../../server/lib/teamspeak/link.ts'
import { teamspeakPresence } from '../../server/lib/teamspeak/presence.ts'
import { runTeamspeakSync } from '../../server/lib/teamspeak/sync.ts'
import { defaultState, type FakeTs3, startFakeTs3 } from '../e2e/support/fake-ts3.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('TeamSpeak-Abgleich gegen MySQL', { timeout: 30_000 }, () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `ts${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  let fake: FakeTs3
  let env: TsEnvDefaults
  let savedSettings: { key: string, value: unknown }[] = []
  let mappingsBefore: number[] = []
  const t0 = new Date()
  const at = (min: number) => new Date(t0.getTime() + min * 60_000)
  const groupsOf = (cldbid: number) => [...(fake.state.membership.get(cldbid) ?? [])].sort()

  const expectError = async (p: Promise<unknown>, status: number) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
  }
  const link = async (memberId: number, clid: number, now: Date) => {
    await sendLinkCode(db, env, memberId, clid, now)
    const code = /(\d{6})/.exec(fake.state.messages.at(-1)!.text)![1]!
    return confirmLinkCode(db, memberId, code, now)
  }

  beforeAll(async () => {
    savedSettings = await db.select({ key: s.setting.key, value: s.setting.value }).from(s.setting).where(inArray(s.setting.key, [TS_SETTING_KEY, TS_PRESENCE_KEY]))
    await db.delete(s.setting).where(inArray(s.setting.key, [TS_SETTING_KEY, TS_PRESENCE_KEY]))
    mappingsBefore = (await db.select({ id: s.roleMapping.id }).from(s.roleMapping)).map(r => r.id)

    const state = defaultState()
    state.groups.push({ sgid: '40', name: `${tag} Rang Eins` }, { sgid: '41', name: `${tag} Rang Zwei` })
    state.clients = [
      { clid: 1, cldbid: 101, uid: `${tag}-a=`, nickname: 'Muster TS', cid: 3 },
      { clid: 2, cldbid: 102, uid: `${tag}-b=`, nickname: 'Probe TS', cid: 1 },
    ]
    // Admin-Gruppe von außen: darf der Abgleich nie anfassen
    state.membership.set(101, new Set(['8', '6']))
    fake = await startFakeTs3(state)
    env = { host: '127.0.0.1', queryPort: fake.port, serverPort: 9987, queryUser: 'portal', queryPassword: '', nickname: 'Portal', secretKey: 'k'.repeat(40) }

    ids.career = await insertId(db.insert(s.career).values({ name: `${tag} Laufbahn` }))
    ids.group = await insertId(db.insert(s.rankGroup).values({ key: tag.slice(0, 16), name: `${tag} Gruppe`, color: '#888888' }))
    ids.track = await insertId(db.insert(s.rankTrack).values({ code: tag.slice(-4), name: `${tag} Track`, careerId: ids.career }))
    ids.rank1 = await insertId(db.insert(s.rank).values({ trackId: ids.track, groupId: ids.group, name: `${tag} Rang Eins` }))
    ids.rank2 = await insertId(db.insert(s.rank).values({ trackId: ids.track, groupId: ids.group, name: `${tag} Rang Zwei` }))
    ids.a = await insertId(db.insert(s.member).values({ callsign: `${tag}-Muster`, careerId: ids.career, rankId: ids.rank1 }))
    ids.b = await insertId(db.insert(s.member).values({ callsign: `${tag}-Probe`, careerId: ids.career, rankId: ids.rank1 }))
    ids.admin = await insertId(db.insert(s.member).values({ callsign: `${tag}-Admin`, isSuperuser: true }))
  })

  afterAll(async () => {
    await fake?.close()
    const mine = [ids.a, ids.b, ids.admin].filter((x): x is number => Boolean(x))
    await db.delete(s.roleMapping).where(mappingsBefore.length ? notInArray(s.roleMapping.id, mappingsBefore) : undefined)
    await db.delete(s.tsClient).where(like(s.tsClient.uid, `${tag}%`))
    await db.delete(s.auditLog).where(inArray(s.auditLog.actorId, mine))
    await db.delete(s.externalIdentity).where(inArray(s.externalIdentity.memberId, mine))
    await db.delete(s.member).where(inArray(s.member.id, mine))
    await db.delete(s.rank).where(eq(s.rank.trackId, ids.track!))
    await db.delete(s.rankTrack).where(eq(s.rankTrack.id, ids.track!))
    await db.delete(s.rankGroup).where(eq(s.rankGroup.id, ids.group!))
    await db.delete(s.career).where(eq(s.career.id, ids.career!))
    await db.delete(s.setting).where(inArray(s.setting.key, [TS_SETTING_KEY, TS_PRESENCE_KEY]))
    for (const r of savedSettings) await db.insert(s.setting).values(r)
    await pool.end()
  })

  it('ausgeschaltet bzw. unvollständig: kein Verbindungsversuch', async () => {
    expect(await runTeamspeakSync(db, env, at(0))).toEqual({ status: 'disabled' })
    expect((await teamspeakPresence(db, env)).enabled).toBe(false)
    await expectError(onlineForLinking(db, env, ids.a!), 409)
    // Zugangsdaten nur für Superuser, Passwort verschlüsselt
    await expectError(saveTsConnection(db, { id: ids.a!, permissions: [] }, { enabled: true, host: '127.0.0.1', queryPort: fake.port, serverPort: 9987, queryUser: 'portal', password: 'geheim', nickname: 'Portal' }, env.secretKey), 403)
    await saveTsConnection(db, { id: ids.admin!, permissions: ['teamspeak.manage'] }, { enabled: true, host: '127.0.0.1', queryPort: fake.port, serverPort: 9987, queryUser: 'portal', nickname: 'Portal' }, env.secretKey)
    expect(await runTeamspeakSync(db, env, at(0))).toEqual({ status: 'incomplete' })
    await saveTsConnection(db, { id: ids.admin!, permissions: ['teamspeak.manage'] }, { enabled: true, host: '127.0.0.1', queryPort: fake.port, serverPort: 9987, queryUser: 'portal', password: 'geheim', nickname: 'Portal' }, env.secretKey)
    const [row] = await db.select().from(s.setting).where(eq(s.setting.key, TS_SETTING_KEY))
    expect(JSON.stringify(row!.value)).not.toContain('geheim')
    expect((await tsAdminData(db, env)).settings.passwordState).toBe('stored')
    expect(await testTsConnection(db, env)).toMatchObject({ ok: true, serverName: 'Test-Server', clients: 2 })
  })

  it('verknüpfen nur mit dem richtigen Code; fremde Identität ist gesperrt', async () => {
    const online = await onlineForLinking(db, env, ids.a!)
    expect(online.map(o => o.nickname)).toEqual(['Muster TS', 'Probe TS'])
    await sendLinkCode(db, env, ids.a!, 1, at(1))
    expect(fake.state.messages.at(-1)!.clid).toBe(1)
    await expectError(sendLinkCode(db, env, ids.a!, 1, at(1.5)), 429)
    await expectError(confirmLinkCode(db, ids.a!, '000000', at(1)), 400)
    const code = /(\d{6})/.exec(fake.state.messages.at(-1)!.text)![1]!
    await expectError(confirmLinkCode(db, ids.a!, code, at(20)), 410)
    expect(await confirmLinkCode(db, ids.a!, code, at(2))).toEqual({ nickname: 'Muster TS' })
    // B kann nicht A's Identität übernehmen, und A taucht in B's Auswahl nicht mehr auf
    expect((await onlineForLinking(db, env, ids.b!)).map(o => o.nickname)).toEqual(['Probe TS'])
    await expectError(sendLinkCode(db, env, ids.b!, 1, at(3)), 409)
    expect((await myTeamspeak(db, env, ids.a!)).link).toMatchObject({ nickname: 'Muster TS', confirmed: true })
  })

  it('setzt Gruppen nach Rang und „alle Mitglieder“, lässt fremde Gruppen in Ruhe', async () => {
    // Mehrere Gruppen für einen Rang in einem Schritt
    expect(await addTsMapping(db, { id: ids.admin! }, { source: 'rank', sourceId: ids.rank1!, groupIds: ['40', '12'] })).toEqual({ added: 2, skipped: 0 })
    await addTsMapping(db, { id: ids.admin! }, { source: 'rank', sourceId: ids.rank2!, groupIds: ['41'] })
    await addTsMapping(db, { id: ids.admin! }, { source: 'member', sourceId: null, groupIds: ['10'] })
    await expectError(addTsMapping(db, { id: ids.admin! }, { source: 'rank', sourceId: ids.rank1!, groupIds: ['40', '12'] }), 409)
    expect(await addTsMapping(db, { id: ids.admin! }, { source: 'rank', sourceId: ids.rank1!, groupIds: ['40', '6'] })).toEqual({ added: 1, skipped: 1 })
    const all = (await tsAdminData(db, env)).mappings
    const r1 = all.find(m => m.source === 'rank' && m.sourceId === ids.rank1)!
    expect(r1.groups.map(g => g.groupId).sort()).toEqual(['12', '40', '6'])
    // Admin wieder raus: der Abgleich soll sie im Folgenden nicht verwalten
    await deleteTsMapping(db, { id: ids.admin! }, r1.groups.find(g => g.groupId === '6')!.mappingId)
    ids.mAll = all.find(m => m.source === 'member')!.groups[0]!.mappingId
    const res = await runTeamspeakSync(db, env, at(4))
    expect(res).toMatchObject({ status: 'ok', online: 2, added: 3, removed: 0, errors: 0 })
    expect(groupsOf(101)).toEqual(['10', '12', '40', '6', '8'])
    // B ist nicht verknüpft: keine Änderung
    expect(groupsOf(102)).toEqual([])
  })

  it('Beförderung tauscht die Ranggruppe; manuelle Änderungen im TS werden korrigiert', async () => {
    await db.update(s.member).set({ rankId: ids.rank2 }).where(eq(s.member.id, ids.a!))
    fake.state.membership.get(101)!.delete('10')
    await runTeamspeakSync(db, env, at(5))
    expect(groupsOf(101)).toEqual(['10', '41', '6', '8'])
  })

  it('Online-Stand: Rufname statt TS-Name, In-Game-Channels samt Unterchannels', async () => {
    await saveTsChannels(db, { id: ids.admin! }, { ingameChannelIds: [2], includeSubchannels: true })
    const p = await teamspeakPresence(db, env, at(5))
    expect(p).toMatchObject({ enabled: true, stale: false, ingameConfigured: true })
    if (!p.enabled) throw new Error('aus')
    expect(p.ingame).toEqual([expect.objectContaining({ name: `${tag}-Muster`, memberId: ids.a, channel: 'Alpha' })])
    expect(p.others).toEqual([expect.objectContaining({ name: 'Probe TS', memberId: null, channel: 'Lobby' })])
    expect((await teamspeakPresence(db, env, at(30))).enabled && (await teamspeakPresence(db, env, at(30)) as { stale: boolean }).stale).toBe(true)
    await saveTsChannels(db, { id: ids.admin! }, { ingameChannelIds: [2], includeSubchannels: false })
    const q = await teamspeakPresence(db, env, at(5))
    expect(q.enabled && q.ingame.length).toBe(0)
  })

  it('gelöschte Zuordnung: der Abgleich entzieht die früher gesetzte Gruppe', async () => {
    await deleteTsMapping(db, { id: ids.admin! }, ids.mAll!)
    await runTeamspeakSync(db, env, at(6))
    expect(groupsOf(101)).toEqual(['41', '6', '8'])
  })

  it('offline: Entlassung entzieht alle verwalteten Gruppen per Datenbank-ID', async () => {
    fake.state.clients = fake.state.clients.filter(c => c.clid !== 1)
    const before = fake.state.log.length
    await runTeamspeakSync(db, env, at(7))
    // Soll unverändert: für den Offline-Client keine Abfrage
    expect(fake.state.log.slice(before)).not.toContain('servergroupsbyclientid')
    await db.update(s.member).set({ dischargedOn: '2026-12-01' }).where(eq(s.member.id, ids.a!))
    await runTeamspeakSync(db, env, at(8))
    expect(groupsOf(101)).toEqual(['6', '8'])
    await db.update(s.member).set({ dischargedOn: null }).where(eq(s.member.id, ids.a!))
    await runTeamspeakSync(db, env, at(9))
    expect(groupsOf(101)).toEqual(['41', '6', '8'])
  })

  it('Trennen entzieht die Gruppen und räumt den Sync-Zustand auf', async () => {
    await link(ids.b!, 2, at(10))
    await runTeamspeakSync(db, env, at(10))
    expect(groupsOf(102)).toEqual(['12', '40'])
    await unlinkTeamspeak(db, ids.b!, ids.b!)
    await runTeamspeakSync(db, env, at(11))
    expect(groupsOf(102)).toEqual([])
    expect(await db.select().from(s.tsClient).where(eq(s.tsClient.uid, `${tag}-b=`))).toEqual([])
    const admin = await tsAdminData(db, env)
    expect(admin.links.map(l => l.callsign)).toContain(`${tag}-Muster`)
    expect(admin.links.map(l => l.callsign)).not.toContain(`${tag}-Probe`)
  })

  it('Fehler beim Setzen landen am Konto, der Lauf geht weiter', async () => {
    await db.update(s.member).set({ rankId: ids.rank1 }).where(eq(s.member.id, ids.a!))
    fake.state.failOn.servergroupdelclient = [2568, 'insufficient client permissions']
    const res = await runTeamspeakSync(db, env, at(12))
    expect(res.errors).toBe(1)
    const [st] = await db.select().from(s.tsClient).where(eq(s.tsClient.uid, `${tag}-a=`))
    expect(st!.lastError).toContain('insufficient client permissions')
    delete fake.state.failOn.servergroupdelclient
    await runTeamspeakSync(db, env, at(13))
    expect(groupsOf(101)).toEqual(['12', '40', '6', '8'])
  })

  it('„Ränge nach Namen zuordnen“ findet gleichnamige Gruppen', async () => {
    await db.delete(s.roleMapping).where(and(eq(s.roleMapping.target, 'teamspeak'), inArray(s.roleMapping.rankId, [ids.rank1!, ids.rank2!])))
    const r = await autoMapRanks(db, { id: ids.admin! })
    expect(r.added).toEqual(expect.arrayContaining([{ rank: `${tag} Rang Eins`, group: `${tag} Rang Eins` }, { rank: `${tag} Rang Zwei`, group: `${tag} Rang Zwei` }]))
  })
})
