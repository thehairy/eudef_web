/**
 * Kalender zur Missionsvorplanung (WUN-49) gegen eine echte MySQL. Ohne DATABASE_URL übersprungen. Erfundene Personen,
 * Termine im Jahr 2031 (fester „heute“-Zeitpunkt), damit echte Missionen nicht stören.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { loadInbox } from '../../server/lib/notifications.ts'
import { createPlan, loadCalendar, loadCalendarSettings, planAction, saveBlock, saveCalendarSettings } from '../../server/lib/mission-calendar.ts'

const url = process.env.DATABASE_URL
const NOW = new Date('2031-03-01T10:00:00Z')

describe.skipIf(!url)('Kalender zur Missionsvorplanung gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `kal${Date.now().toString(36)}`
  const ids: Record<'leitung' | 'muster' | 'probe' | 'rekrut', number> = { leitung: 0, muster: 0, probe: 0, rekrut: 0 }
  const PERMS: Record<keyof typeof ids, string[]> = { leitung: ['mission.plan', 'mission.create'], muster: ['mission.create'], probe: ['mission.create'], rekrut: [] }
  const who = (k: keyof typeof ids) => ({ id: ids[k], callsign: `${tag}-${k}`, permissions: PERMS[k], isSuperuser: k === 'leitung' })
  const fields = (k: keyof typeof ids, title: string) => ({ type: 'main_event' as const, title: `${tag} ${title}`, mainZeusId: ids[k], builderId: null, mapId: null, mapName: 'Testkarte', loadoutId: null, comment: '' })
  const item = async (k: keyof typeof ids, id: number) => (await loadCalendar(db, who(k), NOW)).items.find(i => i.planId === id)
  let before: Awaited<ReturnType<typeof loadCalendarSettings>>
  const created: number[] = []

  beforeAll(async () => {
    for (const k of Object.keys(ids) as (keyof typeof ids)[]) ids[k] = (await db.insert(s.member).values({ callsign: `${tag}-${k}`, isSuperuser: k === 'leitung' }))[0].insertId
    before = await loadCalendarSettings(db)
    await saveCalendarSettings(db, who('leitung'), { until: '2031-06-30' })
  })

  afterAll(async () => {
    const all = Object.values(ids)
    const mine = await db.select({ id: s.notificationReceipt.notificationId }).from(s.notificationReceipt).where(inArray(s.notificationReceipt.memberId, all))
    if (mine.length) await db.delete(s.notification).where(inArray(s.notification.id, mine.map(r => r.id)))
    if (created.length) await db.delete(s.missionPlan).where(inArray(s.missionPlan.id, created))
    await db.delete(s.missionPlanBlock).where(inArray(s.missionPlanBlock.createdById, all))
    await saveCalendarSettings(db, who('leitung'), before)
    await db.delete(s.member).where(inArray(s.member.id, all))
    await pool.end()
  })

  it('Antrag: andere Ersteller sehen nur „Angefragt“, Mitglieder gar nichts; Zeit ist belegt', async () => {
    const { id, status } = await createPlan(db, who('muster'), { ...fields('muster', 'Operation Muster'), day: '2031-03-08', start: '19:00', end: '23:00' }, NOW)
    created.push(id)
    expect(status).toBe('pending')
    expect((await item('muster', id))?.title).toBe(`${tag} Operation Muster`)
    expect(await item('probe', id)).toMatchObject({ masked: true, title: 'Angefragt' })
    expect(await item('rekrut', id)).toBeUndefined()
    await expect(createPlan(db, who('probe'), { ...fields('probe', 'Kollision'), day: '2031-03-08', start: '22:00', end: '01:00' }, NOW)).rejects.toThrow(/Überschneidung mit einem Antrag/)
    // gleicher Tag, andere Zeit geht
    const second = await createPlan(db, who('probe'), { ...fields('probe', 'Ausbildung Probe'), day: '2031-03-08', start: '14:00', end: '17:00' }, NOW)
    created.push(second.id)
    // Vorplanung bekommt eine Glocke
    const inbox = (await loadInbox(db, who('leitung'), { readOnly: true })).items.filter(i => i.link === `/portal/kalender?eintrag=${id}`)
    expect(inbox.length).toBeGreaterThanOrEqual(1)
  })

  it('Genehmigen; Verschieben eines genehmigten Eintrags ist ein Antrag, den die Vorplanung entscheidet', async () => {
    const id = created[0]!
    await expect(planAction(db, who('muster'), id, { action: 'approve' }, NOW)).rejects.toThrow(/Missionsvorplanung/)
    await expect(planAction(db, who('probe'), id, { action: 'approve' }, NOW)).rejects.toThrow(/Vorplanung/)
    await planAction(db, who('leitung'), id, { action: 'approve' }, NOW)
    expect((await item('rekrut', id))?.status).toBe('approved')
    const r = await planAction(db, who('muster'), id, { action: 'move', day: '2031-03-15', start: '19:00', end: '23:00' }, NOW)
    expect(r).toMatchObject({ direct: false })
    expect((await item('muster', id))?.change).toMatchObject({ kind: 'move', day: '2031-03-15' })
    // Die beantragte Zeit ist für andere reserviert
    await expect(createPlan(db, who('probe'), { ...fields('probe', 'Drängler'), day: '2031-03-15', start: '20:00', end: '22:00' }, NOW)).rejects.toThrow(/Überschneidung/)
    await planAction(db, who('leitung'), id, { action: 'approveChange' }, NOW)
    expect(await item('muster', id)).toMatchObject({ day: '2031-03-15', change: null })
  })

  it('Tauschen durch die Vorplanung tauscht Datum und Uhrzeit', async () => {
    const a = created[0]!
    const b = created[1]!
    await planAction(db, who('leitung'), b, { action: 'approve' }, NOW)
    await planAction(db, who('leitung'), a, { action: 'swap', withId: b }, NOW)
    expect(await item('leitung', a)).toMatchObject({ day: '2031-03-08', start: '14:00', end: '17:00' })
    expect(await item('leitung', b)).toMatchObject({ day: '2031-03-15', start: '19:00', end: '23:00' })
  })

  it('Grenze und Sperrtag; Sperrtag nicht auf belegten Tag; Absagen gibt die Zeit frei', async () => {
    await expect(createPlan(db, who('muster'), { ...fields('muster', 'Zu weit'), day: '2031-07-01', start: '19:00', end: '23:00' }, NOW)).rejects.toThrow(/freigegeben/)
    await expect(saveBlock(db, who('muster'), { day: '2031-03-22', label: 'Wartung', note: '' }, NOW)).rejects.toThrow(/Missionsvorplanung/)
    await saveBlock(db, who('leitung'), { day: '2031-03-22', label: 'Wartung', note: '' }, NOW)
    await expect(createPlan(db, who('muster'), { ...fields('muster', 'Gesperrt'), day: '2031-03-22', start: '19:00', end: '23:00' }, NOW)).rejects.toThrow(/Sperrtag/)
    await expect(saveBlock(db, who('leitung'), { day: '2031-03-15', label: 'Feiertag', note: '' }, NOW)).rejects.toThrow(/schon/)
    const b = created[1]!
    await planAction(db, who('probe'), b, { action: 'cancel', note: 'Server weg' }, NOW)
    await saveBlock(db, who('leitung'), { day: '2031-03-15', label: 'Feiertag', note: '' }, NOW)
    const cal = await loadCalendar(db, who('rekrut'), NOW)
    expect(cal.blocks.map(x => x.day)).toEqual(expect.arrayContaining(['2031-03-15', '2031-03-22']))
    expect(cal.can.request).toBe(false)
    expect(cal.stats).toEqual([])
  })

  it('Hauptzeus eines genehmigten Eintrags ändert nur die Vorplanung', async () => {
    const a = created[0]!
    await expect(planAction(db, who('muster'), a, { action: 'edit', fields: { ...fields('probe', 'Neu') } }, NOW)).rejects.toThrow(/Hauptzeus/)
    await planAction(db, who('muster'), a, { action: 'edit', fields: { ...fields('muster', 'Umbenannt') } }, NOW)
    expect((await item('rekrut', a))?.title).toBe(`${tag} Umbenannt`)
    const [row] = await db.select().from(s.missionPlan).where(eq(s.missionPlan.id, a))
    expect(row?.mainZeusId).toBe(ids.muster)
  })
})
