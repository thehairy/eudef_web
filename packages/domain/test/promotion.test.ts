import { describe, expect, it } from 'vitest'
import {
  careerReadiness, careerRuleText, missionStats, type NextRankRow, promotionChip, promotionEventType, promotionInfo, promotionKindError,
  promotionRecordText, rankDays, rankLockState,
} from '../src/index.ts'

const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const row = (o: Partial<NextRankRow> = {}): NextRankRow => ({
  name: 'Gefreiter', kiHours: 40, kiTotalHours: 0, leadHours: 0, platoonLeadHours: 0, missionSupportHours: 0,
  minTimeFactor: 0.5, fixedMinDays: null, fixedRegularDays: null, appointment: false, extraRequirement: '', func: '', ...o,
})
const hours = (o: Partial<{ step: number | null, ki: number, lead: number, platoonLead: number, missionSupport: number }> = {}) =>
  ({ step: 0, ki: 0, lead: 0, platoonLead: 0, missionSupport: 0, ...o })
const NO_LOCK = { until: 0, noEarly: false }

describe('Beförderungszeiten (ZR-08, ZR-09, ZR-10)', () => {
  it('ZR-09: Ø Missionsdauer nur aus Hauptevents und gewerteten Offduties', () => {
    const s = missionStats([
      { type: 'main_event', durationHours: 4, offDutyCounted: false },
      { type: 'off_duty', durationHours: 2, offDutyCounted: true },
      { type: 'off_duty', durationHours: 8, offDutyCounted: false },
      { type: 'drill', durationHours: 10, offDutyCounted: false },
    ])
    expect(s).toEqual({ avg: 3, n: 2, mainEvents: 1, countedOffDuties: 1 })
  })
  it('ZR-08: regulär = +KI ÷ Ø × 7, Mindestzeit = regulär × Faktor, gerundet', () => {
    expect(rankDays({ kiHours: 40, minTimeFactor: 0.5, fixedMinDays: null, fixedRegularDays: null }, 4)).toEqual({ min: 35, reg: 70, fixed: false })
    expect(rankDays({ kiHours: 10, minTimeFactor: 0.75, fixedMinDays: null, fixedRegularDays: null }, 4.24)).toEqual({ min: 12, reg: 17, fixed: false })
  })
  it('ZR-10: feste Tage ersetzen die Formel, ohne Faktor = ohne Zeitvorgabe', () => {
    expect(rankDays({ kiHours: 40, minTimeFactor: 0.5, fixedMinDays: 10, fixedRegularDays: 20 }, 4)).toEqual({ min: 10, reg: 20, fixed: true })
    expect(rankDays({ kiHours: 40, minTimeFactor: null, fixedMinDays: null, fixedRegularDays: null }, 4)).toBeNull()
  })
})

describe('Stand der Beförderung (ZR-07, ZR-11, ZR-17)', () => {
  const base = { today: '2027-03-01', avgMissionHours: 4, dayOf, lock: NO_LOCK }
  it('ZR-07: Voraussetzungen +KI, ΣKI, Führung, Zugführung, Missionsunterstützung, Tage, Zusatz', () => {
    const i = promotionInfo({ ...base, next: row({ kiTotalHours: 100, leadHours: 5, platoonLeadHours: 2, missionSupportHours: 1, extraRequirement: 'Lehrgang GrpFhr' }), hours: hours({ step: 12.34 }), lastPromotionOn: '2027-01-01' })
    expect(i.reqs.map(r => r.short)).toEqual(['+KI 12,3/40', 'ΣKI 0/100', 'Fhr 0/5', 'ZgF 0/2', 'MSupp 0/1', 'T 59/35', '✎ Lehrgang GrpFhr'])
    expect(i.status).toBe('arbeit')
  })
  it('Kürzel und Namen der Bereiche kommen aus 06.2 (umbenannte Bereiche)', () => {
    const labels = { ki: { code: 'KInf', name: 'Infanterie' }, lead: { code: 'Füh', name: 'Führung' }, platoonLead: { code: 'Zug', name: 'Zugführung' }, missionSupport: { code: 'Zeus', name: 'Zeus' } }
    const i = promotionInfo({ ...base, next: row({ kiTotalHours: 100, leadHours: 5, platoonLeadHours: 2, missionSupportHours: 1 }), hours: hours({ step: 12.34 }), lastPromotionOn: '2027-01-01', labels })
    expect(i.reqs.map(r => r.short)).toEqual(['+KInf 12,3/40', 'ΣKInf 0/100', 'Füh 0/5', 'Zug 0/2', 'Zeus 0/1', 'T 59/35'])
    expect(i.reqs.map(r => r.tag)).toEqual(['+KInf', 'ΣKInf', 'Füh', 'Zug', 'Zeus', 'T'])
    expect(i.reqs[0]!.label).toBe('Infanterie seit letzter Beförderung (h)')
  })
  it('AAR Schritt 7: gewertete Anwärter-Events als Voraussetzung', () => {
    const lp = '2027-01-01'
    const open = promotionInfo({ ...base, next: row(), hours: hours({ step: 40 }), lastPromotionOn: lp, candidate: { have: 1, need: 3 } })
    expect(open.reqs.find(q => q.tag === 'AE')).toMatchObject({ short: 'AE 1/3', met: false, unit: 'n' })
    expect(open.status).toBe('arbeit')
    expect(promotionInfo({ ...base, next: row(), hours: hours({ step: 40 }), lastPromotionOn: lp, candidate: { have: 3, need: 3 } }).status).toBe('faellig')
  })
  it('ZR-11: fällig, bald, Ernennung, prüfen, Endrang mit frühestem und regulärem Datum', () => {
    const lp = '2027-01-01'
    expect(promotionInfo({ ...base, next: row(), hours: hours({ step: 40 }), lastPromotionOn: lp })).toMatchObject({ status: 'faellig', earliest: '2027-02-05', regular: '2027-03-12' })
    const soon = promotionInfo({ ...base, today: '2027-01-20', next: row(), hours: hours({ step: 50 }), lastPromotionOn: lp })
    expect(soon.status).toBe('bald')
    expect(promotionChip(soon)).toBe('AB 05.02.2027')
    expect(promotionInfo({ ...base, next: row({ appointment: true, minTimeFactor: null }), hours: hours({ step: 40 }), lastPromotionOn: lp }).status).toBe('ernennung')
    expect(promotionInfo({ ...base, next: row({ extraRequirement: 'Prüfung' }), hours: hours({ step: 40 }), lastPromotionOn: lp }).status).toBe('pruefen')
    // „4h …“ ist eine alte Stundenangabe, keine Zusatzanforderung
    expect(promotionInfo({ ...base, next: row({ extraRequirement: '4h Führung' }), hours: hours({ step: 40 }), lastPromotionOn: lp }).status).toBe('faellig')
    expect(promotionInfo({ ...base, next: null, hours: hours(), lastPromotionOn: lp }).status).toBe('ende')
    expect(promotionChip({ status: 'ende', earliest: null })).toBe('ENDRANG')
  })
  it('ZR-17/SA-24: Rangsperre blockiert bis zum Ende, „keine vorzeitige“ verlangt die reguläre Zeit', () => {
    const now = Date.parse('2027-03-01T12:00:00Z')
    const lock = rankLockState([{ until: Date.parse('2027-04-10T12:00:00Z'), noEarly: true, lastPromotionOn: '2027-01-01', revoked: false }], '2027-01-01', now)
    expect(lock).toEqual({ until: Date.parse('2027-04-10T12:00:00Z'), noEarly: true })
    const i = promotionInfo({ ...base, lock, next: row(), hours: hours({ step: 40 }), lastPromotionOn: '2027-01-01' })
    expect(i.status).toBe('arbeit')
    expect(i.reqs.map(r => r.short)).toContain('T 59/70')
    expect(i.reqs.map(r => r.short)).toContain('🔒 bis 10.04.2027')
    expect(i.earliest).toBe('2027-04-10')
    // Nach der nächsten Beförderung gilt „keine vorzeitige“ nicht mehr; zurückgenommene Sperren zählen nicht
    expect(rankLockState([{ until: 0, noEarly: true, lastPromotionOn: '2027-01-01', revoked: false }], '2027-05-01', now).noEarly).toBe(false)
    expect(rankLockState([{ until: now + 1e9, noEarly: true, lastPromotionOn: '2027-01-01', revoked: true }], '2027-01-01', now)).toEqual({ until: 0, noEarly: false })
  })
})

describe('Arten der Beförderung (ZR-16, AA-12)', () => {
  it('ZR-16: Begründung Pflicht bei außerordentlich und Degradierung, Richtung passt', () => {
    expect(promotionKindError('regular', { reason: '', fromKey: 1, toKey: 2, sameRank: false })).toBeNull()
    expect(promotionKindError('extraordinary', { reason: ' ', fromKey: 1, toKey: 3, sameRank: false })).toMatch(/Begründung/)
    expect(promotionKindError('demotion', { reason: 'x', fromKey: 3, toKey: 1, sameRank: false })).toBeNull()
    expect(promotionKindError('demotion', { reason: 'x', fromKey: 1, toKey: 3, sameRank: false })).toMatch(/niedrigeren/)
    expect(promotionKindError('regular', { reason: '', fromKey: 3, toKey: 1, sameRank: false })).toMatch(/Degradierung/)
    expect(promotionKindError('regular', { reason: '', fromKey: 3, toKey: 3, sameRank: true })).toMatch(/bereits/)
    expect(promotionRecordText('demotion', { from: 'Gefreiter', to: 'Jäger', reason: 'Sanktion E4', by: 'Muster' })).toBe('Degradierung: Gefreiter → Jäger – Sanktion E4 · durch Muster')
  })
  it('AA-12: Beförderungen nur bei Hauptevents und Manövern', () => {
    expect(['main_event', 'drill', 'off_duty', 'training'].filter(promotionEventType)).toEqual(['main_event', 'drill'])
  })
})

describe('Wechselregeln (ZR-06)', () => {
  const rules = [
    { careerId: 2, sort: 2, minRankKey: 5, operationHours: 60, operationAreaId: null, trainingHours: 4, trainingAreaId: 12, serviceDays: 90 },
    { careerId: 3, sort: 3, minRankKey: null, operationHours: null, operationAreaId: null, trainingHours: null, trainingAreaId: null, serviceDays: null },
  ]
  const input = { current: { careerId: 1, sort: 1, fixed: false }, rankKey: 5, operation: new Map([[10, 50], [12, 15]]), training: new Map([[12, 4]]), serviceDays: 91, rules }
  it('schlägt höhere Laufbahnen vor, deren Regeln erfüllt sind', () => {
    expect(careerReadiness(input)).toEqual([2])
    expect(careerReadiness({ ...input, serviceDays: 80 })).toEqual([])
    expect(careerReadiness({ ...input, rankKey: 4 })).toEqual([])
    expect(careerReadiness({ ...input, current: { careerId: 1, sort: 1, fixed: true } })).toEqual([])
    expect(careerReadiness({ ...input, current: { careerId: 2, sort: 2, fixed: false } })).toEqual([])
  })
  it('Regeltext', () => {
    expect(careerRuleText(rules[0]!, { rank: () => 'Hauptgefreiter', area: () => 'Fhr' })).toBe('ab Hauptgefreiter · 60 h Einsatzzeit · 4 h Ausbildungszeit Fhr · 90 Tage Dienstzeit')
  })
})
