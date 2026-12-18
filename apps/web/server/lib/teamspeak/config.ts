/**
 * Einstellungen des TeamSpeak-Abgleichs (setting-Key 'teamspeak').
 * Zugangsdaten und der Schalter An/Aus pflegt nur, wer „TeamSpeak verwalten“ hat, im Adminpanel (06.7); das Query-Passwort liegt
 * verschlüsselt in der Datenbank (secret-box, Schlüssel NUXT_SECRET_KEY) und geht nie an den Browser zurück.
 * Die Env-Werte NUXT_TEAMSPEAK_* belegen nur vor, solange im Adminpanel nichts gespeichert ist.
 * In-Game-Channels pflegt, wer „TeamSpeak verwalten“ hat.
 */
import { eq, schema as s } from '@eudef/db'
import { z } from 'zod'
import { ServiceError } from '../member-admin.ts'
import type { Db } from '../people.ts'
import { encryptSecret, tryDecryptSecret } from '../secret-box.ts'

export const TS_SETTING_KEY = 'teamspeak'
export const TS_PRESENCE_KEY = 'teamspeak.presence'

/** Vorbelegung aus der Umgebung (runtimeConfig.teamspeak) */
export interface TsEnvDefaults {
  host: string
  queryPort: number
  serverPort: number
  queryUser: string
  queryPassword: string
  nickname: string
  /** NUXT_SECRET_KEY für das verschlüsselte Passwort */
  secretKey: string
}

const Stored = z.object({
  enabled: z.boolean().default(false),
  host: z.string().default(''),
  queryPort: z.number().int().min(1).max(65535).nullable().default(null),
  serverPort: z.number().int().min(1).max(65535).nullable().default(null),
  queryUser: z.string().default(''),
  /** Verschlüsselt; '' = nicht gesetzt (dann gilt die Env) */
  passwordBox: z.string().default(''),
  nickname: z.string().default(''),
  ingameChannelIds: z.array(z.number().int().nonnegative()).default([]),
  includeSubchannels: z.boolean().default(true),
})
export type StoredTsSettings = z.infer<typeof Stored>

/** Wirksame Einstellungen für Abgleich und Verknüpfung */
export interface TsConfig {
  enabled: boolean
  host: string
  queryPort: number
  serverPort: number
  queryUser: string
  queryPassword: string
  nickname: string
  ingameChannelIds: number[]
  includeSubchannels: boolean
}

export async function loadStoredTsSettings(db: Db): Promise<StoredTsSettings> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, TS_SETTING_KEY)).limit(1)
  const parsed = Stored.safeParse(row?.value ?? {})
  return parsed.success ? parsed.data : Stored.parse({})
}

export function effectiveTsConfig(stored: StoredTsSettings, env: TsEnvDefaults): TsConfig {
  const password = stored.passwordBox ? tryDecryptSecret(env.secretKey, stored.passwordBox, 'TeamSpeak-Query-Passwort') : env.queryPassword
  return {
    enabled: stored.enabled,
    host: stored.host || env.host,
    queryPort: stored.queryPort ?? env.queryPort,
    serverPort: stored.serverPort ?? env.serverPort,
    queryUser: stored.queryUser || env.queryUser,
    queryPassword: password,
    nickname: stored.nickname || env.nickname || 'EUDEF-Portal',
    ingameChannelIds: stored.ingameChannelIds,
    includeSubchannels: stored.includeSubchannels,
  }
}

export async function loadTsConfig(db: Db, env: TsEnvDefaults): Promise<TsConfig> {
  return effectiveTsConfig(await loadStoredTsSettings(db), env)
}

/** Fehlt etwas für eine Verbindung? null = vollständig */
export function missingConnection(cfg: TsConfig): string | null {
  const missing = [
    !cfg.host && 'Adresse',
    !cfg.queryPort && 'Query-Port',
    !cfg.serverPort && 'Server-Port',
    !cfg.queryUser && 'Query-Benutzer',
    !cfg.queryPassword && 'Query-Passwort',
  ].filter(Boolean)
  return missing.length ? `Es fehlt: ${missing.join(', ')}.` : null
}

/** Ansicht für das Adminpanel, ohne Passwort */
export function publicTsSettings(stored: StoredTsSettings, env: TsEnvDefaults) {
  const cfg = effectiveTsConfig(stored, env)
  let passwordState: 'stored' | 'env' | 'unreadable' | 'missing' = 'missing'
  if (stored.passwordBox) passwordState = cfg.queryPassword ? 'stored' : 'unreadable'
  else if (env.queryPassword) passwordState = 'env'
  return {
    enabled: cfg.enabled,
    host: cfg.host,
    queryPort: cfg.queryPort,
    serverPort: cfg.serverPort,
    queryUser: cfg.queryUser,
    nickname: cfg.nickname,
    passwordState,
    ingameChannelIds: cfg.ingameChannelIds,
    includeSubchannels: cfg.includeSubchannels,
    missing: missingConnection(cfg),
  }
}

async function writeStored(db: Db, value: StoredTsSettings, actorId: number) {
  await db.insert(s.setting).values({ key: TS_SETTING_KEY, value, updatedById: actorId })
    .onDuplicateKeyUpdate({ set: { value, updatedById: actorId } })
}

export interface ConnectionInput {
  enabled: boolean
  host: string
  queryPort: number
  serverPort: number
  queryUser: string
  /** undefined = unverändert, '' = löschen (dann gilt die Env) */
  password?: string
  nickname: string
}

/** Nur mit „TeamSpeak verwalten“ (Superuser haben jedes Recht): Zugangsdaten und Schalter */
export async function saveTsConnection(db: Db, actor: { id: number, permissions: readonly string[] }, input: ConnectionInput, secretKey: string) {
  if (!actor.permissions.includes('teamspeak.manage')) throw new ServiceError('Zugangsdaten und Schalter ändert nur, wer „TeamSpeak verwalten“ hat.', 403)
  const stored = await loadStoredTsSettings(db)
  let passwordBox = stored.passwordBox
  if (input.password !== undefined) {
    if (input.password === '') passwordBox = ''
    else {
      try {
        passwordBox = encryptSecret(secretKey, input.password)
      }
      catch (e) {
        throw new ServiceError(e instanceof Error ? e.message : 'Passwort lässt sich nicht verschlüsselt speichern.', 400)
      }
    }
  }
  const next: StoredTsSettings = {
    ...stored,
    enabled: input.enabled,
    host: input.host.trim(),
    queryPort: input.queryPort,
    serverPort: input.serverPort,
    queryUser: input.queryUser.trim(),
    nickname: input.nickname.trim(),
    passwordBox,
  }
  await writeStored(db, next, actor.id)
  await db.insert(s.auditLog).values({
    actorId: actor.id, action: 'teamspeak.settings', entity: 'setting', entityId: TS_SETTING_KEY,
    data: { enabled: next.enabled, host: next.host, queryPort: next.queryPort, serverPort: next.serverPort, queryUser: next.queryUser, password: input.password === undefined ? 'unverändert' : input.password ? 'neu gesetzt' : 'gelöscht' },
  })
  return next
}

export async function saveTsChannels(db: Db, actor: { id: number }, input: { ingameChannelIds: number[], includeSubchannels: boolean }) {
  const stored = await loadStoredTsSettings(db)
  const next = { ...stored, ingameChannelIds: [...new Set(input.ingameChannelIds)].sort((a, b) => a - b), includeSubchannels: input.includeSubchannels }
  await writeStored(db, next, actor.id)
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'teamspeak.channels', entity: 'setting', entityId: TS_SETTING_KEY, data: { ingameChannelIds: next.ingameChannelIds, includeSubchannels: next.includeSubchannels } })
  return next
}
