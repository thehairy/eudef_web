import { describe, expect, it } from 'vitest'
import { capUnlock } from '../src/index.ts'

describe('capUnlock (BUG-26)', () => {
  it('höchstens 2nd UP: Frei und 1st UP fallen auf 2nd, 2nd und keine bleiben', () => {
    expect(capUnlock('X', '2')).toBe('2')
    expect(capUnlock('1', '2')).toBe('2')
    expect(capUnlock('2', '2')).toBe('2')
    expect(capUnlock('-', '2')).toBe('-')
  })
  it('höchstens 1st UP lässt 2nd UP stehen (1st ist höher)', () => {
    expect(capUnlock('X', '1')).toBe('1')
    expect(capUnlock('2', '1')).toBe('2')
  })
  it('höchstens keine nimmt jede Freigabe', () => {
    expect(['X', '1', '2', '-'].map(l => capUnlock(l as never, '-'))).toEqual(['-', '-', '-', '-'])
  })
  it('höchstens Frei ändert nichts', () => {
    expect(['X', '1', '2', '-', 'N'].map(l => capUnlock(l as never, 'X'))).toEqual(['X', '1', '2', '-', 'N'])
  })
  it('Verbote bleiben, außer sie werden überschrieben', () => {
    expect(capUnlock('N', '2')).toBe('N')
    expect(capUnlock('N', '2', true)).toBe('2')
    expect(capUnlock('N', '-', true)).toBe('-')
  })
})
