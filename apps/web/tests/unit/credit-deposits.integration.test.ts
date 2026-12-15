/**
 * Festgeld (FED-13) gegen MySQL: Anlegen sperrt per Vormerkung (Kontostand bleibt, verfügbar sinkt), Grenzen, vorzeitig
 * Auflösen mit Gebühr, Auszahlung am Fälligkeitstag mit Zinsbuchung und Glocke, automatische Neuanlage, Kontoauszug und
 * Übersicht im Adminpanel. Ohne DATABASE_URL übersprungen. Nur erfundene Namen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { and, createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { addCalendarDays, berlinDate, CREDITS_SETTING, DEFAULT_CREDITS_CONFIG, DEFAULT_DEPOSIT_SETTINGS, DEPOSIT_SETTING } from '@eudef/domain'
import { adminDepositView, createDeposit, depositView, endDeposit, runDeposits, saveDepositSettings } from '../../server/lib/credit-deposits.ts'
import { book, creditsStatement, creditsSummary, saveCreditsSettings, verifyBalances } from '../../server/lib/credits.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Festgeld gegen MySQL', { timeout: 60_000 }, () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `fg${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const saved: Record<string, unknown> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const actor = () => ({ id: ids.admin!, callsign: `${tag}-Admin`, isSuperuser: true })
  const expectError = async (p: Promise<unknown>, status: number, text?: string) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
    if (text) expect((e as ServiceError).message).toContain(text)
  }
  const settings = { ...DEFAULT_DEPOSIT_SETTINGS, enabled: true, link: { ...DEFAULT_DEPOSIT_SETTINGS.link, source: 'none' as const } }

  beforeAll(async () => {
    for (const k of [CREDITS_SETTING, DEPOSIT_SETTING]) saved[k] = (await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, k)))[0]?.value
    ids.career = await insertId(db.insert(s.career).values({ name: `${tag} Laufbahn` }))
    ids.group = await insertId(db.insert(s.rankGroup).values({ key: tag.slice(0, 16), name: `${tag} Gruppe`, color: '#888888' }))
    ids.track = await insertId(db.insert(s.rankTrack).values({ code: tag.slice(-4), name: `${tag} Track`, careerId: ids.career }))
    ids.rank = await insertId(db.insert(s.rank).values({ trackId: ids.track, groupId: ids.group, name: `${tag} Jäger`, sort: 1 }))
    ids.admin = await insertId(db.insert(s.member).values({ callsign: `${tag}-Admin`, isSuperuser: true }))
    ids.saver = await insertId(db.insert(s.member).values({ callsign: `${tag}-Sparer`, careerId: ids.career, rankId: ids.rank }))
    await saveCreditsSettings(db, actor(), { enabled: true, minRankId: ids.rank!, config: DEFAULT_CREDITS_CONFIG })
    await book(db, { memberId: ids.saver!, amount: 1840, source: 'manual', note: 'Startguthaben' })
  })

  afterAll(async () => {
    await db.delete(s.notification).where(like(s.notification.dedupeKey, 'deposit-due:%'))
    for (const k of [CREDITS_SETTING, DEPOSIT_SETTING]) {
      await db.delete(s.setting).where(eq(s.setting.key, k))
      if (saved[k] !== undefined) await db.insert(s.setting).values({ key: k, value: saved[k] as Record<string, unknown> })
    }
    await db.delete(s.member).where(inArray(s.member.id, [ids.admin!, ids.saver!]))
    await db.delete(s.rank).where(eq(s.rank.trackId, ids.track!))
    await db.delete(s.rankTrack).where(eq(s.rankTrack.id, ids.track!))
    await db.delete(s.rankGroup).where(eq(s.rankGroup.id, ids.group!))
    await db.delete(s.career).where(eq(s.career.id, ids.career!))
    await verifyBalances(db)
    await pool.end()
  })

  it('aus: niemand kann anlegen, kein Reiter', async () => {
    await expectError(createDeposit(db, ids.saver!, { amount: 500, days: 30, renew: false }), 400, 'ausgeschaltet')
    expect((await creditsSummary(db, ids.saver!)).deposits).toBe(false)
  })

  it('Anlegen sperrt: Kontostand bleibt, verfügbar sinkt; Grenzen greifen', async () => {
    await saveDepositSettings(db, actor(), settings)
    const d = await createDeposit(db, ids.saver!, { amount: 500, days: 30, renew: false })
    expect(d).toMatchObject({ amount: 500, days: 30, pct: 3, interest: 15, dueOn: addCalendarDays(berlinDate(new Date()), 30) })
    expect(await creditsSummary(db, ids.saver!)).toMatchObject({ balance: 1840, held: 500, available: 1340, deposits: true })
    await expectError(createDeposit(db, ids.saver!, { amount: 50, days: 30, renew: false }), 400, 'Mindestens 100')
    await expectError(createDeposit(db, ids.saver!, { amount: 1600, days: 30, renew: false }), 400, 'nur 1.340')
    await saveDepositSettings(db, actor(), { ...settings, maxTotal: 1000 })
    await expectError(createDeposit(db, ids.saver!, { amount: 600, days: 30, renew: false }), 400, 'noch 500 möglich')
    await saveDepositSettings(db, actor(), { ...settings, maxCount: 1 })
    await expectError(createDeposit(db, ids.saver!, { amount: 100, days: 30, renew: false }), 400, 'Höchstens 1 Anlage gleichzeitig')
    await saveDepositSettings(db, actor(), settings)
    await expectError(createDeposit(db, ids.saver!, { amount: 100, days: 31, renew: false }), 400, 'Laufzeit')
    const st = await creditsStatement(db, ids.saver!)
    expect(st).toMatchObject({ deposit: 500, depositOpen: 1, depositCount: 1 })
    expect(st.holds).toHaveLength(0)
    expect(st.starts).toHaveLength(1)
    expect(st.sources).toContain('deposit')
    const view = await depositView(db, ids.saver!)
    expect(view.summary).toMatchObject({ available: 1340, running: 500, count: 1, expected: 15, maxAmount: 1340 })
    expect(view.open[0]).toMatchObject({ earlyFee: 50 })
    const admin = await adminDepositView(db)
    expect(admin.overview).toMatchObject({ total: 500, count: 1, members: 1, interest: 15 })
  })

  it('Vorzeitig auflösen: Gebühr als Buchung, Zinsen verfallen; bei „nicht möglich“ gesperrt', async () => {
    const [open] = await db.select().from(s.creditDeposit).where(and(eq(s.creditDeposit.memberId, ids.saver!), eq(s.creditDeposit.status, 'open')))
    await saveDepositSettings(db, actor(), { ...settings, early: 'no' })
    await expectError(endDeposit(db, ids.saver!, open!.id), 409, 'nicht vorzeitig')
    await saveDepositSettings(db, actor(), settings)
    await expectError(endDeposit(db, ids.admin!, open!.id), 404)
    expect(await endDeposit(db, ids.saver!, open!.id)).toMatchObject({ returned: 450, fee: 50 })
    expect(await creditsSummary(db, ids.saver!)).toMatchObject({ balance: 1790, held: 0, available: 1790 })
    await expectError(endDeposit(db, ids.saver!, open!.id), 409, 'schon beendet')
    const [fee] = await db.select().from(s.creditEntry).where(and(eq(s.creditEntry.memberId, ids.saver!), eq(s.creditEntry.source, 'deposit')))
    expect(fee).toMatchObject({ amount: -50, reason: 'Gebühr 10 %, Zinsen verfallen' })
  })

  it('Fälligkeit: Zinsen gebucht, Sperre frei, Glocke; automatische Neuanlage mit Betrag + Zinsen', async () => {
    const a = await createDeposit(db, ids.saver!, { amount: 300, days: 14, renew: false })
    const b = await createDeposit(db, ids.saver!, { amount: 1000, days: 7, renew: true })
    expect(await runDeposits(db)).toMatchObject({ paid: 0 })
    // Am Fälligkeitstag von b (7 Tage) läuft nur b aus, a erst nach 14 Tagen
    const day7 = new Date(Date.now() + 7 * 86_400_000)
    expect(await runDeposits(db, day7)).toMatchObject({ paid: 1, renewed: 1, interest: 5 })
    const rows = await db.select().from(s.creditDeposit).where(eq(s.creditDeposit.memberId, ids.saver!))
    expect(rows.find(r => r.id === b.id)).toMatchObject({ status: 'paid' })
    expect(rows.find(r => r.prevId === b.id)).toMatchObject({ status: 'open', amount: 1005, days: 7, renew: true })
    expect(await creditsSummary(db, ids.saver!)).toMatchObject({ balance: 1795, held: 300 + 1005 })
    const [note] = await db.select().from(s.notification).where(eq(s.notification.dedupeKey, `deposit-due:${b.id}`))
    expect(note?.title).toContain('Festgeld fällig')
    expect(note?.body).toContain('Neu angelegt: 1.005')
    // Zweimal laufen bucht nichts doppelt
    expect(await runDeposits(db, day7)).toMatchObject({ paid: 0 })
    const day14 = new Date(Date.now() + 14 * 86_400_000)
    const res = await runDeposits(db, day14)
    expect(res.paid).toBe(2)
    expect(rows.find(r => r.id === a.id)).toBeTruthy()
    const done = await depositView(db, ids.saver!)
    expect(done.done.find(d => d.id === a.id)).toMatchObject({ status: 'paid', interest: 4 })
  })
})
