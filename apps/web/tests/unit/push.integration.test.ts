/**
 * Web-Push gegen eine echte MySQL, mit erfundenen Personen und einem Test-Sender statt echter Push-Dienste.
 * Ohne DATABASE_URL übersprungen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { notifyMembers, sendMessage, withdraw } from '../../server/lib/notifications.ts'
import {
  endpointHash, isAllowedEndpoint, listSubscriptions, loadVapid, processPushQueue, PUSH_KIND, pushPayload, removeSubscription, sendTestPush, subscribe,
  unsubscribe, VAPID_KEY, vapidSubject, type PushSender,
} from '../../server/lib/push.ts'

describe('Push-Hilfen ohne Datenbank', () => {
  it('nur bekannte Push-Dienste über https', () => {
    expect(isAllowedEndpoint('https://fcm.googleapis.com/fcm/send/abc')).toBe(true)
    expect(isAllowedEndpoint('https://web.push.apple.com/QF1abc')).toBe(true)
    expect(isAllowedEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc')).toBe(true)
    expect(isAllowedEndpoint('https://wns2-db5p.notify.windows.com/w/?token=abc')).toBe(true)
    expect(isAllowedEndpoint('http://fcm.googleapis.com/fcm/send/abc')).toBe(false)
    expect(isAllowedEndpoint('https://fcm.googleapis.com:8443/x')).toBe(false)
    expect(isAllowedEndpoint('https://127.0.0.1/x')).toBe(false)
    expect(isAllowedEndpoint('https://push.apple.com.example.org/x')).toBe(false)
    expect(isAllowedEndpoint('https://user:pw@fcm.googleapis.com/x')).toBe(false)
    expect(isAllowedEndpoint('kein link')).toBe(false)
  })

  it('Inhalt gekürzt, Link mit Rückfall auf die Glocke', () => {
    const p = pushPayload({ id: 7, title: 'Titel', body: `Zeile 1\n\nZeile 2 ${'x'.repeat(400)}`, link: null })
    expect(p.url).toBe('/portal/benachrichtigungen')
    expect(p.tag).toBe('n7')
    expect(p.body.startsWith('Zeile 1 Zeile 2')).toBe(true)
    expect(p.body.length).toBe(240)
    expect(pushPayload({ id: 1, title: 'T', body: 'B', link: '/portal/profil' }).url).toBe('/portal/profil')
  })

  it('VAPID-Kontakt: https-Adresse der Website, sonst Platzhalter', () => {
    expect(vapidSubject('https://portal.example.org/')).toBe('https://portal.example.org')
    expect(vapidSubject('http://localhost:3000')).toBe('mailto:push@example.invalid')
    expect(vapidSubject('')).toBe('mailto:push@example.invalid')
  })
})

const url = process.env.DATABASE_URL
const SECRET = 'test-secret-key-mit-mindestens-32-zeichen!'

describe.skipIf(!url)('Web-Push gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `pu${Date.now().toString(36)}`
  const ids = { chef: 0, muster: 0, probe: 0 }
  let vapidBefore: unknown
  const ep = (k: string) => `https://fcm.googleapis.com/fcm/send/${tag}-${k}`
  const keys = { p256dh: 'BPx1234567890abcdefghijklmnopqrstuvwxyz_-', auth: 'auth-1234567890' }
  const calls: { endpoint: string, payload: string }[] = []
  let status: (endpoint: string) => number = () => 201
  const send: PushSender = async (sub, payload) => {
    calls.push({ endpoint: sub.endpoint, payload })
    return { statusCode: status(sub.endpoint) }
  }
  const ctx = { secretKey: SECRET, siteUrl: 'https://portal.example.org', send }
  const pushRows = () => db.select().from(s.outbox).where(eq(s.outbox.kind, PUSH_KIND))

  beforeAll(async () => {
    for (const k of Object.keys(ids) as (keyof typeof ids)[]) {
      ids[k] = (await db.insert(s.member).values({ callsign: `${tag}-${k}` }))[0].insertId
    }
    const [v] = await db.select().from(s.setting).where(eq(s.setting.key, VAPID_KEY))
    vapidBefore = v?.value
    await db.delete(s.setting).where(eq(s.setting.key, VAPID_KEY))
    // Alte Aufträge anderer Läufe nicht mitverschicken
    await db.update(s.outbox).set({ status: 'done' }).where(eq(s.outbox.kind, PUSH_KIND))
  })

  afterAll(async () => {
    const mine = await db.select({ id: s.notificationReceipt.notificationId }).from(s.notificationReceipt).where(inArray(s.notificationReceipt.memberId, Object.values(ids)))
    if (mine.length) await db.delete(s.notification).where(inArray(s.notification.id, [...new Set(mine.map(r => r.id))]))
    await db.delete(s.outbox).where(eq(s.outbox.kind, PUSH_KIND))
    await db.delete(s.auditLog).where(eq(s.auditLog.actorId, ids.chef))
    await db.delete(s.member).where(inArray(s.member.id, Object.values(ids)))
    await db.delete(s.setting).where(eq(s.setting.key, VAPID_KEY))
    if (vapidBefore !== undefined) await db.insert(s.setting).values({ key: VAPID_KEY, value: vapidBefore })
    await pool.end()
  })

  it('Schlüsselpaar entsteht einmal und bleibt; ohne NUXT_SECRET_KEY kein Push', async () => {
    expect(await loadVapid(db, '')).toBeNull()
    const a = await loadVapid(db, SECRET)
    const b = await loadVapid(db, SECRET)
    expect(a?.publicKey).toMatch(/^[\w-]{80,}$/)
    expect(b).toEqual(a)
    const [row] = await db.select().from(s.setting).where(eq(s.setting.key, VAPID_KEY))
    // Privater Schlüssel nur verschlüsselt in der Datenbank
    expect(JSON.stringify(row?.value)).not.toContain(a!.privateKey)
  })

  it('Abo anlegen, auffrischen, Gerätewechsel auf eine andere Person', async () => {
    await subscribe(db, ids.muster, { endpoint: ep('handy'), keys, label: 'Android · Chrome' })
    await subscribe(db, ids.muster, { endpoint: ep('handy'), keys, label: 'Android · Chrome' })
    expect(await listSubscriptions(db, ids.muster)).toHaveLength(1)
    await subscribe(db, ids.probe, { endpoint: ep('geteilt'), keys })
    await subscribe(db, ids.chef, { endpoint: ep('geteilt'), keys })
    expect(await listSubscriptions(db, ids.probe)).toHaveLength(0)
    expect((await listSubscriptions(db, ids.chef))[0]?.endpointHash).toBe(endpointHash(ep('geteilt')))
    await expect(subscribe(db, ids.probe, { endpoint: 'https://intern.example/x', keys })).rejects.toThrow()
    await subscribe(db, ids.probe, { endpoint: ep('probe'), keys })
  })

  it('Benachrichtigung → Auftrag → Push an alle Geräte der ungelesenen Empfänger', async () => {
    await subscribe(db, ids.muster, { endpoint: ep('laptop'), keys })
    const id = await notifyMembers(db, [ids.muster, ids.probe], { title: `${tag} Rang`, body: 'Befördert', link: '/portal/profil' })
    expect((await pushRows()).filter(r => r.status === 'pending')).toHaveLength(1)
    // probe hat schon gelesen: kein Push an probe
    await db.update(s.notificationReceipt).set({ readAt: new Date() }).where(eq(s.notificationReceipt.memberId, ids.probe))
    calls.length = 0
    const res = await processPushQueue(db, ctx)
    expect(res).toMatchObject({ jobs: 1, sent: 2, removed: 0 })
    expect(calls.map(c => c.endpoint).sort()).toEqual([ep('handy'), ep('laptop')])
    expect(JSON.parse(calls[0]!.payload)).toEqual({ title: `${tag} Rang`, body: 'Befördert', url: '/portal/profil', tag: `n${id}` })
    expect((await pushRows()).filter(r => r.status === 'pending')).toHaveLength(0)
    expect((await listSubscriptions(db, ids.muster)).every(d => d.lastSuccessAt)).toBe(true)
  })

  it('ohne Abo kein Auftrag; zurückgezogene Rundnachricht wird nicht mehr verschickt', async () => {
    const before = (await pushRows()).length
    await notifyMembers(db, [ids.probe], { title: `${tag} ohne`, body: 'x' })
    await db.delete(s.pushSubscription).where(eq(s.pushSubscription.memberId, ids.probe))
    await notifyMembers(db, [ids.probe], { title: `${tag} ohne2`, body: 'x' })
    expect((await pushRows()).length).toBe(before + 1)
    await processPushQueue(db, ctx)

    const sent = await sendMessage(db, { id: ids.chef, callsign: `${tag}-chef` }, { kind: 'announcement', audience: { careerIds: [], postIds: [], memberIds: [ids.muster, ids.chef], permissions: [] }, title: `${tag} Rund`, body: 'x' })
    await withdraw(db, { id: ids.chef, callsign: `${tag}-chef` }, sent.id)
    calls.length = 0
    await processPushQueue(db, ctx)
    expect(calls).toHaveLength(0)
  })

  it('Absender einer Rundnachricht bekommt keinen Push', async () => {
    const sent = await sendMessage(db, { id: ids.chef, callsign: `${tag}-chef` }, { kind: 'announcement', audience: { careerIds: [], postIds: [], memberIds: [ids.muster, ids.chef], permissions: [] }, title: `${tag} Rund2`, body: 'x' })
    calls.length = 0
    await processPushQueue(db, ctx)
    expect(calls.map(c => c.endpoint).sort()).toEqual([ep('handy'), ep('laptop')])
    expect(sent.recipients).toBe(2)
  })

  it('abgelaufene Abos (410) werden gelöscht, andere Fehler gezählt', async () => {
    status = e => (e === ep('laptop') ? 410 : e === ep('handy') ? 500 : 201)
    const r = await sendTestPush(db, ids.muster, ctx)
    expect(r).toEqual({ sent: 0, removed: 1, errors: 1 })
    const left = await db.select().from(s.pushSubscription).where(eq(s.pushSubscription.memberId, ids.muster))
    expect(left.map(x => x.endpoint)).toEqual([ep('handy')])
    expect(left[0]!.failures).toBe(1)
    status = () => 201
  })

  it('ausschalten: eigenes Gerät per Adresse oder per Liste, fremde nicht', async () => {
    expect((await unsubscribe(db, ids.probe, ep('handy'))).removed).toBe(0)
    const [d] = await listSubscriptions(db, ids.muster)
    await expect(removeSubscription(db, ids.probe, d!.id)).rejects.toThrow('nicht gefunden')
    expect((await removeSubscription(db, ids.muster, d!.id)).removed).toBe(1)
    expect((await unsubscribe(db, ids.chef, ep('geteilt'))).removed).toBe(1)
    await expect(sendTestPush(db, ids.muster, ctx)).rejects.toThrow('keinem Gerät')
  })
})
