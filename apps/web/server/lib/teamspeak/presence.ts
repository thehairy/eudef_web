/**
 * „Wer ist auf dem TeamSpeak, wer ist im Einsatz?“ aus dem letzten Abgleich (höchstens eine Minute alt).
 * Im Einsatz = in einem der eingestellten In-Game-Channels (wahlweise samt Unterchannels).
 */
import { eq, schema as s } from '@eudef/db'
import type { Db } from '../people.ts'
import { loadTsConfig, missingConnection, TS_PRESENCE_KEY, type TsEnvDefaults } from './config.ts'
import { expandChannels } from './session.ts'
import type { PresenceSnapshot } from './sync.ts'

/** Älter als das, dann gilt der Stand als veraltet (TS oder Takt ausgefallen) */
export const PRESENCE_STALE_MS = 5 * 60_000

export interface PresencePerson {
  name: string
  memberId: number | null
  channel: string
  away: boolean
  muted: boolean
}

export async function loadPresenceSnapshot(db: Db): Promise<PresenceSnapshot | null> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, TS_PRESENCE_KEY))
  return (row?.value as PresenceSnapshot | undefined) ?? null
}

export async function teamspeakPresence(db: Db, env: TsEnvDefaults, now = new Date()) {
  const cfg = await loadTsConfig(db, env)
  if (!cfg.enabled || missingConnection(cfg)) return { enabled: false as const }
  const snap = await loadPresenceSnapshot(db)
  if (!snap) return { enabled: true as const, at: null, stale: true, ingameConfigured: cfg.ingameChannelIds.length > 0, ingame: [], others: [] }
  const ingameIds = expandChannels(cfg.ingameChannelIds, snap.channels, cfg.includeSubchannels)
  const channelName = new Map(snap.channels.map(c => [c.id, c.name]))
  const people = snap.clients
    .map(c => ({ name: c.name, memberId: c.memberId, channel: channelName.get(c.channelId) ?? '', away: c.away, muted: c.muted, ingame: ingameIds.has(c.channelId) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
  const strip = ({ ingame: _i, ...p }: PresencePerson & { ingame: boolean }): PresencePerson => p
  return {
    enabled: true as const,
    at: snap.at,
    stale: now.getTime() - new Date(snap.at).getTime() > PRESENCE_STALE_MS,
    ingameConfigured: cfg.ingameChannelIds.length > 0,
    ingame: people.filter(p => p.ingame).map(strip),
    others: people.filter(p => !p.ingame).map(strip),
  }
}
