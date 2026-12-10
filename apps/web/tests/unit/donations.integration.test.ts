/**
 * Punkteshop Paket 6, Spenden gegen MySQL: Eingänge eintragen, Mindestbetrag (darunter nach Gebühren), Ziel je Monat,
 * Credits-Bonus als globales Event im Folgemonat (kommt beim Erreichen, fällt beim Löschen weg, solange er nicht
 * begonnen hat), Nennung nur mit Zustimmung, öffentliches Ziel nur mit Ort „Startseite“. Rechnet in einem Monat weit in
 * der Zukunft, damit echte Spenden nicht zählen; räumt nur eigene Events aus den Credits-Regeln. Nur erfundene Namen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { CREDITS_SETTING, DONATIONS_SETTING, normalizeCreditsSettings } from '@eudef/domain'
import { loadCreditsSettings } from '../../server/lib/credits.ts'
import {
  deleteDonation, donationsAdmin, donationsView, publicDonationGoal, saveDonation, saveDonationSettings, setDonationNamed,
} from '../../server/lib/donations.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Spenden gegen MySQL', { timeout: 60_000 }, () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `dn${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const actor = () => ({ id: ids.admin!, callsign: `${tag}-Admin`, isSuperuser: true })
  const expectError = async (p: Promise<unknown>, status: number, text?: string) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
    if (text) expect((e as ServiceError).message).toContain(text)
  }
  // Ein Monat, den sonst niemand benutzt
  const march = new Date('2031-03-15T12:00:00Z')
  const april = new Date('2031-04-02T12:00:00Z')
  let saved: unknown
  const base = { fee: 0, method: 'paypal' as const, reference: '', named: false, note: tag }
  const donationEvents = async () => (await loadCreditsSettings(db)).config.events.filter(e => e.id.startsWith('spende-2031'))

  beforeAll(async () => {
    saved = (await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, DONATIONS_SETTING)))[0]?.value
    ids.admin = await insertId(db.insert(s.member).values({ callsign: `${tag}-Admin`, isSuperuser: true }))
    ids.a = await insertId(db.insert(s.member).values({ callsign: `${tag}-Spender` }))
    ids.b = await insertId(db.insert(s.member).values({ callsign: `${tag}-Andere` }))
  })

  afterAll(async () => {
    await db.delete(s.donation).where(eq(s.donation.note, tag))
    await db.delete(s.setting).where(eq(s.setting.key, DONATIONS_SETTING))
    if (saved !== undefined) await db.insert(s.setting).values({ key: DONATIONS_SETTING, value: saved as Record<string, unknown> })
    // Nur die eigenen Bonus-Events aus den Credits-Regeln nehmen
    const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, CREDITS_SETTING))
    if (row) {
      const cur = normalizeCreditsSettings(row.value)
      const events = cur.config.events.filter(e => !e.id.startsWith('spende-2031'))
      if (events.length !== cur.config.events.length) {
        await db.update(s.setting).set({ value: { ...cur, config: { ...cur.config, events } } }).where(eq(s.setting.key, CREDITS_SETTING))
      }
    }
    await db.delete(s.member).where(inArray(s.member.id, [ids.admin!, ids.a!, ids.b!]))
    await pool.end()
  })

  it('Einstellungen: Empfänger und Knopf sind Pflicht, sobald Spenden an sind', async () => {
    await expectError(saveDonationSettings(db, actor(), { enabled: true, recipient: '', buttons: [] }, march), 400, 'Geld bekommt')
    await saveDonationSettings(db, actor(), {
      enabled: true, recipient: 'Erfundene Kasse', buttons: [{ label: '5 €', url: 'https://www.paypal.me/erfunden/5' }],
      places: { dashboard: true, shop: true, landing: false }, goal: { period: 'month', amount: 5000, overrides: {} }, minAmount: 500,
      fee: { pct: 2.49, fixed: 35 }, bonus: { enabled: true, factor: 200, types: [] }, publicSum: true, showNames: true,
    }, march)
  })

  it('Ziel: Mindestbetrag, Bonus beim Erreichen, Nennung mit Zustimmung', async () => {
    ids.d1 = (await saveDonation(db, actor(), null, { ...base, memberId: ids.a!, amount: 3000, fee: 110, receivedOn: '2031-03-02', reference: `${tag}-1` }, march)).id
    // unter dem Mindestbetrag: zählt nach Gebühren
    ids.d2 = (await saveDonation(db, actor(), null, { ...base, memberId: ids.b!, amount: 400, fee: 45, receivedOn: '2031-03-03' }, march)).id
    expect(await donationEvents()).toEqual([])
    let view = await donationsView(db, ids.a!, march)
    expect(view.goal).toMatchObject({ label: 'März 2031', goal: 5000, counted: 3355, reached: false, donors: [] })
    expect(view.mine).toHaveLength(1)
    expect(view.mine[0]).toMatchObject({ amount: 3000, counted: 3000, named: false })
    // Doppelte Referenz
    await expectError(saveDonation(db, actor(), null, { ...base, memberId: ids.a!, amount: 100, receivedOn: '2031-03-04', reference: `${tag}-1` }, march), 409)
    // Datum in der Zukunft
    await expectError(saveDonation(db, actor(), null, { ...base, memberId: ids.a!, amount: 100, receivedOn: '2031-03-16' }, march), 400, 'Zukunft')

    // Nicht zugeordnete Spende erreicht das Ziel: Bonus im April
    const res = await saveDonation(db, actor(), null, { ...base, memberId: null, amount: 2000, fee: 85, receivedOn: '2031-03-10' }, march)
    ids.d3 = res.id
    expect(res.bonus).toBe(true)
    expect(await donationEvents()).toEqual([{ id: 'spende-2031-03', title: 'Spendenziel März 2031', from: '2031-04-01', to: '2031-04-30', factor: 200, types: [] }])
    view = await donationsView(db, ids.a!, march)
    expect(view.goal).toMatchObject({ counted: 5355, pct: 107, reached: true, bonus: { factor: 200, active: null, planned: { from: '2031-04-01' } } })

    // Zustimmung zur Nennung ändert nur das Mitglied selbst
    await expectError(setDonationNamed(db, ids.b!, ids.d1, true), 404)
    await setDonationNamed(db, ids.a!, ids.d1, true)
    expect((await donationsView(db, ids.b!, march)).goal?.donors).toEqual([`${tag}-Spender`])

    // Öffentlich nur mit Ort Startseite
    expect(await publicDonationGoal(db, march)).toBeNull()
    await saveDonationSettings(db, actor(), { places: { dashboard: true, shop: true, landing: true } }, march)
    expect(await publicDonationGoal(db, march)).toEqual({ label: 'März 2031', goal: 5000, counted: 5355, pct: 107, reached: true })

    const admin = await donationsAdmin(db, { period: '2031-03' }, march)
    expect(admin.donations.filter(d => d.note === tag)).toHaveLength(3)
    expect(admin.periods.find(p => p.key === '2031-03')).toMatchObject({ counted: 5355, reached: true })
  })

  it('Bonus: fällt vor Beginn weg, bleibt nach Beginn', async () => {
    // Ziel nicht mehr erreicht, Bonus hat noch nicht begonnen
    await deleteDonation(db, actor(), ids.d3!, march)
    expect(await donationEvents()).toEqual([])
    // Wieder erreicht, dann im April gelöscht: der laufende Bonus bleibt
    ids.d4 = (await saveDonation(db, actor(), null, { ...base, memberId: ids.a!, amount: 2500, receivedOn: '2031-03-14' }, march)).id
    expect((await donationEvents()).map(e => e.id)).toEqual(['spende-2031-03'])
    await deleteDonation(db, actor(), ids.d4, april)
    expect((await donationEvents()).map(e => e.id)).toEqual(['spende-2031-03'])
    expect((await donationsView(db, ids.a!, april)).goal?.bonus).toMatchObject({ active: { to: '2031-04-30' } })
    // Kopplung aus: nichts Neues mehr
    await saveDonationSettings(db, actor(), { bonus: { enabled: false, factor: 200, types: [] } }, april)
    ids.d5 = (await saveDonation(db, actor(), null, { ...base, memberId: ids.a!, amount: 9000, receivedOn: '2031-04-01' }, april)).id
    expect((await donationEvents()).map(e => e.id)).toEqual(['spende-2031-03'])
  })
})
