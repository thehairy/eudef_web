/**
 * Einstellungen des Serverstatus (setting-Key 'status'), nur Superuser: welche Dienste geprüft werden, Adressen,
 * Grenzen, Discord-Meldung bei Ausfall und die öffentliche Seite. Gameserver-Adresse und Skilltree-Adresse sind mit
 * NUXT_PUBLIC_GAMESERVER_ADDRESS bzw. der Skilltree-Adresse vorbelegt, solange hier nichts eingetragen ist.
 */
import { eq, schema as s } from '@eudef/db'
import { gameserverQueryTarget, STATUS_SETTING } from '@eudef/domain'
import { z } from 'zod'
import type { Actor } from '../member-admin.ts'
import type { Db } from '../people.ts'

const Snowflake = z.string().trim().regex(/^(\d{5,32})?$/, 'Discord-IDs bestehen nur aus Ziffern')

export const StatusSettingsInput = z.object({
  /** Statusseite ohne Login unter /status */
  public: z.boolean(),
  teamspeak: z.object({ enabled: z.boolean(), showCount: z.boolean() }),
  gameserver: z.object({
    enabled: z.boolean(),
    /** leer = aus NUXT_PUBLIC_GAMESERVER_ADDRESS */
    host: z.string().trim().max(255),
    /** null = Spielport + 1 aus der öffentlichen Adresse */
    queryPort: z.number().int().min(1).max(65535).nullable(),
    offWithoutEvent: z.boolean(),
    leadHours: z.number().int().min(0).max(24),
    playerList: z.boolean(),
  }),
  skilltree: z.object({
    enabled: z.boolean(),
    /** leer = Adresse aus Verbindungen › Skilltree */
    url: z.string().trim().max(255).refine(v => !v || /^https?:\/\//.test(v), 'Adresse mit http:// oder https://'),
    slowMs: z.number().int().min(200).max(60_000),
  }),
  portal: z.object({ enabled: z.boolean() }),
  discord: z.object({ enabled: z.boolean(), channelId: Snowflake, pingRoleId: Snowflake, recovery: z.boolean() }),
  /** Glocke an alle mit „Serverstatus: Meldungen schreiben“ bei Ausfall */
  bell: z.boolean(),
})
export type StatusSettings = z.infer<typeof StatusSettingsInput>

export const DEFAULT_STATUS_SETTINGS: StatusSettings = {
  public: false,
  teamspeak: { enabled: true, showCount: true },
  gameserver: { enabled: true, host: '', queryPort: null, offWithoutEvent: true, leadHours: 2, playerList: true },
  skilltree: { enabled: true, url: '', slowMs: 2000 },
  portal: { enabled: true },
  discord: { enabled: false, channelId: '', pingRoleId: '', recovery: true },
  bell: true,
}

/** Vorbelegung aus der Umgebung */
export interface StatusEnv {
  /** NUXT_PUBLIC_GAMESERVER_ADDRESS, z. B. 203.0.113.5:2302 */
  gameserverAddress: string
  /** Skilltree-Adresse aus der Umgebung (die aus dem Adminpanel liest der Job selbst) */
  skilltreeUrl: string
}

/** Liest gespeicherte Werte und füllt Fehlendes mit dem Standard (ältere oder kaputte Einträge brechen nichts) */
export function normalizeStatusSettings(raw: unknown): StatusSettings {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const merged = {
    ...DEFAULT_STATUS_SETTINGS,
    ...v,
    teamspeak: { ...DEFAULT_STATUS_SETTINGS.teamspeak, ...(v.teamspeak as object) },
    gameserver: { ...DEFAULT_STATUS_SETTINGS.gameserver, ...(v.gameserver as object) },
    skilltree: { ...DEFAULT_STATUS_SETTINGS.skilltree, ...(v.skilltree as object) },
    portal: { ...DEFAULT_STATUS_SETTINGS.portal, ...(v.portal as object) },
    discord: { ...DEFAULT_STATUS_SETTINGS.discord, ...(v.discord as object) },
  }
  const parsed = StatusSettingsInput.safeParse(merged)
  return parsed.success ? parsed.data : DEFAULT_STATUS_SETTINGS
}

export async function loadStatusSettings(db: Db): Promise<StatusSettings> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, STATUS_SETTING)).limit(1)
  return normalizeStatusSettings(row?.value)
}

export async function saveStatusSettings(db: Db, actor: Actor, input: StatusSettings) {
  const value = StatusSettingsInput.parse(input)
  await db.insert(s.setting).values({ key: STATUS_SETTING, value, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'status.settings', entity: 'setting', entityId: STATUS_SETTING, data: value })
  return value
}

/** Wirksames Ziel der Gameserver-Abfrage: eigener Eintrag vor der öffentlichen Adresse; null = nichts bekannt */
export function gameserverTarget(st: StatusSettings, env: StatusEnv): { host: string, port: number } | null {
  const fromEnv = gameserverQueryTarget(env.gameserverAddress)
  const host = st.gameserver.host || fromEnv?.host || ''
  if (!host) return null
  return { host, port: st.gameserver.queryPort ?? fromEnv?.port ?? 2303 }
}
