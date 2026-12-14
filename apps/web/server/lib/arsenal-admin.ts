/**
 * Adminpanel › Missionen › Arsenal: Übersicht (Verbindung, Einrichtung, Rang-Abgleich, Zuordnung Rang → Zahl).
 * Lesen mit „Arsenal ansehen“ oder „Arsenal bearbeiten“; Einrichten, Verbindung und An/Aus des Abgleichs nur Superuser.
 * Abgleich und Einrichtung selbst: lib/arma-sync.ts.
 */
import { count, eq, inArray, schema as s } from '@eudef/db'
import {
  type ArmaAction, type ArmaSetupPlan, ARSENAL_CLASSES, ARSENAL_LIST_KINDS, ARSENAL_LISTS, armaSetupPlan, armaSyncReady, arsenalListTable,
  arsenalTable, arsenalUserTable,
} from '@eudef/domain'
import { listConnections } from './db-connections.ts'
import { featureEnabled } from './feature-flags.ts'
import {
  type ArmaEnv, armaErrorText, armaPool, type ArsenalSettingsPatch, inspectArma, loadArsenalSettings, loadSyncState,
  pendingArmaActions, rankNumberTable, runArmaSetup, runArmaSync, saveArsenalSettings,
} from './arma-sync.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

export interface ArsenalViewer {
  id: number
  canEdit: boolean
  isSuperuser: boolean
}

type ConnectionState
  = | { state: 'missing' }
    | { state: 'error', error: string }
    | { state: 'ok', plan: ArmaSetupPlan, ready: boolean, tables: { table: string, label: string, exists: boolean }[] }

const ACTION_LABEL: Record<ArmaAction['kind'], string> = { write: 'Rang schreiben', reset: 'auf 0 setzen', move: 'Spieler-Items umziehen', purge: 'Zeilen löschen (Akte gelöscht)' }

export async function arsenalOverview(db: Db, env: ArmaEnv, viewer: ArsenalViewer) {
  const settings = await loadArsenalSettings(db)
  const state = await loadSyncState(db)
  const pending = await pendingArmaActions(db, settings)
  const [linked] = await db.select({ n: count() }).from(s.externalIdentity).where(eq(s.externalIdentity.provider, 'steam'))

  // Namen zu offenen Schritten und Fehlern
  const ids = [...new Set([...pending.map(a => a.memberId), ...Object.keys(state.memberErrors).map(Number)])]
  const names = new Map(ids.length ? (await db.select({ id: s.member.id, c: s.member.callsign }).from(s.member).where(inArray(s.member.id, ids))).map(r => [r.id, r.c]) : [])
  const who = (id: number) => names.get(id) ?? `gelöschte Akte #${id}`

  let connection: ConnectionState = { state: 'missing' }
  const pool = await armaPool(db, env, settings)
  if (pool) {
    try {
      const info = await inspectArma(pool, settings.prefix)
      const lists = settings.structure === 'v2'
        ? ARSENAL_LIST_KINDS.map(k => ({ table: arsenalListTable(settings.prefix, k), label: ARSENAL_LISTS[k].label }))
        : ARSENAL_CLASSES.map(c => ({ table: arsenalTable(settings.prefix, c.key), label: c.label }))
      const tables = [
        ...lists,
        { table: arsenalTable(settings.prefix, 'Spieler'), label: 'Spieler-Items' },
        { table: arsenalUserTable(settings.prefix), label: 'Nutzer' },
      ].map(t => ({ ...t, exists: info.has(t.table) }))
      connection = { state: 'ok', plan: armaSetupPlan(info, settings.prefix, settings.structure), ready: armaSyncReady(info, settings.prefix), tables }
    }
    catch (e) {
      connection = { state: 'error', error: armaErrorText(e) }
    }
  }

  return {
    canEdit: viewer.canEdit,
    isSuperuser: viewer.isSuperuser,
    settings: { connection: settings.connection, prefix: settings.prefix, syncEnabled: settings.syncEnabled, stageNames: settings.stageNames, structure: settings.structure },
    /** Neue Struktur sichtbar: umgestellt (alle) oder Feature-Schalter arsenal.tables (vor der Umstellung) */
    lists: settings.structure === 'v2' || await featureEnabled(db, 'arsenal.tables', { id: viewer.id, isSuperuser: viewer.isSuperuser }),
    connections: viewer.isSuperuser ? (await listConnections(db)).filter(c => c.key !== 'portal') : [],
    db: connection,
    sync: {
      linked: Number(linked?.n ?? 0),
      lastOkAt: state.lastOkAt,
      lastRunAt: state.lastRunAt,
      lastError: state.lastError,
      lastErrorAt: state.lastErrorAt,
      nextTryAt: state.nextTryAt,
      failures: state.failures,
      lastReconcile: state.lastReconcile,
      pending: pending.slice(0, 50).map(a => ({ kind: a.kind, label: ACTION_LABEL[a.kind], member: who(a.memberId) })),
      pendingTotal: pending.length,
      errors: Object.entries(state.memberErrors).map(([id, e]) => ({ member: who(Number(id)), error: e.error, at: e.at, nextTryAt: e.nextTryAt })),
    },
    ranks: await rankNumberTable(db, settings),
  }
}

/** Einstellungen und Pool der Arma-DB, sonst 409 mit Hinweis auf die Verbindung */
export async function requirePool(db: Db, env: ArmaEnv) {
  const settings = await loadArsenalSettings(db)
  const pool = await armaPool(db, env, settings)
  if (!pool) throw new ServiceError(`Die Verbindung „${settings.connection}“ ist nicht eingerichtet (Entwicklerportal › Datenbank › Verbindungen).`, 409)
  return { settings, pool }
}

/** „Tabellen einrichten“ (Superuser, nach bestätigter Sicherung) */
export async function setupArsenalTables(db: Db, env: ArmaEnv, actor: Actor) {
  const { settings, pool } = await requirePool(db, env)
  try {
    return await runArmaSetup(db, actor, pool, settings)
  }
  catch (e) {
    if (e instanceof ServiceError) throw e
    throw new ServiceError(armaErrorText(e), 502)
  }
}

export interface ArsenalSettingsInput extends Omit<ArsenalSettingsPatch, 'rankNumbers'> {
  /** Rang_Zahl je Portal-Rang (ID) */
  ranks?: { id: number, number: number }[]
}

/** Einstellungen (Superuser). Einschalten nur, wenn die Tabellen bereit sind. */
export async function updateArsenalSettings(db: Db, env: ArmaEnv, actor: Actor, input: ArsenalSettingsInput) {
  const { ranks, ...rest } = input
  const patch: ArsenalSettingsPatch = { ...rest }
  if (ranks?.length) {
    const rows = await db.select({ id: s.rank.id, name: s.rank.name, abbr: s.rank.abbr }).from(s.rank).where(inArray(s.rank.id, ranks.map(r => r.id)))
    const byId = new Map(rows.map(r => [r.id, r]))
    patch.rankNumbers = {}
    for (const r of ranks) {
      const rank = byId.get(r.id)
      if (!rank) throw new ServiceError('Diesen Rang gibt es nicht mehr. Bitte die Seite neu laden.', 400)
      // gespeichert unter dem Kürzel (wie der Abgleich es zuerst sucht), ohne Kürzel unter dem Namen
      patch.rankNumbers[rank.abbr.trim() || rank.name.trim()] = r.number
    }
  }
  if (patch.syncEnabled) {
    const settings = { ...(await loadArsenalSettings(db)), ...(patch.connection ? { connection: patch.connection } : {}), ...(patch.prefix ? { prefix: patch.prefix } : {}) }
    const pool = await armaPool(db, env, settings)
    if (!pool) throw new ServiceError(`Die Verbindung „${settings.connection}“ ist nicht eingerichtet.`, 409)
    const ready = await inspectArma(pool, settings.prefix).then(
      info => armaSyncReady(info, settings.prefix),
      (e: unknown) => {
        throw new ServiceError(armaErrorText(e), 502)
      },
    )
    if (!ready) throw new ServiceError('Erst „Tabellen einrichten“: In der Nutzertabelle fehlen Rang_Zahl oder die Spieler-Items.', 409)
  }
  return saveArsenalSettings(db, actor, patch)
}

/** „Jetzt abgleichen“ (Arsenal bearbeiten): ohne Wartezeit nach Fehlern */
export async function syncArsenalNow(db: Db, env: ArmaEnv, actor: Actor, now = new Date()) {
  try {
    const res = await runArmaSync(db, env, now, { force: true })
    await db.insert(s.auditLog).values({ actorId: actor.id, action: 'arsenal.sync', entity: 'arma', entityId: null, data: { ...res } })
    return res
  }
  catch (e) {
    throw new ServiceError(e instanceof Error ? e.message : String(e), 502)
  }
}
