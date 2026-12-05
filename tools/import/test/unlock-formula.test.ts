import { describe, expect, it } from 'vitest'
import { formulaToRules, normalizeFormula } from '../src/unlock-formula.ts'

describe('Formeln der Rollen-Matrix als Regeln', () => {
  it('OR-Bedingung mit TRUE= vorn oder =TRUE hinten', () => {
    expect(formulaToRules('IF(TRUE=OR(K11="2-UP",K11="X"),"1-UP","")', 11)).toEqual([{ ifCol: 'K', ifLevels: ['2', 'X'], thenLevel: '1' }])
    expect(formulaToRules('IF(OR(M5="2-UP",M5="X")=TRUE,"1-UP","")', 5)).toEqual([{ ifCol: 'M', ifLevels: ['2', 'X'], thenLevel: '1' }])
  })

  it('„nicht leer“ umfasst auch Verboten', () => {
    expect(formulaToRules('=IF(OR(N12<>"")=TRUE,"1-UP","")', 12)).toEqual([{ ifCol: 'N', ifLevels: ['X', '1', '2', 'N'], thenLevel: '1' }])
  })

  it('einfacher Vergleich und IF-Kette', () => {
    expect(formulaToRules('IF(W3="X","2-UP","")', 3)).toEqual([{ ifCol: 'W', ifLevels: ['X'], thenLevel: '2' }])
    expect(formulaToRules('IF(OR(N9="X",N9="2-UP")=TRUE,"2-UP",IF(N9="1-UP","1-UP",""))', 9)).toEqual([
      { ifCol: 'N', ifLevels: ['X', '2'], thenLevel: '2' },
      { ifCol: 'N', ifLevels: ['1'], thenLevel: '1' },
    ])
  })

  it('frühere Zweige gewinnen bei überlappenden Bedingungen', () => {
    expect(formulaToRules('IF(N9="X","2-UP",IF(OR(N9="X",N9="1-UP"),"1-UP",""))', 9)).toEqual([
      { ifCol: 'N', ifLevels: ['X'], thenLevel: '2' },
      { ifCol: 'N', ifLevels: ['1'], thenLevel: '1' },
    ])
  })

  it('reiner Zellbezug übernimmt die Stufe', () => {
    expect(formulaToRules('W40', 40)).toEqual([
      { ifCol: 'W', ifLevels: ['X'], thenLevel: 'X' },
      { ifCol: 'W', ifLevels: ['1'], thenLevel: '1' },
      { ifCol: 'W', ifLevels: ['2'], thenLevel: '2' },
    ])
  })

  it('lehnt ab, was nicht ins Muster passt', () => {
    expect(formulaToRules('B11', 12)).toBeNull() // andere Zeile
    expect(formulaToRules('IF(OR(K3="X",L3="X"),"1-UP","")', 3)).toBeNull() // zwei Spalten
    expect(formulaToRules('IF(K3="X","V","")', 3)).toBeNull() // Regel kann nicht verbieten
    expect(formulaToRules('IF(K3="X","1-UP","2-UP")', 3)).toBeNull() // Sonst-Zweig mit Stufe
    expect(formulaToRules('SUM(A3:B3)', 3)).toBeNull()
  })

  it('normalisiert nur Bezüge auf die eigene Zeile', () => {
    expect(normalizeFormula('=IF(K11="X",SM!$C11,"")', 11)).toBe('IF(K#="X",SM!$C11,"")')
  })
})
