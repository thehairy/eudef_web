/**
 * Phase 8 gegen eine echte MySQL: Dashboard-Aufgaben (DB-04, DB-07 bis DB-09, DB-13, DB-14), DSGVO-Auskunft (DS-03),
 * Löschaufträge (DS-04, DS-05), Löschung mit Platzhalter und Protokoll (DS-06 bis DS-08), Löschung 12 Monate nach dem
 * Austritt (DS-12), Löschfrist für IP-Adressen (DS-02) und Briefing-Anlagen (ME-33, im Entwurf WUN-45) und das eigene Missionsbild (WUN-44).
 * Ohne DATABASE_URL übersprungen. Nur erfundene Personen mit Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { addMonths, berlinDate } from '@eudef/domain'
import {
  addAttachment, addDraftAttachment, adoptDraftAttachments, listAttachments, listDraftAttachments, loadAttachment, loadDraftAttachment, removeAttachment,
  removeDraftAttachment,
} from '../../server/lib/briefing-attachments.ts'
import { dashboardTasks } from '../../server/lib/dashboard.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { adoptDraftCover, loadDraftCover, loadMissionCover, missionImage, setDraftCover, setMissionCover } from '../../server/lib/mission-cover.ts'
import { deleteDraft, getDraft, saveDraft } from '../../server/lib/mission-drafts.ts'
import {
  deletionOverview, executeDeletion, myDeletionState, privacyReport, purgeFormerMembers, purgeIpAddresses, requestDeletion, textMentions,
  withdrawDeletion,
} from '../../server/lib/privacy.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Phase 8: Dashboard und Datenschutz gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 6 })
  const tag = `q${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const PEOPLE = ['chef', 'muster', 'probe', 'alt', 'frisch', 'solo']
  const cs = (k: string) => `${tag}-${k}`
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const expectError = async (p: Promise<unknown>, status: number, text?: string) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
    if (text) expect((e as ServiceError).message).toContain(text)
  }
  const now = new Date()
  const today = berlinDate(now)
  const discord = (k: string) => `${tag}${k}`.slice(0, 32)

  beforeAll(async () => {
    ids.area = await insertId(db.insert(s.area).values({ code: `K${tag}`.slice(0, 16), name: `${tag} Kern`, color: '#888888' }))
    for (const k of PEOPLE) {
      ids[k] = await insertId(db.insert(s.member).values({
        callsign: cs(k),
        isSuperuser: k === 'chef',
        joinedOn: '2025-01-01',
        dischargedOn: k === 'alt' ? addMonths(today, -13) : k === 'frisch' ? addMonths(today, -11) : null,
      }))
    }
    // Einsatz mit AAR: Muster nahm teil, gab Feedback, bekam Feedback; Probe schreibt in Notizen über Muster
    ids.op = await insertId(db.insert(s.operation).values({ type: 'main_event', title: `${tag} Einsatz`, date: addMonths(today, -1), mapName: 'Insel', creditHours: 3, builderId: ids.muster }))
    ids.aar = await insertId(db.insert(s.aar).values({ operationId: ids.op, status: 'final', summary: `Lob an ${cs('muster')} für die Führung.` }))
    await db.insert(s.aarSlot).values({ aarId: ids.aar, groupName: 'Alpha', roleName: 'Schütze', memberId: ids.muster, displayName: '' })
    await db.insert(s.participation).values([
      { operationId: ids.op, memberId: ids.muster, roleName: 'Schütze', areaId: ids.area },
      { operationId: ids.op, memberId: ids.probe, roleName: 'Schütze', areaId: ids.area },
    ])
    const [fbRes] = await db.insert(s.missionFeedback).values({ aarId: ids.aar, memberId: ids.muster })
    const [good] = await db.select({ id: s.aarQuestion.id }).from(s.aarQuestion).where(eq(s.aarQuestion.key, 'good'))
    const [mission] = await db.select({ id: s.aarQuestion.id }).from(s.aarQuestion).where(eq(s.aarQuestion.key, 'mission'))
    await db.insert(s.aarAnswer).values([
      { feedbackId: fbRes.insertId, questionId: mission!.id, value: 4, label: 'Mission insgesamt' },
      { feedbackId: fbRes.insertId, questionId: good!.id, text: 'Gutes Briefing', label: 'Was lief gut?' },
    ])
    await db.insert(s.personFeedback).values([
      { toMemberId: ids.muster, fromMemberId: ids.probe, kind: 'praise', text: 'Starke Funkdisziplin' },
      { toMemberId: ids.probe, fromMemberId: ids.muster, kind: 'praise', text: 'Sauber gesichert' },
    ])
    await db.insert(s.note).values({ memberId: ids.probe, byId: ids.chef, text: `Mit ${cs('muster')} im Trupp, nicht mit ${cs('muster')}x verwechseln.` })
    await db.insert(s.recordEntry).values({ memberId: ids.muster, date: today, kind: 'SONSTIGES', text: 'Testeintrag', byId: ids.chef })
    await db.insert(s.externalIdentity).values({ memberId: ids.muster, provider: 'discord', externalId: discord('m'), displayName: 'Muster#1', confirmedAt: now })
    await db.insert(s.discordAccount).values({ discordId: discord('m'), name: 'Muster', username: 'muster', checkedAt: now })
    const old = new Date(now.getTime() - 100 * 864e5)
    await db.insert(s.loginLog).values([
      { memberId: ids.muster, at: now, device: 'Firefox', ip: '192.0.2.10' },
      { memberId: ids.probe, at: old, device: 'Chrome', ip: '192.0.2.20' },
      { memberId: ids.probe, at: now, device: 'Chrome', ip: '192.0.2.21' },
    ])
    await db.insert(s.session).values([
      { idHash: `${tag}a`.padEnd(64, '0'), discordId: discord('p'), memberId: ids.probe, ip: '192.0.2.30', expiresAt: new Date(now.getTime() - 1000) },
      { idHash: `${tag}b`.padEnd(64, '0'), discordId: discord('p'), memberId: ids.probe, ip: '192.0.2.31', createdAt: old, expiresAt: new Date(now.getTime() + 864e5) },
      { idHash: `${tag}c`.padEnd(64, '0'), discordId: discord('p'), memberId: ids.probe, ip: '192.0.2.32', expiresAt: new Date(now.getTime() + 864e5) },
    ])
    // Missionen: eine wartet auf Genehmigung, eine wurde zurückgegeben, ein Manöver mit offener Abmeldung
    const at = (d: number) => new Date(now.getTime() + d * 864e5)
    ids.pending = await insertId(db.insert(s.mission).values({ type: 'main_event', status: 'pending_approval', title: `${tag} Wartet`, startsAt: at(5), endsAt: at(5.1), createdById: ids.probe, changedById: ids.probe }))
    ids.rejected = await insertId(db.insert(s.mission).values({ type: 'main_event', status: 'rejected', title: `${tag} Zurück`, startsAt: at(6), endsAt: at(6.1), createdById: ids.probe }))
    await db.insert(s.missionRejection).values({ missionId: ids.rejected, reason: 'Zu wenig Sanitäter', rejectedById: ids.chef })
    ids.drill = await insertId(db.insert(s.mission).values({ type: 'drill', status: 'published', title: `${tag} Manöver`, startsAt: at(3), endsAt: at(3.1), createdById: ids.chef, publishedAt: now }))
    await db.insert(s.drillAbsenceRequest).values({ missionId: ids.drill, memberId: ids.probe, reason: 'Schicht', requestedById: ids.probe })
  })

  afterAll(async () => {
    await db.delete(s.mission).where(like(s.mission.title, `${tag}%`))
    await db.delete(s.operation).where(like(s.operation.title, `${tag}%`))
    await db.delete(s.session).where(like(s.session.idHash, `${tag}%`))
    await db.delete(s.discordAccount).where(like(s.discordAccount.discordId, `${tag}%`))
    await db.delete(s.deletionLog).where(inArray(s.deletionLog.requestId, (await db.select({ id: s.deletionRequest.id }).from(s.deletionRequest).where(inArray(s.deletionRequest.memberId, PEOPLE.map(k => ids[k]!)))).map(r => r.id).concat([0])))
    await db.delete(s.deletionRequest).where(inArray(s.deletionRequest.memberId, PEOPLE.map(k => ids[k]!)))
    await db.delete(s.member).where(like(s.member.callsign, `${tag}-%`))
    await db.delete(s.area).where(eq(s.area.id, ids.area!))
    await pool.end()
  })

  it('Dashboard: Aufgaben nur mit Recht und nur mit Inhalt (DB-07, DB-08, DB-09, DB-13, DB-14)', async () => {
    const none = await dashboardTasks(db, { memberId: ids.solo!, permissions: [], isSuperuser: false }, now)
    expect(none.approvals).toEqual([])
    expect(none.absences).toEqual([])
    expect(none.deletions.count).toBe(0)
    expect(none.waiting).toEqual([])
    expect(none.returned).toEqual([])

    const approver = await dashboardTasks(db, { memberId: ids.chef!, permissions: ['mission.approve', 'signup.offConfirm'], isSuperuser: true }, now)
    const appr = approver.approvals.find(a => a.id === ids.pending)
    expect(appr?.by).toBe(`von ${cs('probe')} erstellt`)
    expect(approver.approvals.some(a => a.id === ids.rejected)).toBe(false)
    const off = approver.absences.find(a => a.missionId === ids.drill && a.memberId === ids.probe)
    expect(off).toMatchObject({ name: cs('probe'), why: 'Schicht' })
    expect(off?.by).toMatch(/^selbst abgemeldet am /)

    const creator = await dashboardTasks(db, { memberId: ids.probe!, permissions: [], isSuperuser: false }, now)
    expect(creator.waiting.map(w => w.id)).toEqual([ids.pending])
    expect(creator.returned).toHaveLength(1)
    expect(creator.returned[0]!.reason).toContain('„Zu wenig Sanitäter“ – ')
  })

  it('Dashboard: letzter Einsatz mit Teilnehmerzahl (DB-04)', async () => {
    const t = await dashboardTasks(db, { memberId: ids.solo!, permissions: [], isSuperuser: false }, now)
    expect(t.lastAar).not.toBeNull()
    expect(t.lastAar!.date).toMatch(/^\S+ \d{2}\.\d{2}\.\d{4}$/)
  })

  it('DSGVO-Auskunft: alle Abschnitte, IP-Adressen, Feedback an die Person ohne Absender (DS-03)', async () => {
    const r = await privacyReport(db, ids.muster!, now)
    expect(r.name).toBe(cs('muster'))
    const titles = r.sections.map(x => x.title)
    expect(titles).toEqual(expect.arrayContaining(['Konto & Anmeldung', 'Stammdaten', 'Einsätze & Zeiten', 'Dienstakte', 'Sanktionen & Fehlen', 'Feedback', 'Interne Notizen der Verwaltung', 'Urlaub & Abmeldungen', 'Slotfreigaben', 'Kommende Missionen', 'Datenschutz-Aufträge', 'Einstellungen']))
    const text = JSON.stringify(r)
    expect(text).toContain('192.0.2.10')
    expect(text).toContain('Muster#1')
    expect(text).toContain(`${tag} Einsatz`)
    const fb = r.sections.find(x => x.title === 'Feedback')!
    expect(fb.rows.map(x => x.k).join('|')).toContain('Feedback an dich')
    expect(fb.rows.find(x => x.k.startsWith('Missionsfeedback'))!.v).toContain('Mission insgesamt 4/5 · Was lief gut? Gutes Briefing')
    const got = fb.rows.find(x => x.v.includes('Starke Funkdisziplin'))!
    expect(got.k).toMatch(/^Feedback an dich/)
    expect(JSON.stringify(got)).not.toContain(cs('probe'))
    expect(r.total).toBe(r.sections.reduce((a, x) => a + x.count, 0))
  })

  it('Löschauftrag: einmal offen, zurückziehbar, mit Frist 1 Monat (DS-04, DS-05)', async () => {
    await requestDeletion(db, ids.muster!, now)
    await expectError(requestDeletion(db, ids.muster!, now), 409)
    expect((await myDeletionState(db, ids.muster!, now))?.days).toBe('0 Tage offen')
    await withdrawDeletion(db, ids.muster!, now)
    expect(await myDeletionState(db, ids.muster!, now)).toBeNull()
    await expectError(withdrawDeletion(db, ids.muster!, now), 404)
    await requestDeletion(db, ids.muster!, now)
    const recs = await db.select({ text: s.recordEntry.text }).from(s.recordEntry).where(eq(s.recordEntry.memberId, ids.muster!))
    expect(recs.map(r => r.text)).toEqual(expect.arrayContaining(['Löschung der Daten beantragt (DSGVO)', 'Löschauftrag zurückgezogen']))
    const ov = await deletionOverview(db, now)
    const mine = ov.open.find(o => o.memberId === ids.muster)
    expect(mine?.due).toBe(`Frist bis ${addMonths(today, 1).split('-').reverse().join('.')}`)
    expect(mine?.overdue).toBe(false)
    const dash = await dashboardTasks(db, { memberId: ids.chef!, permissions: [], isSuperuser: true }, now)
    expect(dash.deletions.count).toBeGreaterThanOrEqual(1)
  })

  it('Fundstellen in Freitexten: ganzes Wort, mit Ausschnitt (DS-05)', async () => {
    const m = await textMentions(db, cs('muster'))
    const where = m.list.map(x => x.where)
    expect(where).toContain('Interne Notizen')
    expect(where).toContain('AAR')
    expect(m.list.find(x => x.where === 'Interne Notizen')!.snip).toContain(`Mit ${cs('muster')} im Trupp`)
  })

  it('Löschung durchführen: nur Superuser, Platzhalter, Protokoll ohne Namen (DS-06 bis DS-08)', async () => {
    const [req] = await db.select().from(s.deletionRequest).where(eq(s.deletionRequest.memberId, ids.muster!)).orderBy(s.deletionRequest.id)
      .then(rows => rows.filter(r => r.status === 'open'))
    await expectError(executeDeletion(db, { id: ids.probe!, isSuperuser: false }, req!.id, now), 403)
    const r = await executeDeletion(db, { id: ids.chef!, isSuperuser: true }, req!.id, now)
    expect(r.alias).toMatch(/^Gelöschtes Mitglied #\d+$/)
    expect(r.replaced).toBe(2)
    await expectError(executeDeletion(db, { id: ids.chef!, isSuperuser: true }, req!.id, now), 409)

    // Personenbezogenes ist weg
    expect(await db.select().from(s.member).where(eq(s.member.id, ids.muster!))).toEqual([])
    expect(await db.select().from(s.loginLog).where(eq(s.loginLog.memberId, ids.muster!))).toEqual([])
    expect(await db.select().from(s.discordAccount).where(eq(s.discordAccount.discordId, discord('m')))).toEqual([])
    expect(await db.select().from(s.personFeedback).where(eq(s.personFeedback.text, 'Starke Funkdisziplin'))).toEqual([])
    // Besetzung, Teilnahme, abgegebenes Feedback bleiben mit dem Platzhalter
    const slot = await db.select().from(s.aarSlot).where(eq(s.aarSlot.aarId, ids.aar!))
    expect(slot.map(x => [x.memberId, x.displayName])).toEqual([[null, r.alias]])
    const parts = await db.select().from(s.participation).where(eq(s.participation.operationId, ids.op!))
    expect(parts.map(p => p.displayName).sort()).toEqual(['', r.alias])
    expect((await db.select().from(s.missionFeedback).where(eq(s.missionFeedback.aarId, ids.aar!)))[0]?.memberId).toBeNull()
    const given = await db.select().from(s.personFeedback).where(eq(s.personFeedback.toMemberId, ids.probe!))
    expect(given.map(g => [g.fromMemberId, g.text])).toEqual([[null, 'Sauber gesichert']])
    const [op] = await db.select().from(s.operation).where(eq(s.operation.id, ids.op!))
    expect(op!.builderName).toBe(r.alias)
    // Freitexte: ganzes Wort ersetzt, ähnliche Namen bleiben
    const [note] = await db.select().from(s.note).where(eq(s.note.memberId, ids.probe!))
    expect(note!.text).toBe(`Mit ${r.alias} im Trupp, nicht mit ${cs('muster')}x verwechseln.`)
    const [aar] = await db.select().from(s.aar).where(eq(s.aar.id, ids.aar!))
    expect(aar!.summary).toBe(`Lob an ${r.alias} für die Führung.`)
    // Protokoll: Datum, Ausführender, Anzahl – nie der Name
    const ov = await deletionOverview(db, now)
    const log = ov.log.find(l => l.alias === r.alias)
    expect(log).toMatchObject({ by: cs('chef'), replaced: 2 })
    expect(JSON.stringify(ov.log)).not.toContain(cs('muster'))
  })

  it('der letzte Superuser kann nicht gelöscht werden', async () => {
    const supers = await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.isSuperuser, true))
    if (supers.length !== 1) return // in einer gefüllten Datenbank gibt es weitere Superuser
    await requestDeletion(db, ids.chef!, now)
    const [req] = (await db.select().from(s.deletionRequest).where(eq(s.deletionRequest.memberId, ids.chef!))).filter(x => x.status === 'open')
    await expectError(executeDeletion(db, { id: ids.chef!, isSuperuser: true }, req!.id, now), 409, 'letzte Superuser')
  })

  it('12 Monate nach dem Austritt: Konto und Akte gelöscht, „Ehemaliges Mitglied“ (DS-12)', async () => {
    await db.insert(s.participation).values({ operationId: ids.op!, memberId: ids.alt!, roleName: 'Schütze', areaId: ids.area! })
    const n = await purgeFormerMembers(db, now, { memberIds: [ids.alt!, ids.frisch!, ids.probe!] })
    expect(n).toBe(1)
    expect(await db.select().from(s.member).where(eq(s.member.id, ids.alt!))).toEqual([])
    expect((await db.select().from(s.member).where(eq(s.member.id, ids.frisch!))).length).toBe(1)
    const parts = await db.select().from(s.participation).where(eq(s.participation.operationId, ids.op!))
    expect(parts.map(p => p.displayName)).toContain('Ehemaliges Mitglied')
  })

  it('IP-Adressen nach 90 Tagen, abgelaufene Sitzungen ganz (DS-02)', async () => {
    const r = await purgeIpAddresses(db, now, { memberIds: [ids.probe!], discordIds: [discord('p')] })
    expect(r).toEqual({ loginIps: 1, sessions: 1, sessionIps: 1 })
    const logs = await db.select().from(s.loginLog).where(eq(s.loginLog.memberId, ids.probe!))
    expect(logs.map(l => l.ip).sort()).toEqual(['192.0.2.21', null].sort())
    const sess = await db.select().from(s.session).where(eq(s.session.discordId, discord('p')))
    expect(sess.map(x => x.ip).sort()).toEqual(['', '192.0.2.32'])
  })

  it('Briefing-Anlagen: nur echte Bilder bis 3 MB, nur wer das Briefing bearbeitet (ME-33)', async () => {
    const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    const mission = ids.pending!
    await db.update(s.mission).set({ builderId: ids.chef }).where(eq(s.mission.id, mission))
    const builder = { id: ids.chef!, permissions: [] }
    await expectError(addAttachment(db, { id: ids.solo!, permissions: [] }, mission, { title: 'Karte', base64: PNG }), 403)
    await expectError(addAttachment(db, builder, mission, { title: 'Karte', base64: Buffer.from('<svg onload=alert(1)>').toString('base64') }), 400, 'PNG, JPG oder WebP')
    await expectError(addAttachment(db, builder, mission, { title: 'Karte', base64: Buffer.alloc(3 * 1024 * 1024 + 1, 1).toString('base64') }), 400, '3 MB')
    const { id } = await addAttachment(db, builder, mission, { title: '  Lagekarte Nord  ', base64: PNG })
    // „Alle Missionen verwalten“ darf auch
    await addAttachment(db, { id: ids.solo!, permissions: ['mission.manage'] }, mission, { title: '', base64: PNG })
    const list = await listAttachments(db, mission)
    expect(list.map(a => a.title)).toEqual(['Lagekarte Nord', 'Lagekarte'])
    expect(list[0]!.url).toBe(`/api/missions/${mission}/attachments/${id}`)
    const img = await loadAttachment(db, mission, id)
    expect(img?.mime).toBe('image/png')
    expect(await loadAttachment(db, ids.drill!, id)).toBeNull()
    await expectError(removeAttachment(db, { id: ids.solo!, permissions: [] }, mission, id), 403)
    await removeAttachment(db, builder, mission, id)
    expect((await listAttachments(db, mission)).map(a => a.title)).toEqual(['Lagekarte'])
  })

  it('Briefing-Anlagen: Dokumente nur mit Schalter briefing.reading, Titel aus dem Dateinamen (WUN-60)', async () => {
    const mission = ids.pending!
    await db.update(s.mission).set({ builderId: ids.chef }).where(eq(s.mission.id, mission))
    const builder = { id: ids.chef!, permissions: [] }
    const PDF = Buffer.from('%PDF-1.4\n% Probe\n').toString('base64')
    await expectError(addAttachment(db, builder, mission, { title: '', name: 'lage.pdf', base64: PDF }), 400, 'PNG, JPG oder WebP')
    const { id } = await addAttachment(db, builder, mission, { title: '', name: 'Hintergrund Lage.pdf', base64: PDF, docs: true })
    const doc = (await listAttachments(db, mission)).find(a => a.id === id)
    expect(doc).toMatchObject({ title: 'Hintergrund Lage', mime: 'application/pdf' })
    expect((await loadAttachment(db, mission, id))?.mime).toBe('application/pdf')
    await expectError(addAttachment(db, builder, mission, { title: 'x', name: 'x.html', base64: Buffer.from('<html>').toString('base64'), docs: true }), 400, 'OpenDocument')
    await removeAttachment(db, builder, mission, id)
  })

  it('Briefing-Anlagen im Entwurf: nur eigene, gehen beim Veröffentlichen an die Mission (WUN-45)', async () => {
    const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    const data = { details: { type: 'main_event' as const, title: `${tag} Entwurf`, date: '' } }
    const { id: draft } = await saveDraft(db, ids.chef!, null, data)
    await expectError(addDraftAttachment(db, ids.solo!, draft, { title: 'Aufklärung', base64: PNG }), 404)
    await expectError(addDraftAttachment(db, ids.chef!, draft, { title: 'x', base64: Buffer.from('GIF89a').toString('base64') }), 400, 'PNG, JPG oder WebP')
    const { id: a1 } = await addDraftAttachment(db, ids.chef!, draft, { title: ' Aufklärung Nord ', base64: PNG })
    const { id: a2 } = await addDraftAttachment(db, ids.chef!, draft, { title: 'Aufklärung Süd', base64: PNG })
    const list = await listDraftAttachments(db, ids.chef!, draft)
    expect(list.map(a => a.title)).toEqual(['Aufklärung Nord', 'Aufklärung Süd'])
    expect(list[0]!.url).toBe(`/api/mission-drafts/${draft}/attachments/${a1}`)
    expect((await loadDraftAttachment(db, ids.chef!, draft, a1))?.mime).toBe('image/png')
    // Fremde sehen weder Liste noch Bild
    await expectError(listDraftAttachments(db, ids.solo!, draft), 404)
    expect(await loadDraftAttachment(db, ids.solo!, draft, a1)).toBeNull()
    await expectError(removeDraftAttachment(db, ids.solo!, draft, a2), 404)
    await removeDraftAttachment(db, ids.chef!, draft, a2)

    // Veröffentlichen: Anlage hängt hinter die vorhandenen der Mission, dieselbe Datei
    const mission = ids.pending!
    const before = (await listAttachments(db, mission)).length
    const [src] = await db.select({ uploadId: s.missionDraftAttachment.uploadId }).from(s.missionDraftAttachment).where(eq(s.missionDraftAttachment.id, a1))
    expect(await adoptDraftAttachments(db, ids.solo!, draft, mission)).toBe(0)
    expect(await adoptDraftAttachments(db, ids.chef!, draft, mission)).toBe(1)
    const after = await listAttachments(db, mission)
    expect(after.map(a => a.title).slice(before)).toEqual(['Aufklärung Nord'])
    const [moved] = await db.select({ uploadId: s.briefingAttachment.uploadId }).from(s.briefingAttachment).where(eq(s.briefingAttachment.id, after.at(-1)!.id))
    expect(moved!.uploadId).toBe(src!.uploadId)
    expect(await deleteDraft(db, ids.chef!, draft)).toBe(true)
    expect((await loadAttachment(db, mission, after.at(-1)!.id))?.mime).toBe('image/png')

    // Entwurf verwerfen: Dateien der Anlagen verschwinden mit
    const { id: d2 } = await saveDraft(db, ids.chef!, null, data)
    const { id: a3 } = await addDraftAttachment(db, ids.chef!, d2, { title: 'Weg', base64: PNG })
    const [u] = await db.select({ uploadId: s.missionDraftAttachment.uploadId }).from(s.missionDraftAttachment).where(eq(s.missionDraftAttachment.id, a3))
    await deleteDraft(db, ids.chef!, d2)
    expect(await db.select().from(s.upload).where(eq(s.upload.id, u!.uploadId))).toEqual([])
  })

  it('Eigenes Missionsbild: ersetzt das Kartenbild, Entwurf übernimmt es beim Veröffentlichen (WUN-44)', async () => {
    const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    const uploadOf = async (id: number) => (await db.select({ c: s.mission.coverUploadId }).from(s.mission).where(eq(s.mission.id, id)))[0]!.c
    expect(missionImage(5, null, '/api/maps/1/image')).toBe('/api/maps/1/image')
    expect(missionImage(5, 9, '/api/maps/1/image')).toBe('/api/missions/5/cover?v=9')
    expect(missionImage(5, null, null)).toBeNull()

    const mission = ids.pending!
    await db.update(s.mission).set({ builderId: ids.chef }).where(eq(s.mission.id, mission))
    const builder = { id: ids.chef!, permissions: [] }
    await expectError(setMissionCover(db, { id: ids.solo!, permissions: [] }, mission, PNG), 403)
    await expectError(setMissionCover(db, builder, mission, Buffer.from('<svg/>').toString('base64')), 400, 'PNG, JPG oder WebP')
    const first = await setMissionCover(db, builder, mission, PNG)
    const firstUpload = await uploadOf(mission)
    expect(first.image).toBe(`/api/missions/${mission}/cover?v=${firstUpload}`)
    // Noch nicht veröffentlicht: nur für Mitglieder
    expect((await loadMissionCover(db, mission))?.public).toBe(false)
    // Neues Bild ersetzt das alte, die alte Datei ist weg
    await setMissionCover(db, builder, mission, PNG)
    expect(await uploadOf(mission)).not.toBe(firstUpload)
    expect(await db.select().from(s.upload).where(eq(s.upload.id, firstUpload!))).toEqual([])
    await setMissionCover(db, builder, mission, null)
    expect(await uploadOf(mission)).toBeNull()
    expect(await loadMissionCover(db, mission)).toBeNull()

    // Entwurf: nur eigene; beim Veröffentlichen an die Mission
    const { id: draft } = await saveDraft(db, ids.chef!, null, { details: { type: 'main_event', title: `${tag} Bild`, date: '' } })
    await expectError(setDraftCover(db, ids.solo!, draft, PNG), 404)
    const d = await setDraftCover(db, ids.chef!, draft, PNG)
    expect((await getDraft(db, ids.chef!, draft)).cover).toBe(d.image)
    expect((await loadDraftCover(db, ids.chef!, draft))?.mime).toBe('image/png')
    expect(await loadDraftCover(db, ids.solo!, draft)).toBeNull()
    expect(await adoptDraftCover(db, ids.solo!, draft, mission)).toBe(false)
    expect(await adoptDraftCover(db, ids.chef!, draft, mission)).toBe(true)
    expect(await uploadOf(mission)).not.toBeNull()
    expect((await getDraft(db, ids.chef!, draft)).cover).toBeNull()
    await deleteDraft(db, ids.chef!, draft)
    expect((await loadMissionCover(db, mission))?.mime).toBe('image/png')
    await setMissionCover(db, builder, mission, null)
  })
})
