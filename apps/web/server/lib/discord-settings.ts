/**
 * Discord-Einstellungen aus dem Adminpanel (06.8 Discord, Recht „Discord verwalten“), gespeichert in `setting` unter 'discord'.
 * Leere Felder fallen auf die Umgebung (NUXT_DISCORD_*) zurück, damit eine bestehende Installation ohne Eingabe weiterläuft.
 * Bot-Token und Client-Secret liegen nur verschlüsselt in der Datenbank (secret-box.ts) und gehen nie an den Browser.
 *
 * Hauptschalter `enabled`: aus = der Bot tut nichts (kein Rollen-Abgleich, keine Posts, keine DMs). Der Login mit Discord
 * bleibt davon unberührt, sonst käme niemand mehr ins Portal. Ohne gespeicherte Einstellung ist der Hauptschalter an und
 * alle Funktionen aus: So laufen die DMs der Gesprächstermine nach dem Update weiter wie bisher.
 */
import { eq, schema as s } from '@eudef/db'
import { z } from 'zod'
import { type DiscordConfig, parseRoleIds } from './discord.ts'
import type { Actor } from './member-admin.ts'
import { ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { encryptSecret, hasSecretKey, tryDecryptSecret } from './secret-box.ts'

export const DISCORD_SETTING_KEY = 'discord'

const Snowflake = z.string().trim().regex(/^(\d{5,32})?$/, 'Discord-IDs bestehen nur aus Ziffern')
export const PLACEMENTS = ['top', 'bottom', 'below'] as const

const SnowflakeList = z.array(z.string().trim().regex(/^\d{5,32}$/, 'Discord-IDs bestehen nur aus Ziffern')).max(20)

/** Ein Ankündigungsziel: an/aus, Channel und optional eine Rolle zum Pingen (leer = kein Ping) */
const Post = z.object({ enabled: z.boolean(), channelId: Snowflake, pingRoleId: Snowflake })

export const DiscordSettingsInput = z.object({
  enabled: z.boolean(),
  clientId: Snowflake,
  guildId: Snowflake,
  memberRoleIds: SnowflakeList,
  /** Neu setzen: Text; leer lassen = unverändert; null = löschen */
  botToken: z.string().trim().max(200).nullable().optional(),
  clientSecret: z.string().trim().max(200).nullable().optional(),
  roleSync: z.boolean(),
  changelog: Post,
  /** Personalankündigung; mentionMembers: die beförderte bzw. degradierte Person per @-Erwähnung pingen */
  personnel: Post.extend({ mentionMembers: z.boolean() }),
  /** Missions-Bingo: Ergebnis jeder Runde nach dem Einsatz (Standard aus) */
  bingo: Post.default({ enabled: false, channelId: '', pingRoleId: '' }),
  missions: z.object({
    /** Für jede veröffentlichte Mission einen Text-Channel anlegen */
    enabled: z.boolean(),
    /** Kategorie für neue Missions-Channels */
    categoryId: Snowflake,
    /** Wo der neue Channel in der Kategorie landet: ganz oben, ganz unten oder unter einem bestimmten Channel */
    placement: z.enum(PLACEMENTS).default('top'),
    placementAnchorId: Snowflake.default(''),
    /**
     * Text-Channel oder Forum für die Zusammenfassung fertiger Missionen („Events“); leer = keine Zusammenfassung.
     * Bei einem Forum wird je Mission ein Beitrag angelegt. Der Missions-Channel wird in jedem Fall gelöscht.
     */
    archiveChannelId: Snowflake,
    /** Nur Forum: Tags für abgeschlossene bzw. abgesagte Missionen (leer = ohne Tag) */
    archiveTagDone: Snowflake.default(''),
    archiveTagCancelled: Snowflake.default(''),
    signupOpen: z.boolean(),
    uptier: z.boolean(),
    serverOpen: z.boolean(),
    pingRoleId: Snowflake,
  }),
})
export type DiscordSettingsInput = z.infer<typeof DiscordSettingsInput>

export interface PostTarget { enabled: boolean, channelId: string, pingRoleId: string }

export interface DiscordSettingsStored extends Omit<DiscordSettingsInput, 'botToken' | 'clientSecret'> {
  botTokenBox: string | null
  clientSecretBox: string | null
}

const OFF: PostTarget = { enabled: false, channelId: '', pingRoleId: '' }

export const DEFAULT_SETTINGS: DiscordSettingsStored = {
  enabled: true,
  clientId: '',
  guildId: '',
  memberRoleIds: [],
  botTokenBox: null,
  clientSecretBox: null,
  roleSync: false,
  changelog: { ...OFF },
  personnel: { ...OFF, mentionMembers: true },
  bingo: { ...OFF },
  missions: { enabled: false, categoryId: '', placement: 'top', placementAnchorId: '', archiveChannelId: '', archiveTagDone: '', archiveTagCancelled: '', signupOpen: true, uptier: true, serverOpen: true, pingRoleId: '' },
}

/** Gespeicherten Wert lesen; fehlende oder kaputte Felder bekommen den Standard */
export function normalizeStored(value: unknown): DiscordSettingsStored {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<DiscordSettingsStored>
  const str = (x: unknown) => (typeof x === 'string' ? x : '')
  const post = (x: unknown): PostTarget => {
    const p = (x && typeof x === 'object' ? x : {}) as Partial<PostTarget>
    return { enabled: p.enabled === true, channelId: str(p.channelId), pingRoleId: str(p.pingRoleId) }
  }
  const m = (v.missions && typeof v.missions === 'object' ? v.missions : {}) as Partial<DiscordSettingsStored['missions']>
  const d = DEFAULT_SETTINGS.missions
  return {
    enabled: v.enabled !== false,
    clientId: str(v.clientId),
    guildId: str(v.guildId),
    memberRoleIds: Array.isArray(v.memberRoleIds) ? v.memberRoleIds.map(String) : [],
    botTokenBox: typeof v.botTokenBox === 'string' && v.botTokenBox ? v.botTokenBox : null,
    clientSecretBox: typeof v.clientSecretBox === 'string' && v.clientSecretBox ? v.clientSecretBox : null,
    roleSync: v.roleSync === true,
    changelog: post(v.changelog),
    personnel: { ...post(v.personnel), mentionMembers: (v.personnel as { mentionMembers?: unknown } | undefined)?.mentionMembers !== false },
    bingo: post(v.bingo),
    missions: {
      enabled: m.enabled === true,
      categoryId: str(m.categoryId),
      // Neu: ohne Angabe ganz oben (so wollte es die Leitung; vorher landete der Channel unten)
      placement: (PLACEMENTS as readonly string[]).includes(String(m.placement)) ? m.placement! : d.placement,
      placementAnchorId: str(m.placementAnchorId),
      // Früher Archiv-Kategorie (archiveCategoryId): taugt nicht als Text-Channel, wird nicht übernommen
      archiveChannelId: str(m.archiveChannelId),
      archiveTagDone: str(m.archiveTagDone),
      archiveTagCancelled: str(m.archiveTagCancelled),
      signupOpen: m.signupOpen ?? d.signupOpen,
      uptier: m.uptier ?? d.uptier,
      serverOpen: m.serverOpen ?? d.serverOpen,
      pingRoleId: str(m.pingRoleId),
    },
  }
}

/** Werte aus der Umgebung (NUXT_DISCORD_*), wie bisher */
export type EnvDiscord = DiscordConfig

/** Wirksame Konfiguration: Bot-Funktionen + Login */
export interface DiscordRuntime {
  /** Login und Freischaltung (wie bisher), Panel-Werte vor Umgebung */
  config: DiscordConfig
  settings: DiscordSettingsStored
  /** Hauptschalter an und Bot-Token vorhanden */
  botActive: boolean
}

export function resolveRuntime(stored: DiscordSettingsStored, env: EnvDiscord, secretKey: string): DiscordRuntime {
  const botToken = tryDecryptSecret(secretKey, stored.botTokenBox, 'Discord-Bot-Token') || env.botToken
  const clientSecret = tryDecryptSecret(secretKey, stored.clientSecretBox, 'Discord-Client-Secret') || env.clientSecret
  const config: DiscordConfig = {
    ...env,
    clientId: stored.clientId || env.clientId,
    clientSecret,
    guildId: stored.guildId || env.guildId,
    memberRoleIds: stored.memberRoleIds.length ? stored.memberRoleIds : env.memberRoleIds,
    botToken,
  }
  return { config, settings: stored, botActive: stored.enabled && botToken !== '' }
}

export async function loadStoredSettings(db: Db): Promise<DiscordSettingsStored> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, DISCORD_SETTING_KEY)).limit(1)
  return normalizeStored(row?.value)
}

/* Kurzer Zwischenspeicher je Prozess: Die Einstellungen werden bei jeder Anfrage gebraucht (Freischaltung). */
let cache: { at: number, stored: DiscordSettingsStored } | null = null
const CACHE_MS = 15_000

export async function loadDiscordRuntime(db: Db, env: EnvDiscord, secretKey: string, now = Date.now()): Promise<DiscordRuntime> {
  if (!cache || now - cache.at > CACHE_MS) cache = { at: now, stored: await loadStoredSettings(db) }
  return resolveRuntime(cache.stored, env, secretKey)
}

export function invalidateDiscordCache() {
  cache = null
}

/** Für das Adminpanel: ohne Geheimnisse, dafür ob sie gesetzt sind und woher */
export function settingsView(stored: DiscordSettingsStored, env: EnvDiscord, secretKey: string) {
  const { botTokenBox, clientSecretBox, ...rest } = stored
  const source = (box: string | null, envValue: string) => (box ? 'panel' : envValue ? 'env' : 'none')
  return {
    ...rest,
    botToken: source(botTokenBox, env.botToken) as 'panel' | 'env' | 'none',
    clientSecret: source(clientSecretBox, env.clientSecret) as 'panel' | 'env' | 'none',
    secretKeyReady: hasSecretKey(secretKey),
    /** Werte aus der Umgebung, die greifen, solange das Feld im Panel leer ist */
    env: { clientId: env.clientId, guildId: env.guildId, memberRoleIds: env.memberRoleIds },
  }
}

export async function saveDiscordSettings(db: Db, actor: Actor, input: DiscordSettingsInput, secretKey: string) {
  const prev = await loadStoredSettings(db)
  const box = (value: string | null | undefined, old: string | null, label: string) => {
    if (value === undefined || value === '') return old
    if (value === null) return null
    if (!hasSecretKey(secretKey)) throw new ServiceError(`${label} lässt sich nicht speichern: NUXT_SECRET_KEY fehlt in der Umgebung (mindestens 32 Zeichen).`, 409)
    return encryptSecret(secretKey, value)
  }
  const { botToken, clientSecret, ...rest } = input
  const next: DiscordSettingsStored = {
    ...rest,
    memberRoleIds: parseRoleIds(rest.memberRoleIds),
    botTokenBox: box(botToken, prev.botTokenBox, 'Das Bot-Token'),
    clientSecretBox: box(clientSecret, prev.clientSecretBox, 'Das Client-Secret'),
  }
  await db.insert(s.setting).values({ key: DISCORD_SETTING_KEY, value: next, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value: next, updatedById: actor.id } })
  // Im Protokoll nur, was sich geändert hat, ohne Geheimnisse
  const changed = Object.keys(rest).filter(k => JSON.stringify((rest as Record<string, unknown>)[k]) !== JSON.stringify((prev as unknown as Record<string, unknown>)[k]))
  if (next.botTokenBox !== prev.botTokenBox) changed.push('botToken')
  if (next.clientSecretBox !== prev.clientSecretBox) changed.push('clientSecret')
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'discord.settings', entity: 'setting', entityId: DISCORD_SETTING_KEY, data: { changed, enabled: next.enabled } })
  invalidateDiscordCache()
  return next
}
