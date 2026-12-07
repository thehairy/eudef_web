import { describe, expect, it } from 'vitest'
import {
  canSeeChangelogItem, changelogDiscordText, changelogPlainText, guessChangelogArea, guessChangelogType, nextChangelogEdition,
  normalizeChangelogItems, parseChangelogInline, sortChangelogItems, suggestFromPr, widestVisibility,
} from '../src/changelog.ts'

describe('Changelog-Punkte', () => {
  it('macht aus alten Textzeilen „Neu“ im ersten Tag, sonst „Portal“', () => {
    expect(normalizeChangelogItems(['Eins', '  ', 'Zwei'], ['Modset', 'Portal'])).toEqual([
      { type: 'new', area: 'Modset', text: 'Eins', visibility: 'all', prs: [], changes: [], image: null },
      { type: 'new', area: 'Modset', text: 'Zwei', visibility: 'all', prs: [], changes: [], image: null },
    ])
    expect(normalizeChangelogItems(['Drei'])[0]!.area).toBe('Portal')
  })

  it('bereinigt neue Punkte: unbekannte Art/Sichtbarkeit, doppelte PRs, fremde Bildschlüssel', () => {
    const [a] = normalizeChangelogItems([{ type: 'x', area: ' Missionen ', text: ' Text ', visibility: 'y', prs: [3, 3, -1, 2.5, 4], changes: [7, 7, 0, 'x'], image: '../x' }])
    expect(a).toEqual({ type: 'new', area: 'Missionen', text: 'Text', visibility: 'all', prs: [3, 4], changes: [7], image: null })
    const [b] = normalizeChangelogItems([{ type: 'fixed', area: 'Profil', text: 'T', visibility: 'admin', prs: [], image: 'a'.repeat(32) }])
    expect(b).toMatchObject({ type: 'fixed', visibility: 'admin', image: 'a'.repeat(32) })
    expect(normalizeChangelogItems([{ text: '' }, null, 5])).toEqual([])
  })

  it('Sichtbarkeit: Adminpanel für alle mit Zugang und Superuser, Superuser nur für Superuser', () => {
    const member = { admin: false, superuser: false }
    const admin = { admin: true, superuser: false }
    const su = { admin: false, superuser: true }
    expect(canSeeChangelogItem('all', member)).toBe(true)
    expect(canSeeChangelogItem('admin', member)).toBe(false)
    expect(canSeeChangelogItem('admin', admin)).toBe(true)
    expect(canSeeChangelogItem('admin', su)).toBe(true)
    expect(canSeeChangelogItem('superuser', admin)).toBe(false)
    expect(canSeeChangelogItem('superuser', su)).toBe(true)
    expect(widestVisibility([{ visibility: 'superuser' }, { visibility: 'admin' }])).toBe('admin')
    expect(widestVisibility([])).toBeNull()
  })

  it('sortiert nach Art, innerhalb einer Art wie eingegeben', () => {
    const s = sortChangelogItems([{ type: 'fixed', n: 1 }, { type: 'new', n: 2 }, { type: 'removed', n: 3 }, { type: 'new', n: 4 }, { type: 'improved', n: 5 }] as const)
    expect(s.map(x => x.n)).toEqual([2, 4, 5, 1, 3])
  })
})

describe('Formatierung', () => {
  it('erkennt fett, kursiv und Links mit https oder Portal-Seite', () => {
    expect(parseChangelogInline('**Neu:** *bald* [Konto](/portal/konto) und [Repo](https://example.test/x)')).toEqual([
      { kind: 'bold', text: 'Neu:' },
      { kind: 'text', text: ' ' },
      { kind: 'italic', text: 'bald' },
      { kind: 'text', text: ' ' },
      { kind: 'link', text: 'Konto', href: '/portal/konto' },
      { kind: 'text', text: ' und ' },
      { kind: 'link', text: 'Repo', href: 'https://example.test/x' },
    ])
  })

  it('lässt unsichere oder offene Auszeichnungen als Text', () => {
    expect(parseChangelogInline('[x](javascript:alert(1))')).toEqual([{ kind: 'text', text: '[x](javascript:alert(1))' }])
    expect(parseChangelogInline('[x](//evil.test)')).toEqual([{ kind: 'text', text: '[x](//evil.test)' }])
    expect(parseChangelogInline('**offen und 2 * 3')).toEqual([{ kind: 'text', text: '**offen und 2 * 3' }])
    expect(changelogPlainText('**A** [b](/portal/x)')).toBe('A b')
  })

  it('macht Portal-Links für Discord absolut', () => {
    expect(changelogDiscordText('**A** [Konto](/portal/konto)', 'https://portal.example/')).toBe('**A** [Konto](https://portal.example/portal/konto)')
    expect(changelogDiscordText('[Konto](/portal/konto)', '')).toBe('Konto')
  })
})

describe('Ausgaben', () => {
  it('zählt die Ausgabe je Monat hoch', () => {
    expect(nextChangelogEdition('2026-12-06', [])).toBe('2026.12-1')
    expect(nextChangelogEdition('2026-12-06', ['2026.12-1', '2026.12-3', '2026.11-9', null])).toBe('2026.12-4')
    expect(nextChangelogEdition('2027-01-01', ['2026.12-3'])).toBe('2027.01-1')
  })
})

describe('Eingang aus GitHub', () => {
  it('rät Art und Bereich aus dem Titel', () => {
    expect(guessChangelogType('Fix: Briefing-Vorlagen')).toBe('fixed')
    expect(guessChangelogType('Briefing: Vorlagen-Bug behoben')).toBe('fixed')
    expect(guessChangelogType('Zeus-Modus: Feld entfernt')).toBe('removed')
    expect(guessChangelogType('Ausbildungscenter')).toBe('new')
    expect(guessChangelogArea('Missionen: neue Ansicht')).toBe('Missionen')
    expect(guessChangelogArea('Irgendwas: neu')).toBe('Portal')
  })

  it('nimmt Text und Felder aus dem Abschnitt „Für Mitglieder“', () => {
    const s = suggestFromPr('Einsatzseite: Rahmen', [
      { kind: 'h', text: 'Was' },
      { kind: 'p', text: 'Technik' },
      { kind: 'h', text: 'Für Mitglieder' },
      { kind: 'li', text: 'Art: Verbessert' },
      { kind: 'li', text: 'Bereich: Missionen' },
      { kind: 'li', text: 'Sichtbar: Adminpanel' },
      { kind: 'p', text: 'Die Einsatzseite hat eine Statusleiste.' },
      { kind: 'h', text: 'Tests' },
      { kind: 'p', text: 'grün' },
    ])
    expect(s).toEqual({ type: 'improved', area: 'Missionen', visibility: 'admin', text: 'Die Einsatzseite hat eine Statusleiste.', fromSection: true, internal: false })
  })

  it('ohne Abschnitt der Titel, „intern“ markiert den PR', () => {
    expect(suggestFromPr('Tests aufgeräumt', [])).toMatchObject({ text: 'Tests aufgeräumt', fromSection: false, internal: false })
    expect(suggestFromPr('Tests aufgeräumt', [{ kind: 'h', text: 'Für Mitglieder' }, { kind: 'p', text: 'Intern' }])).toMatchObject({ internal: true, fromSection: true })
  })
})
