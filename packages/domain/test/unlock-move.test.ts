import { describe, expect, it } from 'vitest'
import { moveCondition } from '../src/index.ts'

type C = { kind: string, or?: boolean }
const a: C = { kind: 'a' }
const b: C = { kind: 'b' }
const c: C = { kind: 'c', or: true }

describe('moveCondition', () => {
  it('Bedingungen wandern, UND/ODER bleibt an seiner Position', () => {
    // A UND B ODER C → B und C tauschen → A UND C ODER B
    expect(moveCondition([a, b, c], 1, 2)).toEqual([{ kind: 'a' }, { kind: 'c' }, { kind: 'b', or: true }])
  })
  it('an die Spitze: die erste Bedingung trägt nie eine Verknüpfung', () => {
    expect(moveCondition([a, b, c], 2, 0)).toEqual([{ kind: 'c' }, { kind: 'a' }, { kind: 'b', or: true }])
  })
  it('ändert die Eingabe nicht und ignoriert ungültige Positionen', () => {
    const list = [a, b, c]
    moveCondition(list, 0, 2)
    expect(list).toEqual([{ kind: 'a' }, { kind: 'b' }, { kind: 'c', or: true }])
    expect(moveCondition(list, 0, 5)).toEqual(list)
  })
})
