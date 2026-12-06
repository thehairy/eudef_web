/**
 * Feedback & Wünsche zum Portal gegen eine echte MySQL. Ohne DATABASE_URL übersprungen. Erfundene Personen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { loadInbox } from '../../server/lib/notifications.ts'
import { allWishes, deleteWish, myWishes, newWishCount, SubmitInput, submitWish, updateWish, WISH_DAILY_LIMIT } from '../../server/lib/portal-wishes.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Feedback & Wünsche gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `pw${Date.now().toString(36)}`
  const ids: Record<'chef' | 'muster' | 'probe', number> = { chef: 0, muster: 0, probe: 0 }
  const me = (k: keyof typeof ids) => ({ id: ids[k], callsign: `${tag}-${k}` })
  const input = (title: string, extra: Partial<SubmitInput> = {}) => SubmitInput.parse({ kind: 'wish', title, body: 'Beschreibung', ...extra })

  beforeAll(async () => {
    for (const k of Object.keys(ids) as (keyof typeof ids)[]) {
      ids[k] = (await db.insert(s.member).values({ callsign: `${tag}-${k}` }))[0].insertId
    }
  })

  afterAll(async () => {
    const mine = await db.select({ id: s.notificationReceipt.notificationId }).from(s.notificationReceipt).where(inArray(s.notificationReceipt.memberId, Object.values(ids)))
    if (mine.length) await db.delete(s.notification).where(inArray(s.notification.id, mine.map(r => r.id)))
    await db.delete(s.portalWish).where(inArray(s.portalWish.memberId, Object.values(ids)))
    await db.delete(s.member).where(inArray(s.member.id, Object.values(ids)))
    await pool.end()
  })

  it('Einreichen: eigene Liste ohne interne Notiz, Superuser-Liste mit Namen und Zählern', async () => {
    const before = await newWishCount(db)
    const { id } = await submitWish(db, me('muster'), input(`${tag} Kalender`, { page: '/portal/missionen' }))
    await submitWish(db, me('probe'), input(`${tag} Absturz`, { kind: 'bug' }))
    expect(await newWishCount(db)).toBe(before + 2)

    const mine = await myWishes(db, ids.muster)
    expect(mine.map(w => [w.title, w.status, w.page])).toEqual([[`${tag} Kalender`, 'new', '/portal/missionen']])
    expect(mine[0]).not.toHaveProperty('note')

    const all = await allWishes(db)
    expect(all.wishes.find(w => w.id === id)).toMatchObject({ by: `${tag}-muster`, kind: 'wish', status: 'new', note: null })
    expect(all.counts.new).toBeGreaterThanOrEqual(2)
  })

  it('Seite nur aus dem Portal, sonst verworfen', () => {
    expect(input('Titel', { page: 'https://example.com' }).page).toBe('')
    expect(input('Titel', { page: '/portal/profil?tab=akte' }).page).toBe('/portal/profil?tab=akte')
    expect(() => input('ab')).toThrow()
  })

  it('Stand und Antwort benachrichtigen die Person, die interne Notiz nicht', async () => {
    const [w] = await myWishes(db, ids.muster)
    expect(await updateWish(db, me('chef'), w!.id, { note: 'intern' })).toEqual({ changed: true, notified: false })
    expect((await loadInbox(db, me('muster'))).items).toHaveLength(0)

    expect(await updateWish(db, me('chef'), w!.id, { status: 'planned', reply: 'Kommt mit dem nächsten Update.' })).toEqual({ changed: true, notified: true })
    const inbox = await loadInbox(db, me('muster'))
    expect(inbox.items.map(i => [i.title, i.link])).toEqual([[`Wunsch „${tag} Kalender“: Eingeplant`, `/portal/feedback#w${w!.id}`]])
    expect(inbox.items[0]!.body).toContain('Kommt mit dem nächsten Update.')

    const [after] = await myWishes(db, ids.muster)
    expect(after).toMatchObject({ status: 'planned', reply: 'Kommt mit dem nächsten Update.' })
    expect(after!.statusChangedAt).toBeInstanceOf(Date)
    const full = (await allWishes(db)).wishes.find(x => x.id === w!.id)
    expect(full).toMatchObject({ note: 'intern', statusChangedBy: `${tag}-chef` })

    // Nichts geändert: keine weitere Nachricht
    expect(await updateWish(db, me('chef'), w!.id, { status: 'planned', reply: 'Kommt mit dem nächsten Update.' })).toEqual({ changed: false, notified: false })
  })

  it('eigene Einreichung bearbeiten benachrichtigt nicht; Löschen', async () => {
    const { id } = await submitWish(db, me('chef'), input(`${tag} Eigenes`))
    expect(await updateWish(db, me('chef'), id, { status: 'done' })).toEqual({ changed: true, notified: false })
    await deleteWish(db, id)
    await expect(deleteWish(db, id)).rejects.toMatchObject({ status: 404 })
    await expect(updateWish(db, me('chef'), id, { status: 'done' })).rejects.toMatchObject({ status: 404 })
  })

  it(`höchstens ${WISH_DAILY_LIMIT} Einreichungen je Person in 24 Stunden`, async () => {
    const already = (await myWishes(db, ids.probe)).length
    for (let i = already; i < WISH_DAILY_LIMIT; i++) await submitWish(db, me('probe'), input(`${tag} Nr ${i}`))
    await expect(submitWish(db, me('probe'), input(`${tag} zu viel`))).rejects.toMatchObject({ status: 429 })
    // Am nächsten Tag wieder möglich
    const tomorrow = new Date(Date.now() + 25 * 3600 * 1000)
    await expect(submitWish(db, me('probe'), input(`${tag} morgen`), tomorrow)).resolves.toHaveProperty('id')
    await db.delete(s.portalWish).where(eq(s.portalWish.memberId, ids.probe))
  })
})
