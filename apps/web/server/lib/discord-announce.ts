/**
 * Ankündigungen auf Discord, die aus einer Aktion im Portal entstehen. Sie gehen über die Outbox (outbox.ts),
 * damit ein Discord-Ausfall die Aktion im Portal nie scheitern lässt.
 * - Personalankündigung: Beförderungen und Degradierungen (sofort, ausgesprochene Vormerkung, freigegebener AAR-Vorschlag,
 *   Sanktion mit Degradierung und deren Rücknahme)
 * - Changelog: Eintrag auf Knopfdruck in den Changelog-Channel
 * - „Server offen“: Knopf für Zeus und Missionsleitung, Post in den Missions-Channel
 */
import { eq, schema as s } from '@eudef/db'
import { EUDEF_COLOR, SERVER_OPEN_COOLDOWN_MS } from './discord-sync.ts'
import { loadStoredSettings } from './discord-settings.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { canManageMission, loadMissionState } from './mission-data.ts'
import { enqueuePost, type PersonnelPayload } from './outbox.ts'
import type { Db } from './people.ts'

/** Rangänderung vormerken, wenn Bot und Personalankündigung an sind; sonst nichts (kein Nachholen beim Einschalten) */
export async function announcePromotion(db: Db, p: PersonnelPayload, now = new Date()) {
  const st = await loadStoredSettings(db)
  if (!st.enabled || !st.personnel.enabled) return false
  await db.insert(s.outbox).values({ kind: 'discord.personnel', payload: p as unknown as Record<string, unknown>, runAfter: now, createdAt: now })
  return true
}

const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split('-')
  return `${d}.${m}.${y}`
}

/** Changelog-Eintrag als Discord-Embed */
export function changelogEmbed(e: { date: string, title: string, tags: string[], items: string[] }, siteUrl: string) {
  const list = e.items.map(i => `• ${i}`).join('\n')
  return {
    title: e.title.slice(0, 256),
    description: list.length > 4000 ? `${list.slice(0, 3990)}\n…` : list,
    color: EUDEF_COLOR,
    url: siteUrl ? `${siteUrl.replace(/\/+$/, '')}/portal/changelog` : undefined,
    footer: { text: [fmtDate(e.date), ...e.tags].join(' · ').slice(0, 2048) },
  }
}

export async function postChangelog(db: Db, actor: Actor, id: number, siteUrl: string, now = new Date()) {
  const st = await loadStoredSettings(db)
  if (!st.enabled) throw new ServiceError('Discord ist im Adminpanel ausgeschaltet.', 409)
  if (!st.changelog.enabled || !st.changelog.channelId) throw new ServiceError('Changelog-Posts sind im Adminpanel unter Verbindungen → Discord nicht eingerichtet.', 409)
  const [e] = await db.select().from(s.changelogEntry).where(eq(s.changelogEntry.id, id))
  if (!e) throw new ServiceError('Eintrag nicht gefunden.', 404)
  await enqueuePost(db, {
    target: 'changelog',
    message: { embeds: [changelogEmbed(e, siteUrl)], pingRoleId: st.changelog.pingRoleId || undefined },
    changelogId: id,
  }, now)
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'changelog.discord', entity: 'changelog', entityId: String(id), data: { title: e.title } })
  return { queued: true }
}

/** „Server offen, ihr könnt joinen“ in den Missions-Channel */
export async function announceServerOpen(db: Db, viewer: Actor & { permissions: readonly string[] }, missionId: number, note: string, now = new Date()) {
  const st = await loadStoredSettings(db)
  if (!st.enabled || !st.missions.enabled || !st.missions.serverOpen) throw new ServiceError('„Server offen“ ist im Adminpanel unter Verbindungen → Discord nicht eingeschaltet.', 409)
  const ms = await loadMissionState(db, missionId)
  if (!ms) throw new ServiceError('Mission nicht gefunden.', 404)
  if (!canManageMission(ms, { memberId: viewer.id, permissions: viewer.permissions })) throw new ServiceError('Das dürfen Zeus, Missionsbauer und „Alle Missionen verwalten“.', 403)
  if (ms.m.status !== 'published') throw new ServiceError('Die Mission ist nicht veröffentlicht.', 409)
  const [d] = await db.select().from(s.discordMission).where(eq(s.discordMission.missionId, missionId))
  if (!d?.channelId) throw new ServiceError('Die Mission hat noch keinen Discord-Channel (entsteht im nächsten Minutentakt).', 409)
  if (d.archivedAt) throw new ServiceError('Der Missions-Channel ist schon archiviert.', 409)
  if (d.serverOpenAt && now.getTime() - d.serverOpenAt.getTime() < SERVER_OPEN_COOLDOWN_MS) throw new ServiceError('„Server offen“ wurde gerade erst gepostet.', 429)
  const extra = note.trim().slice(0, 500)
  await enqueuePost(db, {
    target: 'channel',
    channelId: d.channelId,
    message: { content: `**Server ist offen, ihr könnt joinen.**${extra ? `\n${extra}` : ''}\n— ${viewer.callsign}`, pingRoleId: st.missions.pingRoleId || undefined },
  }, now)
  await db.update(s.discordMission).set({ serverOpenAt: now }).where(eq(s.discordMission.missionId, missionId))
  await db.insert(s.auditLog).values({ actorId: viewer.id, action: 'mission.server_open', entity: 'mission', entityId: String(missionId), data: {} })
  return { queued: true }
}

/** Für die Missionsseite: Kann der Knopf „Server offen“ erscheinen? */
export async function discordMissionStatus(db: Db, missionId: number) {
  const st = await loadStoredSettings(db)
  const active = st.enabled && st.missions.enabled
  if (!active) return { serverOpen: false, channel: false, serverOpenAt: null as string | null }
  const [d] = await db.select().from(s.discordMission).where(eq(s.discordMission.missionId, missionId))
  return { serverOpen: st.missions.serverOpen, channel: Boolean(d?.channelId && !d.archivedAt), serverOpenAt: d?.serverOpenAt?.toISOString() ?? null }
}
