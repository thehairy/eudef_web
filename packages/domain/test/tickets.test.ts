import { describe, expect, it } from 'vitest'
import {
  applyPreset, cleanChecklist, cleanFieldValue, defaultTicketConfig, deviceGuess, fmtFieldValue, linkStore, linkView, matchTicket, missingRequired,
  normalizeTicketConfig, openRequiredFor, presetsFor, stageOf, ticketConfigErrors, type TicketField, wishNotification,
  allowedTargets, checkMove, replyTarget, waitDue, workflowFor, defaultWorkflow,
} from '../src/index.ts'

const field = (x: Partial<TicketField>): TicketField => ({ id: 'f', name: 'Feld', type: 'text', options: [], kinds: ['bug'], required: false, member: 'none', help: '', ...x })

describe('Ticket-Konfiguration', () => {
  it('ohne gespeicherten Wert gilt der Standard mit „Im Test“', () => {
    const c = normalizeTicketConfig(null)
    expect(c.stages.map(s => s.id)).toEqual(['new', 'planned', 'progress', 'waiting', 'replied', 'test', 'done', 'declined'])
    expect(c.stages.find(s => s.id === 'waiting')!.wait).toBe(true)
    expect(c.workflows.map(w => w.id)).toEqual(['standard'])
    expect(c.stages.find(s => s.id === 'test')!.base).toBe('progress')
    expect(c.sys.points.on).toBe(false)
  })
  it('Grundstände kommen zurück, eingebaute behalten ihren Grundstand, Unsinn fällt weg', () => {
    const c = normalizeTicketConfig({
      stages: [{ id: 'new', name: 'Eingang', base: 'done' }, { id: 'wait', name: 'Wartet', base: 'planned', wip: 3 }, { id: 'x y', name: 'kaputt' }],
      fields: [{ id: 'a', name: 'A', type: 'select', options: ['1', '2'], kinds: ['bug', 'nope'], member: 'edit' }, { id: 'b' }],
      labels: ['Braucht Info', '#UI', 'ui'],
      sys: { release: { on: true, member: 'edit' } },
    })
    expect(c.stages.find(s => s.id === 'new')).toMatchObject({ name: 'Eingang', base: 'new' })
    expect(c.stages.find(s => s.id === 'wait')).toMatchObject({ base: 'planned', wip: 3 })
    expect(c.stages.some(s => s.id === 'declined')).toBe(true)
    expect(c.fields).toEqual([expect.objectContaining({ id: 'a', kinds: ['bug'], member: 'edit' })])
    expect(c.labels).toEqual(['braucht-info', 'ui'])
    // Release kann die Person nur sehen, nicht ausfüllen
    expect(c.sys.release.member).toBe('see')
  })
  it('Fehler: Auswahl braucht zwei Optionen, Feld eine Art', () => {
    const c = defaultTicketConfig()
    c.fields.push(field({ id: 'z', type: 'select', options: ['a'], kinds: [] }))
    expect(ticketConfigErrors(c)).toHaveLength(2)
    expect(ticketConfigErrors(defaultTicketConfig())).toEqual([])
  })
})

describe('Stände', () => {
  const c = defaultTicketConfig()
  it('Spalte: passende Stage, sonst eingebaute des Grundstands', () => {
    expect(stageOf(c, 'progress', 'test').id).toBe('test')
    expect(stageOf(c, 'done', 'test').id).toBe('done')
    expect(stageOf(c, 'planned', null).id).toBe('planned')
    expect(stageOf(c, 'planned', 'gibtsnicht').id).toBe('planned')
  })
})

describe('Felder', () => {
  it('prüft Werte je Typ', () => {
    expect(cleanFieldValue(field({ type: 'select', options: ['A', 'B'] }), 'B')).toEqual({ value: 'B' })
    expect(cleanFieldValue(field({ type: 'select', options: ['A', 'B'] }), 'C')).toHaveProperty('error')
    expect(cleanFieldValue(field({ type: 'multi', options: ['A', 'B', 'C'] }), ['C', 'A'])).toEqual({ value: ['A', 'C'] })
    expect(cleanFieldValue(field({ type: 'number' }), '3,5')).toEqual({ value: 3.5 })
    expect(cleanFieldValue(field({ type: 'date' }), '2027-02-30')).toEqual({ value: '2027-02-30' })
    expect(cleanFieldValue(field({ type: 'date' }), '30.02.')).toHaveProperty('error')
    expect(cleanFieldValue(field({ type: 'link' }), 'http://x.de')).toHaveProperty('error')
    expect(cleanFieldValue(field({ type: 'link' }), 'https://discord.com/channels/1')).toEqual({ value: 'https://discord.com/channels/1' })
    expect(cleanFieldValue(field({ type: 'person' }), 5, [4])).toHaveProperty('error')
    expect(cleanFieldValue(field({ type: 'bool' }), false)).toEqual({ value: false })
    expect(cleanFieldValue(field({ type: 'text' }), '  ')).toEqual({ value: null })
    expect(cleanFieldValue(field({ type: 'multi', options: ['A', 'B'] }), [])).toEqual({ value: null })
  })
  it('zeigt Werte an und findet fehlende Pflichtfelder', () => {
    expect(fmtFieldValue(field({ type: 'bool' }), true)).toBe('Ja')
    expect(fmtFieldValue(field({ type: 'date' }), '2027-03-12')).toBe('12.03.2027')
    expect(fmtFieldValue(field({ type: 'person' }), 3, id => `P${id}`)).toBe('P3')
    const req = field({ id: 'r', required: true })
    expect(missingRequired([req, field({ id: 'o' })], { r: '' })).toEqual([req])
    expect(missingRequired([req], { r: 'da' })).toEqual([])
  })
  it('Gerät aus dem Browser', () => {
    expect(deviceGuess({ ua: 'Mozilla/5.0 (Windows NT 10.0)', touch: false, screen: { w: 1920, h: 1080 } })).toBe('PC')
    expect(deviceGuess({ ua: 'Mozilla/5.0 (Linux; Android 14) Mobile', touch: true, screen: { w: 412, h: 915 } })).toBe('Handy')
    expect(deviceGuess({ ua: 'Mozilla/5.0 (iPad; CPU OS 17_0)', touch: true, screen: { w: 820, h: 1180 } })).toBe('Tablet')
    expect(deviceGuess(null)).toBeNull()
  })
})

describe('Checkliste und Presets', () => {
  const c = defaultTicketConfig()
  const bugfix = c.presets.find(p => p.id === 'bugfix')!
  it('Preset hängt fehlende Punkte an, setzt Priorität, Labels, Fälligkeit nur ohne Termin', () => {
    const t = { checklist: [], priority: 'mid' as const, labels: ['ui'], dueOn: null as string | null }
    expect(applyPreset(t, bugfix)).toBe(bugfix.items.length)
    expect(applyPreset(t, bugfix)).toBe(0)
    const privacy = c.presets.find(p => p.id === 'privacy')!
    applyPreset(t, privacy, new Date('2027-01-01T10:00:00Z'))
    expect(t).toMatchObject({ priority: 'high', labels: ['ui', 'datenschutz'], dueOn: '2027-01-31' })
  })
  it('Pflichtpunkte: „nach Deploy“ zählt erst für Umgesetzt', () => {
    const t = { checklist: [], priority: 'mid' as const, labels: [], dueOn: null }
    applyPreset(t, bugfix)
    expect(openRequiredFor(t.checklist, { id: 'test', base: 'progress' })).toHaveLength(3)
    expect(openRequiredFor(t.checklist, { id: 'done', base: 'done' })).toHaveLength(4)
    expect(openRequiredFor(t.checklist, { id: 'planned', base: 'planned' })).toHaveLength(0)
  })
  it('Presets je Art und Komponente', () => {
    const cc = defaultTicketConfig()
    cc.presets[0]!.components = ['sync']
    expect(presetsFor(cc, 'bug', 'sync').map(p => p.id)).toContain('bugfix')
    expect(presetsFor(cc, 'bug', 'missions').map(p => p.id)).not.toContain('bugfix')
  })
  it('Checkliste prüfen: leere Punkte weg, doppelte Kennungen neu, kaputte Links leer', () => {
    const l = cleanChecklist([{ id: 'a', t: 'Eins', d: true, link: 'javascript:alert(1)' }, { id: 'a', t: 'Zwei' }, { t: '  ' }])!
    expect(l.map(x => x.t)).toEqual(['Eins', 'Zwei'])
    expect(new Set(l.map(x => x.id)).size).toBe(2)
    expect(l[0]!.link).toBe('')
    expect(cleanChecklist('x')).toBeNull()
  })
})

describe('Verknüpfungen und Filter', () => {
  it('Richtung und Gegenrichtung', () => {
    expect(linkStore('blockedBy', 1, 2)).toEqual({ from: 2, to: 1, type: 'blocks' })
    expect(linkView('blocks', 2, 1)).toBe('blockedBy')
    expect(linkView('blocks', 2, 2)).toBe('blocks')
    expect(linkView('relates', 2, 1)).toBe('relates')
    expect(linkView('duplicates', 2, 1)).toBe('duplicatedBy')
  })
  it('Filter', () => {
    const t = { kind: 'bug' as const, stage: 'test', base: 'progress' as const, priority: 'high' as const, component: 'aar', labels: ['ui'], epicId: 3, releaseId: null, assigneeIds: [7] }
    expect(matchTicket(t, { mine: true, open: true }, 7)).toBe(true)
    expect(matchTicket(t, { mine: true }, 8)).toBe(false)
    expect(matchTicket(t, { unassigned: true }, 7)).toBe(false)
    expect(matchTicket(t, { labels: ['mobil', 'ui'], epic: [3], component: ['aar'] }, null)).toBe(true)
    expect(matchTicket(t, { release: [1] }, null)).toBe(false)
    expect(matchTicket({ ...t, base: 'done' }, { open: true }, null)).toBe(false)
  })
})

describe('Nachricht mit sichtbaren Änderungen', () => {
  it('nur sichtbare Felder geändert → „Aktualisiert“', () => {
    const m = wishNotification({ kind: 'bug', key: 'BUG-1', title: 'T', status: 'planned', statusChanged: false, comment: '', publicFiles: 0, changes: ['Bereich: AAR'] })
    expect(m).toEqual({ title: 'BUG-1 „T“: Aktualisiert', body: 'Stand: Eingeplant\nBereich: AAR' })
  })
})

describe('Workflows und Rückfragen', () => {
  const base = defaultTicketConfig()
  const stageOfId = (id: string) => base.stages.find(s => s.id === id)!

  it('alte Konfiguration ohne Workflows bekommt die Rückfrage-Stände vor „Im Test“ und den Standard-Workflow', () => {
    const old = { stages: [
      { id: 'new', name: 'Neu', base: 'new' }, { id: 'progress', name: 'In Arbeit', base: 'progress' }, { id: 'test', name: 'Im Test', base: 'progress' },
      { id: 'done', name: 'Umgesetzt', base: 'done' },
    ] }
    const c = normalizeTicketConfig(old)
    expect(c.stages.map(s => s.id)).toEqual(['new', 'progress', 'waiting', 'replied', 'test', 'done', 'planned', 'declined'])
    expect(c.workflows[0]!.replyTo).toBe('replied')
    // gespeichert mit Workflows: gelöschte Rückfrage-Stände kommen nicht wieder, Übergänge dorthin fallen weg
    const again = normalizeTicketConfig({ ...old, workflows: [defaultWorkflow()] })
    expect(again.stages.some(s => s.id === 'waiting')).toBe(false)
    expect(again.workflows[0]!.transitions.some(t => t.to === 'waiting')).toBe(false)
    expect(again.workflows[0]!.replyTo).toBe('')
  })
  it('jede Art gehört einem Workflow, sonst gilt der erste; Grundstände warten nie', () => {
    const c = normalizeTicketConfig({
      stages: [...base.stages, { id: 'new', name: 'X', base: 'new', wait: true }],
      workflows: [{ ...defaultWorkflow(), kinds: ['bug'] }, { ...defaultWorkflow(), id: 'w2', name: 'Wünsche', kinds: ['bug', 'wish'] }],
    })
    expect(c.workflows[1]!.kinds).toEqual(['wish'])
    expect(workflowFor(c, 'feedback').id).toBe('standard')
    expect(workflowFor(c, 'wish').id).toBe('w2')
    expect(c.stages.find(s => s.id === 'new')!.wait).toBe(false)
  })
  it('Rückfrage braucht eine Nachricht an die Person, ohne Person nicht', () => {
    expect(checkMove(base, 'bug', 'progress', 'waiting', { publicComment: false, hasMember: true }).error).toMatch(/Rückfrage stellen.*Nachricht/)
    expect(checkMove(base, 'bug', 'progress', 'waiting', { publicComment: true, hasMember: true })).toMatchObject({ error: null, transition: { id: 'ask' } })
    expect(checkMove(base, 'bug', 'progress', 'waiting', { publicComment: false, hasMember: false }).error).toBeNull()
    // frei (nicht streng): Wechsel ohne Übergang geht, Warte-Stand verlangt trotzdem die Frage
    expect(checkMove(base, 'bug', 'done', 'planned', { publicComment: false, hasMember: true })).toMatchObject({ error: null, transition: null })
    expect(checkMove(base, 'bug', 'done', 'waiting', { publicComment: false, hasMember: true }).error).toMatch(/braucht eine Nachricht/)
  })
  it('streng: nur Übergänge; ein genannter Übergang muss passen', () => {
    const c = { ...base, workflows: [{ ...defaultWorkflow(), strict: true }] }
    expect(checkMove(c, 'wish', 'new', 'test', { publicComment: true, hasMember: true }).error).toMatch(/nicht vorgesehen/)
    expect(checkMove(c, 'wish', 'new', 'planned', { publicComment: false, hasMember: true }).error).toBeNull()
    expect(checkMove(c, 'wish', 'new', 'planned', { transitionId: 'done', publicComment: false, hasMember: true }).error).toMatch(/passt nicht/)
    expect(allowedTargets(c, c.workflows[0]!, 'new').sort()).toEqual(['declined', 'new', 'planned', 'progress', 'waiting'].sort())
    expect(allowedTargets(base, base.workflows[0]!, 'new')).toHaveLength(base.stages.length)
  })
  it('Antwort der Person: aus dem Warte-Stand nach „Antwort erhalten“, sonst nur mit „aus jedem offenen Stand“', () => {
    expect(replyTarget(base, 'bug', stageOfId('waiting'))!.id).toBe('replied')
    expect(replyTarget(base, 'bug', stageOfId('progress'))).toBeNull()
    const open = { ...base, workflows: [{ ...defaultWorkflow(), replyFrom: 'open' as const }] }
    expect(replyTarget(open, 'bug', stageOfId('progress'))!.id).toBe('replied')
    expect(replyTarget(open, 'bug', stageOfId('done'))).toBeNull()
    expect(replyTarget(open, 'bug', stageOfId('replied'))).toBeNull()
  })
  it('Fristen im Warte-Stand: Erinnerung, Hinweis, Schließen', () => {
    const wf = { ...defaultWorkflow(), remindDays: 7, closeDays: 21, closeTo: 'declined' }
    expect(waitDue(wf, { days: 6, reminderStep: 0, reminderRule: true })).toBeNull()
    expect(waitDue(wf, { days: 7, reminderStep: 0, reminderRule: true })).toBe('remind')
    expect(waitDue(wf, { days: 14, reminderStep: 1, reminderRule: true })).toBe('escalate')
    expect(waitDue(wf, { days: 21, reminderStep: 2, reminderRule: false })).toBe('close')
    expect(waitDue({ ...wf, closeDays: 0 }, { days: 99, reminderStep: 2, reminderRule: true })).toBeNull()
  })
  it('Nachricht bei Rückfrage: „Rückfrage an dich“, Stand „Wartet auf deine Antwort“', () => {
    const m = wishNotification({ kind: 'bug', key: 'BUG-2', title: 'T', status: 'progress', statusChanged: true, comment: 'Welche Seite?', publicFiles: 0, asked: true, waiting: true })
    expect(m).toEqual({ title: 'BUG-2 „T“: Rückfrage an dich', body: 'Stand: Wartet auf deine Antwort\n\nWelche Seite?' })
  })
})
