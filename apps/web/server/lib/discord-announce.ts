/**
 * Ankündigungen auf Discord, die aus einer Aktion im Portal entstehen. Sie gehen über die Outbox (outbox.ts),
 * damit ein Discord-Ausfall die Aktion im Portal nie scheitern lässt.
 * - Personalankündigung: Beförderungen und Degradierungen (sofort, ausgesprochene Vormerkung, freigegebener AAR-Vorschlag,
 *   Sanktion mit Degradierung und deren Rücknahme)
 * - Changelog: siehe changelog.ts (Post beim Veröffentlichen oder auf Knopfdruck)
 * - „Server offen“: Knopf für Zeus und Missionsleitung, Post in den Missions-Channel
 */
import { eq, schema as s } from '@eudef/db'
import { missionClosed } from '@eudef/domain'
import { SERVER_OPEN_COOLDOWN_MS, SERVER_OPEN_LEAD_MS } from './discord-sync.ts'
import { loadStoredSettings } from './discord-settings.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { canManageMission, loadMissionState } from './mission-data.ts'
import { buildMessage, discordIdOfMember, messageConfig, missionVarsOf, sendPersonal } from './discord-messages.ts'
import { enqueuePost, type PersonnelPayload, personnelVars } from './outbox.ts'
import type { Db } from './people.ts'

/**
 * Rangänderung vormerken, wenn Bot und Personalankündigung an sind; sonst nichts (kein Nachholen beim Einschalten).
 * Ziel Channel: gesammelt als ein Post (outbox.ts); Ziel Direktnachricht: sofort an die Person.
 */
export async function announcePromotion(db: Db, p: PersonnelPayload, now = new Date()) {
  const st = await loadStoredSettings(db)
  const tpl = await messageConfig(db, 'person.personnel')
  if (!st.enabled || !tpl) return false
  if (tpl.delivery === 'dm') return sendPersonal(db, 'person.personnel', { discordId: await discordIdOfMember(db, p.memberId) }, personnelVars([p], new Map(), true), now, tpl)
  await db.insert(s.outbox).values({ kind: 'discord.personnel', payload: p as unknown as Record<string, unknown>, runAfter: now, createdAt: now })
  return true
}

/** „Server offen, ihr könnt joinen“ in den Missions-Channel */
export async function announceServerOpen(db: Db, viewer: Actor & { permissions: readonly string[] }, missionId: number, note: string, now = new Date()) {
  const st = await loadStoredSettings(db)
  const tpl = await messageConfig(db, 'mission.serverOpen')
  if (!st.enabled || !st.missions.enabled || !tpl) throw new ServiceError('„Server offen“ ist im Adminpanel unter Verbindungen → Discord nicht eingeschaltet.', 409)
  const ms = await loadMissionState(db, missionId)
  if (!ms) throw new ServiceError('Mission nicht gefunden.', 404)
  if (!canManageMission(ms, { memberId: viewer.id, permissions: viewer.permissions }) && ms.m.createdById !== viewer.id) throw new ServiceError('Das dürfen Zeus, Missionsbauer, wer die Mission erstellt hat und „Alle Missionen verwalten“.', 403)
  if (ms.m.status !== 'published') throw new ServiceError('Die Mission ist nicht veröffentlicht.', 409)
  const from = serverOpenFrom(ms.m.startsAt)
  if (now < from) throw new ServiceError(`„Server offen“ geht erst ab ${from.toLocaleTimeString('de-DE', { timeZone: 'Europe/Berlin', timeStyle: 'short' })} Uhr (eine Stunde vor Beginn).`, 409)
  if (missionClosed(ms.m, now)) throw new ServiceError('Die Mission ist schon beendet.', 409)
  const [d] = await db.select().from(s.discordMission).where(eq(s.discordMission.missionId, missionId))
  if (!d?.channelId) throw new ServiceError('Die Mission hat noch keinen Discord-Channel (entsteht im nächsten Minutentakt).', 409)
  if (d.archivedAt) throw new ServiceError('Der Missions-Channel ist schon archiviert.', 409)
  if (d.serverOpenAt && now.getTime() - d.serverOpenAt.getTime() < SERVER_OPEN_COOLDOWN_MS) throw new ServiceError('„Server offen“ wurde gerade erst gepostet.', 429)
  const vars = { ...(await missionVarsOf(db, missionId)), notiz: note.trim().slice(0, 500), von: viewer.callsign }
  await enqueuePost(db, { target: 'channel', channelId: d.channelId, message: buildMessage(tpl, vars, { pingRoleId: st.missions.pingRoleId || undefined }) }, now)
  await db.update(s.discordMission).set({ serverOpenAt: now }).where(eq(s.discordMission.missionId, missionId))
  await db.insert(s.auditLog).values({ actorId: viewer.id, action: 'mission.server_open', entity: 'mission', entityId: String(missionId), data: {} })
  return { queued: true }
}

/** Ab wann „Server offen“ geht */
export function serverOpenFrom(startsAt: Date): Date {
  return new Date(startsAt.getTime() - SERVER_OPEN_LEAD_MS)
}

/** Für die Missionsseite: Kann der Knopf „Server offen“ erscheinen? */
export async function discordMissionStatus(db: Db, missionId: number) {
  const st = await loadStoredSettings(db)
  const active = st.enabled && st.missions.enabled
  if (!active) return { serverOpen: false, channel: false, serverOpenAt: null as string | null, from: null as string | null }
  const [d] = await db.select().from(s.discordMission).where(eq(s.discordMission.missionId, missionId))
  const [m] = await db.select({ startsAt: s.mission.startsAt }).from(s.mission).where(eq(s.mission.id, missionId))
  return {
    serverOpen: Boolean(await messageConfig(db, 'mission.serverOpen')),
    channel: Boolean(d?.channelId && !d.archivedAt),
    serverOpenAt: d?.serverOpenAt?.toISOString() ?? null,
    /** Knopf frei ab (eine Stunde vor Beginn) */
    from: m ? serverOpenFrom(m.startsAt).toISOString() : null,
  }
}
