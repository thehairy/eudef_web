/**
 * Benachrichtigungscenter gegen eine echte MySQL. Ohne DATABASE_URL übersprungen.
 * Erfundene Personen; Rundnachrichten gehen an alle aktiven Akten der Test-Datenbank und werden danach gelöscht.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { ensurePermissionCatalog } from '../../server/lib/rights.ts'
import {
  acknowledge, previewAudience, deliverWelcome, loadInbox, loadWelcome, markRead, notifyMembers, outstanding, saveWelcome, sendMessage, sentList, WELCOME_KEY, withdraw,
} from '../../server/lib/notifications.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Benachrichtigungen gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `nt${Date.now().toString(36)}`
  const ids: Record<'chef' | 'muster' | 'probe' | 'weg' | 'neu', number> = { chef: 0, muster: 0, probe: 0, weg: 0, neu: 0 }
  const created: number[] = []
  let welcomeBefore: unknown
  const org = { career: 0, post: 0, grant: 0 }
  const chef = () => ({ id: ids.chef, callsign: `${tag}-chef` })
  const me = (k: keyof typeof ids) => ({ id: ids[k], callsign: `${tag}-${k}` })

  beforeAll(async () => {
    for (const k of Object.keys(ids) as (keyof typeof ids)[]) {
      const [res] = await db.insert(s.member).values({ callsign: `${tag}-${k}`, dischargedOn: k === 'weg' ? '2026-01-01' : null })
      ids[k] = res.insertId
    }
    await ensurePermissionCatalog(db)
    org.career = (await db.insert(s.career).values({ name: `${tag}-Laufbahn` }))[0].insertId
    org.post = (await db.insert(s.post).values({ name: `${tag}-Posten` }))[0].insertId
    const [perm] = await db.select({ id: s.permission.id }).from(s.permission).where(eq(s.permission.key, 'person.hours'))
    org.grant = (await db.insert(s.permissionGrant).values({ permissionId: perm!.id, postId: org.post }))[0].insertId
    await db.update(s.member).set({ careerId: org.career }).where(inArray(s.member.id, [ids.muster, ids.weg]))
    await db.insert(s.memberPost).values({ memberId: ids.probe, postId: org.post })
    const [w] = await db.select().from(s.setting).where(eq(s.setting.key, WELCOME_KEY))
    welcomeBefore = w?.value
  })

  afterAll(async () => {
    const mine = await db.select({ id: s.notificationReceipt.notificationId }).from(s.notificationReceipt).where(inArray(s.notificationReceipt.memberId, Object.values(ids)))
    const all = [...new Set([...created, ...mine.map(r => r.id)])]
    if (all.length) await db.delete(s.notification).where(inArray(s.notification.id, all))
    if (welcomeBefore === undefined) await db.delete(s.setting).where(eq(s.setting.key, WELCOME_KEY))
    else await db.update(s.setting).set({ value: welcomeBefore }).where(eq(s.setting.key, WELCOME_KEY))
    await db.delete(s.auditLog).where(eq(s.auditLog.actorId, ids.chef))
    await db.delete(s.permissionGrant).where(eq(s.permissionGrant.id, org.grant))
    await db.delete(s.memberPost).where(eq(s.memberPost.postId, org.post))
    await db.delete(s.member).where(inArray(s.member.id, Object.values(ids)))
    await db.delete(s.post).where(eq(s.post.id, org.post))
    await db.delete(s.career).where(eq(s.career.id, org.career))
    await pool.end()
  })

  it('Rundnachricht geht an alle aktiven, nicht an Entlassene', async () => {
    const res = await sendMessage(db, chef(), { kind: 'announcement', title: `${tag} Dienstplan`, body: 'Text', requiresAck: true })
    created.push(res.id)
    const [muster, weg] = await Promise.all([loadInbox(db, me('muster')), loadInbox(db, me('weg'))])
    expect(muster.items.map(i => i.title)).toContain(`${tag} Dienstplan`)
    expect(muster.pending.map(i => i.id)).toContain(res.id)
    expect(muster.unread).toBeGreaterThanOrEqual(1)
    expect(weg.items.map(i => i.id)).not.toContain(res.id)
    const sent = (await sentList(db)).find(x => x.id === res.id)
    // Absender zählt als gelesen und bestätigt
    expect(sent).toMatchObject({ by: `${tag}-chef`, recipients: res.recipients, read: 1, acked: 1, requiresAck: true })
    expect((await loadInbox(db, chef())).pending.map(i => i.id)).not.toContain(res.id)
  })

  it('lesen und bestätigen; Zähler und offene Namen stimmen', async () => {
    const id = created[0]!
    await markRead(db, ids.probe, [id])
    await acknowledge(db, ids.muster, id)
    const muster = await loadInbox(db, me('muster'))
    expect(muster.pending.map(i => i.id)).not.toContain(id)
    expect(muster.items.find(i => i.id === id)).toMatchObject({ readAt: expect.any(String), ackAt: expect.any(String) })
    const o = await outstanding(db, id)
    expect(o.unread).not.toContain(`${tag}-muster`)
    expect(o.unread).not.toContain(`${tag}-probe`)
    expect(o.unacked).toContain(`${tag}-probe`)
    expect(o.unacked).not.toContain(`${tag}-muster`)
    const e = await acknowledge(db, ids.weg, id).then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
  })

  it('wer später dazukommt, sieht alte Rundnachrichten nicht', async () => {
    const [res] = await db.insert(s.member).values({ callsign: `${tag}-spät` })
    try {
      const inbox = await loadInbox(db, { id: res.insertId, callsign: `${tag}-spät` })
      expect(inbox.items.map(i => i.id)).not.toContain(created[0])
    }
    finally {
      await db.delete(s.member).where(eq(s.member.id, res.insertId))
    }
  })

  it('zurückziehen blendet bei allen aus', async () => {
    const id = created[0]!
    await withdraw(db, chef(), id)
    const probe = await loadInbox(db, me('probe'))
    expect(probe.items.map(i => i.id)).not.toContain(id)
    expect(probe.pending.map(i => i.id)).not.toContain(id)
    expect((await sentList(db)).find(x => x.id === id)?.withdrawnAt).toBeTruthy()
    await expect(withdraw(db, chef(), id)).rejects.toBeInstanceOf(ServiceError)
  })

  it('Systemnachricht an Einzelne, mit dedupeKey höchstens einmal', async () => {
    const a = await notifyMembers(db, [ids.probe], { title: `${tag} System`, body: 'x', dedupeKey: `${tag}:1` })
    const b = await notifyMembers(db, [ids.probe], { title: `${tag} System`, body: 'x', dedupeKey: `${tag}:1` })
    expect(a).toBeTypeOf('number')
    expect(b).toBeNull()
    const probe = await loadInbox(db, me('probe'))
    expect(probe.items.filter(i => i.title === `${tag} System`)).toHaveLength(1)
    expect((await loadInbox(db, me('muster'))).items.map(i => i.title)).not.toContain(`${tag} System`)
  })

  it('Willkommen nur nach dem Einschalten bestätigter Konten, einmal, mit Rufnamen', async () => {
    await db.insert(s.externalIdentity).values([
      { memberId: ids.muster, provider: 'discord', externalId: `${tag}1`, confirmedAt: new Date('2020-01-01T00:00:00Z') },
      { memberId: ids.neu, provider: 'discord', externalId: `${tag}2`, confirmedAt: new Date(Date.now() + 60_000) },
    ])
    await saveWelcome(db, chef(), { enabled: false, title: 'Hallo {name}', body: 'Willkommen, {name}!', requiresAck: true })
    expect(await deliverWelcome(db, me('neu'))).toBeNull()
    const { since } = await saveWelcome(db, chef(), { enabled: true, title: 'Hallo {name}', body: 'Willkommen, {name}!', requiresAck: true })
    expect(since).toBeTruthy()
    expect((await loadWelcome(db)).since).toBe(since)
    // Erneutes Speichern lässt den Beginn stehen
    await saveWelcome(db, chef(), { enabled: true, title: 'Hallo {name}', body: 'Willkommen, {name}!', requiresAck: true })
    expect((await loadWelcome(db)).since).toBe(since)

    expect(await deliverWelcome(db, me('muster'))).toBeNull()
    const inbox = await loadInbox(db, me('neu'))
    const w = inbox.items.filter(i => i.kind === 'welcome')
    expect(w).toHaveLength(1)
    expect(w[0]).toMatchObject({ title: `Hallo ${tag}-neu`, body: `Willkommen, ${tag}-neu!`, requiresAck: true })
    expect(inbox.pending.map(i => i.id)).toContain(w[0]!.id)
    await loadInbox(db, me('neu'))
    expect((await loadInbox(db, me('neu'))).items.filter(i => i.kind === 'welcome')).toHaveLength(1)
  })

  it('Auswahl: Laufbahn, Dienstposten, Personen und (nur System) Berechtigungen, ohne Entlassene', async () => {
    const none = { careerIds: [], postIds: [], memberIds: [], permissions: [] }
    const send = (kind: 'announcement' | 'system', audience: typeof none) => sendMessage(db, chef(), { kind, title: `${tag} An Auswahl`, body: 'x', audience })
    const inboxHas = async (k: keyof typeof ids, id: number) => (await loadInbox(db, me(k))).items.some(i => i.id === id)

    const a = await send('announcement', { ...none, careerIds: [org.career] })
    created.push(a.id)
    expect(a.recipients).toBe(1)
    expect(await inboxHas('muster', a.id)).toBe(true)
    expect(await inboxHas('weg', a.id)).toBe(false)
    expect(await inboxHas('probe', a.id)).toBe(false)

    const b = await send('announcement', { ...none, postIds: [org.post], memberIds: [ids.neu] })
    created.push(b.id)
    expect(b.recipients).toBe(2)
    expect(await inboxHas('probe', b.id)).toBe(true)
    expect(await inboxHas('neu', b.id)).toBe(true)
    expect(await inboxHas('muster', b.id)).toBe(false)
    expect((await sentList(db)).find(x => x.id === b.id)?.to).toEqual([`Posten ${tag}-Posten`, `${tag}-neu`])

    await expect(send('announcement', { ...none, permissions: ['person.hours'] })).rejects.toBeInstanceOf(ServiceError)
    await expect(send('system', none)).rejects.toBeInstanceOf(ServiceError)
    await expect(send('system', { ...none, permissions: ['gibt.esnicht'] })).rejects.toBeInstanceOf(ServiceError)

    // Berechtigung über den Dienstposten; Superuser haben sie auch
    const c = await send('system', { ...none, permissions: ['person.hours'] })
    created.push(c.id)
    expect(await inboxHas('probe', c.id)).toBe(true)
    expect(await inboxHas('muster', c.id)).toBe(false)
    expect((await previewAudience(db, 'system', { ...none, permissions: ['person.hours'] })).recipients).toBeGreaterThanOrEqual(1)
  })
})
