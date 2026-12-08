import { describe, expect, it } from 'vitest'
import {
  compareMigrations, dbAreaOf, dbAreaUsage, dbDayTotals, dbGrowth, dbWeeksLeft, fmtQuota, fmtSize, mbToBytes, parseDbQuota,
  quotaShare, type DbDayPoint,
} from '../src/db-usage.ts'

const MB = 1024 * 1024

/** n Tage ab 2026-11-01, jeden Tag `step` Bytes mehr */
const days = (n: number, start: number, step: number): DbDayPoint[] => Array.from({ length: n }, (_, i) => ({
  day: new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10),
  bytes: start + i * step,
}))

describe('Entwicklerportal › Datenbank › Bereiche', () => {
  it('ordnet Tabellen Bereichen zu, Protokolle vor Missionen', () => {
    expect(dbAreaOf('gallery_file')).toBe('galerie')
    expect(dbAreaOf('changelog_image')).toBe('bilder')
    expect(dbAreaOf('briefing_attachment')).toBe('bilder')
    expect(dbAreaOf('slot_log')).toBe('protokolle')
    expect(dbAreaOf('slot_assignment')).toBe('missionen')
    expect(dbAreaOf('mission')).toBe('missionen')
    expect(dbAreaOf('record_entry')).toBe('akten')
    expect(dbAreaOf('member')).toBe('akten')
    expect(dbAreaOf('__drizzle_migrations')).toBe('protokolle')
    expect(dbAreaOf('setting')).toBe('sonstiges')
    expect(dbAreaOf('ganz_neue_tabelle')).toBe('sonstiges')
    // Präfix nur mit Stern: „missionary“ ist keine Mission
    expect(dbAreaOf('missionary')).toBe('sonstiges')
  })

  it('summiert je Bereich, größter zuerst, mit Anteil', () => {
    const usage = dbAreaUsage([
      { name: 'gallery_file', rows: 10, dataBytes: 70 * MB, indexBytes: 0 },
      { name: 'gallery_image', rows: 10, dataBytes: 1 * MB, indexBytes: 1 * MB },
      { name: 'audit_log', rows: 100, dataBytes: 20 * MB, indexBytes: 8 * MB },
    ])
    expect(usage.map(u => u.key)).toEqual(['galerie', 'protokolle'])
    expect(usage[0]).toMatchObject({ bytes: 72 * MB, tables: 2, label: 'Galerie' })
    expect(usage[0]!.share).toBeCloseTo(0.72)
    expect(dbAreaUsage([])).toEqual([])
  })
})

describe('Entwicklerportal › Datenbank › Kontingent', () => {
  it('liest das gespeicherte Kontingent tolerant', () => {
    expect(parseDbQuota(null)).toEqual({ dbMb: null, webMb: null })
    expect(parseDbQuota({ dbMb: 5120 })).toEqual({ dbMb: 5120, webMb: null })
    expect(parseDbQuota({ dbMb: 0, webMb: 'viel' })).toEqual({ dbMb: null, webMb: null })
    expect(parseDbQuota({ dbMb: 1000.4, webMb: 51200 })).toEqual({ dbMb: 1000, webMb: 51200 })
  })

  it('rechnet den Anteil am Kontingent', () => {
    expect(quotaShare(512 * MB, 1024)).toBe(0.5)
    expect(quotaShare(512 * MB, null)).toBeNull()
    expect(mbToBytes(2)).toBe(2 * MB)
  })
})

describe('Entwicklerportal › Datenbank › Wachstum', () => {
  it('braucht mindestens eine Woche Messungen', () => {
    expect(dbGrowth([])).toEqual({ enough: false, days: 0, needDays: 7 })
    expect(dbGrowth(days(6, 100 * MB, MB))).toEqual({ enough: false, days: 6, needDays: 7 })
  })

  it('rechnet das Wachstum pro Woche als Gerade über die letzten 4 Wochen', () => {
    const g = dbGrowth(days(10, 100 * MB, 2 * MB))
    expect(g.enough).toBe(true)
    if (g.enough) expect(g.perWeek).toBeCloseTo(14 * MB)
    // Ältere Messungen mit anderem Verlauf zählen nicht mit
    const old = days(40, 0, 10 * MB).slice(0, 12)
    const recent = days(40, 500 * MB, MB).slice(12)
    const g2 = dbGrowth([...recent, ...old])
    if (!g2.enough) throw new Error('erwartet genug Messungen')
    expect(g2.perWeek).toBeCloseTo(7 * MB)
    expect(g2.days).toBe(28)
  })

  it('ein Ausreißer kippt die Gerade nicht', () => {
    const pts = days(14, 100 * MB, MB)
    pts[13] = { ...pts[13]!, bytes: pts[13]!.bytes - 20 * MB }
    const g = dbGrowth(pts)
    if (!g.enough) throw new Error('erwartet genug Messungen')
    expect(g.perWeek).toBeGreaterThan(0)
  })

  it('summiert Messungen je Tag, je Bereich oder je Tabelle', () => {
    const rows = [
      { day: '2026-12-02', table: 'gallery_file', bytes: 5 },
      { day: '2026-12-01', table: 'gallery_file', bytes: 3 },
      { day: '2026-12-01', table: 'audit_log', bytes: 2 },
    ]
    expect(dbDayTotals(rows)).toEqual([{ day: '2026-12-01', bytes: 5 }, { day: '2026-12-02', bytes: 5 }])
    expect(dbDayTotals(rows, { area: 'protokolle' })).toEqual([{ day: '2026-12-01', bytes: 2 }])
    expect(dbDayTotals(rows, { table: 'gallery_file' }).map(p => p.bytes)).toEqual([3, 5])
  })

  it('sagt, wie viele Wochen das Kontingent noch reicht', () => {
    expect(dbWeeksLeft(1000, 5000, 100)).toBe(40)
    expect(dbWeeksLeft(1000, 5000, 0)).toBeNull()
    expect(dbWeeksLeft(1000, 5000, -5)).toBeNull()
    expect(dbWeeksLeft(6000, 5000, 100)).toBe(0)
  })
})

describe('Entwicklerportal › Datenbank › Migrationen', () => {
  const journal = [
    { idx: 0, tag: '0000_init', when: 100 },
    { idx: 1, tag: '0001_rank_name_per_track', when: 200 },
    { idx: 2, tag: '0002_auth_sessions', when: 300 },
  ]

  it('alles eingespielt', () => {
    const c = compareMigrations(journal, [{ hash: 'a', createdAt: 100 }, { hash: 'b', createdAt: 200 }, { hash: 'c', createdAt: 300 }])
    expect(c).toMatchObject({ applied: 3, expected: 3, matched: 3, pending: 0, skipped: 0, ok: true })
    expect(c.rows[1]).toMatchObject({ no: '0001', name: 'rank_name_per_track', state: 'applied', hash: 'b' })
  })

  it('jüngere Migrationen kommen beim nächsten Start', () => {
    const c = compareMigrations(journal, [{ hash: 'a', createdAt: 100 }])
    expect(c).toMatchObject({ matched: 1, pending: 2, skipped: 0, ok: false })
    expect(compareMigrations(journal, []).pending).toBe(3)
  })

  it('erkennt übersprungene Migrationen (älter als die jüngste eingespielte)', () => {
    const c = compareMigrations(journal, [{ hash: 'a', createdAt: 100 }, { hash: 'c', createdAt: 300 }])
    expect(c.rows.map(r => r.state)).toEqual(['applied', 'skipped', 'applied'])
    expect(c).toMatchObject({ skipped: 1, pending: 0, ok: false })
  })

  it('erkennt Einträge ohne Migration im Code', () => {
    const c = compareMigrations(journal.slice(0, 2), [{ hash: 'a', createdAt: 100 }, { hash: 'b', createdAt: 200 }, { hash: 'c', createdAt: 300 }])
    expect(c.unknown).toEqual([{ hash: 'c', createdAt: 300 }])
    expect(c).toMatchObject({ applied: 3, expected: 2, matched: 2, ok: false })
  })
})

describe('Entwicklerportal › Datenbank › Anzeige', () => {
  it('formatiert Größen und Kontingente', () => {
    expect(fmtSize(1.46 * 1024 * MB)).toBe('1,46 GB')
    expect(fmtSize(312 * MB)).toBe('312 MB')
    expect(fmtSize(2.5 * MB)).toBe('2,5 MB')
    expect(fmtSize(84 * 1024)).toBe('84 KB')
    expect(fmtQuota(5120)).toBe('5 GB')
    expect(fmtQuota(500)).toBe('500 MB')
  })
})
