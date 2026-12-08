/**
 * AAR-Fragenkatalog gegen eine echte MySQL: mitgelieferte Fragen aus der Migration, Anlegen, Ändern, Sortieren,
 * Löschen nur ohne Antworten, Typ fest bei Antworten. Testfragen hängen an einer eigenen Rolle, damit sie in
 * anderen Tests nie im Bogen erscheinen.
 */
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { type AarQuestionInput, EMPTY_CONDITIONS } from '@eudef/domain'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { aarQuestionAdmin, deleteAarQuestion, reorderAarQuestions, saveAarQuestion } from '../../server/lib/aar-questions'
import { ServiceError } from '../../server/lib/member-admin'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('AAR-Fragenkatalog gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `q${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const created: number[] = []
  const actor = () => ({ id: ids.chef!, callsign: `${tag}-chef` })
  const expectError = async (p: Promise<unknown>, status: number, text?: string) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
    if (text) expect((e as ServiceError).message).toContain(text)
  }
  const q = (over: Partial<AarQuestionInput> = {}): AarQuestionInput => ({
    section: 'equipment', label: `${tag} Standardausrüstung?`, hint: '', type: 'yesno', target: 'none', required: true, inStats: true,
    restricted: false, options: [], active: true, ...over,
    conditions: { ...EMPTY_CONDITIONS, roleIds: [ids.role!], ...over.conditions },
  })

  beforeAll(async () => {
    const [m] = await db.insert(s.member).values({ callsign: `${tag}-chef`, kind: 'person' })
    ids.chef = m.insertId
    const [a] = await db.insert(s.area).values({ code: `Q${tag}`.slice(0, 16), name: `${tag} Bereich`, color: '#888888' })
    ids.area = a.insertId
    const [r] = await db.insert(s.role).values({ slug: `${tag}-rolle`, name: `${tag} Rolle`, areaId: ids.area })
    ids.role = r.insertId
    const [o] = await db.insert(s.operation).values({ type: 'main_event', title: `${tag} Einsatz`, date: '2026-11-01' })
    ids.op = o.insertId
    const [x] = await db.insert(s.aar).values({ operationId: ids.op, feedbackRequired: true })
    ids.aar = x.insertId
  })

  afterAll(async () => {
    if (created.length) {
      await db.delete(s.aarAnswer).where(inArray(s.aarAnswer.questionId, created))
      await db.delete(s.aarQuestion).where(inArray(s.aarQuestion.id, created))
    }
    await db.delete(s.operation).where(eq(s.operation.id, ids.op!))
    await db.delete(s.auditLog).where(eq(s.auditLog.actorId, ids.chef!))
    await db.delete(s.role).where(eq(s.role.id, ids.role!))
    await db.delete(s.area).where(eq(s.area.id, ids.area!))
    await db.delete(s.member).where(eq(s.member.id, ids.chef!))
    await pool.end()
  })

  it('Migration liefert die bisherigen Fragen mit festen Schlüsseln', async () => {
    const { questions } = await aarQuestionAdmin(db)
    const keyed = questions.filter(x => x.key).map(x => x.key)
    expect(keyed).toEqual(expect.arrayContaining(['mission', 'zeus', 'team', 'lead', 'best', 'worst', 'good', 'change', 'other']))
    expect(questions.find(x => x.key === 'zeus')).toMatchObject({ target: 'each_zeus', required: true, type: 'scale' })
    expect(questions.find(x => x.key === 'worst')).toMatchObject({ restricted: true, required: false, type: 'person' })
  })

  it('Anlegen, Folgefrage, Sortieren, Ändern', async () => {
    ids.yes = await saveAarQuestion(db, actor(), null, q())
    created.push(ids.yes)
    await expectError(saveAarQuestion(db, actor(), null, q({ label: ' ' })), 400, 'Fragetext')
    await expectError(saveAarQuestion(db, actor(), null, q({ type: 'choice', options: ['Nur eine'] })), 400, 'zwei Optionen')
    ids.why = await saveAarQuestion(db, actor(), null, q({ label: `${tag} Warum nicht?`, type: 'text', conditions: { ...EMPTY_CONDITIONS, roleIds: [ids.role!], ifAnswer: { questionId: ids.yes, values: [0] } } }))
    created.push(ids.why)
    const after = (await aarQuestionAdmin(db)).questions
    const mine = after.filter(x => created.includes(x.id))
    expect(mine.map(x => x.id)).toEqual([ids.yes, ids.why])
    expect(mine[1]!.conditions.ifAnswer).toEqual({ questionId: ids.yes, values: [0] })

    const section = after.filter(x => x.section === 'equipment').map(x => x.id)
    await expectError(reorderAarQuestions(db, actor(), 'equipment', [ids.why!]), 409)
    await reorderAarQuestions(db, actor(), 'equipment', [...section].reverse())
    const resorted = (await aarQuestionAdmin(db)).questions.filter(x => x.section === 'equipment').map(x => x.id)
    expect(resorted).toEqual([...section].reverse())
    // Mitgelieferte Fragen des Abschnitts wieder in ihre Reihenfolge, andere Tests teilen die Datenbank
    await reorderAarQuestions(db, actor(), 'equipment', section)

    // Elternfrage kann nicht Typ wechseln, solange eine Folgefrage an ihr hängt
    await expectError(saveAarQuestion(db, actor(), ids.yes, q({ type: 'scale' })), 409, 'hängen andere ab')
    await saveAarQuestion(db, actor(), ids.yes, q({ label: `${tag} Standardausrüstung benutzt?`, hint: 'Laut Loadout', required: false }))
    expect((await aarQuestionAdmin(db)).questions.find(x => x.id === ids.yes)).toMatchObject({ label: `${tag} Standardausrüstung benutzt?`, hint: 'Laut Loadout', required: false })
  })

  it('Löschen nur ohne Antworten und Abhängige; mitgelieferte nie; Typ fest bei Antworten', async () => {
    await expectError(deleteAarQuestion(db, actor(), ids.yes!), 409, 'hängt von dieser ab')
    const keyed = (await aarQuestionAdmin(db)).questions.find(x => x.key === 'other')!
    await expectError(deleteAarQuestion(db, actor(), keyed.id), 409, 'Mitgelieferte')

    // Eine Antwort auf die Folgefrage: dann weder löschen noch Typ ändern
    {
      const [fb] = await db.insert(s.missionFeedback).values({ aarId: ids.aar!, memberId: ids.chef! })
      await db.insert(s.aarAnswer).values({ feedbackId: fb.insertId, questionId: ids.why!, text: 'Eigenes Loadout', label: 'Warum nicht?' })
      await expectError(deleteAarQuestion(db, actor(), ids.why!), 409, 'deaktiviere')
      await expectError(saveAarQuestion(db, actor(), ids.why!, q({ label: `${tag} Warum nicht?`, type: 'scale', conditions: { ...EMPTY_CONDITIONS, roleIds: [ids.role!], ifAnswer: { questionId: ids.yes!, values: [0] } } })), 400, 'Typ')
      await saveAarQuestion(db, actor(), ids.why!, q({ label: `${tag} Warum nicht?`, type: 'text', active: false, conditions: { ...EMPTY_CONDITIONS, roleIds: [ids.role!], ifAnswer: { questionId: ids.yes!, values: [0] } } }))
      expect((await aarQuestionAdmin(db)).questions.find(x => x.id === ids.why)).toMatchObject({ active: false, answers: 1 })
      await db.delete(s.missionFeedback).where(eq(s.missionFeedback.id, fb.insertId))
    }
    await deleteAarQuestion(db, actor(), ids.why!)
    await deleteAarQuestion(db, actor(), ids.yes!)
    created.length = 0
    expect((await aarQuestionAdmin(db)).questions.some(x => x.id === ids.yes)).toBe(false)
  })
})
