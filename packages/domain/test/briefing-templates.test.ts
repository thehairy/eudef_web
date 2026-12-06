import { describe, expect, it } from 'vitest'
import { BRIEFING_TEMPLATE_LIMITS, defaultBriefingTemplates, normalizeBriefingTemplates, phasesFromTemplate } from '../src/index.ts'

describe('Briefing-Textbausteine und Phasen-Vorlagen', () => {
  it('Vorgaben: Bausteine der Demo je Feld (ohne Team-Aufträge), drei Phasen-Vorlagen mit 3/4/3 Phasen', () => {
    const d = defaultBriefingTemplates()
    expect(d.blocks.some(b => b.field === 'zivil' && b.label === 'Zivilisten anwesend')).toBe(true)
    expect(d.blocks.some(b => b.field === 'feind' && b.label === 'Gliederung')).toBe(true)
    expect(d.blocks.every(b => (b.field as string) !== 'task')).toBe(true)
    expect(d.phases.map(t => [t.name, t.phases.length])).toEqual([['Standard · 3 Phasen', 3], ['Angriff · 4 Phasen', 4], ['Verteidigung · 3 Phasen', 3]])
  })

  it('Bereinigen: unbekannte Felder, leere Bausteine und leere Vorlagen fallen weg, Längen begrenzt', () => {
    const t = normalizeBriefingTemplates({
      blocks: [
        { field: 'zivil', label: ' Markt ', text: 'Markttag in [Ort].' },
        { field: 'unbekannt', label: 'X', text: 'Y' },
        { field: 'feind', label: '', text: 'ohne Namen' },
        { field: 'feind', label: 'leer', text: '   ' },
        { field: 'codes', label: 'L'.repeat(100), text: 'ok' },
      ],
      phases: [
        { name: 'Raid', phases: [{ name: 'Rein', trigger: 'H', text: '' }, { name: '', trigger: '', text: '' }] },
        { name: 'Leer', phases: [{ name: '', trigger: '', text: '' }] },
        { name: '', phases: [{ name: 'A', trigger: '', text: '' }] },
      ],
    })
    expect(t.blocks.map(b => [b.field, b.label])).toEqual([['zivil', 'Markt'], ['codes', 'L'.repeat(BRIEFING_TEMPLATE_LIMITS.label)]])
    expect(t.phases).toEqual([{ name: 'Raid', phases: [{ name: 'Rein', trigger: 'H', text: '' }] }])
    expect(normalizeBriefingTemplates(null)).toEqual({ blocks: [], phases: [] })
  })

  it('Vorlage übernehmen liefert eine Kopie: Bearbeiten ändert die Vorlage nicht', () => {
    const t = defaultBriefingTemplates().phases[1]!
    const list = phasesFromTemplate(t)
    list[0]!.name = 'geändert'
    expect(t.phases[0]!.name).toBe('Verlegen')
    expect(list).toHaveLength(4)
  })
})
