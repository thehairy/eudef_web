/**
 * Anwärter-Bewertung (AAR Schritt 7) gegen eine echte MySQL: Regel je Rang, automatische Anfragen nach dem AAR,
 * Anfrage durch den Anwärter, Bogen abgeben, Prüfung „zählt / zählt nicht“ mit Akteneintrag und
 * Beförderungsvoraussetzung, freiwilliger Rang, Mentor. Nur erfundene Personen und Ränge mit Lauf-Präfix.
 */
import { and, createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  candidateAdmin, candidateEventView, candidateStatusOf, decideCandidate, declineReview, openCandidateReviews, requestCandidateReviews, requestReview,
  saveCandidateRule, setMentor, submitReview,
} from '../../server/lib/candidates.ts'
import type { ServiceError } from '../../server/lib/member-admin.ts'
import { promotionInfoOf } from '../../server/lib/promotions.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Anwärter-Bewertung gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `c${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const PEOPLE = ['zeus', 'zgfhr', 'mentor', 'fhj', 'ofh', 'sch', 'pruefer']
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const viewer = (k: string, permissions: string[] = []) => ({ id: ids[k]!, callsign: `${tag}-${k}`, permissions })
  const err = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as ServiceError)

  beforeAll(async () => {
    ids.career = await insertId(db.insert(s.career).values({ name: `${tag} Offiziere`, sort: 95 }))
    ids.group = await insertId(db.insert(s.rankGroup).values({ key: tag.slice(0, 16), name: `${tag} Gruppe`, color: '#777777', sort: 95 }))
    ids.track = await insertId(db.insert(s.rankTrack).values({ code: tag.slice(-4).toUpperCase(), name: `${tag} Tabelle`, careerId: ids.career, sort: 95 }))
    const rank = (name: string, sort: number) => insertId(db.insert(s.rank).values({ trackId: ids.track!, groupId: ids.group!, name: `${tag} ${name}`, sort }))
    ids.rFhj = await rank('Fahnenjunker', 0)
    ids.rOfh = await rank('Oberfähnrich', 1)
    ids.rLt = await rank('Leutnant', 2)
    for (const k of PEOPLE) {
      const rankId = k === 'fhj' ? ids.rFhj : k === 'ofh' ? ids.rOfh : ids.rLt
      ids[k] = await insertId(db.insert(s.member).values({ callsign: `${tag}-${k}`, kind: 'person', careerId: ids.career, rankId, lastPromotionOn: '2026-09-01', joinedOn: '2026-01-01' }))
    }
    ids.area = await insertId(db.insert(s.area).values({ code: `C${tag}`.slice(0, 16), name: `${tag} Bereich`, color: '#888888' }))
    ids.roleZg = await insertId(db.insert(s.role).values({ slug: `${tag}-zg`, name: `${tag} ZgFhr`, areaId: ids.area, leadLevel: 'platoon' }))
    ids.roleSch = await insertId(db.insert(s.role).values({ slug: `${tag}-sch`, name: `${tag} Schütze`, areaId: ids.area }))
    ids.op = await insertId(db.insert(s.operation).values({ type: 'main_event', title: `${tag} Einsatz`, date: '2026-11-01' }))
    await db.insert(s.operationZeus).values({ operationId: ids.op, position: 0, memberId: ids.zeus! })
    ids.aar = await insertId(db.insert(s.aar).values({ operationId: ids.op, status: 'final', feedbackRequired: true }))
    const slot = (k: string, role: 'Zg' | 'Sch', group: string) => ({ aarId: ids.aar!, groupName: group, groupSort: group === 'Zug' ? 0 : 1, squadKey: '', roleId: ids[`role${role}`]!, roleName: role, areaId: ids.area!, memberId: ids[k]! })
    await db.insert(s.aarSlot).values([slot('zgfhr', 'Zg', 'Zug'), slot('fhj', 'Sch', 'Alpha'), slot('ofh', 'Sch', 'Alpha'), slot('sch', 'Sch', 'Alpha')])
    await db.insert(s.participation).values(['zgfhr', 'fhj', 'ofh', 'sch'].map(k => ({ operationId: ids.op!, memberId: ids[k]!, roleId: ids.roleSch!, roleName: 'x', areaId: ids.area! })))
  })

  afterAll(async () => {
    const people = PEOPLE.map(k => ids[k]!)
    await db.delete(s.operation).where(eq(s.operation.id, ids.op!))
    await db.delete(s.auditLog).where(inArray(s.auditLog.actorId, people))
    await db.delete(s.recordEntry).where(inArray(s.recordEntry.memberId, people))
    await db.delete(s.role).where(inArray(s.role.id, [ids.roleZg!, ids.roleSch!]))
    await db.delete(s.area).where(eq(s.area.id, ids.area!))
    await db.update(s.member).set({ mentorId: null }).where(inArray(s.member.id, people))
    await db.delete(s.member).where(inArray(s.member.id, people))
    await db.delete(s.rank).where(eq(s.rank.trackId, ids.track!))
    await db.delete(s.rankTrack).where(eq(s.rankTrack.id, ids.track!))
    await db.delete(s.rankGroup).where(eq(s.rankGroup.id, ids.group!))
    await db.delete(s.career).where(like(s.career.name, `${tag}%`))
    await pool.end()
  })

  it('Bogen je Rang einstellen: Fahnenjunker Pflicht (Mentor + Zugführung), Oberfähnrich freiwillig', async () => {
    const admin = viewer('pruefer', ['ranks.edit'])
    const e = await err(saveCandidateRule(db, admin, ids.rFhj!, { form: 'full', optional: false, reviewers: ['mentor'], required: ['platoon_lead'], events: 2 }))
    expect(e?.message).toContain('nur, wer auch bewerten darf')
    await saveCandidateRule(db, admin, ids.rFhj!, { form: 'full', optional: false, reviewers: ['mentor', 'platoon_lead', 'main_zeus'], required: ['mentor', 'platoon_lead'], events: 2 })
    await saveCandidateRule(db, admin, ids.rOfh!, { form: 'full', optional: true, reviewers: ['main_zeus', 'participant'], required: ['main_zeus'], events: null })
    const [o] = await db.select({ req: s.rank.candidateRequired }).from(s.rank).where(eq(s.rank.id, ids.rOfh!))
    // Bei „freiwillig“ wird niemand automatisch angefragt
    expect(o!.req).toEqual([])
  })

  it('Mentor zuweisen nur an aktive andere Personen', async () => {
    const v = viewer('pruefer', ['candidate.mentor'])
    expect((await err(setMentor(db, v, ids.fhj!, ids.fhj!)))?.message).toContain('eigener Mentor')
    await setMentor(db, v, ids.fhj!, ids.mentor!)
    const [m] = await db.select({ mentorId: s.member.mentorId }).from(s.member).where(eq(s.member.id, ids.fhj!))
    expect(m!.mentorId).toBe(ids.mentor)
  })

  it('nach dem AAR: Mentor und Zugführer werden für den Fahnenjunker angefragt, für den Oberfähnrich niemand', async () => {
    expect(await requestCandidateReviews(db, ids.aar!)).toBe(2)
    // Zweimal ausgelöst: keine doppelten Anfragen
    expect(await requestCandidateReviews(db, ids.aar!)).toBe(0)
    const rows = await db.select().from(s.candidateReview).where(eq(s.candidateReview.aarId, ids.aar!))
    expect(rows.map(r => [r.candidateId, r.reviewerId, r.kind, r.form, r.groupSize]).sort()).toEqual([
      [ids.fhj, ids.mentor, 'mentor', 'full', 3],
      [ids.fhj, ids.zgfhr, 'platoon_lead', 'full', 3],
    ].sort())
    expect((await openCandidateReviews(db, ids.mentor!)).map(r => r.candidate)).toEqual([`${tag}-fhj`])
  })

  it('Oberfähnrich fragt selbst an, nur erlaubte Bewerter', async () => {
    const own = (await candidateEventView(db, ids.aar!, viewer('ofh')))!.own!
    expect(own).toMatchObject({ optional: true, reviews: [] })
    expect(own.canRequest.map(c => c.id).sort()).toEqual([ids.zeus, ids.zgfhr, ids.fhj, ids.sch].sort())
    expect((await err(requestReview(db, viewer('ofh'), ids.aar!, ids.mentor!)))?.message).toContain('nicht bewerten')
    await requestReview(db, viewer('ofh'), ids.aar!, ids.zeus!)
    expect((await err(requestReview(db, viewer('ofh'), ids.aar!, ids.zeus!)))?.message).toContain('schon angefragt')
    // Schütze ohne Bogen kann nicht anfragen
    expect((await err(requestReview(db, viewer('sch'), ids.aar!, ids.zeus!)))?.status).toBe(403)
  })

  it('Bewerter füllt den vollen Bogen aus; Pflichtfragen und Folgefrage werden geprüft', async () => {
    const view = (await candidateEventView(db, ids.aar!, viewer('mentor')))!
    const r = view.toReview[0]!
    expect(r.candidate).toBe(`${tag}-fhj`)
    const keys = r.form.map(q => q.key)
    expect(keys).toContain('cand_tactics')
    expect(keys).not.toContain('cand_s_conduct')
    const answer = (q: (typeof r.form)[number]) => ({
      questionId: q.id,
      value: q.type === 'scale' ? 4 : q.type === 'yesno' ? 1 : q.type === 'percent' ? 80 : null,
      text: q.type === 'choice' ? q.options[0]! : q.type === 'text' ? 'Gut gemacht' : '',
    })
    const withoutFollowUp = r.form.filter(q => q.key !== 'cand_talk_note' && q.required).map(answer)
    expect((await err(submitReview(db, viewer('mentor'), r.id, withoutFollowUp)))?.message).toContain('Bitte noch ausfüllen')
    await submitReview(db, viewer('mentor'), r.id, r.form.filter(q => q.required).map(answer))
    expect((await openCandidateReviews(db, ids.mentor!))).toEqual([])
    // Fremde Bewertung lässt sich nicht abgeben
    expect((await err(submitReview(db, viewer('sch'), r.id, [])))?.status).toBe(404)
    // Zugführer lehnt ab
    const zg = (await candidateEventView(db, ids.aar!, viewer('zgfhr')))!.toReview[0]!
    await declineReview(db, viewer('zgfhr'), zg.id)
  })

  it('Prüfen: „zählt nicht“ braucht Kommentar, „zählt“ schreibt die Akte und zählt für die Beförderung', async () => {
    const v = viewer('pruefer', ['aar.candidate.decide'])
    const admin = await candidateAdmin(db, v)
    const g = admin.open.find(x => x.candidateId === ids.fhj)!
    expect(g.reviews.map(x => x.status).sort()).toEqual(['declined', 'submitted'])
    expect(g.reviews.find(x => x.status === 'submitted')!.answers.length).toBeGreaterThan(5)
    expect((await err(decideCandidate(db, v, { aarId: ids.aar!, candidateId: ids.fhj!, counts: false, comment: ' ' })))?.message).toContain('begründe')
    await decideCandidate(db, v, { aarId: ids.aar!, candidateId: ids.fhj!, counts: false, comment: 'Funk noch unsicher' })
    await decideCandidate(db, v, { aarId: ids.aar!, candidateId: ids.fhj!, counts: true, comment: 'Nach Rücksprache doch' })
    const rec = await db.select({ text: s.recordEntry.text }).from(s.recordEntry).where(and(eq(s.recordEntry.memberId, ids.fhj!), eq(s.recordEntry.kind, 'BEWERTUNG')))
    expect(rec.map(x => x.text)).toEqual([`Anwärter-Bewertung „${tag} Einsatz“: zählt (1 Bewertung) – Nach Rücksprache doch`])
    // Nach der Prüfung ist der Bogen gesperrt
    const r = (await candidateEventView(db, ids.aar!, viewer('mentor')))!.toReview[0]!
    expect(r.locked).toBe(true)
    expect((await err(submitReview(db, viewer('mentor'), r.id, [])))?.message).toContain('schon geprüft')

    const promo = await promotionInfoOf(db, ids.fhj!)
    expect(promo!.reqs.find(q => q.tag === 'AE')).toMatchObject({ have: 1, need: 2, met: false })
    const after = await candidateAdmin(db, v)
    expect(after.open.some(x => x.candidateId === ids.fhj)).toBe(false)
    expect(after.candidates.find(c => c.id === ids.fhj)).toMatchObject({ counted: 1, need: 2, mentorId: ids.mentor })
  })

  it('Profil: Anwärter sieht Prüfung, Kommentar und die abgegebenen Bögen über sich, Prüfende und Mentor alle', async () => {
    const self = (await candidateStatusOf(db, ids.fhj!, viewer('fhj')))!
    expect(self).toMatchObject({ counted: 1, need: 2, seeReviews: true, mentor: `${tag}-mentor` })
    expect(self.events[0]).toMatchObject({ requested: 2, submitted: 1, verdict: { counts: true, comment: 'Nach Rücksprache doch' } })
    expect(self.events[0]!.reviews.map(r => r.status)).toEqual(['submitted'])
    expect((await candidateStatusOf(db, ids.fhj!, viewer('mentor')))!.events[0]!.reviews.length).toBe(2)
    expect(await candidateStatusOf(db, ids.fhj!, viewer('sch'))).toBeNull()
    expect((await err(candidateAdmin(db, viewer('sch'))))?.status).toBe(403)
  })

  it('WUN-55: Bewertung nur nach passender Rolle oder passendem Bereich', async () => {
    const admin = viewer('pruefer', ['ranks.edit'])
    const base = { form: 'full', optional: true, reviewers: ['main_zeus', 'participant'], required: [], events: null } as const
    expect((await err(saveCandidateRule(db, admin, ids.rOfh!, { ...base, reviewers: [...base.reviewers], required: [], roles: [999_999_999] })))?.message).toContain('existiert nicht')
    // Nur als Zugführer: der Oberfähnrich hat Schütze gespielt
    await saveCandidateRule(db, admin, ids.rOfh!, { ...base, reviewers: [...base.reviewers], required: [], roles: [ids.roleZg!] })
    const own = (await candidateEventView(db, ids.aar!, viewer('ofh')))!.own!
    expect(own.canRequest).toEqual([])
    expect(own.notPlayed).toContain(`${tag} ZgFhr`)
    expect((await err(requestReview(db, viewer('ofh'), ids.aar!, ids.sch!)))?.status).toBe(403)
    // Bereich passt: wieder bewertbar
    await saveCandidateRule(db, admin, ids.rOfh!, { ...base, reviewers: [...base.reviewers], required: [], roles: [ids.roleZg!], areas: [ids.area!] })
    const again = (await candidateEventView(db, ids.aar!, viewer('ofh')))!.own!
    expect(again.notPlayed).toBeNull()
    expect(again.canRequest.length).toBeGreaterThan(0)
    const [r] = await db.select({ roles: s.rank.candidateRoles, areas: s.rank.candidateAreas }).from(s.rank).where(eq(s.rank.id, ids.rOfh!))
    expect(r).toEqual({ roles: [ids.roleZg], areas: [ids.area] })
  })
})
