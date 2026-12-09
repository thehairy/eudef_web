/**
 * Feedback & Wünsche als Tickets gegen eine echte MySQL. Ohne DATABASE_URL übersprungen. Erfundene Personen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { loadInbox } from '../../server/lib/notifications.ts'
import {
  allWishes, checkDeployTickets, createTicket, deleteWish, DeployTicketInput, EditEntryInput, editWishEntry, linkDeployTicket, loadDeployTickets, loadWishFile, myWishes, newWishCount, ReplyInput, replyToWish, SubmitInput, submitWish, UpdateInput, updateWish,
  uploadWishFile,
} from '../../server/lib/portal-wishes.ts'

const url = process.env.DATABASE_URL
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a1d6e1d30000000049454e44ae426082', 'hex')

describe.skipIf(!url)('Feedback & Wünsche (Tickets) gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `pw${Date.now().toString(36)}`
  const ids: Record<'chef' | 'muster' | 'probe', number> = { chef: 0, muster: 0, probe: 0 }
  const me = (k: keyof typeof ids) => ({ id: ids[k], callsign: `${tag}-${k}` })
  const input = (title: string, extra: Partial<SubmitInput> = {}) => SubmitInput.parse({ kind: 'wish', title, body: 'Beschreibung', ...extra })
  const upd = (x: Partial<UpdateInput>) => UpdateInput.parse(x)
  const find = async (id: number) => (await allWishes(db)).wishes.find(w => w.id === id)!

  beforeAll(async () => {
    for (const k of Object.keys(ids) as (keyof typeof ids)[]) {
      ids[k] = (await db.insert(s.member).values({ callsign: `${tag}-${k}`, isSuperuser: k === 'chef' }))[0].insertId
    }
  })

  afterAll(async () => {
    const mine = await db.select({ id: s.notificationReceipt.notificationId }).from(s.notificationReceipt).where(inArray(s.notificationReceipt.memberId, Object.values(ids)))
    if (mine.length) await db.delete(s.notification).where(inArray(s.notification.id, mine.map(r => r.id)))
    await db.delete(s.portalWishFile).where(inArray(s.portalWishFile.uploaderId, Object.values(ids)))
    await db.delete(s.portalWish).where(inArray(s.portalWish.memberId, Object.values(ids)))
    await db.delete(s.member).where(inArray(s.member.id, Object.values(ids)))
    await pool.end()
  })

  it('Einreichen: eigene Nummernfolge je Art, Dateien hängen am Ticket', async () => {
    const before = await newWishCount(db)
    const file = await uploadWishFile(db, me('muster'), { name: 'C:\\fotos\\bild.png', base64: PNG.toString('base64') })
    expect(file).toMatchObject({ name: 'bild.png', mime: 'image/png' })
    const a = await submitWish(db, me('muster'), input(`${tag} Kalender`, { page: '/portal/missionen', fileIds: [file.id] }))
    const b = await submitWish(db, me('probe'), input(`${tag} Absturz`, { kind: 'bug' }))
    const c = await submitWish(db, me('probe'), input(`${tag} Zweiter`, { kind: 'wish' }))
    expect(a.key).toMatch(/^WUN-\d+$/)
    expect(b.key).toMatch(/^BUG-\d+$/)
    expect(Number(c.key.split('-')[1])).toBe(Number(a.key.split('-')[1]) + 1)
    expect(await newWishCount(db)).toBe(before + 3)

    const [mine] = await myWishes(db, ids.muster)
    expect(mine).toMatchObject({ key: a.key, title: `${tag} Kalender`, status: 'new', page: '/portal/missionen', canReply: true, ship: null })
    expect(mine!.files.map(f => f.name)).toEqual(['bild.png'])
    // fremde Person sieht die Datei nicht, Superuser schon
    expect(await loadWishFile(db, { id: ids.probe, isSuperuser: false }, file.id)).toBeNull()
    expect(await loadWishFile(db, { id: ids.chef, isSuperuser: true }, file.id)).not.toBeNull()
    expect(await find(a.id)).toMatchObject({ by: `${tag}-muster`, priority: 'mid', assignees: [] })
  })

  it('Fehler bringen Browser und Bildschirm mit, andere Arten nicht', async () => {
    const client = {
      ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      viewport: { w: 1280, h: 720 }, screen: { w: 1920, h: 1080 }, dpr: 1.5, touch: false, lang: 'de-DE', dark: true,
    }
    const bug = await submitWish(db, me('probe'), input(`${tag} Knopf tot`, { kind: 'bug', client }))
    const wish = await submitWish(db, me('probe'), input(`${tag} Mit Umgebung`, { client }))
    const broken = await submitWish(db, me('probe'), input(`${tag} Kaputte Umgebung`, { kind: 'bug', client: { ua: 'x' } as never }))
    expect((await find(bug.id)).client).toMatchObject({ viewport: { w: 1280, h: 720 }, summary: 'Chrome 131 · Windows · Fenster 1280 × 720 · Bildschirm 1920 × 1080 @1.5x' })
    expect((await find(wish.id)).client).toBeNull()
    expect((await find(broken.id)).client).toBeNull()
  })

  it('Superuser legen Tickets direkt im Board an: Stand, Priorität, Zuständig, ohne Nachricht', async () => {
    const before = (await loadInbox(db, me('chef'), { readOnly: true })).items.length
    const t = await createTicket(db, me('chef'), { kind: 'bug', title: `${tag} Selbst angelegt`, body: 'Gefunden beim Testen', status: 'planned', priority: 'high', assigneeIds: [ids.chef] })
    expect(t.key).toMatch(/^BUG-\d+$/)
    expect(await find(t.id)).toMatchObject({ status: 'planned', priority: 'high', assignees: [{ id: ids.chef }], by: `${tag}-chef`, client: null })
    expect((await find(t.id)).entries.map(e => [e.internal, e.body])).toEqual([[true, `Im Ticket-Board angelegt · Zuständig: ${tag}-chef`]])
    expect((await myWishes(db, ids.chef)).some(w => w.id === t.id)).toBe(true)
    expect((await loadInbox(db, me('chef'), { readOnly: true })).items.length).toBe(before)
    await expect(createTicket(db, me('chef'), { kind: 'wish', title: `${tag} Fremd zuständig`, body: 'x', assigneeIds: [ids.probe] })).rejects.toMatchObject({ status: 400 })
  })

  it('Unbekannte Dateitypen werden abgelehnt', async () => {
    await expect(uploadWishFile(db, me('muster'), { name: 'x.exe', base64: Buffer.from([0x4d, 0x5a, 0, 1]).toString('base64') })).rejects.toMatchObject({ status: 400 })
  })

  it('Seite nur aus dem Portal, sonst verworfen', () => {
    expect(input('Titel', { page: 'https://example.com' }).page).toBe('')
    expect(input('Titel', { page: '/portal/profil?tab=akte' }).page).toBe('/portal/profil?tab=akte')
    expect(() => input('ab')).toThrow()
  })

  it('Stand + Kommentar in einem Speichern: genau eine Nachricht; Internes benachrichtigt nicht', async () => {
    const [w] = await myWishes(db, ids.muster)
    const r1 = await updateWish(db, me('chef'), w!.id, upd({ priority: 'high', assigneeIds: [ids.chef], comment: 'intern', internal: true, pulls: [4711] }))
    expect(r1).toMatchObject({ changed: true, notified: false })
    expect((await loadInbox(db, me('muster'))).items).toHaveLength(0)

    const r2 = await updateWish(db, me('chef'), w!.id, upd({ status: 'planned', comment: 'Kommt mit dem nächsten Update.' }))
    expect(r2).toMatchObject({ changed: true, notified: true })
    const inbox = await loadInbox(db, me('muster'))
    expect(inbox.items.map(i => [i.title, i.link])).toEqual([[`${w!.key} „${tag} Kalender“: Eingeplant`, `/portal/feedback#${w!.key}`]])
    expect(inbox.items[0]!.body).toContain('Kommt mit dem nächsten Update.')

    // Person sieht Stand und Kommentar, aber nichts Internes und keine PR-Nummer
    const [after] = await myWishes(db, ids.muster)
    expect(after!.status).toBe('planned')
    const text = after!.entries.map(e => e.body).join('\n')
    expect(text).toContain('Kommt mit dem nächsten Update.')
    expect(text).not.toContain('intern')
    expect(text).not.toContain('4711')
    expect(JSON.stringify(after)).not.toContain('4711')

    const full = await find(w!.id)
    expect(full).toMatchObject({ priority: 'high', assignees: [{ id: ids.chef }], statusChangedBy: `${tag}-chef` })
    expect(full.pulls.map(p => p.number)).toEqual([4711])
    expect(full.entries.some(e => e.internal && e.body === 'intern')).toBe(true)

    // Nichts geändert: keine weitere Nachricht
    expect(await updateWish(db, me('chef'), w!.id, upd({ status: 'planned' }))).toMatchObject({ changed: false, notified: false })
    // Verschieben ohne „benachrichtigen“
    expect(await updateWish(db, me('chef'), w!.id, upd({ status: 'progress', notify: false }))).toMatchObject({ changed: true, notified: false })
    expect((await loadInbox(db, me('muster'))).items).toHaveLength(1)
  })

  it('Art ändern gibt eine neue Nummer, die alte bleibt auffindbar', async () => {
    const [w] = await myWishes(db, ids.muster)
    const res = await updateWish(db, me('chef'), w!.id, upd({ kind: 'bug', notify: false }))
    expect(res.key).toMatch(/^BUG-\d+$/)
    const full = await find(w!.id)
    expect(full).toMatchObject({ key: res.key, formerKey: w!.key, kind: 'bug' })
  })

  it('Nachfrage der Person meldet sich bei der zuständigen Person und markiert das Ticket', async () => {
    const [w] = await myWishes(db, ids.muster)
    await replyToWish(db, me('muster'), w!.id, ReplyInput.parse({ body: 'Gilt auch für die Liste.' }))
    expect(await find(w!.id)).toMatchObject({ memberReplied: true })
    const inbox = await loadInbox(db, me('chef'))
    expect(inbox.items.some(i => i.title.includes('Nachfrage von') && i.link === `/entwickler/tickets?t=${w!.key}`)).toBe(true)
    // fremdes Ticket: nicht gefunden
    await expect(replyToWish(db, me('probe'), w!.id, ReplyInput.parse({ body: 'x' }))).rejects.toMatchObject({ status: 404 })
    // abgeschlossen: keine Nachfrage mehr
    await updateWish(db, me('chef'), w!.id, upd({ status: 'done', notify: false }))
    expect((await myWishes(db, ids.muster))[0]!.canReply).toBe(false)
    await expect(replyToWish(db, me('muster'), w!.id, ReplyInput.parse({ body: 'noch was' }))).rejects.toMatchObject({ status: 400 })
  })

  it('eigene Kommentare nachträglich ändern: Board für Superuser, offene Nachfragen für die Person', async () => {
    const { id } = await submitWish(db, me('muster'), input(`${tag} Bearbeiten`))
    await updateWish(db, me('chef'), id, upd({ status: 'planned', comment: 'Antwrot mit Tippfehler', internal: false }))
    await updateWish(db, me('chef'), id, upd({ comment: 'Interne Notz', internal: true }))
    await replyToWish(db, me('muster'), id, ReplyInput.parse({ body: 'Nachfarge' }))
    const entries = (await find(id)).entries.filter(e => e.type === 'comment')
    const [pub, note, ask] = entries
    const ev = (await find(id)).entries.find(e => e.type === 'event')
    const body = (b: string) => EditEntryInput.parse({ body: b })
    const inboxBefore = (await loadInbox(db, me('muster'), { readOnly: true })).items.length

    expect(await editWishEntry(db, me('chef'), id, pub!.id, body('Antwort ohne Tippfehler'), { board: true })).toEqual({ ok: true, changed: true })
    expect(await editWishEntry(db, me('chef'), id, note!.id, body('  Interne Notiz  '), { board: true })).toEqual({ ok: true, changed: true })
    // gleicher Text: nichts passiert, kein „bearbeitet“
    expect(await editWishEntry(db, me('chef'), id, note!.id, body('Interne Notiz'), { board: true })).toEqual({ ok: true, changed: false })
    const after = (await find(id)).entries
    expect(after.find(e => e.id === pub!.id)).toMatchObject({ body: 'Antwort ohne Tippfehler', authorId: ids.chef })
    expect(after.find(e => e.id === pub!.id)!.editedAt).not.toBeNull()
    expect(after.find(e => e.id === note!.id)).toMatchObject({ body: 'Interne Notiz', internal: true })
    // die Person sieht den neuen Text mit „bearbeitet“, aber keine neue Glocke
    const mine = (await myWishes(db, ids.muster)).find(w => w.id === id)!
    expect(mine.entries.find(e => e.id === pub!.id)).toMatchObject({ body: 'Antwort ohne Tippfehler' })
    expect(mine.entries.find(e => e.id === pub!.id)!.editedAt).not.toBeNull()
    expect((await loadInbox(db, me('muster'), { readOnly: true })).items.length).toBe(inboxBefore)

    // fremde Kommentare und Ereignisse nicht, auch nicht für Superuser
    await expect(editWishEntry(db, me('chef'), id, ask!.id, body('x'), { board: true })).rejects.toMatchObject({ status: 403 })
    await expect(editWishEntry(db, me('chef'), id, ev!.id, body('x'), { board: true })).rejects.toMatchObject({ status: 400 })
    await expect(editWishEntry(db, me('chef'), id + 999999, pub!.id, body('x'), { board: true })).rejects.toMatchObject({ status: 404 })
    expect(() => body('   ')).toThrow()

    // die Person: nur eigene Nachfragen, nur solange offen
    expect(await editWishEntry(db, me('muster'), id, ask!.id, body('Nachfrage'), { board: false })).toMatchObject({ changed: true })
    await expect(editWishEntry(db, me('muster'), id, pub!.id, body('x'), { board: false })).rejects.toMatchObject({ status: 403 })
    await expect(editWishEntry(db, me('probe'), id, ask!.id, body('x'), { board: false })).rejects.toMatchObject({ status: 403 })
    await updateWish(db, me('chef'), id, upd({ status: 'done', notify: false }))
    await expect(editWishEntry(db, me('muster'), id, ask!.id, body('später'), { board: false })).rejects.toMatchObject({ status: 400 })

    // neu @Erwähnte bekommen eine Glocke, schon Erwähnte nicht noch einmal
    const helper = (await db.insert(s.member).values({ callsign: `${tag}-helfer`, isSuperuser: true }))[0].insertId
    try {
      const count = async () => (await loadInbox(db, { id: helper, callsign: `${tag}-helfer` }, { readOnly: true })).items.length
      await editWishEntry(db, me('chef'), id, note!.id, body(`Schau mal @${tag}-helfer`), { board: true })
      expect(await count()).toBe(1)
      await editWishEntry(db, me('chef'), id, note!.id, body(`Schau bitte mal @${tag}-helfer`), { board: true })
      expect(await count()).toBe(1)
    }
    finally {
      const r = await db.select({ id: s.notificationReceipt.notificationId }).from(s.notificationReceipt).where(eq(s.notificationReceipt.memberId, helper))
      if (r.length) await db.delete(s.notification).where(inArray(s.notification.id, r.map(x => x.id)))
      await db.delete(s.member).where(eq(s.member.id, helper))
    }
  })

  it('eigene Einreichung bearbeiten benachrichtigt nicht; Löschen', async () => {
    const { id } = await submitWish(db, me('chef'), input(`${tag} Eigenes`))
    expect(await updateWish(db, me('chef'), id, upd({ status: 'done' }))).toMatchObject({ changed: true, notified: false })
    const { key } = (await find(id))
    await deleteWish(db, id)
    await expect(deleteWish(db, id)).rejects.toMatchObject({ status: 404 })
    // Die Nummer wird nicht neu vergeben
    const again = await submitWish(db, me('chef'), input(`${tag} Danach`))
    expect(Number(again.key.split('-')[1])).toBeGreaterThan(Number(key.split('-')[1]))
    await deleteWish(db, again.id)
    await expect(updateWish(db, me('chef'), id, upd({ status: 'done' }))).rejects.toMatchObject({ status: 404 })
  })

  it('keine Mengen-Limits: viele Einreichungen, Dateien und Nachfragen am Stück', async () => {
    for (let i = 0; i < 25; i++) await submitWish(db, me('probe'), input(`${tag} Nr ${i}`))
    const up = async () => (await uploadWishFile(db, me('probe'), { name: 'bild.png', base64: PNG.toString('base64') })).id
    const fileIds: number[] = []
    for (let i = 0; i < 25; i++) fileIds.push(await up())
    const { id } = await submitWish(db, me('probe'), input(`${tag} Viele Dateien`, { fileIds }))
    expect((await find(id)).files).toHaveLength(25)
    for (let i = 0; i < 35; i++) await replyToWish(db, me('probe'), id, ReplyInput.parse({ body: `Nachtrag ${i}`, fileIds: i < 3 ? [await up()] : [] }))
    expect((await find(id)).files).toHaveLength(28)
    await db.delete(s.portalWish).where(eq(s.portalWish.memberId, ids.probe))
  })
})

// 02 Deploy: Tickets beim Anlegen des Deploy-PRs schließen oder bearbeiten. Hier und nicht in einer eigenen Datei,
// weil Dateien parallel laufen und der erste Test oben neue Tickets zählt.
describe.skipIf(!url)('Deploy: Tickets verbinden (MySQL)', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `dt${Date.now().toString(36)}`
  const ids = { chef: 0, muster: 0 }
  const me = (k: keyof typeof ids) => ({ id: ids[k], callsign: `${tag}-${k}` })
  const submit = (title: string, kind: 'wish' | 'bug' = 'wish') => submitWish(db, me('muster'), SubmitInput.parse({ kind, title: `${tag} ${title}`, body: 'Beschreibung' }))
  const t = (x: Partial<DeployTicketInput> & { id: number }) => DeployTicketInput.parse({ mode: 'close', ...x })
  const wish = async (id: number) => (await db.select().from(s.portalWish).where(eq(s.portalWish.id, id)))[0]!
  const pullsOf = async (id: number) => (await db.select().from(s.portalWishPull).where(eq(s.portalWishPull.wishId, id))).map(p => p.number).sort((a, b) => a - b)

  beforeAll(async () => {
    for (const k of Object.keys(ids) as (keyof typeof ids)[]) {
      ids[k] = (await db.insert(s.member).values({ callsign: `${tag}-${k}`, isSuperuser: k === 'chef' }))[0].insertId
    }
  })

  afterAll(async () => {
    const mine = await db.select({ id: s.notificationReceipt.notificationId }).from(s.notificationReceipt).where(inArray(s.notificationReceipt.memberId, Object.values(ids)))
    if (mine.length) await db.delete(s.notification).where(inArray(s.notification.id, mine.map(r => r.id)))
    await db.delete(s.portalWish).where(inArray(s.portalWish.memberId, Object.values(ids)))
    await db.delete(s.member).where(inArray(s.member.id, Object.values(ids)))
    await pool.end()
  })

  it('Liste offener Tickets mit verknüpften PRs; Prüfung vor dem Anlegen', async () => {
    const a = await submit('Kalender')
    const b = await submit('Absturz', 'bug')
    await updateWish(db, me('chef'), a.id, UpdateInput.parse({ pulls: [301] }))
    await updateWish(db, me('chef'), b.id, UpdateInput.parse({ status: 'declined' }))
    const list = await loadDeployTickets(db)
    expect(list.find(x => x.id === a.id)).toMatchObject({ key: a.key, status: 'new', pulls: [301] })
    expect(list.some(x => x.id === b.id)).toBe(false)

    const deploy = [301, 302]
    await expect(checkDeployTickets(db, [t({ id: a.id, pulls: [] })], deploy)).rejects.toMatchObject({ status: 400 })
    await expect(checkDeployTickets(db, [t({ id: a.id, pulls: [999] })], deploy)).rejects.toThrow('gehört nicht zu diesem Deploy')
    await expect(checkDeployTickets(db, [t({ id: b.id, pulls: [301] })], deploy)).rejects.toMatchObject({ status: 409 })
    await expect(checkDeployTickets(db, [t({ id: a.id, pulls: [301] }), t({ id: a.id, pulls: [302] })], deploy)).rejects.toThrow('doppelt')
    expect(await checkDeployTickets(db, [t({ id: a.id, pulls: [301] })], deploy)).toEqual([{ id: a.id, key: a.key, mode: 'close' }])
  })

  it('„Schließt“ verknüpft die PRs und schaltet automatisch umsetzen an, ohne Nachricht', async () => {
    const w = await submit('Liste sortieren')
    await updateWish(db, me('chef'), w.id, UpdateInput.parse({ pulls: [200] }))
    await linkDeployTicket(db, me('chef'), t({ id: w.id, pulls: [401, 402] }), 77)
    expect(await pullsOf(w.id)).toEqual([200, 401, 402])
    expect(await wish(w.id)).toMatchObject({ status: 'new', autoDone: true })
    const log = await db.select().from(s.portalWishEntry).where(eq(s.portalWishEntry.wishId, w.id))
    expect(log.some(e => e.internal && e.body.includes('Deploy #77: schließt das Ticket, sobald #401, #402 live sind'))).toBe(true)
    expect((await loadInbox(db, me('muster'))).items.filter(i => i.title.includes(w.key))).toHaveLength(0)
  })

  it('„Bearbeitet“ setzt Neu auf In Arbeit (eine Nachricht), lässt In Arbeit in Ruhe', async () => {
    const w = await submit('Karte zoomen')
    await linkDeployTicket(db, me('chef'), t({ id: w.id, mode: 'work', pulls: [501] }), 78)
    expect(await wish(w.id)).toMatchObject({ status: 'progress', autoDone: false })
    expect(await pullsOf(w.id)).toEqual([501])
    expect((await loadInbox(db, me('muster'))).items.filter(i => i.title.includes(w.key))).toHaveLength(1)

    await linkDeployTicket(db, me('chef'), t({ id: w.id, mode: 'work', pulls: [] }), 79)
    expect(await wish(w.id)).toMatchObject({ status: 'progress' })
    expect((await loadInbox(db, me('muster'))).items.filter(i => i.title.includes(w.key))).toHaveLength(1)
  })
})
