/**
 * AAR-Statistik (Schritt 6) gegen eine echte MySQL: Verlauf je Frage über Events, Vergleich mit dem vorausgegangenen
 * Event derselben Art in der Auswertung, Tracking einer Person mit Mindestanzahl. Events liegen im Jahr 2003, damit
 * kein anderes Event dazwischen liegt. Nur erfundene Personen mit Lauf-Präfix.
 */
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { aarStatistics, trackingOf } from '../../server/lib/aar-stats.ts'
import { loadQuestions } from '../../server/lib/aar-questions.ts'
import { eventView } from '../../server/lib/event.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('AAR-Statistik gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `st${Date.now().toString(36)}`
  const PEOPLE = ['zeus', 'a', 'b', 'c']
  const ids: Record<string, number> = {}
  const ops: number[] = []
  const q: Record<string, number> = {}

  /** Event mit veröffentlichtem AAR; `fb` = je Person Antworten (Frage-Schlüssel → Wert, Ziel optional) */
  async function event(date: string, type: 'main_event' | 'off_duty', fb: Record<string, [string, number, number?][]>) {
    const [o] = await db.insert(s.operation).values({ type, title: `${tag} ${date}`, date, durationHours: 3 })
    ops.push(o.insertId)
    await db.insert(s.operationZeus).values({ operationId: o.insertId, position: 0, memberId: ids.zeus! })
    const [x] = await db.insert(s.aar).values({ operationId: o.insertId, status: 'final', finalizedAt: new Date(`${date}T22:00:00Z`) })
    for (const [who, answers] of Object.entries(fb)) {
      await db.insert(s.participation).values({ operationId: o.insertId, memberId: ids[who]!, roleName: 'x', areaId: ids.area! })
      const [f] = await db.insert(s.missionFeedback).values({ aarId: x.insertId, memberId: ids[who]! })
      await db.insert(s.aarAnswer).values(answers.map(([key, value, target]) => ({ feedbackId: f.insertId, questionId: q[key]!, value, targetMemberId: target ?? null })))
    }
    return o.insertId
  }

  beforeAll(async () => {
    const [m] = await db.insert(s.member).values(PEOPLE.map(k => ({ callsign: `${tag}-${k}`, kind: 'person' as const })))
    PEOPLE.forEach((k, i) => (ids[k] = m.insertId + i))
    const [a] = await db.insert(s.area).values({ code: `S${tag}`.slice(0, 16), name: `${tag} Bereich`, color: '#888888' })
    ids.area = a.insertId
    for (const r of await db.select({ id: s.aarQuestion.id, key: s.aarQuestion.key }).from(s.aarQuestion).where(inArray(s.aarQuestion.key, ['mission', 'zeus', 'equipment_std']))) q[r.key!] = r.id
    const z = ids.zeus!
    await event('2003-01-04', 'main_event', { a: [['mission', 3], ['zeus', 4, z], ['equipment_std', 1]], b: [['mission', 4], ['zeus', 5, z], ['equipment_std', 0]] })
    /* Offduty: Missionsnote zählt nicht, Zeus-Note schon */
    await event('2003-01-08', 'off_duty', { a: [['mission', 1], ['zeus', 3, z]] })
    await event('2003-01-11', 'main_event', { a: [['mission', 5], ['zeus', 4, z]], b: [['mission', 5]], c: [['mission', 4], ['zeus', 2, z]] })
  })

  afterAll(async () => {
    await db.delete(s.operation).where(inArray(s.operation.id, ops))
    await db.delete(s.area).where(eq(s.area.id, ids.area!))
    await db.delete(s.member).where(inArray(s.member.id, PEOPLE.map(k => ids[k]!)))
    await pool.end()
  })

  it('Verlauf je Frage: Mittelwert je Event, Ja-Anteil, Offduty nur bei der Zeus-Note', async () => {
    const st = await aarStatistics(db, { type: 'main_event', range: 'all' })
    const mine = (key: string) => st.trends.find(t => t.key === key)!.points.filter(p => ops.includes(p.operationId))
    expect(mine('mission').map(p => [p.date, p.value, p.n])).toEqual([['2003-01-04', 3.5, 2], ['2003-01-11', 4.7, 3]])
    expect(mine('equipment_std').map(p => p.value)).toEqual([50])
    const rows = st.events.filter(e => ops.includes(e.operationId))
    expect(rows.map(e => [e.date, e.participants, e.feedback, e.rating, e.hours])).toEqual([['2003-01-11', 3, 3, 4.7, 3], ['2003-01-04', 2, 2, 3.5, 3]])

    const off = await aarStatistics(db, { type: 'off_duty', range: 'all' })
    expect(off.trends.find(t => t.key === 'mission')?.points.some(p => ops.includes(p.operationId)) ?? false).toBe(false)
    expect(off.trends.find(t => t.key === 'zeus')!.points.filter(p => ops.includes(p.operationId)).map(p => p.value)).toEqual([3])
  })

  it('Missionsdauer je Art über operation.duration_hours; vertrauliche Fragen nur mit Recht', async () => {
    const st = await aarStatistics(db, { type: 'main_event', range: 'all', seeRestricted: false })
    expect(st.durations.months.find(m => m.month === '2003-01')).toEqual({ month: '2003-01', avg: 3, n: 2 })
    expect(st.seeRestricted).toBe(false)
    const restricted = new Set((await loadQuestions(db)).filter(x => x.restricted).map(x => x.id))
    expect(st.trends.some(t => restricted.has(t.questionId)) || st.choices.some(c => restricted.has(c.questionId))).toBe(false)
    const off = await aarStatistics(db, { type: 'off_duty', range: 'all' })
    expect(off.durations.months.find(m => m.month === '2003-01')).toEqual({ month: '2003-01', avg: 3, n: 1 })
  })

  it('Auswertung eines Events: Vergleich mit dem vorausgegangenen Hauptevent', async () => {
    const view = await eventView(db, ops[2]!, { id: ids.a!, callsign: `${tag}-a`, permissions: [] })
    const res = view!.feedback.results!.questions
    const mission = res.find(r => r.key === 'mission')!
    expect(mission.avg).toBe(4.7)
    expect(mission.prev).toEqual({ value: 3.5, title: `${tag} 2003-01-04`, operationId: ops[0] })
    /* Ja/Nein: Ja-Anteil */
    const first = await eventView(db, ops[0]!, { id: ids.a!, callsign: `${tag}-a`, permissions: [] })
    expect(first!.feedback.results!.questions.find(r => r.key === 'equipment_std')!.share).toBe(50)
  })

  it('Tracking: Zeus-Note aus allen Events (auch Offduty), 3 verschiedene Bewerter reichen für die anonyme Ansicht', async () => {
    const anon = await trackingOf(db, ids.zeus!, { anonymous: true, seeRestricted: false })
    const row = anon.find(v => v.role === 'zeus')!.rows.find(r => r.key === 'zeus')!
    /* Bewerter a, b, c (a dreimal): 3 verschiedene → sichtbar; Ø aus 4, 5, 3, 4, 2 */
    expect([row.hidden, row.avg, row.n, row.events]).toEqual([false, 3.6, 5, 3])
    expect(anon.map(v => v.role)).toEqual(['zeus'])
    /* Person ohne Bewertungen: keine Abschnitte */
    expect(await trackingOf(db, ids.b!, { anonymous: true, seeRestricted: false })).toEqual([])
  })
})
