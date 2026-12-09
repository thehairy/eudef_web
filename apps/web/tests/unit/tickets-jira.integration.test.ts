/**
 * Tickets wie Jira gegen eine echte MySQL: Stände mit Grundstand, eigene Felder, Checkliste und Presets, Verknüpfungen,
 * Komponenten-Zuständige, Beobachter, Massenbearbeitung, Konfiguration, Workflows und Rückfragen an die Person. Ohne DATABASE_URL übersprungen. Erfundene Personen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { defaultTicketConfig, defaultWorkflow, TICKET_SETTING } from '@eudef/domain'
import { loadInbox } from '../../server/lib/notifications.ts'
import { dashboardTasks } from '../../server/lib/dashboard.ts'
import { allWishes, bulkUpdate, createTicket, myWishes, ReplyInput, replyToWish, runTicketRules, SubmitInput, submitWish, updateWish } from '../../server/lib/portal-wishes.ts'
import { createEpic, loadTicketConfig, nextRelease, saveTicketConfig } from '../../server/lib/tickets.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Tickets wie Jira (MySQL)', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `tj${Date.now().toString(36)}`
  const ids: Record<'chef' | 'zweit' | 'muster', number> = { chef: 0, zweit: 0, muster: 0 }
  const me = (k: keyof typeof ids) => ({ id: ids[k], callsign: `${tag}-${k}` })
  const find = async (id: number) => (await allWishes(db)).wishes.find(w => w.id === id)!
  const inbox = async (k: keyof typeof ids, key: string) => (await loadInbox(db, me(k))).items.filter(i => i.title.startsWith(`${key} `))
  let savedConfig: unknown = undefined
  const epics: number[] = []

  beforeAll(async () => {
    for (const k of Object.keys(ids) as (keyof typeof ids)[]) {
      ids[k] = (await db.insert(s.member).values({ callsign: `${tag}-${k}`, isSuperuser: k !== 'muster' }))[0].insertId
    }
    const [row] = await db.select().from(s.setting).where(eq(s.setting.key, TICKET_SETTING))
    savedConfig = row?.value
  })

  afterAll(async () => {
    if (savedConfig === undefined) await db.delete(s.setting).where(eq(s.setting.key, TICKET_SETTING))
    else await db.update(s.setting).set({ value: savedConfig }).where(eq(s.setting.key, TICKET_SETTING))
    const mine = await db.select({ id: s.notificationReceipt.notificationId }).from(s.notificationReceipt).where(inArray(s.notificationReceipt.memberId, Object.values(ids)))
    if (mine.length) await db.delete(s.notification).where(inArray(s.notification.id, mine.map(r => r.id)))
    await db.delete(s.portalWish).where(inArray(s.portalWish.memberId, Object.values(ids)))
    if (epics.length) await db.delete(s.portalEpic).where(inArray(s.portalEpic.id, epics))
    await db.delete(s.member).where(inArray(s.member.id, Object.values(ids)))
    await pool.end()
  })

  it('Im Test: eigene Spalte, Person sieht weiter In Arbeit und bekommt keine Nachricht', async () => {
    const w = await submitWish(db, me('muster'), SubmitInput.parse({ kind: 'wish', title: `${tag} Kalender`, body: 'x' }))
    await updateWish(db, me('chef'), w.id, { stage: 'progress' })
    expect(await inbox('muster', w.key)).toHaveLength(1)
    const r = await updateWish(db, me('chef'), w.id, { stage: 'test' })
    expect(r.notified).toBe(false)
    expect(await inbox('muster', w.key)).toHaveLength(1)
    expect(await find(w.id)).toMatchObject({ stage: 'test', status: 'progress' })
    const [mine] = await myWishes(db, ids.muster)
    expect(mine).toMatchObject({ status: 'progress' })
    expect(mine!.entries.some(e => e.body.includes('Im Test'))).toBe(false)
  })

  it('Eigene Felder: Person füllt aus, Pflicht und Prüfung, sichtbare Änderung in EINER Nachricht', async () => {
    await expect(submitWish(db, me('muster'), SubmitInput.parse({ kind: 'bug', title: `${tag} Fehler`, body: 'x', fields: { often: 'Selten' } }))).rejects.toThrow('ungültig')
    await expect(submitWish(db, me('muster'), SubmitInput.parse({ kind: 'bug', title: `${tag} Fehler`, body: 'x', fields: { effort: 'S · ein Abend' } }))).rejects.toThrow('Unbekanntes Feld')
    const w = await submitWish(db, me('muster'), SubmitInput.parse({ kind: 'bug', title: `${tag} Fehler`, body: 'x', fields: { often: 'Immer', device: 'Handy' }, component: 'missions' }))
    expect(await find(w.id)).toMatchObject({ fields: { often: 'Immer', device: 'Handy' }, component: 'missions' })
    // Interne Felder ändern: keine Nachricht; „Person sieht“-Feld ändern: eine
    const r1 = await updateWish(db, me('chef'), w.id, { fields: { effort: 'S · ein Abend', testnotes: 'mit 40 Slots' } })
    expect(r1.notified).toBe(false)
    const r2 = await updateWish(db, me('chef'), w.id, { fields: { often: 'Manchmal' }, comment: 'Danke!' })
    expect(r2.notified).toBe(true)
    const msgs = await inbox('muster', w.key)
    expect(msgs).toHaveLength(1)
    const [mine] = (await myWishes(db, ids.muster)).filter(x => x.id === w.id)
    expect(mine!.facts).toEqual(expect.arrayContaining([{ label: 'Bereich', value: 'Missionen & Slotting' }, { label: 'Wie oft passiert es?', value: 'Manchmal' }]))
    expect(mine!.facts.some(f => f.label === 'Aufwand')).toBe(false)
    // Wert entfernen
    await updateWish(db, me('chef'), w.id, { fields: { effort: null } })
    expect((await find(w.id)).fields).not.toHaveProperty('effort')
  })

  it('Preset „Bugfix“ kommt beim Wechsel nach In Arbeit; offene Pflichtpunkte stehen im Verlauf, sperren nicht', async () => {
    const t = await createTicket(db, me('chef'), { kind: 'bug', title: `${tag} Slotliste springt`, body: 'x' })
    expect((await find(t.id)).checklist).toHaveLength(0)
    expect((await find(t.id)).watcherIds).toEqual([ids.chef])
    await updateWish(db, me('chef'), t.id, { stage: 'progress' })
    const w = await find(t.id)
    expect(w.checklist.length).toBe(defaultTicketConfig().presets.find(p => p.id === 'bugfix')!.items.length)
    expect(w.checklist.every(x => x.preset === 'Bugfix')).toBe(true)
    // Nochmals anwenden: keine Doppelten
    await updateWish(db, me('chef'), t.id, { presetIds: ['bugfix'] })
    expect((await find(t.id)).checklist.length).toBe(w.checklist.length)
    // Nach Im Test trotz offener Pflichtpunkte
    await updateWish(db, me('chef'), t.id, { stage: 'test' })
    const log = (await find(t.id)).entries.map(e => e.body).join('\n')
    expect(log).toMatch(/Trotz \d offener Pflichtpunkte nach „Im Test“/)
    // Abhaken
    const items = (await find(t.id)).checklist.map(x => ({ ...x, d: true }))
    await updateWish(db, me('chef'), t.id, { checklist: items })
    expect((await find(t.id)).checklist.every(x => x.d)).toBe(true)
  })

  it('Komponente mit Standard-Zuständigen; Beobachter und @Erwähnung bekommen eine Glocke', async () => {
    const cfg = await loadTicketConfig(db)
    cfg.components = cfg.components.map(c => (c.id === 'aar' ? { ...c, leads: [ids.zweit] } : c))
    await saveTicketConfig(db, me('chef'), cfg)
    const t = await createTicket(db, me('chef'), { kind: 'wish', title: `${tag} AAR-Fragen`, body: 'x' })
    await updateWish(db, me('chef'), t.id, { component: 'aar' })
    expect((await find(t.id)).assignees.map(a => a.id)).toEqual([ids.zweit])
    expect(await inbox('zweit', t.key)).toHaveLength(1)
    // zweit beobachtet; chef ändert → Glocke an zweit (nicht an chef selbst)
    await updateWish(db, me('chef'), t.id, { watcherIds: [ids.chef, ids.zweit] })
    await updateWish(db, me('chef'), t.id, { priority: 'high' })
    expect((await inbox('zweit', t.key)).some(n => n.title.includes('geändert'))).toBe(true)
    expect((await inbox('chef', t.key))).toHaveLength(0)
    await updateWish(db, me('zweit'), t.id, { comment: `@${tag}-chef bitte ansehen`, internal: true })
    expect((await inbox('chef', t.key)).some(n => n.title.includes('erwähnt'))).toBe(true)
  })

  it('Verknüpfungen aus beiden Richtungen; Regel „Duplikat“ lehnt ab und schickt eine Nachricht', async () => {
    const cfg = await loadTicketConfig(db)
    cfg.rules.duplicate = true
    await saveTicketConfig(db, me('chef'), cfg)
    const a = await createTicket(db, me('chef'), { kind: 'wish', title: `${tag} A`, body: 'x' })
    const b = await createTicket(db, me('chef'), { kind: 'wish', title: `${tag} B`, body: 'x' })
    await updateWish(db, me('chef'), b.id, { links: [{ view: 'blockedBy', id: a.id }] })
    expect((await find(a.id)).links).toEqual([expect.objectContaining({ view: 'blocks', key: b.key })])
    expect((await find(b.id)).links).toEqual([expect.objectContaining({ view: 'blockedBy', key: a.key })])
    // Richtung umdrehen ersetzt die alte Verknüpfung
    await updateWish(db, me('chef'), b.id, { links: [{ view: 'relates', id: a.id }] })
    expect((await find(a.id)).links).toEqual([expect.objectContaining({ view: 'relates' })])

    const dup = await submitWish(db, me('muster'), SubmitInput.parse({ kind: 'wish', title: `${tag} doppelt`, body: 'x' }))
    await updateWish(db, me('chef'), dup.id, { links: [{ view: 'duplicates', id: a.id }] })
    expect(await find(dup.id)).toMatchObject({ status: 'declined', stage: 'declined' })
    const n = await inbox('muster', dup.key)
    expect(n).toHaveLength(1)
    expect(n[0]!.body).toContain(a.key)
  })

  it('Massenbearbeitung, Epic und Release; Fälligkeit morgen → Glocke an Zuständige', async () => {
    const e = await createEpic(db, me('chef'), { title: `${tag} Epic` })
    epics.push(e.id)
    expect(e.key).toMatch(/^EPC-\d+$/)
    const next = await nextRelease(db)
    const a = await createTicket(db, me('chef'), { kind: 'wish', title: `${tag} M1`, body: 'x' })
    const b = await createTicket(db, me('chef'), { kind: 'bug', title: `${tag} M2`, body: 'x' })
    const r = await bulkUpdate(db, me('chef'), { ids: [a.id, b.id], priority: 'high', addLabel: 'UI', releaseId: next, epicId: e.id, addAssignee: ids.zweit })
    expect(r.updated).toBe(2)
    for (const id of [a.id, b.id]) expect(await find(id)).toMatchObject({ priority: 'high', labels: ['ui'], releaseId: next, epicId: e.id, assignees: [expect.objectContaining({ id: ids.zweit })] })

    const tomorrow = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date(Date.now() + 86400_000))
    await updateWish(db, me('chef'), a.id, { dueOn: tomorrow })
    const res = await runTicketRules(db, await loadTicketConfig(db))
    expect(res.due).toBeGreaterThanOrEqual(1)
    expect((await inbox('zweit', a.key)).some(x => x.title.includes('morgen fällig'))).toBe(true)
    // nur einmal
    await runTicketRules(db, await loadTicketConfig(db))
    expect((await inbox('zweit', a.key)).filter(x => x.title.includes('fällig'))).toHaveLength(1)
  })

  it('Konfiguration: Grundstände bleiben, kaputte Felder fallen weg, Fehler bei zu wenigen Optionen', async () => {
    const cfg = await loadTicketConfig(db)
    await expect(saveTicketConfig(db, me('chef'), { ...cfg, fields: [...cfg.fields, { id: 'x1', name: 'Kaputt', type: 'select', options: ['nur eine'], kinds: ['bug'], required: false, member: 'none', help: '' }] })).rejects.toThrow('mindestens zwei Optionen')
    const saved = await saveTicketConfig(db, me('chef'), { ...cfg, stages: cfg.stages.filter(x => x.id !== 'planned'), fields: [...cfg.fields, { id: 'bad id!', name: 'x' }] })
    expect(saved.stages.some(x => x.id === 'planned')).toBe(true)
    expect(saved.fields.some(f => f.name === 'x')).toBe(false)
  })

  it('Rückfrage: Nachricht Pflicht, Person sieht „Wartet auf deine Antwort“, Antwort landet wieder beim Team', async () => {
    const w = await submitWish(db, me('muster'), SubmitInput.parse({ kind: 'bug', title: `${tag} Rückfrage`, body: 'x' }))
    await updateWish(db, me('chef'), w.id, { stage: 'progress', notify: false })
    await expect(updateWish(db, me('chef'), w.id, { stage: 'waiting', transition: 'ask' })).rejects.toThrow('braucht eine Nachricht')
    await expect(updateWish(db, me('chef'), w.id, { stage: 'waiting', comment: 'intern', internal: true })).rejects.toThrow('braucht eine Nachricht')
    const r = await updateWish(db, me('chef'), w.id, { stage: 'waiting', transition: 'ask', comment: 'Auf welcher Seite genau?' })
    expect(r.notified).toBe(true)
    const n = await inbox('muster', w.key)
    expect(n[0]).toMatchObject({ title: expect.stringContaining('Rückfrage an dich') })
    expect(n[0]!.body).toContain('Auf welcher Seite genau?')
    const mine = (await myWishes(db, ids.muster)).find(x => x.id === w.id)!
    expect(mine).toMatchObject({ waiting: true, status: 'progress' })
    expect((await dashboardTasks(db, { memberId: ids.muster, permissions: [], isSuperuser: false })).ticketQuestions).toEqual([expect.objectContaining({ key: w.key })])

    // Niemand zuständig: die Antwort geht an den, der gefragt hat
    const res = await replyToWish(db, me('muster'), w.id, ReplyInput.parse({ body: 'Auf der Einsatzseite.' }))
    expect(res.stage).toBe('Antwort erhalten')
    expect(await find(w.id)).toMatchObject({ stage: 'replied', status: 'progress', memberReplied: true })
    expect((await inbox('chef', w.key)).some(x => x.title.includes(`Antwort von ${tag}-muster`))).toBe(true)
    expect((await myWishes(db, ids.muster)).find(x => x.id === w.id)).toMatchObject({ waiting: false })
    expect((await dashboardTasks(db, { memberId: ids.muster, permissions: [], isSuperuser: false })).ticketQuestions).toEqual([])
  })

  it('Workflow streng je Art, „mir zuweisen“, Massenbearbeitung lässt Unerlaubtes aus', async () => {
    const cfg = await loadTicketConfig(db)
    const wf = defaultWorkflow()
    await saveTicketConfig(db, me('chef'), { ...cfg, workflows: [
      { ...wf, kinds: ['bug', 'feedback'] },
      { ...wf, id: 'wunsch', name: 'Wünsche', kinds: ['wish'], strict: true, transitions: wf.transitions.map(t => (t.id === 'start' ? { ...t, assignMe: true } : t)) },
    ] })
    try {
      const a = await submitWish(db, me('muster'), SubmitInput.parse({ kind: 'wish', title: `${tag} streng`, body: 'x' }))
      const b = await submitWish(db, me('muster'), SubmitInput.parse({ kind: 'bug', title: `${tag} frei`, body: 'x' }))
      await expect(updateWish(db, me('chef'), a.id, { stage: 'test' })).rejects.toThrow('nicht vorgesehen')
      await updateWish(db, me('chef'), a.id, { stage: 'progress', transition: 'start' })
      expect((await find(a.id)).assignees.map(x => x.id)).toEqual([ids.chef])
      // Fehler: frei, kein Zuweisen (Standard-Workflow)
      await updateWish(db, me('chef'), b.id, { stage: 'test' })
      expect((await find(b.id)).assignees).toEqual([])
      const r = await bulkUpdate(db, me('chef'), { ids: [a.id, b.id], stage: 'planned' })
      expect(r).toMatchObject({ updated: 1, skipped: 1 })
      expect(await find(b.id)).toMatchObject({ stage: 'planned' })
    }
    finally {
      await saveTicketConfig(db, me('chef'), cfg)
    }
  })

  it('Fristen im Warte-Stand: Erinnerung, dann ohne Antwort schließen mit einer Nachricht', async () => {
    const cfg = await loadTicketConfig(db)
    await saveTicketConfig(db, me('chef'), { ...cfg, rules: { ...cfg.rules, reminder: true }, workflows: [{ ...defaultWorkflow(), remindDays: 3, closeDays: 10, closeTo: 'declined' }] })
    try {
      const w = await submitWish(db, me('muster'), SubmitInput.parse({ kind: 'wish', title: `${tag} still`, body: 'x' }))
      await updateWish(db, me('chef'), w.id, { stage: 'waiting', comment: 'Noch aktuell?', assigneeIds: [ids.zweit] })
      const tc = await loadTicketConfig(db)
      const day = 86400_000
      await runTicketRules(db, tc, new Date(Date.now() + 4 * day))
      expect((await inbox('muster', w.key)).some(x => x.title.includes('Rückfrage offen'))).toBe(true)
      await runTicketRules(db, tc, new Date(Date.now() + 7 * day))
      expect((await inbox('zweit', w.key)).some(x => x.title.includes('antwortet nicht'))).toBe(true)
      const res = await runTicketRules(db, tc, new Date(Date.now() + 11 * day))
      expect(res.closed).toBeGreaterThanOrEqual(1)
      expect(await find(w.id)).toMatchObject({ stage: 'declined', status: 'declined' })
      const closed = (await inbox('muster', w.key)).filter(x => x.title.includes('Abgelehnt'))
      expect(closed).toHaveLength(1)
      expect(closed[0]!.body).toContain('keine Antwort')
    }
    finally {
      await saveTicketConfig(db, me('chef'), cfg)
    }
  })
})
