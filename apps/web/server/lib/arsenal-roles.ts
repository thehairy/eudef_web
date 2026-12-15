/**
 * Arsenale je Rolle (Schalter arsenal.roles, Wunsch 15.12.2026): Zuordnung Rolle → Waffen- und Itemklassen im Setting
 * `arsenal.roles` (keine Tabelle in der Arma-DB, Entscheidung 15.12.2026). Adminpanel › Arsenal › Rollen liest und
 * schreibt sie; 05.3 Arsenal zeigt sie Mitgliedern mit dem eigenen Rang und den eigenen Rollen laut Slotfreigaben. Die
 * Inhalte der Klassen (Waffen mit Stufe, Items) kommen aus der Arma-DB, eine Minute zwischengespeichert; ist sie nicht
 * erreichbar, zeigt die Seite die Zuordnung ohne Inhalte. Umbenennen einer Klasse oder eines Arsenals zieht mit.
 */
import { and, eq, schema as s } from '@eudef/db'
import {
  ARSENAL_CUSTOM_RANK_COLUMN, ARSENAL_MAX_STAGE, ARSENAL_ROLE_NOTE_MAX, ARSENAL_ROLES_KEY, type ArsenalRoleKind, arsenalListTable, type ArsenalRolesAll,
  arsenalRolesFrom, type ArsenalRolesSetting, arsenalRolesValue, arsenalSameProblem, type ArsenalSettings, arsenalStageFor, arsenalUserTable,
  cleanClassList, effectiveRoleArsenal, isArsenalName, rankNumberOf, renameArsenalRoleClass,
} from '@eudef/domain'
import { type ArmaEnv, armaErrorText, armaId as q, armaPool, type ArmaPool, armaRows, armaUserColumns, loadArsenalSettings } from './arma-sync.ts'
import { loadLoadoutList } from './arsenal-loadouts.ts'
import { loadMaster, loadUnlockCodes } from './mission-data.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

export async function loadArsenalRoles(db: Db | Tx): Promise<ArsenalRolesSetting> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, ARSENAL_ROLES_KEY))
  return arsenalRolesFrom(row?.value)
}

/** Lesen, ändern, schreiben in einer Transaktion (zwei gleichzeitige Änderungen gehen nicht verloren) */
async function updateRoles<T>(db: Db, actor: Actor, fn: (st: ArsenalRolesSetting) => { setting: ArsenalRolesSetting, result: T }): Promise<T> {
  return db.transaction(async (tx) => {
    // Zeile anlegen, falls es sie noch nicht gibt, dann sperren
    await tx.insert(s.setting).values({ key: ARSENAL_ROLES_KEY, value: arsenalRolesValue(arsenalRolesFrom(null)), updatedById: actor.id }).onDuplicateKeyUpdate({ set: { key: ARSENAL_ROLES_KEY } })
    const [row] = await tx.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, ARSENAL_ROLES_KEY)).for('update')
    const { setting, result } = fn(arsenalRolesFrom(row?.value))
    await tx.update(s.setting).set({ value: arsenalRolesValue(setting), updatedById: actor.id }).where(eq(s.setting.key, ARSENAL_ROLES_KEY))
    return result
  })
}

async function audit(db: Db, actor: Actor, action: string, data: Record<string, unknown>) {
  await db.insert(s.auditLog).values({ actorId: actor.id, action, entity: 'arma', entityId: ARSENAL_ROLES_KEY, data })
}

function checkList(label: string, v: readonly string[]) {
  const bad = v.find(n => !isArsenalName(n))
  if (bad !== undefined) throw new ServiceError(`${label}: „${bad}“ ist kein gültiger Name (Buchstaben, Ziffern, _).`, 400)
  return cleanClassList(v)
}

async function roleRows(db: Db) {
  return db.select({ id: s.role.id, name: s.role.name, hint: s.role.hint, areaId: s.role.areaId, disabled: s.role.disabled, sort: s.role.sort })
    .from(s.role).orderBy(s.role.sort, s.role.name)
}

async function areaRows(db: Db) {
  return db.select({ id: s.area.id, code: s.area.code, name: s.area.name, color: s.area.color }).from(s.area).orderBy(s.area.sort)
}

/* ------------------------------------------------------------------ Inhalte der Klassen aus der Arma-DB */

export interface ArsenalWeapon { name: string, label: string | null, stage: number }
export interface ArsenalItem { name: string, label: string | null }
export interface ArsenalClassContent {
  weapons: Record<string, ArsenalWeapon[]>
  items: Record<string, ArsenalItem[]>
}

const TTL_MS = 60_000
let contentCache: { prefix: string, at: number, data: ArsenalClassContent } | null = null

/** Nach Änderungen an Klassen: beim nächsten Mal frisch lesen */
export function forgetArsenalContent() {
  contentCache = null
}

async function classContent(pool: ArmaPool, settings: ArsenalSettings, now = Date.now()): Promise<ArsenalClassContent> {
  if (contentCache && contentCache.prefix === settings.prefix && now - contentCache.at < TTL_MS) return contentCache.data
  const w = await armaRows<{ k: string, n: string, b: string | null, st: number }>(pool,
    `SELECT ${q('Klasse')} AS k, ${q('Waffe')} AS n, ${q('Beschreibung')} AS b, ${q('Stufe')} AS st FROM ${q(arsenalListTable(settings.prefix, 'weapons'))} ORDER BY ${q('Klasse')}, ${q('Stufe')}, ${q('Waffe')}`)
  const i = await armaRows<{ k: string, n: string, b: string | null }>(pool,
    `SELECT ${q('Klasse')} AS k, ${q('Item')} AS n, ${q('Beschreibung')} AS b FROM ${q(arsenalListTable(settings.prefix, 'items'))} ORDER BY ${q('Klasse')}, ${q('Item')}`)
  const data: ArsenalClassContent = { weapons: {}, items: {} }
  for (const r of w) (data.weapons[String(r.k)] ??= []).push({ name: String(r.n), label: r.b ? String(r.b) : null, stage: arsenalStageFor(Number(r.st)) })
  for (const r of i) (data.items[String(r.k)] ??= []).push({ name: String(r.n), label: r.b ? String(r.b) : null })
  contentCache = { prefix: settings.prefix, at: now, data }
  return data
}

/** Verbindung von außen (Tests); sonst aus den Einstellungen */
export interface ArsenalRolesOpts { ctx?: { settings: ArsenalSettings, pool: ArmaPool | null } }

/** Inhalte, wenn die neue Struktur steht und die Arma-DB antwortet; sonst ein lesbarer Grund */
async function contentOrReason(db: Db, env: ArmaEnv | null, settings: ArsenalSettings, given?: ArmaPool | null): Promise<{ content: ArsenalClassContent | null, reason: string | null, pool: ArmaPool | null }> {
  if (settings.structure !== 'v2') return { content: null, reason: 'Die Arma-DB ist noch nicht auf die neue Struktur umgestellt.', pool: null }
  const pool = given !== undefined ? given : env ? await armaPool(db, env, settings) : null
  if (!pool) return { content: null, reason: 'Die Verbindung zur Arma-DB ist nicht eingerichtet.', pool: null }
  try {
    return { content: await classContent(pool, settings), reason: null, pool }
  }
  catch (e) {
    return { content: null, reason: armaErrorText(e), pool }
  }
}

/* ------------------------------------------------------------------ Adminpanel › Arsenal › Rollen */

export async function arsenalRolesAdmin(db: Db, env: ArmaEnv | null, opts: ArsenalRolesOpts = {}) {
  const settings = opts.ctx?.settings ?? await loadArsenalSettings(db)
  const [roles, areas, setting, loadouts, { content, reason }] = await Promise.all([
    roleRows(db), areaRows(db), loadArsenalRoles(db), loadLoadoutList(db), contentOrReason(db, env, settings, opts.ctx?.pool),
  ])
  const ids = new Set(roles.map(r => r.id))
  return {
    roles: roles.map(r => ({ id: r.id, name: r.name, hint: r.hint, areaId: r.areaId, disabled: r.disabled })),
    areas,
    all: setting.all,
    map: Object.fromEntries(Object.entries(setting.roles).filter(([k]) => ids.has(Number(k)))) as Record<number, ArsenalRolesSetting['roles'][number]>,
    classes: content
      ? {
          weapons: Object.entries(content.weapons).map(([name, list]) => ({ name, count: list.length })),
          items: Object.entries(content.items).map(([name, list]) => ({ name, count: list.length })),
        }
      : null,
    arsenals: loadouts.map(l => l.name),
    reason,
  }
}

export interface ArsenalRoleInput {
  weapons: string[]
  items: string[]
  same: number | null
  note: string
}

/** Zuordnung einer Rolle speichern */
export async function saveArsenalRole(db: Db, actor: Actor, roleId: number, input: ArsenalRoleInput) {
  const roles = await roleRows(db)
  const role = roles.find(r => r.id === roleId)
  if (!role) throw new ServiceError('Diese Rolle gibt es nicht.', 404)
  const name = (id: number) => roles.find(r => r.id === id)?.name ?? `Rolle #${id}`
  if (input.same !== null && !roles.some(r => r.id === input.same)) throw new ServiceError('Die Rolle bei „Gleich wie“ gibt es nicht.', 400)
  const note = input.note.trim()
  if (note.length > ARSENAL_ROLE_NOTE_MAX) throw new ServiceError(`Der Hinweis darf höchstens ${ARSENAL_ROLE_NOTE_MAX} Zeichen haben.`, 400)
  const entry = { weapons: checkList('Waffenklassen', input.weapons), items: checkList('Itemklassen', input.items), same: input.same, note }
  const before = await updateRoles(db, actor, (st) => {
    const problem = arsenalSameProblem(st, roleId, entry.same)
    if (problem?.kind === 'self') throw new ServiceError('Eine Rolle kann nicht „gleich wie“ sie selbst sein.', 400)
    if (problem?.kind === 'chain') throw new ServiceError(`${name(entry.same!)} übernimmt selbst von ${name(problem.via)}. „Gleich wie“ geht nur eine Ebene tief.`, 409)
    if (problem?.kind === 'heirs') throw new ServiceError(`${problem.heirs.map(name).join(', ')} ${problem.heirs.length === 1 ? 'übernimmt' : 'übernehmen'} von ${role.name}. „Gleich wie“ geht nur eine Ebene tief.`, 409)
    const old = st.roles[roleId] ?? null
    // Mit „Gleich wie“ bleiben die eigenen Klassen gespeichert (zurückschalten stellt sie wieder her)
    const next = entry.same !== null ? { ...entry, weapons: old?.weapons ?? [], items: old?.items ?? [] } : entry
    return { setting: { ...st, roles: { ...st.roles, [roleId]: next } }, result: old }
  })
  await audit(db, actor, 'arsenal.role.save', { roleId, role: role.name, before, after: entry })
  const after = await loadArsenalRoles(db)
  return { roleId, entry: after.roles[roleId] ?? { weapons: [], items: [], same: null, note: '' }, effective: effectiveRoleArsenal(after, roleId) }
}

/** „Für alle Rollen“ speichern */
export async function saveArsenalRolesAll(db: Db, actor: Actor, input: ArsenalRolesAll) {
  const all = { weapons: checkList('Waffenklassen', input.weapons), items: checkList('Itemklassen', input.items), arsenals: checkList('Arsenale', input.arsenals) }
  const before = await updateRoles(db, actor, st => ({ setting: { ...st, all }, result: st.all }))
  await audit(db, actor, 'arsenal.role.all', { before, after: all })
  return { all }
}

/**
 * Umbenennen im Reiter Waffen-/Itemklassen oder Arsenale: Zuordnung zieht mit. Ohne Setting nichts zu tun. Liefert
 * die Zahl der geänderten Listen (Rollen und „Für alle“).
 */
export async function renameArsenalRoleRefs(db: Db, actor: Actor, kind: ArsenalRoleKind | 'arsenals', from: string, to: string): Promise<number> {
  forgetArsenalContent()
  const [row] = await db.select({ key: s.setting.key }).from(s.setting).where(eq(s.setting.key, ARSENAL_ROLES_KEY))
  if (!row) return 0
  const changed = await updateRoles(db, actor, (st) => {
    const r = renameArsenalRoleClass(st, kind, from, to)
    return { setting: r.setting, result: r.changed }
  })
  if (changed) await audit(db, actor, 'arsenal.role.rename', { kind, from, to, lists: changed })
  return changed
}

/* ------------------------------------------------------------------ 05.3 Arsenal (Mitglieder) */

/**
 * Sonderstufe aus der Nutzertabelle: Haken Rang_Zahl_Custom gesetzt → Rang_Zahl steht von Hand (die liest das Script).
 * Alte Zahlenspalte (bis „Tabellen einrichten“ sie umwandelt): ihr Wert. Sonst null.
 */
async function armaCustomRank(pool: ArmaPool, settings: ArsenalSettings, steamId: string): Promise<number | null> {
  const table = arsenalUserTable(settings.prefix)
  const info = await armaUserColumns(pool, table)
  if (!info?.names.includes('SteamID') || !info.names.includes('Rang_Zahl')) return null
  const C = q(ARSENAL_CUSTOM_RANK_COLUMN)
  if (info.customKind === 'flag') {
    const [r] = await armaRows<{ z: number | null }>(pool, `SELECT ${q('Rang_Zahl')} AS z FROM ${q(table)} WHERE ${q('SteamID')} = ? AND ${C} <> 0 LIMIT 1`, [steamId])
    return r?.z == null ? null : Number(r.z)
  }
  if (info.customKind === 'number') {
    const [r] = await armaRows<{ c: number | null }>(pool, `SELECT ${C} AS c FROM ${q(table)} WHERE ${q('SteamID')} = ? LIMIT 1`, [steamId])
    return r?.c == null ? null : Number(r.c)
  }
  return null
}

export async function memberArsenal(db: Db, env: ArmaEnv | null, memberId: number, now = new Date(), opts: ArsenalRolesOpts = {}) {
  const settings = opts.ctx?.settings ?? await loadArsenalSettings(db)
  const [person] = await db.select({ rankId: s.member.rankId, rankName: s.rank.name, rankAbbr: s.rank.abbr })
    .from(s.member).leftJoin(s.rank, eq(s.rank.id, s.member.rankId)).where(eq(s.member.id, memberId))
  if (!person) throw new ServiceError('Mitglied nicht gefunden.', 404)
  const [steam] = await db.select({ id: s.externalIdentity.externalId }).from(s.externalIdentity)
    .where(and(eq(s.externalIdentity.memberId, memberId), eq(s.externalIdentity.provider, 'steam')))
  const [roles, areas, setting, master, { content, reason, pool }] = await Promise.all([
    roleRows(db), areaRows(db), loadArsenalRoles(db), loadMaster(db), contentOrReason(db, env, settings, opts.ctx?.pool),
  ])

  // Rang: Zahl laut Portal (schreibt der Abgleich), Sonderstufe = Rang_Zahl von Hand (Haken Rang_Zahl_Custom)
  const rank = person.rankName ? { name: person.rankName, abbr: person.rankAbbr ?? '' } : null
  const portalNumber = rankNumberOf(rank, settings.rankNumbers) ?? 0
  let custom: number | null = null
  if (pool && steam && settings.structure === 'v2') {
    try {
      custom = await armaCustomRank(pool, settings, steam.id)
    }
    catch {
      // Nutzertabelle nicht lesbar: Portal-Rang gilt
    }
  }
  // Gleich wie laut Rang: keine Sonderstufe zeigen
  if (custom === portalNumber) custom = null
  const effective = custom ?? portalNumber
  // Ab welchem Rang ist alles frei? Niedrigster Rang mit Zahl ≥ 7 (bei gleicher Zahl der in der Rangtabelle frühere)
  const top = (await db.select({ name: s.rank.name, abbr: s.rank.abbr, sort: s.rank.sort }).from(s.rank))
    .map(r => ({ name: r.name, sort: r.sort, n: rankNumberOf(r, settings.rankNumbers) }))
    .filter((r): r is { name: string, sort: number, n: number } => r.n !== null && r.n >= ARSENAL_MAX_STAGE)
    .sort((a, b) => a.n - b.n || a.sort - b.sort)[0]

  // Eigene Rollen laut Slotfreigaben (wirksame Stufe frei, 1st oder 2nd UP; mit Sanktionen von heute)
  const unlock = await loadUnlockCodes(db, master, [memberId], { at: now })
  const active = roles.filter(r => !r.disabled)
  const mine = active.map(r => ({ id: r.id, level: unlock(memberId, r.id) })).filter(r => r.level === 'X' || r.level === '1' || r.level === '2')
  const exists = (id: number) => active.some(r => r.id === id)

  return {
    rank: rank?.name ?? null,
    rangZahl: portalNumber,
    custom,
    stage: arsenalStageFor(effective),
    freeFrom: top?.name ?? null,
    stageNames: settings.stageNames,
    steamLinked: !!steam,
    mine,
    areas,
    roles: active.map((r) => {
      const e = effectiveRoleArsenal(setting, r.id, exists)
      return { id: r.id, name: r.name, hint: r.hint, areaId: r.areaId, weapons: e.weapons, items: e.items, from: e.from, note: e.note }
    }),
    all: setting.all,
    content,
    reason,
  }
}
