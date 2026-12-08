/**
 * Führungsbewertung im AAR (Schritt 4) gegen eine echte MySQL: Führungsebene der Rolle (Rollen & Bereiche), Ziele aus
 * der archivierten Slotliste, Pflicht je Führer und je Gruppenmitglied, Nicht-Erschienene fallen weg.
 * Nur erfundene Personen und Rollen mit Lauf-Präfix.
 */
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { eventView, submitFeedback } from '../../server/lib/event.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'
import type { Viewer } from '../../server/lib/mission-actions.ts'
import { roleData, updateRole } from '../../server/lib/role-admin.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('AAR-Führungsbewertung gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `l${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const PEOPLE = ['zeus', 'grp', 'trp', 'sch', 'weg', 'bravo']
  const viewer = (k: string): Viewer => ({ id: ids[k]!, callsign: `${tag}-${k}`, permissions: [] })
  type FormItem = { id: number, key: string | null, type: string, options: string[], targets: { id: number | null, name: string, sub?: string }[] }
  const formOf = async (k: string) => {
    const f = (await eventView(db, ids.op!, viewer(k)))!.feedback
    return ('form' in f ? f.form : []) as FormItem[]
  }
  /** Alles beantworten, was im Bogen steht (Personenwahl ist nicht Pflicht) */
  const fill = (form: FormItem[], skip: string[] = []) => ({
    answers: form.filter(q => q.type !== 'person' && !skip.includes(q.key ?? '')).flatMap(q => q.targets.map(t => ({
      questionId: q.id,
      targetId: t.id,
      value: q.type === 'scale' ? 4 : q.type === 'yesno' ? 1 : q.type === 'percent' ? 50 : null,
      text: q.type === 'choice' ? q.options[0]! : q.type === 'text' ? 'Passt' : '',
      memberId: null,
    }))),
  })

  beforeAll(async () => {
    const [m] = await db.insert(s.member).values(PEOPLE.map(k => ({ callsign: `${tag}-${k}`, kind: 'person' as const })))
    PEOPLE.forEach((k, i) => (ids[k] = m.insertId + i))
    const [a] = await db.insert(s.area).values({ code: `L${tag}`.slice(0, 16), name: `${tag} Bereich`, color: '#888888' })
    ids.area = a.insertId
    for (const r of ['grp', 'trp', 'sch']) {
      const [x] = await db.insert(s.role).values({ slug: `${tag}-${r}`, name: `${tag} ${r}`, areaId: ids.area })
      ids[`role_${r}`] = x.insertId
    }
    const [o] = await db.insert(s.operation).values({ type: 'main_event', title: `${tag} Einsatz`, date: '2026-11-01' })
    ids.op = o.insertId
    await db.insert(s.operationZeus).values({ operationId: ids.op, position: 0, memberId: ids.zeus! })
    const [x] = await db.insert(s.aar).values({ operationId: ids.op, feedbackRequired: true })
    ids.aar = x.insertId
    const slot = (k: string, group: string, squad: string, role: string, noShow = false) => ({
      aarId: ids.aar!, groupName: group, groupSort: group === 'Alpha' ? 1 : 2, squadKey: squad, roleId: ids[`role_${role}`]!, roleName: `${tag} ${role}`, areaId: ids.area!, memberId: ids[k]!, noShow,
    })
    await db.insert(s.aarSlot).values([
      slot('grp', 'Alpha', 'L', 'grp'), slot('trp', 'Alpha', '1', 'trp'), slot('sch', 'Alpha', '1', 'sch'), slot('weg', 'Alpha', '1', 'sch', true),
      slot('bravo', 'Bravo', '', 'sch'),
    ])
    await db.insert(s.participation).values(['grp', 'trp', 'sch', 'bravo'].map(k => ({ operationId: ids.op!, memberId: ids[k]!, roleId: ids.role_sch!, roleName: 'x', areaId: ids.area! })))
  })

  afterAll(async () => {
    await db.delete(s.operation).where(eq(s.operation.id, ids.op!))
    await db.delete(s.auditLog).where(inArray(s.auditLog.actorId, [ids.zeus!]))
    await db.delete(s.role).where(inArray(s.role.id, [ids.role_grp!, ids.role_trp!, ids.role_sch!]))
    await db.delete(s.area).where(eq(s.area.id, ids.area!))
    await db.delete(s.member).where(inArray(s.member.id, PEOPLE.map(k => ids[k]!)))
    await pool.end()
  })

  it('ohne Führungsebene nur die Gruppen-Tabelle, ohne Nicht-Erschienene', async () => {
    const form = await formOf('sch')
    expect(form.some(q => q.key === 'lead_up' || q.key === 'lead_good')).toBe(false)
    expect(form.find(q => q.key === 'conduct')!.targets.map(t => t.id)).toEqual([ids.grp, ids.trp])
    // Allein in der Gruppe: keine Tabelle
    expect((await formOf('bravo')).some(q => q.key === 'conduct')).toBe(false)
    // „Teamleitung“ ersetzen die Fragen je Führer
    expect(form.some(q => q.key === 'lead')).toBe(false)
  })

  it('Führungsebene in Rollen & Bereiche; Schütze bewertet Gruppen- und Truppführer, Truppführer die Formationen', async () => {
    const actor = { id: ids.zeus!, callsign: `${tag}-zeus` }
    await updateRole(db, actor, ids.role_grp!, { leadLevel: 'group' })
    await updateRole(db, actor, ids.role_trp!, { leadLevel: 'team' })
    expect((await roleData(db)).roles.find(r => r.id === ids.role_grp)!.leadLevel).toBe('group')

    const sch = await formOf('sch')
    const up = sch.find(q => q.key === 'lead_up')!
    expect(up.targets).toEqual([
      { id: ids.grp, name: `${tag}-grp`, sub: `Dein Gruppenführer · ${tag} grp` },
      { id: ids.trp, name: `${tag}-trp`, sub: `Dein Truppführer · ${tag} trp` },
    ])
    expect(sch.some(q => q.key === 'lead_form')).toBe(false)
    expect(sch.some(q => q.key === 'lead_good')).toBe(true)
    const trp = await formOf('trp')
    expect(trp.find(q => q.key === 'lead_form')!.targets.map(t => t.id)).toEqual([ids.grp])
    const grp = await formOf('grp')
    expect(grp.find(q => q.key === 'down_lead')!.targets.map(t => t.id)).toEqual([ids.trp])
    expect(grp.some(q => q.key === 'lead_up')).toBe(false)
    // Hauptzeus ohne Zugführer: nichts zu bewerten
    expect((await formOf('zeus')).some(q => q.key?.startsWith('down_'))).toBe(false)
  })

  it('Ausrüstung: bei „Nein“ ist „Warum nicht?“ Pflicht (AAR Schritt 5), Zeus bekommt die Frage nicht', async () => {
    const form = await formOf('bravo')
    const std = form.find(q => q.key === 'equipment_std')!
    expect(form.some(q => q.key === 'equipment_why')).toBe(true)
    const no = fill(form, ['equipment_why'])
    no.answers.find(a => a.questionId === std.id)!.value = 0
    const e = await submitFeedback(db, viewer('bravo'), ids.op!, no).then(() => null, (x: unknown) => x)
    expect((e as ServiceError).message).toContain('Warum nicht?')
    // Bei „Ja“ entfällt die Folgefrage
    await submitFeedback(db, viewer('bravo'), ids.op!, fill(form, ['equipment_why']))
    expect((await formOf('zeus')).some(q => q.key === 'equipment_std')).toBe(false)
  })

  it('Pflicht je Führer; Bewertungen von Personen außerhalb fallen weg', async () => {
    const form = await formOf('sch')
    const e = await submitFeedback(db, viewer('sch'), ids.op!, fill(form, ['lead_up'])).then(() => null, (x: unknown) => x)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).message).toContain(`Führung · ${tag}-grp`)
    const all = fill(form)
    const conduct = form.find(q => q.key === 'conduct')!
    all.answers.push({ questionId: conduct.id, targetId: ids.bravo!, value: 1, text: '', memberId: null })
    await submitFeedback(db, viewer('sch'), ids.op!, all)
    const stored = await db.select().from(s.aarAnswer).innerJoin(s.missionFeedback, eq(s.missionFeedback.id, s.aarAnswer.feedbackId))
      .where(eq(s.missionFeedback.memberId, ids.sch!))
    expect(stored.filter(x => x.aar_answer.questionId === conduct.id).map(x => x.aar_answer.targetMemberId).sort()).toEqual([ids.grp, ids.trp].sort())
    // Vertraulich: ohne Recht keine Auswertung der Führungsnoten
    const res = (await eventView(db, ids.op!, viewer('trp')))!.feedback.results!
    expect(res.questions.some(q => q.key === 'lead_up' || q.key === 'conduct')).toBe(false)
  })

  it('Fachführung für einen Bereich: alle mit Slot im Bereich bewerten die Rolle, gruppenübergreifend', async () => {
    const actor = { id: ids.zeus!, callsign: `${tag}-zeus` }
    await updateRole(db, actor, ids.role_grp!, { leadAreaId: ids.area! })
    try {
      expect((await roleData(db)).roles.find(r => r.id === ids.role_grp)!.leadAreaId).toBe(ids.area)
      // Bravo hat keinen eigenen Führer; die Fachführung aus Gruppe Alpha bewertet er trotzdem
      expect((await formOf('bravo')).find(q => q.key === 'lead_up')!.targets).toEqual([
        { id: ids.grp, name: `${tag}-grp`, sub: `Deine Fachführung · ${tag} grp` },
      ])
      // Umgekehrt bewertet die Fachführung alle Anwesenden des Bereichs, gruppenübergreifend
      const own = await formOf('grp')
      expect(own.find(q => q.key === 'area_work')!.targets.map(t => t.id)).toEqual([ids.trp, ids.sch, ids.bravo])
      expect((await formOf('bravo')).some(q => q.key === 'area_work')).toBe(false)
    }
    finally {
      await updateRole(db, actor, ids.role_grp!, { leadAreaId: null })
    }
  })
})
