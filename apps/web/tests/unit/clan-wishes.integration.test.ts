/**
 * Wunschwand (WUN-51) gegen eine echte MySQL. Ohne DATABASE_URL übersprungen. Erfundene Personen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { loadInbox } from '../../server/lib/notifications.ts'
import { clanWishAction, clanWishAdmin, clanWishTop, clanWishWall, createClanWish, saveClanWishSettings } from '../../server/lib/clan-wishes.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Wunschwand gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `cw${Date.now().toString(36)}`
  const ids: Record<'chef' | 'muster' | 'probe' | 'test', number> = { chef: 0, muster: 0, probe: 0, test: 0 }
  const who = (k: keyof typeof ids) => ({ id: ids[k], callsign: `${tag}-${k}`, permissions: [] as string[], isSuperuser: k === 'chef' })
  const inbox = async (k: keyof typeof ids) => (await loadInbox(db, who(k), { readOnly: true })).items.filter(i => i.link?.startsWith('/portal/wunschwand'))
  const find = async (k: keyof typeof ids, id: number) => (await clanWishWall(db, who(k))).wishes.find(w => w.id === id)

  beforeAll(async () => {
    for (const k of Object.keys(ids) as (keyof typeof ids)[]) {
      ids[k] = (await db.insert(s.member).values({ callsign: `${tag}-${k}`, isSuperuser: k === 'chef' }))[0].insertId
    }
    await saveClanWishSettings(db, who('chef'), { comments: true, anonymous: true, perDay: 3, topics: [{ id: 'server', name: 'Server' }] })
  })

  afterAll(async () => {
    const all = Object.values(ids)
    const mine = await db.select({ id: s.notificationReceipt.notificationId }).from(s.notificationReceipt).where(inArray(s.notificationReceipt.memberId, all))
    if (mine.length) await db.delete(s.notification).where(inArray(s.notification.id, mine.map(r => r.id)))
    await db.delete(s.clanWish).where(inArray(s.clanWish.authorId, all))
    await db.delete(s.portalWish).where(inArray(s.portalWish.memberId, all))
    await db.delete(s.setting).where(eq(s.setting.key, 'clanWishes'))
    await db.delete(s.member).where(inArray(s.member.id, all))
    await pool.end()
  })

  it('Anonym: Mitglieder sehen „Anonym“, Leitung und Absender den Namen; Limit je Tag', async () => {
    const { id } = await createClanWish(db, who('muster'), { text: `${tag} Mehr Nachtmissionen bitte`, topic: 'server', anonymous: true }, new Date(), '')
    expect((await find('probe', id))?.author).toBe('Anonym')
    expect((await find('muster', id))?.author).toBe(`${tag}-muster`)
    expect((await find('chef', id))?.author).toBe(`${tag}-muster`)
    await expect(createClanWish(db, who('muster'), { text: 'kurz' }, new Date(), '')).rejects.toThrow(/mindestens/)
    await expect(createClanWish(db, who('muster'), { text: `${tag} falsches Thema`, topic: 'gibtsnicht' }, new Date(), '')).rejects.toThrow(/Thema/)
    await createClanWish(db, who('muster'), { text: `${tag} Zweiter Wunsch hier` }, new Date(), '')
    await createClanWish(db, who('muster'), { text: `${tag} Dritter Wunsch hier` }, new Date(), '')
    await expect(createClanWish(db, who('muster'), { text: `${tag} Vierter Wunsch hier` }, new Date(), '')).rejects.toThrow(/24 Stunden/)
    expect((await clanWishWall(db, who('muster'))).left).toBe(0)
  })

  it('+1 und Kommentare; eigener Wunsch nicht unterstützbar; Top-Liste nach Stimmen', async () => {
    const { id } = await createClanWish(db, who('probe'), { text: `${tag} Eigenes Trainingsgelände` }, new Date(), '')
    await expect(clanWishAction(db, who('probe'), id, { action: 'vote', on: true })).rejects.toThrow(/Eigene/)
    await clanWishAction(db, who('muster'), id, { action: 'vote', on: true })
    await clanWishAction(db, who('test'), id, { action: 'vote', on: true })
    await clanWishAction(db, who('test'), id, { action: 'vote', on: true })
    expect((await find('test', id))).toMatchObject({ votes: 2, voted: true })
    await clanWishAction(db, who('test'), id, { action: 'comment', text: 'Gerne mit Schießstand' })
    expect((await find('muster', id))?.comments.map(c => c.text)).toEqual(['Gerne mit Schießstand'])
    const top = await clanWishTop(db, who('muster'))
    expect(top.wishes.some(w => w.id === id)).toBe(true)
    expect(top.topics).toEqual([{ id: 'server', name: 'Server' }])

    await saveClanWishSettings(db, who('chef'), { comments: false, anonymous: true, perDay: 3, topics: [{ id: 'server', name: 'Server' }] })
    await expect(clanWishAction(db, who('test'), id, { action: 'comment', text: 'noch einer' })).rejects.toThrow()
    await saveClanWishSettings(db, who('chef'), { comments: true, anonymous: true, perDay: 3, topics: [{ id: 'server', name: 'Server' }] })
  })

  it('Verwalten: nur mit Recht; eine Nachricht je Speichern, Unterstützer nur beim Abschluss', async () => {
    const { id } = await createClanWish(db, who('probe'), { text: `${tag} Mehr Hubschrauber-Missionen` }, new Date(), '')
    await clanWishAction(db, who('muster'), id, { action: 'vote', on: true })
    await expect(clanWishAction(db, who('test'), id, { action: 'manage', status: 'plan', answer: '' })).rejects.toThrow(/verwaltet/)

    const p0 = (await inbox('probe')).length
    const m0 = (await inbox('muster')).length
    await clanWishAction(db, who('chef'), id, { action: 'manage', status: 'plan', answer: 'Kommt im Januar' })
    expect((await inbox('probe')).length).toBe(p0 + 1)
    expect((await inbox('muster')).length).toBe(m0)
    expect(await find('test', id)).toMatchObject({ status: 'plan', answer: 'Kommt im Januar', answeredBy: `${tag}-chef`, editable: false })

    // Recht statt Superuser reicht auch
    await clanWishAction(db, { ...who('test'), permissions: ['wishes.clan'] }, id, { action: 'manage', status: 'done', answer: 'Kommt im Januar' })
    expect((await inbox('probe')).length).toBe(p0 + 2)
    expect((await inbox('muster')).length).toBe(m0 + 1)
  })

  it('Ausblenden, Zusammenführen und als Portal-Ticket übernehmen', async () => {
    const a = await createClanWish(db, who('probe'), { text: `${tag} Ausblenden bitte` }, new Date(), '')
    await clanWishAction(db, who('chef'), a.id, { action: 'hide', reason: 'Doppelt' })
    expect(await find('test', a.id)).toBeUndefined()
    expect((await find('probe', a.id))?.hiddenReason).toBe('Doppelt')
    expect((await clanWishAdmin(db, who('chef'))).wishes.some(w => w.id === a.id && w.hidden)).toBe(true)

    const b = await createClanWish(db, who('test'), { text: `${tag} Ziel des Zusammenführens` }, new Date(), '')
    const c = await createClanWish(db, who('chef'), { text: `${tag} Quelle des Zusammenführens` }, new Date(), '')
    await clanWishAction(db, who('muster'), c.id, { action: 'vote', on: true })
    await clanWishAction(db, who('chef'), c.id, { action: 'merge', intoId: b.id })
    expect(await find('muster', c.id)).toMatchObject({ status: 'merged', mergedIntoId: b.id })
    expect(await find('muster', b.id)).toMatchObject({ votes: 2, voted: true })

    const t = await clanWishAction(db, who('chef'), b.id, { action: 'ticket' })
    expect(t.ticketKey).toMatch(/^WUN-\d+$/)
    expect(await find('test', b.id)).toMatchObject({ status: 'ticket', ticketKey: t.ticketKey })
    const [ticket] = await db.select().from(s.portalWish).where(eq(s.portalWish.memberId, ids.test))
    expect(ticket?.page).toBe('/portal/wunschwand')
    await expect(clanWishAction(db, who('chef'), b.id, { action: 'ticket' })).rejects.toThrow(/Schon/)
  })

  it('Eigenen Wunsch bearbeiten und löschen, solange nichts passiert ist', async () => {
    const { id } = await createClanWish(db, who('test'), { text: `${tag} Tippfehler drinn` }, new Date(), '')
    await clanWishAction(db, who('test'), id, { action: 'edit', text: `${tag} Tippfehler weg` })
    expect(await find('test', id)).toMatchObject({ text: `${tag} Tippfehler weg`, editable: true })
    await expect(clanWishAction(db, who('probe'), id, { action: 'delete' })).rejects.toThrow()
    await clanWishAction(db, who('test'), id, { action: 'delete' })
    expect(await find('test', id)).toBeUndefined()
  })
})
