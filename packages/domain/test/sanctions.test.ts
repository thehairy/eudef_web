import { describe, expect, it } from 'vitest'
import {
  absenceAlert, type AlertEvent, autoPenaltyParams, DEFAULT_ABSENCE_ALERT, DEFAULT_MATRIX_CONFIG, DEFAULT_SANCTION_RULES, deriveUnlock, downCode,
  durationEnd, matrixConfigOf, nextStageText, offenseDecay, offenseMessage, offenseStage, type OffenseRecordInput, penaltyText,
  firstRoleStageN, nextRoleStageText, sanctionAt, sanctionedUnlock, sanctionLevelOf, sanctionRulesOf, sanctionStage, sanctionWindows, slotGate, type UnexcusedAbsence,
  type UnlockCode, type UnlockContext,
} from '../src/index.ts'

const DAY = 864e5
const T0 = Date.parse('2027-01-01T18:00:00Z')
const abs = (d: number, roleId: number | null = 2, title = `Event ${d}`): UnexcusedAbsence => ({ at: T0 + d * DAY, title, date: `Tag ${d}`, roleId, roleName: roleId === 2 ? 'Sanitäter' : roleId === 3 ? 'MG-Schütze' : '' })
const areaRoles = (id: number) => (id === 2 || id === 4 ? { ids: [2, 4], label: 'Medizin' } : { ids: [id], label: 'X' })
const win = (o: Partial<Parameters<typeof sanctionWindows>[0]> = {}) => sanctionWindows({ absences: [], resets: [], manual: [], rules: DEFAULT_SANCTION_RULES, areaRoles, missionStarts: [], ...o })

describe('Staffel bei unentschuldigtem Fehlen (SA-01 bis SA-07)', () => {
  it('SA-01: 1: 2 h, 2: 12 h, 3: 24 h für je 30 Tage; höchste Stufe gilt', () => {
    expect(sanctionStage(DEFAULT_SANCTION_RULES, 5)?.hours).toBe(24)
    const st = win({ absences: [abs(0, null), abs(5, null), abs(10, null)] })
    expect(st.list.filter(w => w.kind === 'wait').map(w => w.hours)).toEqual([2, 12, 24])
    expect(sanctionAt(st.list, T0 + 11 * DAY).waitHours).toBe(24)
    expect(sanctionAt(st.list, T0 + 41 * DAY).waitHours).toBe(0)
    expect(sanctionAt(st.list, T0 + 3 * DAY).waitHours).toBe(2)
    expect(nextStageText(DEFAULT_SANCTION_RULES, 1)).toBe('Beim nächsten Fehlen: +12 h Wartezeit für 30 Tage')
  })
  it('SA-03: Zähler sinkt nie von selbst, nur durch Zurücksetzen; „aufheben“ beendet laufende Sanktionen', () => {
    const a = [abs(0, null), abs(100, null)]
    expect(win({ absences: a }).count).toBe(2)
    const reset = win({ absences: a, resets: [{ at: T0 + 50 * DAY, lift: false }] })
    expect(reset.count).toBe(1)
    expect(reset.total).toBe(2)
    // ohne „aufheben“ läuft die Wartezeit weiter, mit endet sie
    const b = [abs(0, null)]
    expect(sanctionAt(win({ absences: b, resets: [{ at: T0 + DAY, lift: false }] }).list, T0 + 2 * DAY).waitHours).toBe(2)
    expect(sanctionAt(win({ absences: b, resets: [{ at: T0 + DAY, lift: true }] }).list, T0 + 2 * DAY).waitHours).toBe(0)
  })
  it('SA-04/SA-06/SA-07: ab dem 2. Fehlen in derselben Rolle Rollensperre und Herabstufung; neue Frist je Fehlen; ohne Slot nur Wartezeit', () => {
    const st = win({ absences: [abs(0, 2), abs(10, null), abs(20, 2), abs(45, 2)] })
    const blocks = st.list.filter(w => w.kind === 'block')
    expect(blocks.map(b => [b.s, b.e])).toEqual([[T0 + 20 * DAY, T0 + 50 * DAY], [T0 + 45 * DAY, T0 + 75 * DAY]])
    expect(st.list.filter(w => w.kind === 'down')).toHaveLength(2)
    expect(st.roleCounts.get(2)).toBe(3)
    expect(sanctionAt(st.list, T0 + 70 * DAY).block.has(2)).toBe(true)
  })
  it('SA-05: Herabstufung um eine Stufe oder ganz, nur die Rolle oder der ganze Bereich', () => {
    expect(['X', '1', '2', '-', 'N'].map(c => downCode(c as UnlockCode, 'step'))).toEqual(['1', '2', '-', '-', 'N'])
    expect(downCode('X', 'revoke')).toBe('-')
    const rules = sanctionRulesOf({ stages: DEFAULT_SANCTION_RULES.stages, roleStages: [{ ...DEFAULT_SANCTION_RULES.roleStages[0], block: false, scope: 'area', downMode: 'revoke' }] })
    const st = win({ rules, absences: [abs(0, 2), abs(1, 2)] })
    const at = sanctionAt(st.list, T0 + 2 * DAY)
    expect([...at.down.keys()]).toEqual([2, 4])
    expect(at.block.size).toBe(0)
    expect(sanctionedUnlock('X', 4, at)).toBe('-')
    expect(st.list.find(w => w.kind === 'down')?.label).toBe('Bereich Medizin')
  })
  it('Stufen für Fehlen im Slot: beliebig viele, höchste erreichte gilt, eigene Wirkung je Stufe', () => {
    const rules = sanctionRulesOf({
      stages: [],
      roleStages: [
        { n: 3, block: true, blockDays: 60, down: true, downDays: 60, downMode: 'revoke', scope: 'area' },
        { n: 1, block: false, down: false },
        { n: 2, block: false, down: true, downDays: 10, downMode: 'step', scope: 'role' },
      ],
    })
    expect(rules.roleStages.map(x => x.n)).toEqual([1, 2, 3])
    expect(firstRoleStageN(rules)).toBe(2)
    const st = win({ rules, absences: [abs(0, 2), abs(1, 2), abs(2, 2), abs(3, 2)] })
    // 1. Fehlen: Stufe ohne Wirkung; 2.: Herabstufung 10 Tage nur die Rolle; ab 3.: Sperre + Entzug, ganzer Bereich
    expect(st.list.map(w => [w.kind, w.s, w.e, w.mode ?? null, w.roleIds])).toEqual([
      ['down', T0 + DAY, T0 + 11 * DAY, 'step', [2]],
      ['block', T0 + 2 * DAY, T0 + 62 * DAY, null, [2, 4]],
      ['down', T0 + 2 * DAY, T0 + 62 * DAY, 'revoke', [2, 4]],
      ['block', T0 + 3 * DAY, T0 + 63 * DAY, null, [2, 4]],
      ['down', T0 + 3 * DAY, T0 + 63 * DAY, 'revoke', [2, 4]],
    ])
    expect(nextRoleStageText(rules, 1)).toBe('Beim nächsten Fehlen in dieser Rolle: Herabstufung um eine Stufe 10 Tage')
    expect(nextRoleStageText(rules, 5)).toBe('Beim nächsten Fehlen in dieser Rolle: Rollensperre 60 Tage, Freigabe entzogen 60 Tage (ganzer Bereich)')
    expect(win({ rules: sanctionRulesOf({ stages: [], roleStages: [] }), absences: [abs(0, 2), abs(1, 2)] }).list).toEqual([])
  })
  it('alte Einzelregel „role“ wird zu einer Stufe ab dem 2. Fehlen', () => {
    const r = sanctionRulesOf({ stages: [], role: { block: false, blockDays: 5, down: true, downDays: 7, downMode: 'revoke', scope: 'area' } })
    expect(r.roleStages).toEqual([{ n: 2, block: false, blockDays: 5, down: true, downDays: 7, downMode: 'revoke', scope: 'area' }])
    expect(sanctionRulesOf(null).roleStages).toEqual(DEFAULT_SANCTION_RULES.roleStages)
  })
  it('DO-27: Sanktion mit Wirkung gilt sofort und zählt nicht als Fehlen; Event-Sperre für n Events', () => {
    const starts = [T0 + 2 * DAY, T0 + 5 * DAY, T0 + 9 * DAY]
    const st = win({ missionStarts: starts, manual: [{ id: 7, at: T0, why: 'Muster', wait: { hours: 6, days: 10 }, block: { roleIds: [3], days: 5, label: 'MG-Schütze' }, ban: { events: 2 } }] })
    expect(st.count).toBe(0)
    const at = sanctionAt(st.list, T0 + DAY)
    expect(at.waitHours).toBe(6)
    expect(at.block.has(3)).toBe(true)
    expect(at.ban?.e).toBe(T0 + 5 * DAY + 60000)
    expect(durationEnd(T0, { events: 5 }, starts)).toBe(Infinity)
    expect(durationEnd(T0, { days: 3 }, starts)).toBe(T0 + 3 * DAY)
    expect(win({ manual: [{ id: 1, at: T0, why: 'x', wait: { hours: 6, days: 10 }, revoked: true }] }).list).toEqual([])
  })
})

describe('Sanktionen beim Slotten (SR-21, SR-26, SA-02, SA-22, SA-23)', () => {
  const opens = new Date(T0)
  it('SR-21: Wartezeit verschiebt den eigenen Slot-Beginn', () => {
    expect(slotGate({ now: new Date(T0 + 3600e3), opensAt: opens, pendingApproval: false, waitHours: 2, waitSrc: '1× unentschuldigt' }))
      .toMatchObject({ ok: false, why: 'wait', until: new Date(T0 + 2 * 3600e3), hours: 2 })
    expect(slotGate({ now: new Date(T0 + 3 * 3600e3), opensAt: opens, pendingApproval: false, waitHours: 2 }).ok).toBe(true)
  })
  it('SA-22: Event-Sperre geht vor', () => {
    expect(slotGate({ now: new Date(T0 + 3 * 3600e3), opensAt: opens, pendingApproval: false, banUntil: new Date(T0 + 9 * DAY) })).toMatchObject({ ok: false, why: 'ban' })
  })
  it('SR-26/SA-23: Rollensperre = verboten, auch für abgeleitete Freigaben; Uptiering-Sperre', () => {
    const st = win({ absences: [abs(0, 2), abs(1, 2)] })
    const at = sanctionAt(st.list, T0 + 2 * DAY)
    const ctx: UnlockContext = { own: new Map<number, UnlockCode>([[2, 'X']]), baseRoleIds: new Set(), rules: [{ id: 1, ifRoleId: 2, ifLevels: ['X'], thenRoleIds: [5], thenLevel: 'X' }], adjust: (id, c) => sanctionedUnlock(c, id, at) }
    expect(deriveUnlock(ctx, 2).code).toBe('N')
    // Bedingungsrolle gesperrt → die abgeleitete Freigabe fällt weg
    expect(deriveUnlock(ctx, 5).code).toBe('-')
    const noup = sanctionAt(win({ manual: [{ id: 1, at: T0, why: 'E6', noup: { days: 7 } }] }).list, T0 + DAY)
    expect(['X', '1', '2'].map(c => sanctionedUnlock(c as UnlockCode, 9, noup))).toEqual(['X', '-', '-'])
  })
})

describe('Sanktionsmatrix (SA-09 bis SA-21)', () => {
  const cfg = DEFAULT_MATRIX_CONFIG
  const rec = (id: number, d: number, stage: number, offenseId = 1, revoked = false): OffenseRecordInput => ({ id, offenseId, stage, at: T0 + d * DAY, revoked })
  it('SA-14/SA-15: Punkte je Stufe, Abbau alle 365 Tage 1 Punkt ab dem ältesten offenen Eintrag', () => {
    const R = [rec(1, 0, 2), rec(2, 100, 3)]
    expect(offenseDecay(R, cfg, T0 + 200 * DAY).total).toBe(5)
    const d = offenseDecay(R, cfg, T0 + 800 * DAY)
    expect(d.remaining.get(1)).toBe(0)
    expect(d.goneAt.get(1)).toBe(T0 + 730 * DAY)
    expect(d.total).toBe(3)
    expect(d.next).toBe(T0 + 1095 * DAY)
    // Uhr startet neu, wenn nichts offen war
    const e = offenseDecay([rec(1, 0, 1), rec(2, 1000, 1)], cfg, T0 + 1200 * DAY)
    expect(e.total).toBe(1)
    expect(e.next).toBe(T0 + 1365 * DAY)
    expect(offenseDecay([rec(1, 0, 3, 1, true)], cfg, T0).total).toBe(0)
  })
  it('SA-16: 2× gleiche Stufe → nächste; nach 365 Tagen ohne gleiches Vergehen eine Stufe zurück', () => {
    expect(offenseStage([], 1, cfg, T0)).toBe(1)
    expect(offenseStage([rec(1, 0, 1)], 1, cfg, T0 + DAY)).toBe(1)
    expect(offenseStage([rec(1, 0, 1), rec(2, 10, 1)], 1, cfg, T0 + 20 * DAY)).toBe(2)
    expect(offenseStage([rec(1, 0, 1), rec(2, 10, 1)], 2, cfg, T0 + 20 * DAY)).toBe(1)
    expect(offenseStage([rec(1, 0, 2), rec(2, 10, 2)], 1, cfg, T0 + 20 * DAY)).toBe(3)
    expect(offenseStage([rec(1, 0, 3), rec(2, 10, 3)], 1, cfg, T0 + 20 * DAY)).toBe(3)
    expect(offenseStage([rec(1, 0, 2)], 1, cfg, T0 + 400 * DAY)).toBe(1)
    expect(offenseStage([rec(1, 0, 3)], 1, cfg, T0 + 400 * DAY)).toBe(2)
    expect(matrixConfigOf({ points: [2, 4, 6], limit: 8 })).toMatchObject({ points: [2, 4, 6], limit: 8, escalation: 2 })
  })
  it('SA-11/SA-12: höhere Ebene darf alles darunter; Zeus der Mission mindestens Zeus/Admin', () => {
    expect(sanctionLevelOf(['sanc.stv'])).toBe(3)
    expect(sanctionLevelOf(['sanc.zgf', 'sanc.kpf'])).toBe(4)
    expect(sanctionLevelOf([])).toBe(0)
    expect(sanctionLevelOf(['sanc.zgf'], true)).toBe(2)
    expect(sanctionLevelOf(['sanc.kpf'], true)).toBe(4)
  })
  it('SA-21: E1/E2 als Vielfaches der Eventzeit, E2 auf den Ausbildungsbereich', () => {
    expect(autoPenaltyParams([{ code: 'E1', frac: 0.5 }, { code: 'E8', weeks: 6 }], { durationHours: 3, trainingAreaId: null, mainAreaId: 10 }))
      .toEqual([{ code: 'E1', hours: 1.5, areaId: 10 }, { code: 'E8', weeks: 6 }])
    expect(autoPenaltyParams([{ code: 'E2', frac: 0.25 }], { durationHours: 2, trainingAreaId: 12, mainAreaId: 10 })).toEqual([{ code: 'E2', hours: 0.5, areaId: 12 }])
  })
  it('SA-13/SA-17: Strafentext und Mitteilung zum Kopieren', () => {
    const names = { penalty: (c: string) => ({ E1: 'Abzug Eventzeit', E8: 'Rangsperre', E9: 'Sperrung einzelner Rollen' } as Record<string, string>)[c] ?? c, area: () => 'Kern-Infanterie', role: () => 'Sanitäter', rank: () => 'Jäger' }
    expect(penaltyText({ code: 'E1', hours: 1.5, areaId: 10 }, names)).toBe('E1 Abzug Eventzeit: 1,5 h Kern-Infanterie')
    expect(penaltyText({ code: 'E8', weeks: 6, noEarly: true }, names)).toBe('E8 Rangsperre: 6 Wochen, keine vorzeitige Beförderung bis zur nächsten Beförderung')
    expect(penaltyText({ code: 'E9', days: 7, roleIds: [2] }, names)).toBe('E9 Sperrung einzelner Rollen: 7 Tage (Sanitäter)')
    const msg = offenseMessage({ name: 'Probe', offense: 'Teamkill', stage: 1, penalties: [], onlyWarning: true, by: { callsign: 'Muster', rank: 'Leutnant', post: 'Zugführer' } })
    expect(msg).toContain('dass du eine Verwarnung erhalten hast')
    expect(msg).toContain('Eine direkte Sanktion (außer dieser Verwarnung) ist nicht vorgesehen.')
    expect(msg.endsWith('Leutnant Muster – *Zugführer EuDef*')).toBe(true)
    expect(offenseMessage({ name: 'Probe', offense: 'X', stage: 2, penalties: ['E1 Abzug Eventzeit: 2 h'], onlyWarning: false, by: { callsign: 'Muster' } })).toContain('eine Sanktion erhalten hast')
  })
})

describe('Hinweis wiederholtes Fehlen (AA-21, SA-08)', () => {
  const ev = (d: number, state: AlertEvent['state'], type: AlertEvent['type'] = 'main_event'): AlertEvent => ({ operationId: d, at: T0 + d * DAY, title: `Event ${d}`, date: `${d}`, type, state })
  it('3× in Folge oder 5× in 6 Monaten (nur Hauptevent und Offduty)', () => {
    const now = T0 + 30 * DAY
    expect(absenceAlert('Probe', [ev(1, 'present'), ev(2, 'unexcused'), ev(3, 'unexcused', 'drill'), ev(4, 'unexcused')], DEFAULT_ABSENCE_ALERT, now)).toBeNull()
    const a = absenceAlert('Probe', [ev(1, 'unexcused'), ev(2, 'unexcused', 'off_duty'), ev(4, 'unexcused')], DEFAULT_ABSENCE_ALERT, now)
    expect(a?.msgs).toEqual(['Probe hat an 3 Events in Folge unentschuldigt gefehlt – prüfe die Sanktionen.'])
    expect(a?.signature).toBe('4|3|3')
    const five = [1, 3, 5, 7, 9].map(d => ev(d, 'unexcused')).concat([2, 4, 6, 8].map(d => ev(d, 'present')))
    expect(absenceAlert('Probe', five, DEFAULT_ABSENCE_ALERT, now)?.msgs[0]).toMatch(/5 Events in den letzten 6 Monaten/)
    expect(absenceAlert('Probe', five, { ...DEFAULT_ABSENCE_ALERT, count: 6 }, now)).toBeNull()
  })
})
