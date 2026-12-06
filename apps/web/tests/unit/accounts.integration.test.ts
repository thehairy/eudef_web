/**
 * Konten und Sitzungen gegen eine echte MySQL. Ohne DATABASE_URL übersprungen.
 * Nur erfundene Daten; jeder Lauf mit eigenem Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s, sql } from '@eudef/db'
import {
  activeSessions, confirmIdentity, createProfile, createSession, denyIdentity, findIdentity, findSession,
  loadAccess, loadMemberCard, loadPermissions, loadSettings, requestClaim, revokeOtherSessions, saveDiscordAccount, saveSettings,
  SESSION_TTL_MS, touchSession,
} from '../../server/lib/accounts.ts'
import { upcomingMissions } from '../../server/lib/public-missions.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Konten und Sitzungen gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `u${Date.now().toString(36)}`
  // Discord-IDs aus dem Lauf-Präfix, damit parallele Läufe nicht kollidieren
  const base = BigInt(Date.now()) * 1000n
  const did = (n: number) => String(base + BigInt(n))
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const discordIds = [did(1), did(2), did(3), did(4), did(5)]

  beforeAll(async () => {
    ids.career = await insertId(db.insert(s.career).values({ name: `${tag} Mannschaft` }))
    ids.post = await insertId(db.insert(s.post).values({ name: `${tag} V-Soldat` }))
    ids.member = await insertId(db.insert(s.member).values({ callsign: `${tag}-Muster`, careerId: ids.career }))
    ids.other = await insertId(db.insert(s.member).values({ callsign: `${tag}-Probe`, careerId: ids.career }))
    ids.discharged = await insertId(db.insert(s.member).values({ callsign: `${tag}-Ex`, careerId: ids.career, dischargedOn: '2026-11-30', dischargeReason: 'Inaktiv' }))
    await db.insert(s.memberPost).values({ memberId: ids.member, postId: ids.post })
    // Verwaltung hat die Discord-ID eingetragen, noch unbestätigt
    await db.insert(s.externalIdentity).values({ memberId: ids.member, provider: 'discord', externalId: did(1), via: 'Test' })
    await db.insert(s.externalIdentity).values({ memberId: ids.discharged, provider: 'discord', externalId: did(3), via: 'Test', confirmedAt: new Date() })
    for (const id of discordIds) {
      await saveDiscordAccount(db, { discordId: id, name: `${tag} Discord ${id.slice(-1)}`, username: `${tag}${id.slice(-1)}`, onServer: true, hasMemberRole: true })
    }
    const perm = await db.select({ id: s.permission.id }).from(s.permission).where(eq(s.permission.key, 'mission.create')).limit(1)
    if (perm[0]) ids.permission = perm[0].id
    else ids.createdPermission = ids.permission = await insertId(db.insert(s.permission).values({ key: 'mission.create', name: 'Missionen erstellen', area: 'Missionen' }))
    await db.insert(s.permissionGrant).values({ permissionId: ids.permission, postId: ids.post })
  })

  afterAll(async () => {
    await db.delete(s.permissionGrant).where(eq(s.permissionGrant.postId, ids.post!))
    if (ids.createdPermission) await db.delete(s.permission).where(eq(s.permission.id, ids.createdPermission))
    await db.delete(s.session).where(inArray(s.session.discordId, discordIds))
    await db.delete(s.discordClaim).where(inArray(s.discordClaim.discordId, discordIds))
    await db.delete(s.discordAccount).where(inArray(s.discordAccount.discordId, discordIds))
    await db.delete(s.auditLog).where(sql`JSON_UNQUOTE(JSON_EXTRACT(${s.auditLog.data}, '$.discordId')) IN (${sql.join(discordIds.map(d => sql`${d}`), sql`, `)})`)
    await db.delete(s.member).where(inArray(s.member.id, [ids.member!, ids.other!, ids.discharged!]))
    await db.delete(s.post).where(eq(s.post.id, ids.post!))
    await db.delete(s.career).where(eq(s.career.id, ids.career!))
    await pool.end()
  })

  it('findet die Akte nur über die Discord-ID, nie über Namen (ZK-03)', async () => {
    expect((await findIdentity(db, did(1)))?.memberId).toBe(ids.member)
    // Gleicher Name wie das Callsign, andere ID: keine Akte
    await saveDiscordAccount(db, { discordId: did(4), name: `${tag}-Muster`, username: `${tag}-Muster`, onServer: true, hasMemberRole: true })
    expect(await findIdentity(db, did(4))).toBeNull()
    expect((await loadAccess(db, did(4), { roleCheck: true })).state).toBe('new')
  })

  it('speichert von Discord nur Name, ID und Server-Status (DS-01)', async () => {
    const [cols] = await pool.query<import('mysql2').RowDataPacket[]>(
      `SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'discord_account' ORDER BY ORDINAL_POSITION`,
    )
    expect(cols.map(r => r.c)).toEqual(['discord_id', 'name', 'username', 'on_server', 'has_member_role', 'checked_at', 'profile_created_at', 'created_at'])
  })

  it('„Bist du das?“ → Ja verbindet fest, schreibt Dienstakte und Audit (ZK-02)', async () => {
    const before = await loadAccess(db, did(1), { roleCheck: true })
    expect(before.state).toBe('confirm')
    const card = await loadMemberCard(db, ids.member!)
    expect(card).toMatchObject({ callsign: `${tag}-Muster`, career: `${tag} Mannschaft`, posts: [`${tag} V-Soldat`] })

    const { idHash } = await createSession(db, { discordId: did(1), memberId: null, persistent: false, device: 'Firefox · Linux', ip: '127.0.0.1' })
    await confirmIdentity(db, { discordId: did(1), discordName: 'Muster', identity: before.identity! })
    const after = await loadAccess(db, did(1), { roleCheck: true })
    expect(after.state).toBe('member')
    expect(after.memberId).toBe(ids.member)
    const [sess] = await db.select().from(s.session).where(eq(s.session.idHash, idHash))
    expect(sess?.memberId).toBe(ids.member)
    const records = await db.select().from(s.recordEntry).where(eq(s.recordEntry.memberId, ids.member!))
    expect(records.map(r => r.kind)).toContain('DISCORD')
  })

  it('ohne Mitglieder-Rolle: bestätigte Akte bleibt gesperrt, ohne Rollenprüfung offen', async () => {
    await saveDiscordAccount(db, { discordId: did(1), name: 'Muster', username: 'muster', onServer: true, hasMemberRole: false })
    expect((await loadAccess(db, did(1), { roleCheck: true })).state).toBe('locked')
    expect((await loadAccess(db, did(1), { roleCheck: false })).state).toBe('member')
    await saveDiscordAccount(db, { discordId: did(1), name: 'Muster', username: 'muster', onServer: true, hasMemberRole: true })
  })

  it('wirksame Rechte aus dem Dienstposten', async () => {
    const card = await loadMemberCard(db, ids.member!)
    expect(await loadPermissions(db, card!)).toContain('mission.create')
  })

  it('Entlassene sehen „Zugang gesperrt“ trotz Mitglieder-Rolle (ZK-12)', async () => {
    const access = await loadAccess(db, did(3), { roleCheck: true })
    expect(access.state).toBe('discharged')
  })

  it('„Nein, das bin ich nicht“ entfernt die unbestätigte Zuordnung', async () => {
    await db.insert(s.externalIdentity).values({ memberId: ids.other!, provider: 'discord', externalId: did(2), via: 'Test' })
    const access = await loadAccess(db, did(2), { roleCheck: true })
    expect(access.state).toBe('confirm')
    await denyIdentity(db, { discordId: did(2), identity: access.identity! })
    expect((await loadAccess(db, did(2), { roleCheck: true })).state).toBe('new')
  })

  it('Profil anlegen und Zuordnung anfragen; eine offene Anfrage je Konto (ZK-04, ZK-05)', async () => {
    await createProfile(db, did(2))
    expect((await loadAccess(db, did(2), { roleCheck: true })).state).toBe('guest')
    await requestClaim(db, { discordId: did(2), discordName: 'Probe', callsign: 'Probe' })
    await requestClaim(db, { discordId: did(2), discordName: 'Probe', callsign: `${tag}-Probe` })
    const access = await loadAccess(db, did(2), { roleCheck: true })
    expect(access.state).toBe('claim_pending')
    expect(access.claim?.callsign).toBe(`${tag}-Probe`)
    const claims = await db.select().from(s.discordClaim).where(eq(s.discordClaim.discordId, did(2)))
    expect(claims).toHaveLength(1)
  })

  it('„Auf allen anderen Geräten abmelden“ widerruft nur die anderen Sitzungen (ZK-16)', async () => {
    const a = await createSession(db, { discordId: did(5), memberId: null, persistent: true, device: 'A', ip: '' })
    const b = await createSession(db, { discordId: did(5), memberId: null, persistent: false, device: 'B', ip: '' })
    const c = await createSession(db, { discordId: did(5), memberId: null, persistent: false, device: 'C', ip: '' })
    const other = await createSession(db, { discordId: did(4), memberId: null, persistent: false, device: 'X', ip: '' })
    expect(await revokeOtherSessions(db, did(5), a.idHash)).toBe(2)
    expect(await findSession(db, a.token)).not.toBeNull()
    expect(await findSession(db, b.token)).toBeNull()
    expect(await findSession(db, c.token)).toBeNull()
    expect(await findSession(db, other.token)).not.toBeNull()
    expect((await activeSessions(db, did(5))).map(r => r.device)).toEqual(['A'])
  })

  it('Sitzungen laufen ab und verlängern sich bei Nutzung', async () => {
    const t0 = new Date('2026-12-01T10:00:00Z')
    const short = await createSession(db, { discordId: did(4), memberId: null, persistent: false, device: '', ip: '' }, t0)
    expect(await findSession(db, short.token, new Date(t0.getTime() + SESSION_TTL_MS.short - 1000))).not.toBeNull()
    expect(await findSession(db, short.token, new Date(t0.getTime() + SESSION_TTL_MS.short + 1000))).toBeNull()

    const row = await findSession(db, short.token, t0)
    const later = new Date(t0.getTime() + 3600_000)
    const extended = await touchSession(db, row!, later)
    expect(extended?.getTime()).toBe(later.getTime() + SESSION_TTL_MS.short)
    // Unbekannte und überlange Tokens
    expect(await findSession(db, 'gibt-es-nicht')).toBeNull()
    expect(await findSession(db, 'x'.repeat(500))).toBeNull()
  })

  it('Einstellungen: Standard, Teil-Änderung, gespeichert (ZK-18, ZK-19)', async () => {
    expect(await loadSettings(db, ids.member!)).toMatchObject({ accent: 'blue', notifySlot: true })
    await saveSettings(db, ids.member!, { accent: 'olive', notifySlot: false })
    expect(await loadSettings(db, ids.member!)).toMatchObject({ accent: 'olive', notifySlot: false, notifyMissions: true, slotView: 'tiles' })
    await saveSettings(db, ids.member!, { accent: 'neon-pink' })
    expect((await loadSettings(db, ids.member!)).accent).toBe('neon-pink')
  })

  it('Landingpage: nächste veröffentlichte Missionen mit Belegung der freigegebenen Slots', async () => {
    const now = new Date('2030-01-01T12:00:00Z')
    const area = await insertId(db.insert(s.area).values({ code: `${tag}A`, name: `${tag} Bereich`, color: '#000000' }))
    const role = await insertId(db.insert(s.role).values({ name: `${tag} Schütze`, slug: `${tag}s`, areaId: area }))
    const mission = await insertId(db.insert(s.mission).values({
      type: 'main_event', status: 'published', title: `${tag} Op`, mapName: 'Tanoa', builderId: ids.member,
      startsAt: new Date('2030-01-03T18:00:00Z'), endsAt: new Date('2030-01-03T21:00:00Z'),
    }))
    const draft = await insertId(db.insert(s.mission).values({
      type: 'main_event', status: 'draft', title: `${tag} Entwurf`,
      startsAt: new Date('2030-01-02T18:00:00Z'), endsAt: new Date('2030-01-02T21:00:00Z'),
    }))
    try {
      await db.insert(s.missionZeus).values({ missionId: mission, memberId: ids.other!, position: 1 })
      const on = await insertId(db.insert(s.slotGroup).values({ missionId: mission, key: 'alpha', name: 'Alpha', kind: 'gruppe' }))
      const off = await insertId(db.insert(s.slotGroup).values({ missionId: mission, key: 'fox', name: 'Fox', kind: 'gruppe', mode: 'on_demand' }))
      const s1 = await insertId(db.insert(s.slot).values({ groupId: on, roleId: role, areaId: area }))
      await db.insert(s.slot).values({ groupId: on, roleId: role, areaId: area, sort: 1 })
      await db.insert(s.slot).values({ groupId: off, roleId: role, areaId: area })
      await db.insert(s.slotAssignment).values({ missionId: mission, slotId: s1, memberId: ids.other! })

      const list = (await upcomingMissions(db, { now, limit: 10 })).filter(m => m.title.startsWith(tag))
      expect(list).toHaveLength(1)
      expect(list[0]).toMatchObject({ title: `${tag} Op`, map: 'Tanoa', zeus: `${tag}-Probe`, builder: `${tag}-Muster`, slots: { taken: 1, total: 2 } })
    }
    finally {
      await db.delete(s.mission).where(inArray(s.mission.id, [mission, draft]))
      await db.delete(s.role).where(eq(s.role.id, role))
      await db.delete(s.area).where(eq(s.area.id, area))
    }
  })
})
