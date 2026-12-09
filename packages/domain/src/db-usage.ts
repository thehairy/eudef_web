/*
 * Entwicklerportal › 06 Datenbank: Regeln ohne Datenbank. Die Belegung kommt aus information_schema (Daten + Index je
 * Tabelle), gruppiert nach Bereichen (DB_AREAS, erste passende Regel gewinnt). Bilder und Anhänge liegen im Portal als
 * BLOB/Base64 in der Datenbank (Galerie, Changelog, Briefings, Wünsche …), nicht auf dem Webspace, und zählen deshalb
 * zu den Tabellen. Das Kontingent liest das Portal nicht aus dem Webhosting (Plesk gibt es nicht her), es wird von Hand
 * eingetragen. Das Wachstum rechnet aus den täglichen Messungen (db_size_snapshot) eine Gerade über die letzten vier
 * Wochen; daraus „reicht noch etwa N Wochen“. Migrationen: Drizzle spielt nur ein, was jünger ist als der jüngste
 * Eintrag in __drizzle_migrations (Zeitstempel aus dem Journal); was älter ist und fehlt, holt es nie mehr nach.
 */

const MB = 1024 * 1024

/* ---------- Bereiche ---------- */

export const DB_AREA_KEYS = ['galerie', 'bilder', 'akten', 'missionen', 'protokolle', 'sonstiges'] as const
export type DbAreaKey = (typeof DB_AREA_KEYS)[number]

export interface DbAreaDef {
  key: DbAreaKey
  label: string
  /** Was dazugehört, für die Legende */
  hint: string
  /** Tabellennamen: exakter Name oder Präfix mit Stern am Ende („gallery_*“) */
  match: readonly string[]
}

/** Reihenfolge = Vorrang: slot_log ist ein Protokoll, auch wenn slot_* sonst zu Missionen gehört */
export const DB_AREAS: readonly DbAreaDef[] = [
  { key: 'galerie', label: 'Galerie', hint: 'Einsatz-Galerie: Angaben, Markierungen, Stimmen (die Bilddaten zählen zu Bilder & Anhänge)', match: ['gallery_*'] },
  {
    key: 'bilder',
    label: 'Bilder & Anhänge',
    hint: 'Alle hochgeladenen Dateien (Tabelle upload): Galerie, Changelog, Startseite, Karten, Briefings, Wünsche, Rangabzeichen',
    match: ['upload', 'briefing_attachment', 'portal_wish_file'],
  },
  {
    key: 'protokolle',
    label: 'Protokolle',
    hint: 'Audit, Logins, Sitzungen, Glocke, Serverstatus, Jobs',
    match: [
      'audit_log', 'login_log', 'deletion_log', 'grant_log', 'mission_log', 'slot_log', 'session', 'outbox', 'job_run',
      'notification', 'notification_receipt', 'push_subscription', 'member_presence', 'status_sample', 'status_notice',
      'status_notice_update', 'deploy_run', 'db_size_snapshot', 'db_migration_seen', '__drizzle_migrations',
    ],
  },
  {
    key: 'missionen',
    label: 'Missionen',
    hint: 'Missionen, Events, Slots, Anmeldungen, AAR, Bingo',
    match: [
      'mission', 'mission_*', 'operation', 'operation_*', 'slot', 'slot_*', 'signup', 'briefing', 'briefing_*', 'aar', 'aar_*',
      'bingo_*', 'participation', 'discord_mission', 'event_edit', 'team_set', 'catalog_*', 'member_briefing_template',
    ],
  },
  {
    key: 'akten',
    label: 'Akten & Personal',
    hint: 'Mitglieder, Akten, Ränge, Laufbahnen, Sanktionen, Ausbildung',
    match: [
      'member', 'member_*', 'record_*', 'rank', 'rank_*', 'promotion_*', 'offense', 'offense_*', 'sanction_*', 'penalty',
      'absence', 'absence_*', 'leave_request', 'drill_absence_request', 'interview_*', 'onboarding', 'onboarding_*',
      'training_*', 'milestone', 'unlock', 'unlock_*', 'career', 'career_*', 'post', 'post_*', 'org_*', 'area', 'area_*',
      'person_feedback', 'note', 'legacy_hours', 'special_time', 'account_setting', 'external_identity',
      'discord_account', 'discord_claim', 'ts_*', 'skilltree_*', 'import_alias', 'deletion_request', 'dlc_confirmation',
    ],
  },
  { key: 'sonstiges', label: 'Sonstiges', hint: 'Einstellungen, Rechte, Changelog, Wünsche, Modset, GitHub', match: [] },
]

function matches(pattern: string, table: string): boolean {
  return pattern.endsWith('*') ? table.startsWith(pattern.slice(0, -1)) : table === pattern
}

/** Bereich einer Tabelle; unbekannte Tabellen landen unter Sonstiges */
export function dbAreaOf(table: string): DbAreaKey {
  const t = table.toLowerCase()
  return DB_AREAS.find(a => a.match.some(p => matches(p, t)))?.key ?? 'sonstiges'
}

export function dbAreaLabel(key: DbAreaKey): string {
  return DB_AREAS.find(a => a.key === key)?.label ?? key
}

export interface DbTableSize {
  name: string
  /** Schätzung aus information_schema */
  rows: number
  dataBytes: number
  indexBytes: number
}

export interface DbAreaUsage {
  key: DbAreaKey
  label: string
  hint: string
  bytes: number
  tables: number
  /** Anteil an der gesamten Belegung, 0–1 */
  share: number
}

/** Belegung je Bereich, größter zuerst; Bereiche ohne Tabellen fallen weg */
export function dbAreaUsage(tables: readonly DbTableSize[]): DbAreaUsage[] {
  const total = tables.reduce((n, t) => n + t.dataBytes + t.indexBytes, 0)
  const sum = new Map<DbAreaKey, { bytes: number, tables: number }>()
  for (const t of tables) {
    const key = dbAreaOf(t.name)
    const cur = sum.get(key) ?? { bytes: 0, tables: 0 }
    cur.bytes += t.dataBytes + t.indexBytes
    cur.tables++
    sum.set(key, cur)
  }
  return DB_AREAS.filter(a => sum.has(a.key))
    .map((a) => {
      const v = sum.get(a.key)!
      return { key: a.key, label: a.label, hint: a.hint, bytes: v.bytes, tables: v.tables, share: total ? v.bytes / total : 0 }
    })
    .sort((a, b) => b.bytes - a.bytes)
}

/* ---------- Kontingent ---------- */

/** Setting-Schlüssel für die von Hand eingetragenen Kontingente */
export const DB_QUOTA_KEY = 'dev.dbQuota'
/** Ab diesem Anteil am Kontingent: „Braucht Aufmerksamkeit“ */
export const DB_QUOTA_WARN = 0.8

export interface DbQuota {
  /** Datenbank-Kontingent in MB; null = nicht hinterlegt */
  dbMb: number | null
  /** Webspace-Kontingent in MB; null = nicht hinterlegt */
  webMb: number | null
}

const quotaMb = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : null)

/** Gespeicherten Wert lesen; alles Unbrauchbare gilt als „nicht hinterlegt“ */
export function parseDbQuota(value: unknown): DbQuota {
  const v = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  return { dbMb: quotaMb(v.dbMb), webMb: quotaMb(v.webMb) }
}

export const mbToBytes = (mb: number) => mb * MB

/** Anteil am Kontingent (0–1, darf über 1 gehen); null ohne Kontingent */
export function quotaShare(bytes: number, quotaMbValue: number | null): number | null {
  return quotaMbValue ? bytes / mbToBytes(quotaMbValue) : null
}

/* ---------- Wachstum und Prognose ---------- */

/** So viele Tage Messungen braucht eine Aussage zum Wachstum */
export const DB_GROWTH_MIN_DAYS = 7
/** Das Wachstum rechnet über so viele Tage zurück */
export const DB_GROWTH_WINDOW_DAYS = 28
/** So lange bleiben die täglichen Messungen liegen */
export const DB_SNAPSHOT_KEEP_DAYS = 400

export interface DbDayPoint {
  /** Kalendertag 'YYYY-MM-DD' (UTC) */
  day: string
  bytes: number
}

export type DbGrowth
  = | { enough: true, perWeek: number, days: number }
    | { enough: false, days: number, needDays: number }

const dayNo = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000)

/**
 * Wachstum pro Woche als Ausgleichsgerade über die Messungen der letzten DB_GROWTH_WINDOW_DAYS Tage (bis zur jüngsten
 * Messung). Eine Gerade statt „letzter minus erster“, damit ein einzelner Ausreißer (Papierkorb geleert) nicht alles
 * bestimmt. Zu wenige Tage: enough false mit der Zahl der Tage, die schon da sind.
 */
export function dbGrowth(points: readonly DbDayPoint[]): DbGrowth {
  const sorted = [...points].sort((a, b) => a.day.localeCompare(b.day))
  const last = sorted.at(-1)
  if (!last) return { enough: false, days: 0, needDays: DB_GROWTH_MIN_DAYS }
  const end = dayNo(last.day)
  const win = sorted.filter(p => end - dayNo(p.day) < DB_GROWTH_WINDOW_DAYS)
  const span = end - dayNo(win[0]!.day) + 1
  if (win.length < DB_GROWTH_MIN_DAYS || span < DB_GROWTH_MIN_DAYS) {
    return { enough: false, days: win.length, needDays: DB_GROWTH_MIN_DAYS }
  }
  const xs = win.map(p => dayNo(p.day) - end)
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length
  const my = win.reduce((a, p) => a + p.bytes, 0) / win.length
  let num = 0
  let den = 0
  win.forEach((p, i) => {
    num += (xs[i]! - mx) * (p.bytes - my)
    den += (xs[i]! - mx) ** 2
  })
  return { enough: true, perWeek: den ? (num / den) * 7 : 0, days: win.length }
}

/** Tagessummen aus Messungen je Tabelle, wahlweise nur für einen Bereich oder eine Tabelle */
export function dbDayTotals(rows: readonly { day: string, table: string, bytes: number }[], only?: { area?: DbAreaKey, table?: string }): DbDayPoint[] {
  const sum = new Map<string, number>()
  for (const r of rows) {
    if (only?.table && r.table !== only.table) continue
    if (only?.area && dbAreaOf(r.table) !== only.area) continue
    sum.set(r.day, (sum.get(r.day) ?? 0) + r.bytes)
  }
  return [...sum].map(([day, bytes]) => ({ day, bytes })).sort((a, b) => a.day.localeCompare(b.day))
}

/** Prognose: noch so viele volle Wochen bis zum Kontingent. null = wächst nicht (oder schrumpft); 0 = schon voll. */
export function dbWeeksLeft(bytes: number, quotaBytes: number, perWeek: number): number | null {
  if (bytes >= quotaBytes) return 0
  if (perWeek <= 0) return null
  return Math.floor((quotaBytes - bytes) / perWeek)
}

/* ---------- Migrationen ---------- */

export interface JournalEntry {
  idx: number
  tag: string
  /** Zeitstempel aus dem Journal; Drizzle schreibt ihn beim Einspielen als created_at */
  when: number
}

export interface AppliedMigration {
  hash: string
  createdAt: number
}

/** applied = eingespielt · pending = kommt beim nächsten Start · skipped = fehlt, Drizzle holt sie nie mehr nach */
export type MigrationState = 'applied' | 'pending' | 'skipped'

export interface MigrationRow {
  /** „0042“ */
  no: string
  /** „galerie“ */
  name: string
  tag: string
  when: number
  state: MigrationState
  hash: string | null
}

export interface MigrationCompare {
  rows: MigrationRow[]
  /** Einträge in __drizzle_migrations */
  applied: number
  /** Migrationen im Code */
  expected: number
  /** davon eingespielt */
  matched: number
  pending: number
  skipped: number
  /** Einträge ohne Migration im Code (Datenbank ist weiter als der Code, z. B. nach einem Zurückrollen) */
  unknown: AppliedMigration[]
  ok: boolean
}

/**
 * Journal (Code) gegen __drizzle_migrations (Datenbank). Gleiche Regel wie der Migrator von Drizzle: eingespielt wird,
 * was jünger ist als der jüngste Eintrag; ein Eintrag gehört zu der Migration mit demselben Zeitstempel.
 */
export function compareMigrations(journal: readonly JournalEntry[], applied: readonly AppliedMigration[]): MigrationCompare {
  const byWhen = new Map(applied.map(a => [a.createdAt, a]))
  const newest = applied.reduce((m, a) => Math.max(m, a.createdAt), Number.NEGATIVE_INFINITY)
  const rows = [...journal].sort((a, b) => a.idx - b.idx).map((j): MigrationRow => {
    const hit = byWhen.get(j.when)
    const [no = j.tag, ...rest] = j.tag.split('_')
    return {
      no,
      name: rest.join('_'),
      tag: j.tag,
      when: j.when,
      state: hit ? 'applied' : j.when > newest ? 'pending' : 'skipped',
      hash: hit?.hash ?? null,
    }
  })
  const known = new Set(journal.map(j => j.when))
  const unknown = applied.filter(a => !known.has(a.createdAt))
  const pending = rows.filter(r => r.state === 'pending').length
  const skipped = rows.filter(r => r.state === 'skipped').length
  return {
    rows,
    applied: applied.length,
    expected: journal.length,
    matched: rows.length - pending - skipped,
    pending,
    skipped,
    unknown,
    ok: !pending && !skipped && !unknown.length,
  }
}

/* ---------- Anzeige ---------- */

/** Größe kurz: „1,46 GB“, „312 MB“, „84 KB“ (Basis 1024) */
export function fmtSize(bytes: number): string {
  const abs = Math.abs(bytes)
  const de = (n: number, digits: number) => n.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  if (abs >= 1024 * MB) return `${de(bytes / 1024 / MB, 2)} GB`
  if (abs >= 10 * MB) return `${de(bytes / MB, 0)} MB`
  if (abs >= MB) return `${de(bytes / MB, 1)} MB`
  return `${de(Math.round(bytes / 1024), 0)} KB`
}

/** Kontingent in MB als „5 GB“ / „500 MB“ */
export function fmtQuota(mb: number): string {
  return mb >= 1024 ? `${(mb / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} GB` : `${mb.toLocaleString('de-DE')} MB`
}
