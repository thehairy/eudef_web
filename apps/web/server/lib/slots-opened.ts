/**
 * Discord „Slots geöffnet“ (mission.slotsOpened): Gruppe „Bei Bedarf“ freigegeben oder nachträglich Slots angelegt.
 * Gesammelt über die Outbox (Art `discord.slotsOpened`): je Mission höchstens ein offener Auftrag; neue Zeilen kommen
 * dazu. Fällig frühestens 2 Minuten nach dem ersten Öffnen (damit mehrere Klicks eine Nachricht werden) und frühestens
 * „Abstand“ Minuten nach der letzten Nachricht dieser Mission.
 */
import { and, desc, eq, schema as s, sql } from '@eudef/db'
import { buildMessage, hasContent, messageConfig, missionVarsOf } from './discord-messages.ts'
import type { Db } from './people.ts'

export const SLOTS_OPENED_KIND = 'discord.slotsOpened'
/** Kurz warten, damit mehrere Änderungen hintereinander eine Nachricht werden */
export const SLOTS_OPENED_GRACE_MS = 2 * 60_000

export interface SlotsOpenedPayload {
  missionId: number
  /** Je Team eine Zeile; gleiche Teams werden zusammengezählt */
  groups: { group: string, roles: string[] }[]
}

const missionIdSql = sql`CAST(JSON_UNQUOTE(JSON_EXTRACT(${s.outbox.payload}, '$.missionId')) AS UNSIGNED)`

/** Geöffnete Slots vormerken (nur veröffentlichte Missionen; der Aufrufer prüft das) */
export async function queueSlotsOpened(db: Db, missionId: number, groups: SlotsOpenedPayload['groups'], now = new Date()) {
  const list = groups.filter(g => g.roles.length)
  if (!list.length) return false
  const c = await messageConfig(db, 'mission.slotsOpened')
  if (!c) return false
  const [pending] = await db.select().from(s.outbox)
    .where(and(eq(s.outbox.kind, SLOTS_OPENED_KIND), eq(s.outbox.status, 'pending'), sql`${missionIdSql} = ${missionId}`)).limit(1)
  if (pending) {
    const p = pending.payload as unknown as SlotsOpenedPayload
    const merged = [...p.groups]
    for (const g of list) {
      const hit = merged.find(x => x.group === g.group)
      if (hit) hit.roles.push(...g.roles)
      else merged.push({ group: g.group, roles: [...g.roles] })
    }
    await db.update(s.outbox).set({ payload: { missionId, groups: merged } as unknown as Record<string, unknown> }).where(eq(s.outbox.id, pending.id))
    return true
  }
  const [last] = await db.select({ at: s.outbox.processedAt }).from(s.outbox)
    .where(and(eq(s.outbox.kind, SLOTS_OPENED_KIND), eq(s.outbox.status, 'done'), sql`${missionIdSql} = ${missionId}`))
    .orderBy(desc(s.outbox.id)).limit(1)
  const after = Math.max(now.getTime() + SLOTS_OPENED_GRACE_MS, (last?.at?.getTime() ?? 0) + c.intervalMinutes * 60_000)
  const runAfter = new Date(after)
  await db.insert(s.outbox).values({ kind: SLOTS_OPENED_KIND, payload: { missionId, groups: list } as unknown as Record<string, unknown>, runAfter, createdAt: runAfter })
  return true
}

/** Zeilen „• Team: n Slots (Rollen)“ */
export function slotsOpenedVars(groups: SlotsOpenedPayload['groups']) {
  const n = groups.reduce((x, g) => x + g.roles.length, 0)
  const lines = groups.map((g) => {
    const roles = [...new Set(g.roles)]
    return `• ${g.group}: ${g.roles.length} ${g.roles.length === 1 ? 'Slot' : 'Slots'} (${roles.join(', ')})`
  })
  return { slots: lines.join('\n').slice(0, 3800), anzahl: String(n) }
}

/** Fälligen Auftrag als Nachricht bauen; `null` = nichts zu posten (aus, kein Channel, nicht mehr veröffentlicht) */
export async function slotsOpenedMessage(db: Db, p: SlotsOpenedPayload, pingRoleId: string) {
  const c = await messageConfig(db, 'mission.slotsOpened')
  if (!c) return null
  const [row] = await db.select({ channelId: s.discordMission.channelId, archivedAt: s.discordMission.archivedAt, status: s.mission.status })
    .from(s.discordMission).innerJoin(s.mission, eq(s.mission.id, s.discordMission.missionId)).where(eq(s.discordMission.missionId, p.missionId))
  if (!row?.channelId || row.archivedAt || row.status !== 'published') return null
  const msg = buildMessage(c, { ...(await missionVarsOf(db, p.missionId)), ...slotsOpenedVars(p.groups) }, { pingRoleId: pingRoleId || undefined })
  return hasContent(msg) ? { channelId: row.channelId, message: msg } : null
}
