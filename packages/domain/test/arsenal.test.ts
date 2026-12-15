import { describe, expect, it } from 'vitest'
import {
  type ArmaHave, armaRetryDelayMs, type ArmaWant, armaWantOf, ARSENAL_CLASSES, ARSENAL_DEFAULT_PREFIX, arsenalSettingsFrom,
  arsenalTable, planArmaSync, rankLabelForArma, rankNumberOf, stageName,
} from '../src/arsenal.ts'
import { armaSetupPlan, armaSyncReady, type ArmaTableInfo, isArmaStampColumn, isNocoDbColumn } from '../src/arsenal-setup.ts'

const numbers = arsenalSettingsFrom({}).rankNumbers
const rank = (abbr: string, name = 'X') => ({ abbr, name })

describe('Arsenal › Rang → Zahl', () => {
  it('Zuordnung wie im SQF', () => {
    expect(rankNumberOf(rank('Jg'), numbers)).toBe(0)
    expect(rankNumberOf(rank('Gefr'), numbers)).toBe(1)
    expect(rankNumberOf(rank('Fw'), numbers)).toBe(3)
    expect(rankNumberOf(rank('StUffz'), numbers)).toBe(7)
    expect(rankNumberOf(rank('Lt'), numbers)).toBe(10)
    expect(rankNumberOf(rank('Gen'), numbers)).toBe(20)
  })
  it('voller Name, wenn kein Kürzel passt; unbekannt = null', () => {
    expect(rankNumberOf(rank('', 'Oberstabsgefreiter'), numbers)).toBe(5)
    expect(rankNumberOf(rank('XY', 'Hauptmann'), numbers)).toBe(12)
    expect(rankNumberOf(rank('Anw', 'Anwärter'), numbers)).toBeNull()
    expect(rankNumberOf(null, numbers)).toBeNull()
  })
  it('Kürzel für die Spalte Rang, höchstens 16 Zeichen', () => {
    expect(rankLabelForArma(rank('OStGefr'))).toBe('OStGefr')
    expect(rankLabelForArma(rank('', 'Ein sehr langer Rangname'))).toBe('Ein sehr langer ')
    expect(rankLabelForArma(null)).toBeNull()
  })
  it('Soll-Stand: nach Austritt leer und 0, unbekannter Rang 0', () => {
    const m = { memberId: 1, steamId: '76561190000000001', callsign: 'Muster', rank: rank('Korp') }
    expect(armaWantOf({ ...m, discharged: false }, numbers)).toMatchObject({ rang: 'Korp', rangZahl: 6 })
    expect(armaWantOf({ ...m, discharged: true }, numbers)).toMatchObject({ rang: null, rangZahl: 0 })
    expect(armaWantOf({ ...m, rank: rank('Anw'), discharged: false }, numbers)).toMatchObject({ rang: 'Anw', rangZahl: 0 })
  })
})

describe('Arsenal › Einstellungen', () => {
  it('Standard und Prüfung gespeicherter Werte', () => {
    const d = arsenalSettingsFrom(null)
    expect(d).toMatchObject({ connection: 'arma', prefix: ARSENAL_DEFAULT_PREFIX, syncEnabled: false })
    expect(d.stageNames).toHaveLength(8)
    const v = arsenalSettingsFrom({ prefix: 'x; DROP', connection: 'Arma 3', syncEnabled: 'ja', rankNumbers: { Gefr: 2, Neu: 25, Spaß: -1, Probe: 4 }, stageNames: ['a'] })
    expect(v).toMatchObject({ connection: 'arma', prefix: ARSENAL_DEFAULT_PREFIX, syncEnabled: false })
    expect(v.rankNumbers.Gefr).toBe(2)
    expect(v.rankNumbers.Probe).toBe(4)
    expect(v.rankNumbers.Neu).toBeUndefined()
    expect(v.stageNames[7]).toBe('Stabskorporal')
    expect(stageName(3)).toBe('Hauptgefreiter')
    expect(stageName(9)).toBe('9')
  })
  it('Tabellennamen mit Präfix', () => {
    expect(arsenalTable('p_', 'DMR')).toBe('p_Arsenal_DMR')
    expect(ARSENAL_CLASSES).toHaveLength(10)
  })
})

describe('Arsenal › Abgleich-Plan', () => {
  const want = (memberId: number, steamId: string, rangZahl = 1, rang: string | null = 'Gefr'): ArmaWant => ({ memberId, steamId, callsign: `M${memberId}`, rang, rangZahl })
  const have = (memberId: number, steamId: string, rangZahl = 1, rang: string | null = 'Gefr'): ArmaHave => ({ memberId, steamId, rang, rangZahl })

  it('nichts zu tun, wenn Spiegel und Soll gleich sind', () => {
    expect(planArmaSync([want(1, 'a')], [have(1, 'a')], new Set([1]))).toEqual([])
  })
  it('neu verknüpft und Rang geändert: schreiben', () => {
    expect(planArmaSync([want(1, 'a'), want(2, 'b', 6, 'Korp')], [have(2, 'b')], new Set([1, 2])).map(a => [a.kind, a.memberId])).toEqual([['write', 2], ['write', 1]])
  })
  it('Steam-Wechsel: erst umziehen, dann alte SteamID zurücksetzen, dann schreiben', () => {
    expect(planArmaSync([want(1, 'neu')], [have(1, 'alt')], new Set([1]))).toEqual([
      { kind: 'move', memberId: 1, from: 'alt', to: 'neu' },
      { kind: 'reset', memberId: 1, steamId: 'alt' },
      { kind: 'write', ...want(1, 'neu') },
    ])
  })
  it('gelöst: zurücksetzen; Akte gelöscht: löschen', () => {
    expect(planArmaSync([], [have(1, 'a'), have(2, 'b')], new Set([1]))).toEqual([
      { kind: 'reset', memberId: 1, steamId: 'a' },
      { kind: 'purge', memberId: 2, steamId: 'b' },
    ])
  })
  it('frei gewordene SteamID geht im selben Lauf an jemand anderen: erst zurücksetzen, dann schreiben', () => {
    const plan = planArmaSync([want(2, 'a')], [have(1, 'a')], new Set([1, 2]))
    expect(plan.map(a => a.kind)).toEqual(['reset', 'write'])
  })
  it('Wartezeit nach Fehlern wächst bis 30 Minuten', () => {
    expect([1, 2, 3, 4, 5, 6, 9].map(n => armaRetryDelayMs(n) / 60_000)).toEqual([1, 2, 4, 8, 16, 30, 30])
  })
})

describe('Arsenal › Tabellen einrichten', () => {
  it('leere Datenbank: alles anlegen, _SP_PLAYER_ mit 7', () => {
    const plan = armaSetupPlan(new Map(), 'p_')
    expect(plan.steps.filter(s => s.sql.startsWith('CREATE TABLE'))).toHaveLength(12)
    expect(plan.steps.at(-1)!.sql).toContain('\'_SP_PLAYER_\'')
    expect(plan.notes).toEqual([])
  })
  it('angelegt/geändert (von, am) in neuen Tabellen und ergänzt; NocoDB-Reste nie (BUG-21, 15.12.2026)', () => {
    for (const structure of ['v1', 'v2'] as const) {
      const plan = armaSetupPlan(new Map(), 'p_', structure)
      const creates = plan.steps.filter(s => s.sql.startsWith('CREATE TABLE'))
      expect(creates.length).toBeGreaterThan(0)
      for (const c of creates) {
        expect(c.sql).toContain('`created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP')
        expect(c.sql).toContain('`updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP')
        expect(c.sql).toContain('`created_by` VARCHAR(255) NULL')
        expect(c.sql).toContain('`updated_by` VARCHAR(255) NULL')
        expect(c.sql).not.toMatch(/nc_order|__nc_deleted/)
      }
    }
    const col = (name: string, dataType: string, columnType = dataType) => ({ name, dataType, columnType, nullable: true })
    const players: ArmaTableInfo = { columns: ['SteamID', 'Spieler', 'Bezeichnung', 'Klassenname', 'Alle', 'Nur_Waffenklassen', 'Ausser_Waffenklassen', 'Immer_erlaubt', 'Gueltig_bis', 'Herkunft', 'Portal_Ref'].map(n => col(n, 'varchar', 'varchar(255)')), unique: [], duplicates: 0, maxLength: 0 }
    const plan = armaSetupPlan(new Map([['p_Arsenal_Spieler', players]]), 'p_', 'v2')
    expect(plan.steps.filter(s => s.table === 'p_Arsenal_Spieler').map(s => s.sql)).toEqual(['created_at', 'updated_at', 'created_by', 'updated_by'].map(c => expect.stringContaining(`ADD COLUMN \`${c}\``)))
    expect(isNocoDbColumn('nc_order')).toBe(true)
    expect(isNocoDbColumn('__nc_deleted')).toBe(true)
    expect(isNocoDbColumn('Rang_backup_2')).toBe(true)
    expect(isNocoDbColumn('created_by')).toBe(false)
    expect(isNocoDbColumn('Rang_Zahl')).toBe(false)
    expect(isArmaStampColumn('updated_at')).toBe(true)
    expect(isArmaStampColumn('nc_order')).toBe(false)
  })
  it('Duplikate und zu lange Werte werden nicht erzwungen', () => {
    const col = (name: string, dataType: string, columnType = dataType) => ({ name, dataType, columnType, nullable: true })
    const users: ArmaTableInfo = { columns: [col('SteamID', 'text'), col('Rang', 'varchar', 'varchar(16)'), col('Rang_Zahl', 'tinyint', 'tinyint unsigned')], unique: [], duplicates: 2, maxLength: 40 }
    const plan = armaSetupPlan(new Map([['p_Nutzer', users]]), 'p_')
    expect(plan.steps.some(s => s.table === 'p_Nutzer')).toBe(false)
    expect(plan.notes.join('\n')).toContain('2 doppelte SteamIDs')
    expect(plan.syncReady).toBe(false)
    expect(armaSyncReady(new Map([['p_Nutzer', users]]), 'p_')).toBe(false)
  })
})
