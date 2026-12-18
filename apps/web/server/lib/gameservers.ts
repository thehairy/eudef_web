/**
 * Arma-3-Gameserver (Adminpanel › Verbindungen › Gameserver, Recht „Gameserver verwalten“; Wunsch thehairy 09.12.2026).
 * Beliebig viele Server mit Adresse, Spielport, Passwort; einer ist Standard für neue Missionen und für Missionen ohne
 * eigene Wahl. Mit „Status prüfen“ fragt der Serverstatus den Server per Steam-Abfrage ab (Dienst `gs:<id>`).
 *
 * Übergang: Bisher gab es genau einen Gameserver aus NUXT_PUBLIC_GAMESERVER_ADDRESS bzw. den Status-Einstellungen.
 * `ensureLegacyGameserver` legt ihn beim ersten Lauf einmalig als Standard-Server an und schreibt Verlauf und Meldungen
 * des Dienstes „gameserver“ auf `gs:<id>` um.
 */
import { asc, eq, inArray, schema as s, sql } from '@eudef/db'
import {
  armaConnectUrl, DEFAULT_GAME_PORT, gameserverKey, gameserverOpen, gameserverOpenFrom, gameserverQueryTarget,
  LEGACY_GAMESERVER_KEY, missionGameserver,
} from '@eudef/domain'
import { z } from 'zod'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { loadStatusSettings, type StatusEnv } from './status/settings.ts'

export type GameServerRow = typeof s.gameServer.$inferSelect

/** Merker, dass der alte Einzel-Server übernommen wurde (auch wenn danach alle gelöscht werden) */
const LEGACY_SETTING = 'gameserversMigrated'

export const GameServerInput = z.object({
  id: z.number().int().positive().nullable().default(null),
  name: z.string().trim().min(1, 'Bitte einen Namen eingeben.').max(80),
  host: z.string().trim().min(1, 'Bitte IP oder Hostnamen eingeben.').max(255)
    .refine(v => /^[^\s:/]+$/.test(v), 'IP oder Hostname ohne Port, ohne Leerzeichen und ohne http://'),
  gamePort: z.number().int().min(1).max(65534),
  queryPort: z.number().int().min(1).max(65535).nullable(),
  password: z.string().max(128).default(''),
  note: z.string().trim().max(255).default(''),
  isDefault: z.boolean().default(false),
  statusCheck: z.boolean().default(true),
  disabled: z.boolean().default(false),
})
export type GameServerInputT = z.infer<typeof GameServerInput>

export async function listGameservers(db: Db): Promise<GameServerRow[]> {
  return db.select().from(s.gameServer).orderBy(asc(s.gameServer.sort), asc(s.gameServer.id))
}

/**
 * Einmalig: den bisherigen Einzel-Server (Status-Einstellungen, sonst NUXT_PUBLIC_GAMESERVER_ADDRESS) als Standard
 * anlegen und den Status-Verlauf übernehmen. Ohne bekannte Adresse wird nur der Merker gesetzt.
 */
export async function ensureLegacyGameserver(db: Db, env: Pick<StatusEnv, 'gameserverAddress'>): Promise<void> {
  const [done] = await db.select({ key: s.setting.key }).from(s.setting).where(eq(s.setting.key, LEGACY_SETTING)).limit(1)
  if (done) return
  const existing = await db.select({ id: s.gameServer.id }).from(s.gameServer).limit(1)
  let id: number | null = null
  if (!existing.length) {
    const st = await loadStatusSettings(db)
    const fromEnv = gameserverQueryTarget(env.gameserverAddress)
    const host = st.gameserver.host || fromEnv?.host || ''
    if (host) {
      const gamePort = fromEnv ? fromEnv.port - 1 : DEFAULT_GAME_PORT
      const queryPort = st.gameserver.queryPort ?? null
      const [res] = await db.insert(s.gameServer).values({
        name: 'Hauptserver',
        host,
        gamePort,
        queryPort: queryPort && queryPort !== gamePort + 1 ? queryPort : null,
        isDefault: true,
        statusCheck: st.gameserver.enabled,
      })
      id = res.insertId
    }
  }
  if (id !== null) {
    const key = gameserverKey(id)
    await db.update(s.statusSample).set({ service: key }).where(eq(s.statusSample.service, LEGACY_GAMESERVER_KEY))
    await db.update(s.statusService).set({ key }).where(eq(s.statusService.key, LEGACY_GAMESERVER_KEY))
    // Meldungen: "gameserver" in der Dienstliste ersetzen
    await db.update(s.statusNotice)
      .set({ services: sql`JSON_REPLACE(${s.statusNotice.services}, JSON_UNQUOTE(JSON_SEARCH(${s.statusNotice.services}, 'one', ${LEGACY_GAMESERVER_KEY})), ${key})` })
      .where(sql`JSON_CONTAINS(${s.statusNotice.services}, JSON_QUOTE(${LEGACY_GAMESERVER_KEY}))`)
  }
  else {
    // Kein Server bekannt: alten Dienst samt Verlauf entfernen, damit er nicht als Waise stehen bleibt
    await db.delete(s.statusService).where(eq(s.statusService.key, LEGACY_GAMESERVER_KEY))
  }
  await db.insert(s.setting).values({ key: LEGACY_SETTING, value: { at: new Date().toISOString(), id } })
    .onDuplicateKeyUpdate({ set: { key: LEGACY_SETTING } })
}

/** Anlegen oder ändern. Genau ein Standard: Wer Standard wird, nimmt es den anderen; der erste Server wird es immer. */
export async function saveGameserver(db: Db, actor: Actor, input: GameServerInputT): Promise<GameServerRow> {
  const i = GameServerInput.parse(input)
  const queryPort = i.queryPort && i.queryPort !== i.gamePort + 1 ? i.queryPort : null
  const values = { name: i.name, host: i.host, gamePort: i.gamePort, queryPort, password: i.password, note: i.note, statusCheck: i.statusCheck, disabled: i.disabled }
  return db.transaction(async (tx) => {
    const all = await tx.select().from(s.gameServer)
    let id = i.id
    if (id !== null) {
      if (!all.some(x => x.id === id)) throw new ServiceError('Server nicht gefunden.', 404)
      await tx.update(s.gameServer).set(values).where(eq(s.gameServer.id, id))
    }
    else {
      if (all.length >= 20) throw new ServiceError('Höchstens 20 Server.', 400)
      const sort = all.reduce((m, x) => Math.max(m, x.sort), 0) + 1
      const [res] = await tx.insert(s.gameServer).values({ ...values, sort })
      id = res.insertId
    }
    const others = all.filter(x => x.id !== id)
    // Standard: ausdrücklich gewählt, oder es gibt sonst keinen aktiven Standard
    const wantDefault = (i.isDefault || !others.some(x => x.isDefault && !x.disabled)) && !i.disabled
    if (wantDefault) {
      if (others.some(x => x.isDefault)) await tx.update(s.gameServer).set({ isDefault: false }).where(inArray(s.gameServer.id, others.map(x => x.id)))
      await tx.update(s.gameServer).set({ isDefault: true }).where(eq(s.gameServer.id, id))
    }
    else {
      await tx.update(s.gameServer).set({ isDefault: false }).where(eq(s.gameServer.id, id))
      // Der bisherige Standard wurde abgewählt oder ausgeblendet: nächster aktiver Server übernimmt
      const next = others.find(x => !x.disabled)
      if (!others.some(x => x.isDefault && !x.disabled) && next) await tx.update(s.gameServer).set({ isDefault: true }).where(eq(s.gameServer.id, next.id))
    }
    await tx.insert(s.auditLog).values({ actorId: actor.id, action: i.id ? 'gameserver.update' : 'gameserver.create', entity: 'game_server', entityId: String(id), data: { ...values, password: values.password ? '***' : '' } })
    const [row] = await tx.select().from(s.gameServer).where(eq(s.gameServer.id, id))
    return row!
  })
}

/** Löschen: Missionen mit diesem Server fallen auf den Standard zurück; Status-Verlauf des Servers verschwindet */
export async function deleteGameserver(db: Db, actor: Actor, id: number) {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(s.gameServer).where(eq(s.gameServer.id, id))
    if (!row) throw new ServiceError('Server nicht gefunden.', 404)
    const [used] = await tx.select({ n: sql<number>`COUNT(*)` }).from(s.mission).where(eq(s.mission.gameServerId, id))
    await tx.delete(s.gameServer).where(eq(s.gameServer.id, id))
    const key = gameserverKey(id)
    await tx.delete(s.statusService).where(eq(s.statusService.key, key))
    await tx.delete(s.statusSample).where(eq(s.statusSample.service, key))
    if (row.isDefault) {
      const [next] = await tx.select().from(s.gameServer).where(eq(s.gameServer.disabled, false)).orderBy(asc(s.gameServer.sort), asc(s.gameServer.id)).limit(1)
      if (next) await tx.update(s.gameServer).set({ isDefault: true }).where(eq(s.gameServer.id, next.id))
    }
    await tx.insert(s.auditLog).values({ actorId: actor.id, action: 'gameserver.delete', entity: 'game_server', entityId: String(id), data: { name: row.name, missions: Number(used?.n ?? 0) } })
    return { missions: Number(used?.n ?? 0) }
  })
}

/** Reihenfolge setzen (IDs in neuer Reihenfolge) */
export async function sortGameservers(db: Db, ids: number[]) {
  await db.transaction(async (tx) => {
    for (const [i, id] of ids.entries()) await tx.update(s.gameServer).set({ sort: i + 1 }).where(eq(s.gameServer.id, id))
  })
}

/** Für Mitglieder (Lexikon, Statusseite, Dashboard): ohne Passwort */
export function publicServer(r: GameServerRow) {
  return { id: r.id, name: r.name, host: r.host, gamePort: r.gamePort, note: r.note, isDefault: r.isDefault }
}

/**
 * Server-Karte auf der Missionsseite. Adresse, Port, Passwort und „Verbinden“ gibt es, sobald der Server offen ist
 * (eine Stunde vor Beginn bis zum Abschluss, gameserverOpen); die Leitung der Mission sieht sie immer.
 */
export async function missionServerView(
  db: Db,
  m: { gameServerId: number | null, status: string, startsAt: Date, endsAt: Date, closedAt: Date | null },
  opts: { manage: boolean },
  now = new Date(),
) {
  const servers = await listGameservers(db)
  const srv = missionGameserver(servers, m.gameServerId)
  if (!srv) return null
  const [st] = await db.select().from(s.statusService).where(eq(s.statusService.key, gameserverKey(srv.id)))
  const info = (st?.info ?? {}) as Record<string, unknown>
  const open = gameserverOpen(m, now)
  const show = open || opts.manage
  return {
    id: srv.id,
    name: srv.name,
    note: srv.note,
    /** Ausdrücklich gewählt (sonst Standard-Server) */
    chosen: m.gameServerId === srv.id,
    /** Zustand aus dem Serverstatus; null = wird nicht geprüft */
    state: st?.state ?? null,
    checkedAt: st?.checkedAt?.toISOString() ?? null,
    players: typeof info.players === 'number' ? info.players : null,
    max: typeof info.max === 'number' ? info.max : null,
    open,
    openFrom: gameserverOpenFrom(m.startsAt).toISOString(),
    /** Zugangsdaten; null = noch nicht offen */
    connect: show
      ? { host: srv.host, port: srv.gamePort, password: srv.password, url: armaConnectUrl({ host: srv.host, gamePort: srv.gamePort, password: srv.password }) }
      : null,
  }
}
