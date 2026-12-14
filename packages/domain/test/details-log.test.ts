import { describe, expect, it } from 'vitest'
import { detailsChangeItems } from '../src/index.ts'

describe('Protokoll Event-Details (WUN-63)', () => {
  it('nennt nur geänderte Felder mit alt → neu', () => {
    const before: [string, string][] = [['Titel', 'Probe Alt'], ['Karte', 'Altis'], ['DLCs', '']]
    const after: [string, string][] = [['Titel', 'Probe Neu'], ['Karte', 'Altis'], ['DLCs', 'Apex']]
    expect(detailsChangeItems(before, after)).toEqual(['Titel: „Probe Alt“ → „Probe Neu“', 'DLCs: – → „Apex“'])
  })

  it('kürzt lange Texte und meldet nichts ohne Änderung', () => {
    const long = 'x'.repeat(200)
    const [item] = detailsChangeItems([['Hinweis', '']], [['Hinweis', long]])
    expect(item!.length).toBeLessThan(110)
    expect(item).toContain('…')
    expect(detailsChangeItems([['Titel', 'A']], [['Titel', 'A']])).toEqual([])
  })
})
