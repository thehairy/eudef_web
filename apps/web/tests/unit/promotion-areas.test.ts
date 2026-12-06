/**
 * Bereiche der Beförderungsvoraussetzungen: Ein in 06.2 geändertes Kürzel darf die Zuordnung nicht verlieren,
 * und die Anzeige nimmt Kürzel und Namen aus 06.2.
 */
import { describe, expect, it } from 'vitest'
import { promotionAreaLabels, promotionAreas } from '../../server/lib/promotions.ts'

const area = (id: number, code: string, name = code) => ({ id, code, name, transfers: [] })

describe('Bereiche der Beförderungsvoraussetzungen', () => {
  const demo = [area(1, 'KI', 'Kern-Infanterie'), area(2, 'San'), area(3, 'Fhr', 'Führung allgemein'), area(4, 'ZgF', 'Zugführung'), area(5, 'MSupp', 'Missionsunterstützung')]

  it('ohne Festlegung über das Kürzel aus der Demo', () => {
    expect(promotionAreas(demo)).toEqual({ ki: 1, lead: 3, platoonLead: 4, missionSupport: 5 })
  })

  it('festgehaltene Zuordnung gilt auch nach neuem Kürzel und neuer Reihenfolge', () => {
    const renamed = [area(3, 'Füh', 'Führung'), area(1, 'KInf', 'Infanterie'), area(2, 'San'), area(4, 'Zug', 'Zugführung'), area(5, 'Zeus', 'Zeus')]
    const ids = promotionAreas(renamed, { ki: 1, lead: 3, platoonLead: 4, missionSupport: 5 })
    expect(ids).toEqual({ ki: 1, lead: 3, platoonLead: 4, missionSupport: 5 })
    expect(promotionAreaLabels(renamed, ids)).toEqual({
      ki: { code: 'KInf', name: 'Infanterie' },
      lead: { code: 'Füh', name: 'Führung' },
      platoonLead: { code: 'Zug', name: 'Zugführung' },
      missionSupport: { code: 'Zeus', name: 'Zeus' },
    })
  })

  it('gelöschter festgehaltener Bereich fällt auf Kürzel bzw. Position zurück', () => {
    expect(promotionAreas(demo, { ki: 99 }).ki).toBe(1)
  })
})
