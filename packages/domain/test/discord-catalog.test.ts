import { describe, expect, it } from 'vitest'
import {
  defaultMessageConfigs, MESSAGE_CATALOG, MESSAGE_KEYS, normalizeMessageConfigs, renderedProblems, renderMessage, resolvePing, splitMessage,
} from '../src/index.ts'

describe('Discord-Nachrichten: Katalog', () => {
  it('hat für jede Nachricht genau einen Eintrag mit sendbarem Standard in beiden Formaten', () => {
    expect(MESSAGE_CATALOG.map(d => d.key).sort()).toEqual([...MESSAGE_KEYS].sort())
    for (const d of MESSAGE_CATALOG) {
      const vars = Object.fromEntries(d.placeholders.map(p => [p.key, d.sample[p.key] ?? 'x']))
      for (const format of ['text', 'v2'] as const) {
        const m = renderMessage({ ...d.defaults, format }, { ...vars, link: 'https://portal.example/x', einsatz_link: 'https://portal.example/y' })
        expect(renderedProblems(m), `${d.key} ${format}`).toEqual([])
      }
      if (!d.personal) expect(d.deliveries).toEqual([])
      else expect(d.deliveries).toContain(d.defaults.delivery)
    }
  })

  it('normale Nachricht: Zeilen mit leeren Platzhaltern fallen weg, Einbettung mit automatischer Farbe', () => {
    const c = { ...defaultMessageConfigs()['portal.changelog'] }
    const m = renderMessage(c, { titel: 'Update', inhalt: 'Neu', ausgabe: '', datum: '01.12.2026', fusszeile: '01.12.2026', bild: '', link: '' }, { autoColor: 0x123456 })
    expect(m.content).toBeUndefined()
    expect(m.embeds).toEqual([{ title: 'Update', description: 'Neu', color: 0x123456, footer: { text: '01.12.2026' } }])
    const t = renderMessage({ ...c, text: 'Hallo {name}\n**Grund:** {grund}', embed: null }, { name: 'Muster', grund: '' })
    expect(t).toEqual({ content: 'Hallo Muster' })
    expect(renderedProblems(renderMessage({ ...c, text: '{grund}', embed: null }, { grund: '' }))).toEqual(['Die Nachricht ist leer.'])
  })

  it('übernimmt Altbestand und Schalter aus den alten Einstellungen, bis gespeichert wurde', () => {
    const legacy = normalizeMessageConfigs({ mission: [{ type: 10, content: 'Alt {titel}' }], archive: 'kaputt' }, { 'mission.signup': false, 'portal.changelog': true })
    expect(legacy['mission.intro'].components).toEqual([{ type: 10, content: 'Alt {titel}' }])
    expect(legacy['mission.archive'].components).toEqual(defaultMessageConfigs()['mission.archive'].components)
    expect(legacy['mission.signup'].enabled).toBe(false)
    expect(legacy['portal.changelog'].enabled).toBe(true)
    // Gespeichert: der eigene Schalter gilt, Ziel nur bei personenbezogenen, unbekanntes Ziel → Standard
    const saved = normalizeMessageConfigs({ version: 2, messages: {
      'mission.signup': { enabled: true },
      'mission.intro': { delivery: 'dm', channelId: '123456' },
      'person.slotChanged': { delivery: 'mission' },
      'person.personnel': { delivery: 'mission' },
    } }, { 'mission.signup': false })
    expect(saved['mission.signup'].enabled).toBe(true)
    expect(saved['mission.intro']).toMatchObject({ delivery: 'channel', channelId: '' })
    expect(saved['person.slotChanged'].delivery).toBe('mission')
    expect(saved['person.personnel'].delivery).toBe('channel')
  })
})

describe('Discord-Nachrichten: eigener Text für den 2nd UP', () => {
  it('ohne Haken eine Vorlage für beide UPs, mit Haken eigene Vorlage und eigener Schalter für den 2nd UP', () => {
    const c = defaultMessageConfigs()
    c['mission.uptier'].text = 'EINS'
    c['mission.uptier2'].text = 'ZWEI'
    expect(splitMessage(c, 'mission.uptier', false)!.text).toBe('EINS')
    expect(splitMessage(c, 'mission.uptier', true)!.text).toBe('EINS')
    c['mission.uptier'].split = true
    expect(splitMessage(c, 'mission.uptier', false)!.text).toBe('EINS')
    expect(splitMessage(c, 'mission.uptier', true)!.text).toBe('ZWEI')
    c['mission.uptier2'].enabled = false
    expect(splitMessage(c, 'mission.uptier', true)).toBeNull()
    expect(splitMessage(c, 'mission.uptier', false)).not.toBeNull()
    c['mission.uptier'].enabled = false
    expect(splitMessage(c, 'mission.uptier', false)).toBeNull()
  })

  it('der Haken bleibt beim Speichern erhalten, gilt aber nur, wo die Nachricht ihn kennt', () => {
    const n = normalizeMessageConfigs({ version: 2, messages: { 'mission.uptier': { split: true }, 'mission.signup': { split: true } } })
    expect(n['mission.uptier'].split).toBe(true)
    expect(n['mission.signup'].split).toBe(false)
    expect(normalizeMessageConfigs({})['mission.uptier'].split).toBe(false)
    expect(MESSAGE_CATALOG.find(d => d.key === 'mission.uptier2')!.splitOf).toBe('mission.uptier')
  })
})

describe('Discord-Nachrichten: Ping und Wartezeit', () => {
  it('löst den Ping auf: Einstellungen, keiner, @everyone, Rolle', () => {
    expect(resolvePing({ ping: 'default', pingRoleId: '' }, '42')).toEqual({ roleId: '42' })
    expect(resolvePing({ ping: 'default', pingRoleId: '' })).toEqual({})
    expect(resolvePing({ ping: 'none', pingRoleId: '' }, '42')).toEqual({})
    expect(resolvePing({ ping: 'everyone', pingRoleId: '' }, '42')).toEqual({ everyone: true })
    expect(resolvePing({ ping: 'role', pingRoleId: '7' }, '42')).toEqual({ roleId: '7' })
  })

  it('Standards: Aufnahme und Beförderung @everyone, „Wie in den Einstellungen“ nur wo es eine Ping-Rolle gibt', () => {
    const d = defaultMessageConfigs()
    expect(d['personnel.takeover'].ping).toBe('everyone')
    expect(d['person.personnel'].ping).toBe('everyone')
    expect(d['mission.signup'].ping).toBe('default')
    const n = normalizeMessageConfigs({ messages: { 'person.slotChanged': { ping: 'default' }, 'person.leave': { ping: 'role', pingRoleId: '123456' } } })
    expect(n['person.slotChanged'].ping).toBe('none')
    expect(n['person.leave']).toMatchObject({ ping: 'role', pingRoleId: '123456' })
  })

  it('Wartezeit nur bei Sanktionen, begrenzt auf 0–60 Tage', () => {
    const n = normalizeMessageConfigs({ messages: { 'person.sanction': { delayDays: 999 }, 'person.leave': { delayDays: 5 } } })
    expect(n['person.sanction'].delayDays).toBe(60)
    expect(n['person.leave'].delayDays).toBe(0)
    expect(defaultMessageConfigs()['person.sanction'].delayDays).toBe(2)
  })
})
