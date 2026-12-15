import { describe, expect, it } from 'vitest'
import { type GrantInput, grantError } from '../src/index.ts'

const custom = (patch: Partial<Extract<GrantInput['item'], { kind: 'custom' }>> = {}): GrantInput => ({
  memberIds: [1],
  reason: 'Gewinn Bingo',
  item: { kind: 'custom', name: 'Muster-Gewehr', classNames: ['muster_rifle'], scope: 'alle', scopeClasses: [], alwaysAllowed: false, days: null, ...patch },
})

describe('Items vergeben (WUN-65)', () => {
  it('nimmt ein Katalog-Produkt und ein gültiges individuelles Item', () => {
    expect(grantError({ memberIds: [1, 2], reason: 'Belohnung', item: { kind: 'product', productId: 3 } })).toBeNull()
    expect(grantError(custom())).toBeNull()
    expect(grantError(custom({ days: 30, scope: 'nur', scopeClasses: ['Gewehr'] }), ['Gewehr', 'Pistole'])).toBeNull()
  })

  it('braucht Personen und einen Grund', () => {
    expect(grantError({ ...custom(), memberIds: [] })).toMatch(/Person/)
    expect(grantError({ ...custom(), reason: ' x ' })).toMatch(/Grund/)
    expect(grantError({ ...custom(), memberIds: Array.from({ length: 51 }, (_, i) => i + 1) })).toMatch(/50/)
  })

  it('prüft Name, Klassennamen, Waffenklassen und Laufzeit des individuellen Items', () => {
    expect(grantError(custom({ name: '  ' }))).toMatch(/Namen/)
    expect(grantError(custom({ classNames: [] }))).toMatch(/Klassennamen/)
    expect(grantError(custom({ classNames: ['a b'] }))).toMatch(/kein gültiger/)
    expect(grantError(custom({ classNames: ['abc', 'ABC'] }))).toMatch(/doppelt/)
    expect(grantError(custom({ scope: 'ausser', scopeClasses: [] }))).toMatch(/Waffenklasse/)
    expect(grantError(custom({ scope: 'nur', scopeClasses: ['Unbekannt'] }), ['Gewehr'])).toMatch(/Unbekannte/)
    expect(grantError(custom({ days: 0 }))).toMatch(/Laufzeit/)
    expect(grantError(custom({ days: 1.5 }))).toMatch(/Laufzeit/)
  })
})
