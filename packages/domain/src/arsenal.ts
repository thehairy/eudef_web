/**
 * Arsenal („Waffe nach Rang“, Punkteshop Paket 1): Regeln ohne Datenbank für die Arma-3-Datenbank, die Nilias
 * Arsenal-Script liest. Das Portal schreibt Rang und Rang_Zahl je SteamID in die Nutzertabelle und pflegt die
 * Waffenklassen-Tabellen; Quelle der Wahrheit für Ränge ist das Portal, für die Waffenklassen die Arma-DB selbst.
 * Hier: Waffenklassen, Stufen, Zuordnung Rang → Zahl, Einstellungen und der Abgleich-Plan (Soll gegen zuletzt Geschriebenes).
 */
import type { ArsenalStructure } from './arsenal-lists.ts'

/** Tabellen-Präfix der Arma-DB (NocoDB), einstellbar */
export const ARSENAL_DEFAULT_PREFIX = 'nc_0p18___EuDef_'

/**
 * Feste Liste der Waffenklassen (Entscheidung 09.12.2026). `key` = Tabellenname nach „Arsenal_“, `pool` = Ordner bzw.
 * Waffenklasse im SQF (Nilia_Waffenklasse). „Keine“ liegt in der Tabelle Allgemein.
 */
export const ARSENAL_CLASSES = [
  { key: 'Allgemein', pool: 'Keine', label: 'Allgemein (Keine)' },
  { key: 'Standard', pool: 'Standard', label: 'Standard' },
  { key: 'Kompakt1', pool: 'Kompakt1', label: 'Kompakt 1' },
  { key: 'Kompakt2', pool: 'Kompakt2', label: 'Kompakt 2' },
  { key: 'DMR', pool: 'DMR', label: 'DMR' },
  { key: 'Sniper', pool: 'Sniper', label: 'Sniper' },
  { key: 'MG', pool: 'MG', label: 'MG' },
  { key: 'LAT', pool: 'LAT', label: 'LAT' },
  { key: 'ULG', pool: 'ULG', label: 'ULG' },
  { key: 'PA', pool: 'PA', label: 'PA' },
] as const

export type ArsenalClassKey = (typeof ARSENAL_CLASSES)[number]['key']
/** Schlüssel als nicht leeres Tupel (z. B. für z.enum) */
export const ARSENAL_CLASS_KEYS = ARSENAL_CLASSES.map(c => c.key) as [ArsenalClassKey, ...ArsenalClassKey[]]
export const isArsenalClassKey = (v: unknown): v is ArsenalClassKey => typeof v === 'string' && ARSENAL_CLASSES.some(c => c.key === v)

/** Stufen 0–7, Standardnamen (Bild „Waffe nach Rang“, heutige Stufen im SQF) */
export const ARSENAL_STAGE_NAMES = ['Kein', 'Gefreiter', 'Obergefreiter', 'Hauptgefreiter', 'Stabsgefreiter', 'Oberstabsgefreiter', 'Korporal', 'Stabskorporal'] as const
export const ARSENAL_MAX_STAGE = 7
/** Höchste Rang_Zahl (General) */
export const ARSENAL_MAX_RANK_NUMBER = 20

/** Zeile im Editor und Einzelspieler; Rang_Zahl pflegt man auf der Arsenal-Seite von Hand */
export const ARSENAL_SP_PLAYER = '_SP_PLAYER_'

/**
 * Rang → Rang_Zahl wie heute im SQF (setGlobalRang), Schlüssel = Rangkürzel im Portal. Ein Item ist sichtbar, wenn
 * Rang_Zahl ≥ seine Stufe; ab Leutnant (10) ist alles frei. Unbekannte Ränge und Anwärter: 0.
 */
export const ARSENAL_DEFAULT_RANK_NUMBERS: Readonly<Record<string, number>> = {
  Jg: 0,
  Gefr: 1,
  OGefr: 2,
  HptGefr: 3, Fhj: 3, Fw: 3, WO1: 3, Fähnr: 3,
  StGefr: 4, OFw: 4, CW2: 4,
  OStGefr: 5, HptFw: 5, CW3: 5, OFähnr: 5,
  Korp: 6, Uffz: 6, StFw: 6, CW4: 6,
  StKorp: 7, StUffz: 7, OStFw: 7, CW5: 7,
  Lt: 10, OLt: 11, Hptm: 12, StHptm: 13, Maj: 14, OTL: 15, Oberst: 16, BrigGen: 17, GenMaj: 18, GenLt: 19, Gen: 20,
}

/** Volle Rangnamen, falls im Portal kein Kürzel gepflegt ist */
const RANK_NAME_ALIASES: Readonly<Record<string, string>> = {
  'Jäger': 'Jg', 'Gefreiter': 'Gefr', 'Obergefreiter': 'OGefr', 'Hauptgefreiter': 'HptGefr', 'Stabsgefreiter': 'StGefr',
  'Oberstabsgefreiter': 'OStGefr', 'Korporal': 'Korp', 'Stabskorporal': 'StKorp', 'Fahnenjunker': 'Fhj', 'Feldwebel': 'Fw',
  'Fähnrich': 'Fähnr', 'Oberfeldwebel': 'OFw', 'Hauptfeldwebel': 'HptFw', 'Oberfähnrich': 'OFähnr', 'Unteroffizier': 'Uffz',
  'Stabsunteroffizier': 'StUffz', 'Stabsfeldwebel': 'StFw', 'Oberstabsfeldwebel': 'OStFw', 'Leutnant': 'Lt',
  'Oberleutnant': 'OLt', 'Hauptmann': 'Hptm', 'Stabshauptmann': 'StHptm', 'Major': 'Maj', 'Oberstleutnant': 'OTL',
  'Oberst': 'Oberst', 'Brigadegeneral': 'BrigGen', 'Generalmajor': 'GenMaj', 'Generalleutnant': 'GenLt', 'General': 'Gen',
  'Warrant Officer 1': 'WO1', 'Chief Warrant Officer 2': 'CW2', 'Chief Warrant Officer 3': 'CW3', 'Chief Warrant Officer 4': 'CW4',
  'Chief Warrant Officer 5': 'CW5',
}

export interface ArsenalSettings {
  /** Schlüssel der Verbindung aus Entwicklerportal › Datenbank › Verbindungen */
  connection: string
  /** Tabellen-Präfix in der Arma-DB */
  prefix: string
  /** Namen der Stufen 0–7 */
  stageNames: string[]
  /** Rangkürzel → Rang_Zahl */
  rankNumbers: Record<string, number>
  /** Rang-Abgleich an (erst nach „Tabellen einrichten“ sinnvoll) */
  syncEnabled: boolean
  /**
   * Aufbau der Waffenlisten in der Arma-DB: v1 = zehn Tabellen Arsenal_<Klasse>, v2 = Waffenklassen, Itemklassen und
   * Arsenal (arsenal-lists.ts). Setzt die Umstellung im Adminpanel; Standard v1.
   */
  structure: ArsenalStructure
}

export const ARSENAL_DEFAULTS: ArsenalSettings = {
  connection: 'arma',
  prefix: ARSENAL_DEFAULT_PREFIX,
  stageNames: [...ARSENAL_STAGE_NAMES],
  rankNumbers: { ...ARSENAL_DEFAULT_RANK_NUMBERS },
  syncEnabled: false,
  structure: 'v1',
}

const PREFIX_RE = /^\w{0,48}$/

/** Gespeicherte Einstellung lesen; Fehlendes oder Ungültiges bekommt den Standard */
export function arsenalSettingsFrom(raw: unknown): ArsenalSettings {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof ArsenalSettings, unknown>>
  const prefix = typeof v.prefix === 'string' && PREFIX_RE.test(v.prefix) ? v.prefix : ARSENAL_DEFAULT_PREFIX
  const names = Array.isArray(v.stageNames) && v.stageNames.length === ARSENAL_MAX_STAGE + 1 && v.stageNames.every(n => typeof n === 'string' && n.trim())
    ? (v.stageNames as string[]).map(n => n.trim().slice(0, 40))
    : [...ARSENAL_STAGE_NAMES]
  const numbers: Record<string, number> = { ...ARSENAL_DEFAULT_RANK_NUMBERS }
  if (v.rankNumbers && typeof v.rankNumbers === 'object') {
    for (const [k, n] of Object.entries(v.rankNumbers as Record<string, unknown>)) {
      if (k.trim() && Number.isInteger(n) && (n as number) >= 0 && (n as number) <= ARSENAL_MAX_RANK_NUMBER) numbers[k.trim()] = n as number
    }
  }
  const connection = typeof v.connection === 'string' && /^[a-z0-9][a-z0-9-]{0,31}$/.test(v.connection) ? v.connection : 'arma'
  const structure: ArsenalStructure = v.structure === 'v2' ? 'v2' : 'v1'
  return { connection, prefix, stageNames: names, rankNumbers: numbers, syncEnabled: v.syncEnabled === true, structure }
}

/** Tabellenname einer Waffenklasse bzw. der Spieler-Items und der Nutzertabelle */
export const arsenalTable = (prefix: string, key: ArsenalClassKey | 'Spieler') => `${prefix}Arsenal_${key}`
export const arsenalUserTable = (prefix: string) => `${prefix}Nutzer`

/** Name einer Stufe, außerhalb 0–7 die Zahl selbst */
export const stageName = (stage: number, names: readonly string[] = ARSENAL_STAGE_NAMES) => names[stage] ?? String(stage)

/** Kürzel, das in die Spalte Rang (VARCHAR(16)) kommt: Kürzel aus dem Portal, sonst der Name (gekürzt) */
export const rankLabelForArma = (rank: { abbr: string, name: string } | null): string | null => {
  if (!rank) return null
  return (rank.abbr.trim() || rank.name.trim()).slice(0, 16) || null
}

/** Rang_Zahl eines Portal-Rangs: erst Kürzel, dann voller Name; unbekannt = null (zählt als 0) */
export function rankNumberOf(rank: { abbr: string, name: string } | null, numbers: Readonly<Record<string, number>>): number | null {
  if (!rank) return null
  const abbr = rank.abbr.trim()
  if (abbr && numbers[abbr] !== undefined) return numbers[abbr]!
  const alias = RANK_NAME_ALIASES[rank.name.trim()]
  if (alias && numbers[alias] !== undefined) return numbers[alias]!
  const name = rank.name.trim()
  return numbers[name] ?? null
}

/* ------------------------------------------------------------------ Abgleich Nutzertabelle */

/** Soll-Stand je verknüpftem Mitglied */
export interface ArmaWant {
  memberId: number
  steamId: string
  callsign: string
  rang: string | null
  rangZahl: number
}

/** Zuletzt in die Arma-DB geschriebener Stand je Mitglied (Spiegel im Portal, Tabelle arma_player) */
export interface ArmaHave {
  memberId: number
  steamId: string
  rang: string | null
  rangZahl: number
}

export type ArmaAction
  = | { kind: 'move', memberId: number, from: string, to: string }
    | { kind: 'reset', memberId: number, steamId: string }
    | { kind: 'purge', memberId: number, steamId: string }
    | { kind: 'write', memberId: number, steamId: string, callsign: string, rang: string | null, rangZahl: number }

/** Soll-Stand eines Mitglieds: Rangkürzel und Zahl, nach Austritt leer und 0 */
export function armaWantOf(m: { memberId: number, steamId: string, callsign: string, discharged: boolean, rank: { abbr: string, name: string } | null }, numbers: Readonly<Record<string, number>>): ArmaWant {
  if (m.discharged) return { memberId: m.memberId, steamId: m.steamId, callsign: m.callsign, rang: null, rangZahl: 0 }
  return { memberId: m.memberId, steamId: m.steamId, callsign: m.callsign, rang: rankLabelForArma(m.rank), rangZahl: rankNumberOf(m.rank, numbers) ?? 0 }
}

/**
 * Was zu tun ist, damit die Arma-DB dem Portal entspricht. Reihenfolge: erst Umzüge (alte SteamID → neue, Spieler-Items),
 * dann alte SteamIDs zurücksetzen bzw. löschen, zuletzt schreiben; so kann eine frei gewordene SteamID im selben Lauf
 * an jemand anderen gehen.
 * - Mitglied neu verknüpft oder Rang geändert: write
 * - Steam-Konto gewechselt: move + reset (alt) + write (neu)
 * - Verknüpfung gelöst (Mitglied gibt es noch): reset
 * - Mitglied gelöscht (DSGVO, Ehemalige nach 12 Monaten): purge (Nutzer-Zeile und Spieler-Items)
 */
export function planArmaSync(want: readonly ArmaWant[], have: readonly ArmaHave[], existingMemberIds: ReadonlySet<number>): ArmaAction[] {
  const wantBy = new Map(want.map(w => [w.memberId, w]))
  const moves: ArmaAction[] = []
  const drops: ArmaAction[] = []
  const writes: ArmaAction[] = []
  for (const h of have) {
    const w = wantBy.get(h.memberId)
    if (!w) {
      drops.push(existingMemberIds.has(h.memberId) ? { kind: 'reset', memberId: h.memberId, steamId: h.steamId } : { kind: 'purge', memberId: h.memberId, steamId: h.steamId })
      continue
    }
    if (w.steamId !== h.steamId) {
      moves.push({ kind: 'move', memberId: h.memberId, from: h.steamId, to: w.steamId })
      drops.push({ kind: 'reset', memberId: h.memberId, steamId: h.steamId })
      writes.push({ kind: 'write', ...w })
    }
    else if (w.rang !== h.rang || w.rangZahl !== h.rangZahl) {
      writes.push({ kind: 'write', ...w })
    }
  }
  const haveIds = new Set(have.map(h => h.memberId))
  for (const w of want) if (!haveIds.has(w.memberId)) writes.push({ kind: 'write', ...w })
  return [...moves, ...drops, ...writes]
}

/** Wartezeit nach dem n-ten Fehlschlag in Folge: 1, 2, 4, 8, 16, dann 30 Minuten */
export function armaRetryDelayMs(failures: number): number {
  return Math.min(2 ** Math.max(0, failures - 1), 30) * 60_000
}
