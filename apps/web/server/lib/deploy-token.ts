/**
 * Entwicklerportal › 02 Deploy: eigenes GitHub-Token je Superuser. Wer den Netcup-Webspace nicht verwaltet, kann dort
 * kein NUXT_DEPLOY_TOKEN eintragen; stattdessen hinterlegt jeder Superuser im Portal sein eigenes fine-grained Token.
 * Gespeichert verschlüsselt (NUXT_SECRET_KEY, AES-256-GCM) in `setting` unter `dev.ghToken.<memberId>`, damit dafür
 * keine Migration nötig ist. Das Token verlässt den Server nie wieder, angezeigt wird nur das GitHub-Konto.
 * Anlegen und Mergen des Deploy-PRs laufen mit dem Token der Person, die klickt; ohne eigenes Token mit dem aus der
 * Umgebung (NUXT_DEPLOY_TOKEN, sonst NUXT_GITHUB_TOKEN).
 */
import { eq, schema as s } from '@eudef/db'
import { z } from 'zod'
import { ghTokenLogin, type GithubConfig } from './github.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { encryptSecret, hasSecretKey, tryDecryptSecret } from './secret-box.ts'

export const deployTokenKey = (memberId: number) => `dev.ghToken.${memberId}`

interface Stored { box: string, login: string, savedAt: string }

function storedOf(v: unknown): Stored | null {
  const o = v as Partial<Stored> | null
  return o && typeof o.box === 'string' ? { box: o.box, login: String(o.login ?? ''), savedAt: String(o.savedAt ?? '') } : null
}

async function readStored(db: Db, memberId: number): Promise<Stored | null> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, deployTokenKey(memberId)))
  return row ? storedOf(row.value) : null
}

export interface OwnTokenInfo {
  set: boolean
  login: string | null
  savedAt: string | null
  /** Gespeichert, aber nicht mehr lesbar (NUXT_SECRET_KEY geändert) */
  broken: boolean
  /** Ohne NUXT_SECRET_KEY lässt sich kein Token speichern */
  canStore: boolean
}

/** Das eigene Token entschlüsselt ('' = keins oder nicht lesbar) und was die Seite davon zeigen darf */
export async function ownDeployToken(db: Db, memberId: number, secretKey: string): Promise<{ token: string, info: OwnTokenInfo }> {
  const st = await readStored(db, memberId)
  const canStore = hasSecretKey(secretKey)
  if (!st) return { token: '', info: { set: false, login: null, savedAt: null, broken: false, canStore } }
  const token = tryDecryptSecret(secretKey, st.box, 'GitHub-Token')
  return { token, info: { set: true, login: st.login || null, savedAt: st.savedAt || null, broken: !token, canStore } }
}

export const DeployTokenInput = z.object({
  token: z.string().trim().min(20, 'Das sieht nicht nach einem GitHub-Token aus.').max(255).regex(/^[\w-]+$/, 'Das sieht nicht nach einem GitHub-Token aus.'),
})

/** Token prüfen (GitHub muss es kennen), verschlüsselt speichern, nur das Konto merken */
export async function saveOwnDeployToken(db: Db, actor: Actor, cfg: GithubConfig, secretKey: string, raw: z.input<typeof DeployTokenInput>, now = new Date()) {
  const { token } = DeployTokenInput.parse(raw)
  if (!hasSecretKey(secretKey)) throw new ServiceError('NUXT_SECRET_KEY fehlt auf dem Server, deshalb lässt sich kein Token speichern.', 400)
  const login = await ghTokenLogin({ ...cfg, token })
  const value: Stored = { box: encryptSecret(secretKey, token), login, savedAt: now.toISOString() }
  await db.insert(s.setting).values({ key: deployTokenKey(actor.id), value, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'deploy.token.save', entity: 'member', entityId: String(actor.id), data: { login } })
  return { login }
}

export async function deleteOwnDeployToken(db: Db, actor: Actor) {
  await db.delete(s.setting).where(eq(s.setting.key, deployTokenKey(actor.id)))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'deploy.token.delete', entity: 'member', entityId: String(actor.id), data: {} })
}
