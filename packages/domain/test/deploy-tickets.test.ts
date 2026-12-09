import { describe, expect, it } from 'vitest'
import { findTicketRefs, suggestTickets, ticketsReferenced, titleWords } from '../src/deploy.ts'

describe('Entwicklerportal › Deploy: Tickets in PRs erkennen', () => {
  it('findet Ticketnummern in Titel und Beschreibung, ohne Doppelte, in Großbuchstaben', () => {
    expect(findTicketRefs('Slotliste springt (BUG-7), siehe auch wun-12 und BUG-7')).toEqual(['BUG-7', 'WUN-12'])
    expect(findTicketRefs('fix/fed-3: Feedback-Knopf')).toEqual(['FED-3'])
    expect(findTicketRefs('Schließt WUN-012')).toEqual(['WUN-12'])
  })

  it('ignoriert ähnliche Texte ohne Bindestrich oder mit Präfix davor', () => {
    expect(findTicketRefs('Bug 7 behoben, XBUG-7, BUG-7a, EPC-2, ABC-1')).toEqual([])
    expect(findTicketRefs(null)).toEqual([])
  })

  it('ordnet Nummern den Tickets zu, auch über die frühere Nummer', () => {
    const tickets = [
      { id: 1, key: 'BUG-7', formerKey: null },
      { id: 2, key: 'WUN-20', formerKey: 'FED-3' },
    ]
    const m = ticketsReferenced([
      { number: 231, refs: ['BUG-7'] },
      { number: 230, refs: ['FED-3', 'BUG-7'] },
      { number: 229, refs: ['WUN-99'] },
    ], tickets)
    expect(m.get(1)).toEqual([230, 231])
    expect(m.get(2)).toEqual([230])
    expect(m.size).toBe(2)
  })

  it('Inhaltswörter: klein, ohne Füllwörter, Nummern und kurze Wörter, einfache Endungen', () => {
    expect(titleWords('Fix: Slotlisten springen beim Laden (#231, BUG-7)')).toEqual(['slotlist', 'spring', 'lade'])
    expect(titleWords('Die Slotliste springt')).toEqual(['slotlist', 'springt'])
  })

  it('schlägt Tickets mit mindestens zwei gemeinsamen Wörtern vor', () => {
    const s = suggestTickets(
      [{ number: 231, title: 'Slotliste: Reservisten-Spalte sortierbar' }, { number: 232, title: 'Galerie lädt schneller' }],
      [
        { id: 1, title: 'Reservisten in der Slotliste sortieren' },
        { id: 2, title: 'Dunkelmodus für die Karte' },
        { id: 3, title: 'Galerie' },
      ],
    )
    expect(s.map(x => x.id)).toEqual([1, 3])
    expect(s[0]).toMatchObject({ id: 1, pulls: [231] })
    expect(s[0]!.words.length).toBeGreaterThanOrEqual(2)
    expect(s[1]).toMatchObject({ id: 3, pulls: [232] })
  })

  it('ein gemeinsames Wort reicht nur, wenn es mindestens 60 % des Ticket-Titels ausmacht', () => {
    const pr = [{ number: 5, title: 'Profil zeigt Ausbildungen' }]
    expect(suggestTickets(pr, [{ id: 1, title: 'Profil lädt langsam auf dem Handy' }])).toEqual([])
    expect(suggestTickets(pr, [{ id: 2, title: 'Ausbildungen' }])).toEqual([{ id: 2, pulls: [5], words: ['ausbildung'] }])
  })

  it('höchstens fünf Vorschläge, beste zuerst', () => {
    const tickets = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, title: i === 7 ? 'Funkplan Export Kanäle Briefing' : `Funkplan Export ${i}` }))
    const s = suggestTickets([{ number: 9, title: 'Funkplan: Export der Kanäle ins Briefing' }], tickets)
    expect(s).toHaveLength(5)
    expect(s[0]!.id).toBe(8)
  })
})
