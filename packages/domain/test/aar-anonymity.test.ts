import { describe, expect, it } from 'vitest'
import { aarCommentsVisible, DEFAULT_AAR_ANONYMITY, normalizeAarAnonymity } from '../src/index.ts'

describe('Anonyme Feedback-Auswertung (WUN-74)', () => {
  it('Standard 2, ungültige Werte fallen auf den Standard zurück', () => {
    expect(DEFAULT_AAR_ANONYMITY.minCount).toBe(2)
    expect(normalizeAarAnonymity(null)).toEqual({ minCount: 2 })
    expect(normalizeAarAnonymity({ minCount: 0 })).toEqual({ minCount: 2 })
    expect(normalizeAarAnonymity({ minCount: 51 })).toEqual({ minCount: 2 })
    expect(normalizeAarAnonymity({ minCount: '4' })).toEqual({ minCount: 4 })
  })

  it('Kommentare ab der Mindestzahl, mit „Feedback einsehen“ immer', () => {
    const rule = { minCount: 3 }
    expect(aarCommentsVisible(rule, 2, false)).toBe(false)
    expect(aarCommentsVisible(rule, 3, false)).toBe(true)
    expect(aarCommentsVisible(rule, 0, true)).toBe(true)
  })
})
