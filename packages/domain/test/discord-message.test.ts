import { describe, expect, it } from 'vitest'
import {
  DEFAULT_MESSAGE_TEMPLATES, type DcTopLevel, fillText, messageProblems, missionMessageVars, renderMessageComponents,
} from '../src/discord-message.ts'

const vars = missionMessageVars({
  id: 7,
  eventNo: 12,
  title: 'Unternehmen Muster',
  typeLabel: 'Hauptevent',
  startsAt: new Date('2031-03-01T19:00:00Z'),
  endsAt: new Date('2031-03-01T22:00:00Z'),
  mapName: '',
  mapImageUrl: '',
  modsetVersion: '',
  signupOpensAt: null,
  ups: [{ stage: 2, at: new Date('2031-03-01T20:00:00Z') }, { stage: 1, at: new Date('2031-03-01T19:30:00Z') }],
}, 'https://portal.example/')

describe('Discord-Nachrichten mit Platzhaltern', () => {
  it('füllt Platzhalter und lässt Zeilen mit nur leeren Platzhaltern weg', () => {
    expect(fillText('**Karte:** {karte}\n**Beginn:** {beginn}\nFest', vars)).toBe('**Beginn:** <t:1930158000:F>\nFest')
    expect(vars.ups).toBe('**1st UP:** <t:1930159800:f>\n**2nd UP:** <t:1930161600:f>')
    expect(vars.link).toBe('https://portal.example/portal/missionen/7')
    expect(vars.nummer).toBe('#12')
    // Unbekannte Platzhalter bleiben sichtbar, damit Tippfehler auffallen
    expect(fillText('{titl}', vars)).toBe('{titl}')
  })

  it('lässt Knöpfe ohne gültigen Link, Bilder ohne Adresse und überflüssige Trenner weg', () => {
    const tpl: DcTopLevel[] = [{
      type: 17,
      accent_color: 0x112233,
      components: [
        { type: 10, content: '## {titel}' },
        { type: 14 },
        { type: 12, items: [{ media: { url: '{karte_bild}' } }] },
        { type: 14 },
        { type: 9, components: [{ type: 10, content: 'Rechts das Bild' }], accessory: { type: 11, media: { url: '{karte_bild}' } } },
        { type: 1, components: [{ type: 2, style: 5, label: 'Portal', url: '{link}' }, { type: 2, style: 5, label: 'Gast', url: '{nix}' }] },
      ],
    }]
    expect(renderMessageComponents(tpl, vars)).toEqual([{
      type: 17,
      accent_color: 0x112233,
      components: [
        { type: 10, content: '## Unternehmen Muster' },
        { type: 14, divider: true, spacing: 1 },
        // Abschnitt ohne Bild wird zu reinem Text
        { type: 10, content: 'Rechts das Bild' },
        { type: 1, components: [{ type: 2, style: 5, label: 'Portal', url: 'https://portal.example/portal/missionen/7' }] },
      ],
    }])
  })

  it('Standardvorlagen sind sendbar, Grenzen werden gemeldet', () => {
    for (const k of ['mission', 'archive'] as const) {
      expect(messageProblems(renderMessageComponents(DEFAULT_MESSAGE_TEMPLATES[k], { ...vars, status: 'Beendet' }))).toEqual([])
    }
    const many: DcTopLevel[] = Array.from({ length: 41 }, () => ({ type: 10, content: 'x' }))
    expect(messageProblems(many)[0]).toContain('Zu viele Bausteine')
    expect(messageProblems([{ type: 10, content: 'x'.repeat(4001) }])[0]).toContain('Zu viel Text')
  })
})
