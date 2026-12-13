import { describe, expect, it } from 'vitest'
import {
  addDays, compareByRank, countByFilter, isOnLeave, leaveEndPlan, leaveRangeText, leaveRequestError, matchesFilter, memberStatus,
  monthlyActivity, nextMemberSort, onboardingProgress, sortMembers, postRequirementIssues, rankOrderKeys, takeOverBlocker,
} from '../src/members.ts'

const today = '2026-12-04'
const base = { dischargedOn: null, career: 'Mannschaft', lastActiveOn: '2026-11-20', onLeave: false }

describe('Status eines Mitglieds (MG-03)', () => {
  it('Aktiv bei einem Einsatz in den letzten 45 Tagen, sonst Inaktiv', () => {
    expect(memberStatus(base, today)).toBe('Aktiv')
    expect(memberStatus({ ...base, lastActiveOn: addDays(today, -45) }, today)).toBe('Aktiv')
    expect(memberStatus({ ...base, lastActiveOn: addDays(today, -46) }, today)).toBe('Inaktiv')
    expect(memberStatus({ ...base, lastActiveOn: null }, today)).toBe('Inaktiv')
    // Ausgeklammert ersetzt nur „Inaktiv“; wer wieder aktiv ist oder Urlaub hat, zeigt das
    expect(memberStatus({ ...base, lastActiveOn: null, activityExempt: true }, today)).toBe('Ausgeklammert')
    expect(memberStatus({ ...base, lastActiveOn: addDays(today, -1), activityExempt: true }, today)).toBe('Aktiv')
    expect(memberStatus({ ...base, onLeave: true, activityExempt: true }, today)).toBe('Urlaub')
  })

  it('Entlassen vor Urlaub vor Anwärter', () => {
    expect(memberStatus({ ...base, dischargedOn: '2026-11-01', onLeave: true, career: 'Anwärter' }, today)).toBe('Entlassen')
    expect(memberStatus({ ...base, onLeave: true, career: 'Anwärter' }, today)).toBe('Urlaub')
    expect(memberStatus({ ...base, career: 'Anwärter' }, today)).toBe('Anwärter')
  })
})

describe('Filter der Mitgliederliste (MG-02)', () => {
  it('„Alle“ zeigt alle außer Entlassenen, die übrigen genau ihren Status', () => {
    expect(matchesFilter('Aktiv', 'all')).toBe(true)
    expect(matchesFilter('Entlassen', 'all')).toBe(false)
    expect(matchesFilter('Entlassen', 'Entlassen')).toBe(true)
    expect(matchesFilter('Urlaub', 'Inaktiv')).toBe(false)
  })

  it('zählt je Filter', () => {
    expect(countByFilter(['Aktiv', 'Aktiv', 'Inaktiv', 'Entlassen', 'Urlaub', 'Anwärter'])).toEqual({ all: 5, Aktiv: 2, Anwärter: 1, Urlaub: 1, Inaktiv: 1, Ausgeklammert: 0, Entlassen: 1 })
  })
})

describe('Urlaub (MG-05, MG-06)', () => {
  it('nur bestätigter Urlaub zählt; Ende einschließlich; ohne Ende bis auf Weiteres', () => {
    expect(isOnLeave([{ fromOn: '2026-12-01', toOn: '2026-12-04', status: 'approved' }], today)).toBe(true)
    expect(isOnLeave([{ fromOn: '2026-12-01', toOn: '2026-12-03', status: 'approved' }], today)).toBe(false)
    expect(isOnLeave([{ fromOn: '2026-12-05', toOn: null, status: 'approved' }], today)).toBe(false)
    expect(isOnLeave([{ fromOn: '2026-01-01', toOn: null, status: 'approved' }], today)).toBe(true)
    expect(isOnLeave([{ fromOn: null, toOn: null, status: 'approved' }], today)).toBe(true)
    expect(isOnLeave([{ fromOn: '2026-12-01', toOn: null, status: 'pending' }], today)).toBe(false)
  })

  it('prüft den Antrag: Beginn Pflicht, Ende nicht davor', () => {
    expect(leaveRequestError({ fromOn: null, toOn: null })).toMatch('Beginn')
    expect(leaveRequestError({ fromOn: '2026-12-10', toOn: '2026-12-09' })).toMatch('vor dem Beginn')
    expect(leaveRequestError({ fromOn: '2026-12-10', toOn: null })).toBeNull()
  })

  it('beschreibt den Zeitraum', () => {
    const fmt = (d: string) => d.split('-').reverse().join('.')
    expect(leaveRangeText({ fromOn: '2026-12-08', toOn: '2026-12-21' }, fmt)).toBe('08.12.2026 – 21.12.2026')
    expect(leaveRangeText({ fromOn: '2026-12-08', toOn: null }, fmt)).toBe('ab 08.12.2026 (bis auf Weiteres)')
    expect(leaveRangeText({ fromOn: null, toOn: null }, fmt)).toBe('laufend')
  })
})

describe('Rangfolge (ZR-05)', () => {
  // Zwei Rangtabellen; „Unteroffizier“ steht in beiden, in unterschiedlichen Gruppen.
  const ranks = [
    { id: 1, groupSort: 0, trackSort: 0, sort: 0 }, // Schütze (Mannschaften)
    { id: 2, groupSort: 0, trackSort: 0, sort: 1 }, // Gefreiter
    { id: 3, groupSort: 1, trackSort: 1, sort: 0 }, // Unteroffizier (Truppführer)
    { id: 4, groupSort: 5, trackSort: 2, sort: 0 }, // Hauptmann (Kompanieführung)
  ]
  const keys = rankOrderKeys(ranks)

  it('höhere Ranggruppe steht über jeder niedrigeren', () => {
    expect(keys.get(3)!).toBeGreaterThan(keys.get(2)!)
    expect(keys.get(4)!).toBeGreaterThan(keys.get(3)!)
    expect(keys.get(2)!).toBeGreaterThan(keys.get(1)!)
  })

  it('Rang mit niedrigerer Gruppe weiter oben in derselben Tabelle steht nicht unter seinen Vorgängern', () => {
    const track = [
      { id: 1, groupSort: 0, trackSort: 0, sort: 0 }, // Gefreiter (Mannschaften)
      { id: 2, groupSort: 1, trackSort: 0, sort: 1 }, // Obergefreiter (Truppführer)
      { id: 3, groupSort: 1, trackSort: 0, sort: 2 }, // Oberstabsgefreiter (Truppführer)
      { id: 4, groupSort: 0, trackSort: 0, sort: 3 }, // Korporal (Mannschaften)
      { id: 5, groupSort: 0, trackSort: 0, sort: 4 }, // Stabskorporal (Mannschaften)
      { id: 6, groupSort: 1, trackSort: 1, sort: 0 }, // Unteroffizier (Truppführer, zweite Tabelle)
      { id: 7, groupSort: 5, trackSort: 2, sort: 0 }, // Hauptmann (Kompanieführung)
    ]
    const k = rankOrderKeys(track)
    const order = [...track].sort((a, b) => k.get(a.id)! - k.get(b.id)!).map(r => r.id)
    expect(order).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it('sortiert höchsten Rang zuerst, dann nach Callsign', () => {
    const list = [
      { callsign: 'Bravo', rankKey: keys.get(1)! },
      { callsign: 'Alpha', rankKey: keys.get(1)! },
      { callsign: 'Chef', rankKey: keys.get(4)! },
      { callsign: 'Ohne', rankKey: -1 },
    ].sort(compareByRank)
    expect(list.map(x => x.callsign)).toEqual(['Chef', 'Alpha', 'Bravo', 'Ohne'])
  })
})

describe('Voraussetzungen eines Dienstpostens (DO-23)', () => {
  const req = { minRank: { key: 3000, name: 'Leutnant' }, careers: ['Zugführung'] }

  it('meldet fehlenden Mindestrang und falsche Laufbahn', () => {
    expect(postRequirementIssues(req, { rankKey: 1000, career: 'Mannschaft' })).toEqual(['Mindestrang Leutnant', 'Laufbahn Zugführung'])
    expect(postRequirementIssues(req, { rankKey: 3000, career: 'Zugführung' })).toEqual([])
  })

  it('ohne Voraussetzungen immer erfüllt', () => {
    expect(postRequirementIssues({ minRank: null, careers: [] }, { rankKey: -1, career: null })).toEqual([])
  })
})

describe('Aufnahme (MG-08, MG-09)', () => {
  it('zählt erledigte Punkte', () => {
    expect(onboardingProgress([1, 2, 3, 4], [2, 4, 9])).toEqual({ done: 2, of: 4, all: false })
    expect(onboardingProgress([1, 2], [1, 2])).toEqual({ done: 2, of: 2, all: true })
  })

  it('Übernahme nur für Anwärter mit erledigter Checkliste', () => {
    const all = onboardingProgress([1], [1])
    expect(takeOverBlocker({ career: 'Anwärter', dischargedOn: null }, all)).toBeNull()
    expect(takeOverBlocker({ career: 'Anwärter', dischargedOn: null }, onboardingProgress([1, 2], [1]))).toMatch('1 / 2')
    expect(takeOverBlocker({ career: 'Mannschaft', dischargedOn: null }, all)).toMatch('Nur Anwärter')
    expect(takeOverBlocker({ career: 'Anwärter', dischargedOn: '2026-12-01' }, all)).toMatch('entlassen')
  })
})

describe('Aktivität je Monat (DO-04)', () => {
  it('zählt die letzten 12 Monate, älteste zuerst', () => {
    const m = monthlyActivity(['2026-12-01', '2026-11-30', '2026-11-02', '2025-12-31', '2025-11-30'], today)
    expect(m).toHaveLength(12)
    expect(m[0]).toEqual({ month: '2026-01', count: 0 })
    expect(m[10]).toEqual({ month: '2026-11', count: 2 })
    expect(m[11]).toEqual({ month: '2026-12', count: 1 })
  })
})

describe('leaveEndPlan', () => {
  const today = '2026-12-10'
  const approved = (fromOn: string | null, toOn: string | null) => ({ fromOn, toOn, status: 'approved' as const })
  it('beendet laufenden Urlaub am Vortag der Rückkehr', () => {
    expect(leaveEndPlan(approved('2026-12-01', '2026-12-20'), today, today)).toEqual({ kind: 'shorten', toOn: '2026-12-09' })
    expect(leaveEndPlan(approved('2026-12-01', null), '2026-12-12', today)).toEqual({ kind: 'shorten', toOn: '2026-12-11' })
    expect(leaveEndPlan(approved(null, null), today, today)).toEqual({ kind: 'shorten', toOn: '2026-12-09' })
  })
  it('nimmt Urlaub zurück, der bis zur Rückkehr nicht begonnen hat', () => {
    expect(leaveEndPlan(approved('2026-12-15', '2026-12-20'), today, today)).toEqual({ kind: 'cancel' })
    expect(leaveEndPlan(approved('2026-12-10', null), today, today)).toEqual({ kind: 'cancel' })
    expect(leaveEndPlan(approved('2026-12-15', '2026-12-20'), '2026-12-15', today)).toEqual({ kind: 'cancel' })
  })
  it('lehnt Ungültiges ab', () => {
    expect(leaveEndPlan({ fromOn: '2026-12-15', toOn: null, status: 'pending' }, today, today)).toMatchObject({ kind: 'error', message: expect.stringMatching('zurückziehen') })
    expect(leaveEndPlan(approved('2026-12-01', '2026-12-05'), today, today)).toMatchObject({ kind: 'error', message: expect.stringMatching('vorbei') })
    expect(leaveEndPlan(approved('2026-12-01', null), '2026-12-09', today)).toMatchObject({ kind: 'error', message: expect.stringMatching('Vergangenheit') })
    expect(leaveEndPlan(approved('2026-12-01', '2026-12-20'), '2026-12-22', today)).toMatchObject({ kind: 'error', message: expect.stringMatching('nach dem geplanten Ende') })
  })
})

describe('Sortierung der Mitgliederliste (WUN-57)', () => {
  const row = (callsign: string, rankKey: number, extra: Partial<Parameters<typeof sortMembers>[0][number]> = {}) => ({
    callsign, rankKey, careerSort: null, posts: [], orgUnitSort: null, status: 'Aktiv' as const, lastActiveOn: null, ...extra,
  })
  const list = [
    row('Bravo', 1000, { careerSort: 2, posts: ['Sanitäter'], orgUnitSort: 2, lastActiveOn: '2026-12-01' }),
    row('Alpha', 5000, { careerSort: 7, orgUnitSort: 1, status: 'Urlaub', lastActiveOn: '2026-12-10' }),
    row('Charlie', 3000, { careerSort: 2, posts: ['Truppführer'], status: 'Anwärter' }),
    row('Delta', -1),
  ]
  const names = (s: Parameters<typeof sortMembers>[1]) => sortMembers(list, s).map(r => r.callsign)

  it('Klick: aufsteigend, absteigend, dann Standard', () => {
    let s = nextMemberSort(null, 'rank')
    expect(s).toEqual({ key: 'rank', dir: 'asc' })
    s = nextMemberSort(s, 'rank')
    expect(s).toEqual({ key: 'rank', dir: 'desc' })
    expect(nextMemberSort(s, 'rank')).toBeNull()
    expect(nextMemberSort({ key: 'rank', dir: 'desc' }, 'name')).toEqual({ key: 'name', dir: 'asc' })
  })

  it('Standard = höchster Rang zuerst', () => {
    expect(names(null)).toEqual(['Alpha', 'Charlie', 'Bravo', 'Delta'])
  })

  it('Rang nach Rangfolge, ohne Rang immer unten', () => {
    expect(names({ key: 'rank', dir: 'asc' })).toEqual(['Bravo', 'Charlie', 'Alpha', 'Delta'])
    expect(names({ key: 'rank', dir: 'desc' })).toEqual(['Alpha', 'Charlie', 'Bravo', 'Delta'])
  })

  it('Laufbahn nach Reihenfolge, bei gleicher Laufbahn höchster Rang zuerst', () => {
    expect(names({ key: 'career', dir: 'asc' })).toEqual(['Charlie', 'Bravo', 'Alpha', 'Delta'])
    expect(names({ key: 'career', dir: 'desc' })).toEqual(['Alpha', 'Charlie', 'Bravo', 'Delta'])
  })

  it('Name, Posten, OE, Status, Zuletzt aktiv', () => {
    expect(names({ key: 'name', dir: 'desc' })).toEqual(['Delta', 'Charlie', 'Bravo', 'Alpha'])
    expect(names({ key: 'posts', dir: 'asc' })).toEqual(['Bravo', 'Charlie', 'Alpha', 'Delta'])
    expect(names({ key: 'orgUnit', dir: 'asc' })).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta'])
    expect(names({ key: 'status', dir: 'asc' })).toEqual(['Bravo', 'Delta', 'Charlie', 'Alpha'])
    expect(names({ key: 'lastActive', dir: 'desc' })).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta'])
  })
})
