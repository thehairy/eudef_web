/**
 * Skilltree (LMS, SkillTree der NSA auf lms.eudef.eu), Stufe 1: Konto verknüpfen und Fortschritt anzeigen.
 *
 * - Einstellungen im setting-Key 'skilltree': An/Aus, Adresse, Projekte. Je Projekt das Client-Secret aus
 *   „Project → Access → Trusted Client Properties“; das Secret liegt verschlüsselt in der DB (secret-box) und geht nie
 *   an den Browser. Pflege mit „Skilltree verwalten“.
 * - Verknüpfen: Das Mitglied trägt seinen Skilltree-Benutzernamen ein (skilltree_link, unbestätigt), jemand mit
 *   „Meilensteine vergeben“ bestätigt im Adminpanel. Ohne Bestätigung könnte man fremden Fortschritt einsehen.
 * - Anzeigen: Token per `POST /oauth/token` (client_credentials + proxy_user = Benutzername), dann
 *   `GET /api/projects/<id>/summary` – dieselben Aufrufe, die die offizielle Einbettung (skills-client) nutzt.
 *   Tokens und Ergebnisse liegen kurz im Speicher; das LMS wird pro Profilaufruf höchstens alle 5 Minuten gefragt.
 */
import { and, asc, eq, isNotNull, isNull, like, ne, schema as s } from '@eudef/db'
import { z } from 'zod'
import { ServiceError } from './member-admin.ts'
import { notifyMembers } from './notifications.ts'
import type { Db } from './people.ts'
import { encryptSecret, tryDecryptSecret } from './secret-box.ts'

export const SKILLTREE_SETTING_KEY = 'skilltree'
const TIMEOUT_MS = 8000
const PROGRESS_TTL_MS = 5 * 60_000

const StoredProject = z.object({
  projectId: z.string(),
  name: z.string().default(''),
  /** Verschlüsselt; '' = nicht gesetzt */
  secretBox: z.string().default(''),
  areaId: z.number().int().positive().nullable().default(null),
})
const Stored = z.object({
  enabled: z.boolean().default(false),
  url: z.string().default(''),
  projects: z.array(StoredProject).default([]),
})
export type StoredSkilltree = z.infer<typeof Stored>

/** Im Skilltree ist die Client-ID immer die Projekt-ID (AuthorizationServerConfig), ein Token gilt nur für sein Projekt. */
export interface SkilltreeProject { projectId: string, name: string, secret: string, areaId: number | null }
export interface SkilltreeConfig { enabled: boolean, url: string, projects: SkilltreeProject[] }

/** Umgebung: Vorbelegung der Adresse (NUXT_PUBLIC_SKILLTREE_URL) und Schlüssel für Secrets */
export interface SkilltreeEnv { defaultUrl: string, secretKey: string }

/** Für Tests austauschbar */
export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>

/** Benutzernamen vergleicht SkillTree ohne Groß/Klein; wir speichern sie klein und ohne Leerraum */
export const normalizeUsername = (raw: string) => raw.trim().toLowerCase()
const USERNAME = /^[a-z0-9._@+-]{1,128}$/

export async function loadStoredSkilltree(db: Db): Promise<StoredSkilltree> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, SKILLTREE_SETTING_KEY)).limit(1)
  const parsed = Stored.safeParse(row?.value ?? {})
  return parsed.success ? parsed.data : Stored.parse({})
}

const trimUrl = (u: string) => u.trim().replace(/\/+$/, '')

export function effectiveSkilltree(stored: StoredSkilltree, env: SkilltreeEnv): SkilltreeConfig {
  return {
    enabled: stored.enabled,
    url: trimUrl(stored.url || env.defaultUrl),
    projects: stored.projects.map(p => ({
      projectId: p.projectId,
      name: p.name || p.projectId,
      secret: p.secretBox ? tryDecryptSecret(env.secretKey, p.secretBox, `Skilltree-Secret ${p.projectId}`) : '',
      areaId: p.areaId,
    })),
  }
}

export async function loadSkilltree(db: Db, env: SkilltreeEnv): Promise<SkilltreeConfig> {
  return effectiveSkilltree(await loadStoredSkilltree(db), env)
}

/** Projekte, für die das Portal ein Token holen kann */
export const usable = (cfg: SkilltreeConfig) => cfg.projects.filter(p => p.secret)
export const isReady = (cfg: SkilltreeConfig) => cfg.enabled && Boolean(cfg.url) && usable(cfg).length > 0
/** Ist die Anbindung eingerichtet (an, Adresse, mindestens ein Projekt mit Secret)? */
export const skilltreeReady = async (db: Db, env: SkilltreeEnv) => isReady(await loadSkilltree(db, env))

/* ---------- Schnittstelle zum Skilltree ---------- */

const tokenCache = new Map<string, { token: string, until: number }>()
const progressCache = new Map<number, { at: number, data: ProjectProgress[], error: string | null }>()

/** Nach Änderungen (Verknüpfung, Einstellungen) nicht mit altem Stand antworten */
export function forgetSkilltreeCache(memberId?: number) {
  if (memberId === undefined) {
    progressCache.clear()
    tokenCache.clear()
  }
  else progressCache.delete(memberId)
}

export async function call(fetcher: Fetcher, url: string, init: RequestInit = {}): Promise<Response> {
  return fetcher(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: 'application/json', ...init.headers } })
}

/** Token neu holen lassen (Diagnose) */
export const forgetSkilltreeToken = (cfg: SkilltreeConfig, project: SkilltreeProject, username: string) => tokenCache.delete(`${cfg.url}|${project.projectId}|${username}`)

/** Token für einen Benutzer eines Projekts (OAuth2 client_credentials mit proxy_user) */
export async function skilltreeToken(cfg: SkilltreeConfig, project: SkilltreeProject, username: string, fetcher: Fetcher = fetch, now = Date.now()): Promise<string> {
  const key = `${cfg.url}|${project.projectId}|${username}`
  const hit = tokenCache.get(key)
  if (hit && hit.until > now) return hit.token
  const res = await call(fetcher, `${cfg.url}/oauth/token`, {
    method: 'POST',
    headers: {
      'authorization': `Basic ${Buffer.from(`${project.projectId}:${project.secret}`).toString('base64')}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'client_credentials', proxy_user: username }).toString(),
  })
  if (!res.ok) throw new Error(`Token für Projekt ${project.projectId}: HTTP ${res.status}`)
  const body = await res.json() as { access_token?: unknown, expires_in?: unknown }
  if (typeof body.access_token !== 'string' || !body.access_token) throw new Error(`Token für Projekt ${project.projectId}: keine Antwort`)
  const ttl = typeof body.expires_in === 'number' && body.expires_in > 0 ? body.expires_in * 1000 : 5 * 60_000
  tokenCache.set(key, { token: body.access_token, until: now + Math.max(ttl - 60_000, 30_000) })
  return body.access_token
}

/* Antwort von /api/projects/<id>/summary; nur die Felder, die wir anzeigen. Fehlende Felder → 0. */
const num = z.number().catch(0).default(0)
const Summary = z.object({
  projectName: z.string().optional(),
  skillsLevel: num,
  totalLevels: num,
  points: num,
  totalPoints: num,
  subjects: z.array(z.object({
    subject: z.string().catch(''),
    subjectId: z.string().catch(''),
    points: num,
    totalPoints: num,
    skillsLevel: num,
    totalLevels: num,
  })).catch([]).default([]),
})

/** SkillTree liefert Datumswerte je nach Feld als ISO-Text oder als Millisekunden */
const when = z.union([z.string(), z.number()]).nullish().catch(null)
  .transform((v) => {
    if (v === null || v === undefined || v === '') return null
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? null : d.toISOString()
  })

/* /api/projects/<id>/rank */
const Rank = z.object({ position: z.number().nullish(), numUsers: z.number().nullish(), optedOut: z.boolean().nullish() })

/* /api/projects/<id>/badges/summary */
const Badges = z.array(z.object({
  badge: z.string().catch(''),
  badgeId: z.string().catch(''),
  badgeAchieved: z.boolean().catch(false).default(false),
  dateAchieved: when,
  numSkillsAchieved: num,
  numTotalSkills: num,
  global: z.boolean().catch(false).default(false),
})).catch([])

/* /api/projects/<id>/subjects/<subjectId>/summary: Skills mit Abschlussdatum und Genehmigungsstand; Gruppen haben children */
interface RawSkill { skillId?: unknown, skill?: unknown, points?: unknown, totalPoints?: unknown, achievedOn?: unknown, selfReporting?: unknown, children?: unknown }
const SkillRow = z.object({
  skillId: z.string().catch(''),
  skill: z.string().catch(''),
  points: num,
  totalPoints: num,
  achievedOn: when,
  selfReporting: z.object({ type: z.string().nullish(), requestedOn: when, rejectedOn: when, approved: z.boolean().nullish().catch(null) }).nullish().catch(null),
})
const SubjectDetail = z.object({
  skillsAchieved: num,
  totalSkills: num,
  skills: z.array(z.unknown()).catch([]).default([]),
})
/** Alle Punkte gesammelt = erreicht, auch wenn das LMS kein achievedOn mitliefert */
const skillFull = (sk: { points: number, totalPoints: number }) => sk.totalPoints > 0 && sk.points >= sk.totalPoints
function flattenSkills(list: unknown[]): z.infer<typeof SkillRow>[] {
  return list.flatMap((raw) => {
    const r = (raw ?? {}) as RawSkill
    if (Array.isArray(r.children)) return flattenSkills(r.children)
    const row = SkillRow.safeParse(r)
    return row.success && row.data.skill ? [row.data] : []
  })
}

const MAX_SUBJECTS = 20
const RECENT = 5

export interface ProjectProgress {
  projectId: string
  name: string
  areaId: number | null
  level: number
  totalLevels: number
  points: number
  totalPoints: number
  subjects: { name: string, points: number, totalPoints: number, skillsAchieved: number | null, totalSkills: number | null }[]
  /** Platz im Projekt; null = unbekannt oder abgemeldet */
  rank: { position: number, of: number } | null
  /** null = nicht abgefragt oder nicht erreichbar */
  badges: { id: string, name: string, achieved: boolean, achievedOn: string | null, skillsAchieved: number, totalSkills: number }[] | null
  /** zuletzt abgeschlossene Skills, neueste zuerst */
  recent: { name: string, subject: string, achievedOn: string }[] | null
  /** Selbstmeldungen, die im LMS auf Genehmigung warten */
  pending: { name: string, subject: string, requestedOn: string | null }[] | null
  /** gesetzt, wenn dieses Projekt nicht abgefragt werden konnte */
  error: string | null
}

/** Antwort des LMS mit Fehlerstatus (404 = Skill/Abzeichen/Projekt gibt es dort nicht) */
export class SkilltreeHttpError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function getJson(fetcher: Fetcher, url: string, token: string): Promise<unknown> {
  const res = await call(fetcher, url, { headers: { authorization: `Bearer ${token}` } })
  if (!res.ok) throw new SkilltreeHttpError(`${url.replace(/^https?:\/\/[^/]+/, '')}: HTTP ${res.status}`, res.status)
  return res.json()
}

/**
 * Fortschritt eines Mitglieds in einem Projekt. Mit `detail` zusätzlich Rang, Abzeichen und Skills je Thema
 * (zuletzt abgeschlossen, wartet auf Genehmigung); fällt davon etwas aus, bleibt der Rest stehen.
 */
export async function fetchProjectProgress(cfg: SkilltreeConfig, project: SkilltreeProject, username: string, fetcher: Fetcher = fetch, opts: { detail?: boolean } = {}): Promise<ProjectProgress> {
  const base = { projectId: project.projectId, name: project.name, areaId: project.areaId }
  const api = `${cfg.url}/api/projects/${encodeURIComponent(project.projectId)}`
  try {
    const token = await skilltreeToken(cfg, project, username, fetcher)
    const sum = Summary.parse(await getJson(fetcher, `${api}/summary`, token))
    const subjects = sum.subjects.filter(x => x.subject)
    const out: ProjectProgress = {
      ...base,
      level: sum.skillsLevel,
      totalLevels: sum.totalLevels,
      points: sum.points,
      totalPoints: sum.totalPoints,
      subjects: subjects.map(x => ({ name: x.subject, points: x.points, totalPoints: x.totalPoints, skillsAchieved: null, totalSkills: null })),
      rank: null,
      badges: null,
      recent: null,
      pending: null,
      error: null,
    }
    if (!opts.detail) return out
    const withId = subjects.filter(x => x.subjectId).slice(0, MAX_SUBJECTS)
    const [rank, badges, ...details] = await Promise.allSettled([
      getJson(fetcher, `${api}/rank`, token),
      getJson(fetcher, `${api}/badges/summary`, token),
      ...withId.map(x => getJson(fetcher, `${api}/subjects/${encodeURIComponent(x.subjectId)}/summary`, token)),
    ])
    if (rank.status === 'fulfilled') {
      const r = Rank.safeParse(rank.value)
      if (r.success && !r.data.optedOut && r.data.position && r.data.numUsers) out.rank = { position: r.data.position, of: r.data.numUsers }
    }
    if (badges.status === 'fulfilled') {
      out.badges = Badges.parse(badges.value).filter(b => b.badge)
        .map(b => ({ id: b.badgeId, name: b.badge, achieved: b.badgeAchieved, achievedOn: b.dateAchieved, skillsAchieved: b.numSkillsAchieved, totalSkills: b.numTotalSkills }))
        // erreichte zuerst (neueste oben), dann die offenen nach Fortschritt
        .sort((a, b) => Number(b.achieved) - Number(a.achieved)
          || (b.achievedOn ?? '').localeCompare(a.achievedOn ?? '')
          || (b.totalSkills ? b.skillsAchieved / b.totalSkills : 0) - (a.totalSkills ? a.skillsAchieved / a.totalSkills : 0))
    }
    const okDetails = details.every(d => d.status === 'fulfilled')
    const recent: NonNullable<ProjectProgress['recent']> = []
    const pending: NonNullable<ProjectProgress['pending']> = []
    details.forEach((d, i) => {
      if (d.status !== 'fulfilled') return
      const subject = withId[i]!
      const det = SubjectDetail.safeParse(d.value)
      if (!det.success) return
      const row = out.subjects[subjects.indexOf(subject)]
      if (row) Object.assign(row, { skillsAchieved: det.data.skillsAchieved, totalSkills: det.data.totalSkills })
      for (const sk of flattenSkills(det.data.skills)) {
        if (sk.achievedOn) recent.push({ name: sk.skill, subject: subject.subject, achievedOn: sk.achievedOn })
        // requestedOn bleibt im LMS auch nach der Genehmigung stehen → nur offen, wenn weder erreicht, voll noch genehmigt
        else if (sk.selfReporting?.requestedOn && !sk.selfReporting.rejectedOn && !sk.selfReporting.approved && !skillFull(sk)) {
          pending.push({ name: sk.skill, subject: subject.subject, requestedOn: sk.selfReporting.requestedOn })
        }
      }
    })
    if (okDetails || recent.length) out.recent = recent.sort((a, b) => b.achievedOn.localeCompare(a.achievedOn)).slice(0, RECENT)
    if (okDetails || pending.length) out.pending = pending
    const failed = [rank, badges, ...details].filter(d => d.status === 'rejected') as PromiseRejectedResult[]
    if (failed.length) console.error('[skilltree] Details teilweise nicht abrufbar:', failed.map(f => f.reason instanceof Error ? f.reason.message : f.reason).join('; '))
    return out
  }
  catch (e) {
    console.error('[skilltree]', e instanceof Error ? e.message : e)
    return { ...base, level: 0, totalLevels: 0, points: 0, totalPoints: 0, subjects: [], rank: null, badges: null, recent: null, pending: null, error: 'Skilltree gerade nicht erreichbar.' }
  }
}

async function progressFor(cfg: SkilltreeConfig, memberId: number, username: string, fetcher: Fetcher, now: number) {
  const hit = progressCache.get(memberId)
  if (hit && now - hit.at < PROGRESS_TTL_MS) return hit
  const data = await Promise.all(usable(cfg).map(p => fetchProjectProgress(cfg, p, username, fetcher, { detail: true })))
  const entry = { at: now, data, error: data.length && data.every(d => d.error) ? 'Der Skilltree ist gerade nicht erreichbar.' : null }
  // Ganz fehlgeschlagen: nicht 5 Minuten lang merken
  if (!entry.error) progressCache.set(memberId, entry)
  return entry
}

/* ---------- Profil und Konto ---------- */

/**
 * Profil › Ausbildungen: Skilltree-Fortschritt eines Mitglieds. `showUsername` nur für die Person selbst und für
 * Superuser (der Login im LMS ist die E-Mail-Adresse).
 */
export async function memberSkilltree(db: Db, env: SkilltreeEnv, memberId: number, opts: { showUsername: boolean, isSelf: boolean }, fetcher: Fetcher = fetch, now = Date.now()) {
  const cfg = await loadSkilltree(db, env)
  if (!isReady(cfg)) return { enabled: false as const, url: cfg.url }
  const [link] = await db.select().from(s.skilltreeLink).where(eq(s.skilltreeLink.memberId, memberId))
  const areaColor = new Map((await db.select({ id: s.area.id, color: s.area.color }).from(s.area)).map(a => [a.id, a.color]))
  const state = !link ? 'none' as const : link.confirmedAt ? 'linked' as const : 'pending' as const
  const base = {
    enabled: true as const,
    url: cfg.url,
    state,
    isSelf: opts.isSelf,
    username: link && opts.showUsername ? link.username : null,
  }
  if (state !== 'linked') return { ...base, projects: [], fetchedAt: null, error: null }
  const res = await progressFor(cfg, memberId, link!.username, fetcher, now)
  return {
    ...base,
    projects: res.data.map(p => ({ ...p, color: p.areaId ? areaColor.get(p.areaId) ?? null : null })),
    fetchedAt: new Date(res.at),
    error: res.error,
  }
}

/**
 * 05.2 › Lernansicht: Welche Projekte kann das Mitglied eingebettet öffnen (offizielle „Skills Display“ des LMS)?
 * Nur mit bestätigter Verknüpfung.
 */
export async function skilltreeDisplay(db: Db, env: SkilltreeEnv, memberId: number) {
  const cfg = await loadSkilltree(db, env)
  if (!isReady(cfg)) return { enabled: false as const, url: cfg.url, state: 'none' as const, projects: [] }
  const [link] = await db.select().from(s.skilltreeLink).where(eq(s.skilltreeLink.memberId, memberId))
  const state = !link ? 'none' as const : link.confirmedAt ? 'linked' as const : 'pending' as const
  const areaColor = new Map((await db.select({ id: s.area.id, color: s.area.color }).from(s.area)).map(a => [a.id, a.color]))
  return {
    enabled: true as const,
    url: cfg.url,
    state,
    projects: state === 'linked'
      ? usable(cfg).map(p => ({ projectId: p.projectId, name: p.name, color: p.areaId ? areaColor.get(p.areaId) ?? null : null }))
      : [],
  }
}

/**
 * Token für die eingebettete Lernansicht: nur für das eigene, bestätigte Konto und ein eingerichtetes Projekt.
 * SkillTree gibt so einem Token keine Rechte über das eigene Konto in diesem Projekt hinaus.
 */
export async function skilltreeDisplayToken(db: Db, env: SkilltreeEnv, memberId: number, projectId: string, fetcher: Fetcher = fetch) {
  const cfg = await loadSkilltree(db, env)
  if (!isReady(cfg)) throw new ServiceError('Die Skilltree-Anbindung ist nicht eingerichtet.', 404)
  const project = usable(cfg).find(p => p.projectId === projectId)
  if (!project) throw new ServiceError('Dieses Skilltree-Projekt ist im Portal nicht eingerichtet.', 404)
  const [link] = await db.select().from(s.skilltreeLink).where(and(eq(s.skilltreeLink.memberId, memberId), isNotNull(s.skilltreeLink.confirmedAt)))
  if (!link) throw new ServiceError('Dein Skilltree-Konto ist noch nicht verknüpft.', 403)
  try {
    return { access_token: await skilltreeToken(cfg, project, link.username, fetcher) }
  }
  catch (e) {
    console.error('[skilltree] Token für Lernansicht:', e instanceof Error ? e.message : e)
    throw new ServiceError('Der Skilltree ist gerade nicht erreichbar.', 502)
  }
}

/** Kontoseite: eigener Stand */
export async function mySkilltree(db: Db, env: SkilltreeEnv, memberId: number) {
  const cfg = await loadSkilltree(db, env)
  const [link] = await db.select().from(s.skilltreeLink).where(eq(s.skilltreeLink.memberId, memberId))
  let confirmedBy: string | null = null
  if (link?.confirmedById) {
    const [m] = await db.select({ c: s.member.callsign }).from(s.member).where(eq(s.member.id, link.confirmedById))
    confirmedBy = m?.c ?? null
  }
  return {
    available: isReady(cfg),
    url: cfg.url,
    link: link ? { username: link.username, requestedAt: link.requestedAt, confirmedAt: link.confirmedAt, confirmedBy } : null,
  }
}

/** Mitglied fragt die Verknüpfung mit seinem Skilltree-Benutzernamen an (ersetzt eine offene Anfrage) */
export async function requestSkilltreeLink(db: Db, env: SkilltreeEnv, memberId: number, rawUsername: string) {
  const cfg = await loadSkilltree(db, env)
  if (!isReady(cfg)) throw new ServiceError('Die Skilltree-Anbindung ist noch nicht eingerichtet.', 409)
  const username = normalizeUsername(rawUsername)
  if (!USERNAME.test(username)) throw new ServiceError('Bitte gib die E-Mail-Adresse ein, mit der du dich im Skilltree anmeldest (ohne Leerzeichen).', 400)
  const [mine] = await db.select().from(s.skilltreeLink).where(eq(s.skilltreeLink.memberId, memberId))
  if (mine?.confirmedAt) throw new ServiceError('Dein Konto ist schon verknüpft. Löse die Verknüpfung zuerst.', 409)
  const [taken] = await db.select({ memberId: s.skilltreeLink.memberId }).from(s.skilltreeLink)
    .where(and(eq(s.skilltreeLink.username, username), ne(s.skilltreeLink.memberId, memberId)))
  if (taken) throw new ServiceError('Dieses Skilltree-Konto ist schon mit jemand anderem verknüpft oder angefragt. Melde dich bei einem Ausbilder.', 409)
  await db.insert(s.skilltreeLink).values({ memberId, username, requestedAt: new Date() })
    .onDuplicateKeyUpdate({ set: { username, requestedAt: new Date(), confirmedAt: null, confirmedById: null } })
  await db.insert(s.auditLog).values({ actorId: memberId, action: 'skilltree.request', entity: 'member', entityId: String(memberId), data: { username } })
  return { ok: true }
}

/** Mitglied zieht die Anfrage zurück oder löst die Verknüpfung */
export async function removeOwnSkilltreeLink(db: Db, memberId: number) {
  await db.delete(s.skilltreeLink).where(eq(s.skilltreeLink.memberId, memberId))
  forgetSkilltreeCache(memberId)
  await db.insert(s.auditLog).values({ actorId: memberId, action: 'skilltree.unlink', entity: 'member', entityId: String(memberId), data: { by: 'self' } })
  return { ok: true }
}

/* ---------- Adminpanel › Verbindungen › Skilltree ---------- */

export function publicSkilltreeSettings(stored: StoredSkilltree, env: SkilltreeEnv) {
  const cfg = effectiveSkilltree(stored, env)
  return {
    enabled: cfg.enabled,
    url: cfg.url,
    urlFromEnv: !stored.url,
    projects: stored.projects.map((p, i) => ({
      projectId: p.projectId,
      name: p.name,
      areaId: p.areaId,
      secretState: !p.secretBox ? 'missing' as const : cfg.projects[i]!.secret ? 'stored' as const : 'unreadable' as const,
    })),
    ready: isReady(cfg),
  }
}

export async function skilltreeAdminData(db: Db, env: SkilltreeEnv) {
  const stored = await loadStoredSkilltree(db)
  const rows = await db.select({
    memberId: s.skilltreeLink.memberId,
    callsign: s.member.callsign,
    username: s.skilltreeLink.username,
    requestedAt: s.skilltreeLink.requestedAt,
    confirmedAt: s.skilltreeLink.confirmedAt,
    confirmedById: s.skilltreeLink.confirmedById,
  }).from(s.skilltreeLink).innerJoin(s.member, eq(s.member.id, s.skilltreeLink.memberId)).orderBy(asc(s.member.callsign))
  const names = new Map((await db.select({ id: s.member.id, c: s.member.callsign }).from(s.member)).map(m => [m.id, m.c]))
  const areas = await db.select({ id: s.area.id, name: s.area.name, color: s.area.color }).from(s.area).orderBy(asc(s.area.sort), asc(s.area.name))
  return {
    settings: publicSkilltreeSettings(stored, env),
    areas,
    requests: rows.filter(r => !r.confirmedAt).map(r => ({ memberId: r.memberId, callsign: r.callsign, username: r.username, requestedAt: r.requestedAt })),
    links: rows.filter(r => r.confirmedAt).map(r => ({ memberId: r.memberId, callsign: r.callsign, username: r.username, confirmedAt: r.confirmedAt, confirmedBy: r.confirmedById ? names.get(r.confirmedById) ?? null : null })),
  }
}

export interface SkilltreeSettingsInput {
  enabled: boolean
  url: string
  projects: { projectId: string, name: string, areaId: number | null, /** undefined = unverändert, '' = löschen */ secret?: string }[]
}

/** Nur mit „Skilltree verwalten“ (Superuser haben jedes Recht): Adresse, Schalter, Projekte mit Secrets */
export async function saveSkilltreeSettings(db: Db, actor: { id: number, permissions: readonly string[] }, input: SkilltreeSettingsInput, secretKey: string) {
  if (!actor.permissions.includes('skilltree.manage')) throw new ServiceError('Die Skilltree-Anbindung richtet nur ein, wer „Skilltree verwalten“ hat.', 403)
  const stored = await loadStoredSkilltree(db)
  const ids = input.projects.map(p => p.projectId.trim())
  if (ids.some(id => !id)) throw new ServiceError('Jedes Projekt braucht seine Projekt-ID aus dem Skilltree.', 400)
  if (new Set(ids).size !== ids.length) throw new ServiceError('Ein Projekt steht doppelt in der Liste.', 400)
  const url = trimUrl(input.url)
  if (url && !/^https?:\/\/[^\s/]+/.test(url)) throw new ServiceError('Die Adresse muss mit https:// beginnen.', 400)
  const projects = input.projects.map((p) => {
    const old = stored.projects.find(o => o.projectId === p.projectId.trim())
    let secretBox = old?.secretBox ?? ''
    if (p.secret !== undefined) {
      if (p.secret === '') secretBox = ''
      else {
        try {
          secretBox = encryptSecret(secretKey, p.secret.trim())
        }
        catch (e) {
          throw new ServiceError(e instanceof Error ? e.message : 'Das Secret lässt sich nicht verschlüsselt speichern.', 400)
        }
      }
    }
    return { projectId: p.projectId.trim(), name: p.name.trim(), areaId: p.areaId, secretBox }
  })
  const next: StoredSkilltree = { enabled: input.enabled, url, projects }
  await db.insert(s.setting).values({ key: SKILLTREE_SETTING_KEY, value: next, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value: next, updatedById: actor.id } })
  await db.insert(s.auditLog).values({
    actorId: actor.id, action: 'skilltree.settings', entity: 'setting', entityId: SKILLTREE_SETTING_KEY,
    data: {
      enabled: next.enabled,
      url: next.url,
      projects: input.projects.map(p => ({ projectId: p.projectId, secret: p.secret === undefined ? 'unverändert' : p.secret ? 'neu gesetzt' : 'gelöscht' })),
    },
  })
  forgetSkilltreeCache()
  return next
}

/** Ausbilder: Anfrage bestätigen. Das Mitglied bekommt eine Systemnachricht. */
export async function confirmSkilltreeLink(db: Db, actor: { id: number, isSuperuser: boolean }, memberId: number, now = new Date()) {
  if (memberId === actor.id && !actor.isSuperuser) throw new ServiceError('Die eigene Verknüpfung bestätigt jemand anderes.', 403)
  const [link] = await db.select().from(s.skilltreeLink).where(and(eq(s.skilltreeLink.memberId, memberId), isNull(s.skilltreeLink.confirmedAt)))
  if (!link) throw new ServiceError('Diese Anfrage gibt es nicht mehr.', 404)
  await db.update(s.skilltreeLink).set({ confirmedAt: now, confirmedById: actor.id }).where(eq(s.skilltreeLink.memberId, memberId))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'skilltree.confirm', entity: 'member', entityId: String(memberId), data: { username: link.username } })
  forgetSkilltreeCache(memberId)
  await notifyMembers(db, [memberId], {
    title: 'Skilltree verknüpft',
    body: `Dein Skilltree-Konto „${link.username}“ ist jetzt mit dem Portal verknüpft. Deinen Fortschritt siehst du im Profil unter „Ausbildungen“.`,
    link: '/portal/profil?tab=ausb',
  }, now)
  return { ok: true }
}

/** Ausbilder: Anfrage ablehnen oder Verknüpfung lösen */
export async function removeSkilltreeLink(db: Db, actor: { id: number }, memberId: number) {
  const [link] = await db.select().from(s.skilltreeLink).where(eq(s.skilltreeLink.memberId, memberId))
  if (!link) throw new ServiceError('Diese Verknüpfung gibt es nicht mehr.', 404)
  await db.delete(s.skilltreeLink).where(eq(s.skilltreeLink.memberId, memberId))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: link.confirmedAt ? 'skilltree.unlink' : 'skilltree.reject', entity: 'member', entityId: String(memberId), data: { username: link.username } })
  forgetSkilltreeCache(memberId)
  return { ok: true }
}

/**
 * Vor dem Bestätigen: Was sagt der Skilltree zu diesem Benutzernamen? Punkte je Projekt helfen zu erkennen, ob das
 * Konto existiert und benutzt wird (ein unbekannter Name hat überall 0 Punkte).
 */
export async function probeSkilltreeLink(db: Db, env: SkilltreeEnv, memberId: number, fetcher: Fetcher = fetch) {
  const cfg = await loadSkilltree(db, env)
  if (!isReady(cfg)) throw new ServiceError('Die Skilltree-Anbindung ist noch nicht eingerichtet.', 409)
  const [link] = await db.select().from(s.skilltreeLink).where(eq(s.skilltreeLink.memberId, memberId))
  if (!link) throw new ServiceError('Diese Anfrage gibt es nicht mehr.', 404)
  const projects = await Promise.all(usable(cfg).map(p => fetchProjectProgress(cfg, p, link.username, fetcher)))
  return { username: link.username, projects: projects.map(p => ({ name: p.name, level: p.level, totalLevels: p.totalLevels, points: p.points, error: p.error })) }
}

/** „Skilltree verwalten“: Erreichbarkeit und je Projekt ein Token für einen Benutzernamen (Standard: eigene Verknüpfung) */
export async function testSkilltree(db: Db, env: SkilltreeEnv, actorId: number, rawUsername: string | undefined, fetcher: Fetcher = fetch) {
  const cfg = await loadSkilltree(db, env)
  if (!cfg.url) throw new ServiceError('Es ist keine Adresse eingetragen.', 400)
  let status: string
  try {
    const res = await call(fetcher, `${cfg.url}/public/status`)
    status = res.ok ? 'erreichbar' : `HTTP ${res.status}`
  }
  catch (e) {
    status = `nicht erreichbar (${e instanceof Error ? e.message : 'Fehler'})`
  }
  let username = rawUsername ? normalizeUsername(rawUsername) : ''
  if (!username) {
    const [own] = await db.select({ u: s.skilltreeLink.username }).from(s.skilltreeLink).where(and(eq(s.skilltreeLink.memberId, actorId), isNotNull(s.skilltreeLink.confirmedAt)))
    username = own?.u ?? ''
  }
  const projects = await Promise.all(cfg.projects.map(async (p) => {
    if (!p.secret) return { projectId: p.projectId, ok: false, message: 'Secret fehlt' }
    if (!username) return { projectId: p.projectId, ok: false, message: 'Für den Token-Test einen Benutzernamen angeben' }
    try {
      tokenCache.delete(`${cfg.url}|${p.projectId}|${username}`)
      await skilltreeToken(cfg, p, username, fetcher)
      const prog = await fetchProjectProgress(cfg, p, username, fetcher)
      return { projectId: p.projectId, ok: !prog.error, message: prog.error ?? `Token ok · ${prog.points} Punkte · Level ${prog.level}` }
    }
    catch (e) {
      return { projectId: p.projectId, ok: false, message: e instanceof Error ? e.message : 'Fehler' }
    }
  }))
  return { status, username, projects }
}

/* ---------- Phase 3: Meilensteine aus dem Skilltree ---------- */

export interface SkilltreeCatalog {
  projectId: string
  name: string
  areaId: number | null
  badges: { id: string, name: string }[]
  skills: { id: string, name: string, subject: string }[]
  error: string | null
}

/**
 * Abzeichen und Skills je Projekt zum Zuordnen im Ausbildungscenter. Das LMS liefert die Liste nur mit dem Token
 * eines Benutzers; Inhalt und Namen sind für alle gleich. Darum das eigene bestätigte Konto, sonst irgendein bestätigtes.
 */
export async function skilltreeCatalog(db: Db, env: SkilltreeEnv, memberId: number, fetcher: Fetcher = fetch): Promise<{ projects: SkilltreeCatalog[] }> {
  const cfg = await loadSkilltree(db, env)
  if (!isReady(cfg)) throw new ServiceError('Die Skilltree-Anbindung ist nicht eingerichtet.', 409)
  const links = await db.select({ memberId: s.skilltreeLink.memberId, username: s.skilltreeLink.username }).from(s.skilltreeLink)
    .where(isNotNull(s.skilltreeLink.confirmedAt)).orderBy(asc(s.skilltreeLink.confirmedAt))
  const link = links.find(l => l.memberId === memberId) ?? links[0]
  if (!link) throw new ServiceError('Für die Liste aus dem Skilltree braucht es mindestens ein bestätigtes, verknüpftes Konto.', 409)
  const projects = await Promise.all(usable(cfg).map(async (p): Promise<SkilltreeCatalog> => {
    const base = { projectId: p.projectId, name: p.name, areaId: p.areaId }
    const api = `${cfg.url}/api/projects/${encodeURIComponent(p.projectId)}`
    try {
      const token = await skilltreeToken(cfg, p, link.username, fetcher)
      const [sum, badges] = await Promise.all([getJson(fetcher, `${api}/summary`, token), getJson(fetcher, `${api}/badges/summary`, token)])
      const subjects = Summary.parse(sum).subjects.filter(x => x.subjectId && x.subject).slice(0, MAX_SUBJECTS)
      const details = await Promise.all(subjects.map(x => getJson(fetcher, `${api}/subjects/${encodeURIComponent(x.subjectId)}/summary`, token)))
      const skills = details.flatMap((d, i) => {
        const det = SubjectDetail.safeParse(d)
        return det.success ? flattenSkills(det.data.skills).filter(k => k.skillId).map(k => ({ id: k.skillId, name: k.skill, subject: subjects[i]!.subject })) : []
      })
      return {
        ...base,
        badges: Badges.parse(badges).filter(b => b.badgeId && b.badge && !b.global).map(b => ({ id: b.badgeId, name: b.badge })),
        skills,
        error: null,
      }
    }
    catch (e) {
      console.error('[skilltree] Liste für Meilensteine:', e instanceof Error ? e.message : e)
      return { ...base, badges: [], skills: [], error: 'Skilltree gerade nicht erreichbar.' }
    }
  }))
  return { projects }
}

/* /api/projects/<p>/skills/<skillId>/summary */
const SingleSkill = z.object({ achievedOn: when, points: num, totalPoints: num })

/**
 * Stand eines Abzeichens/Skills im LMS: Erreicht-Datum (ISO, null = offen), bei Skills dazu die Punkte. `known` false:
 * Das LMS kennt den Skill bzw. das Abzeichen (nicht mehr), etwa nach einem Umbau – dann gilt er als offen.
 */
export interface LmsItemState { at: string | null, points: number | null, totalPoints: number | null, known: boolean }

/** Stand von Abzeichen und Skills für einen Benutzer, Schlüssel `art:ID` (badge:… / skill:…) */
async function lmsItemStates(cfg: SkilltreeConfig, project: SkilltreeProject, username: string, items: { kind: 'badge' | 'skill', ref: string }[], fetcher: Fetcher): Promise<Map<string, LmsItemState>> {
  const api = `${cfg.url}/api/projects/${encodeURIComponent(project.projectId)}`
  const token = await skilltreeToken(cfg, project, username, fetcher)
  const out = new Map<string, LmsItemState>()
  if (items.some(i => i.kind === 'badge')) {
    const badges = Badges.parse(await getJson(fetcher, `${api}/badges/summary`, token))
    for (const i of items.filter(x => x.kind === 'badge')) {
      const b = badges.find(x => x.badgeId === i.ref)
      out.set(`badge:${i.ref}`, { at: b?.badgeAchieved ? b.dateAchieved ?? new Date().toISOString() : null, points: null, totalPoints: null, known: !!b })
    }
  }
  for (const i of items.filter(x => x.kind === 'skill')) {
    let raw: unknown
    try {
      raw = await getJson(fetcher, `${api}/skills/${encodeURIComponent(i.ref)}/summary`, token)
    }
    catch (e) {
      // SkillTree antwortet auf einen unbekannten Skill mit 404 (SkillNotFound); alles andere ist ein echter Fehler
      if (e instanceof SkilltreeHttpError && e.status === 404) {
        out.set(`skill:${i.ref}`, { at: null, points: null, totalPoints: null, known: false })
        continue
      }
      throw e
    }
    const sk = SingleSkill.safeParse(raw)
    // volle Punkte ohne Datum (kommt im LMS vor) zählt als erreicht, Datum dann heute
    out.set(`skill:${i.ref}`, !sk.success
      ? { at: null, points: null, totalPoints: null, known: true }
      : { at: sk.data.achievedOn ?? (skillFull(sk.data) ? new Date().toISOString() : null), points: sk.data.points, totalPoints: sk.data.totalPoints, known: true })
  }
  return out
}

/** Erreicht-Datum (ISO) eines Abzeichens oder Skills für einen Benutzer; null = noch nicht erreicht */
async function achievedOn(cfg: SkilltreeConfig, project: SkilltreeProject, username: string, items: { kind: 'badge' | 'skill', ref: string }[], fetcher: Fetcher): Promise<Map<string, string | null>> {
  const states = await lmsItemStates(cfg, project, username, items, fetcher)
  return new Map([...states].map(([k, v]) => [k, v.at]))
}

export interface MilestoneAward { memberId: number, milestoneId: number, achievedOn: string, lmsName: string }

/**
 * Welche Meilensteine mit Skilltree-Bezug haben verknüpfte Mitglieder im LMS erreicht, aber im Portal noch nicht?
 * Nur lesen; das Abhaken übernimmt `awardSkilltreeMilestones` (training.ts). Fehler je Mitglied/Projekt werden
 * gezählt, der Rest läuft weiter.
 */
/** Im LMS erreichter Skill/Abzeichen, den eine bedingte Freigabe direkt abfragt (WUN-52) */
export interface LmsAchievement { memberId: number, projectId: string, kind: 'badge' | 'skill', ref: string, achievedOn: string }

export async function findSkilltreeMilestones(db: Db, env: SkilltreeEnv, fetcher: Fetcher = fetch): Promise<{ awards: MilestoneAward[], achievements: LmsAchievement[], checked: number, errors: number }> {
  const cfg = await loadSkilltree(db, env)
  if (!isReady(cfg)) return { awards: [], achievements: [], checked: 0, errors: 0 }
  const mapped = (await db.select({ id: s.milestone.id, projectId: s.milestone.lmsProjectId, kind: s.milestone.lmsKind, ref: s.milestone.lmsRef, name: s.milestone.lmsName })
    .from(s.milestone).where(and(isNotNull(s.milestone.lmsProjectId), isNotNull(s.milestone.lmsKind), isNotNull(s.milestone.lmsRef))))
    .map(m => ({ id: m.id, projectId: m.projectId!, kind: m.kind!, ref: m.ref!, name: m.name ?? m.ref! }))
  // Skills/Abzeichen, die bedingte Freigaben direkt als Bedingung nutzen (ohne Meilenstein)
  const condRows = await db.selectDistinct({ projectId: s.unlockRuleCondition.lmsProjectId, kind: s.unlockRuleCondition.lmsKind, ref: s.unlockRuleCondition.lmsRef })
    .from(s.unlockRuleCondition).where(and(eq(s.unlockRuleCondition.kind, 'lms'), isNotNull(s.unlockRuleCondition.lmsProjectId), isNotNull(s.unlockRuleCondition.lmsKind), isNotNull(s.unlockRuleCondition.lmsRef)))
  const direct = condRows.map(c => ({ projectId: c.projectId!, kind: c.kind!, ref: c.ref! }))
  if (!mapped.length && !direct.length) return { awards: [], achievements: [], checked: 0, errors: 0 }
  const links = await db.select({ memberId: s.skilltreeLink.memberId, username: s.skilltreeLink.username }).from(s.skilltreeLink)
    .innerJoin(s.member, eq(s.member.id, s.skilltreeLink.memberId))
    .where(and(isNotNull(s.skilltreeLink.confirmedAt), isNull(s.member.dischargedOn)))
  const have = new Set((await db.select({ m: s.memberMilestone.memberId, ms: s.memberMilestone.milestoneId }).from(s.memberMilestone)).map(x => `${x.m}:${x.ms}`))
  const haveLms = new Set(direct.length
    ? (await db.select().from(s.memberLmsAchievement)).map(x => `${x.memberId}|${x.lmsProjectId}|${x.lmsKind}:${x.lmsRef}`)
    : [])
  const awards: MilestoneAward[] = []
  const achievements: LmsAchievement[] = []
  let checked = 0
  let errors = 0
  for (const project of usable(cfg)) {
    const inProject = mapped.filter(m => m.projectId === project.projectId)
    const directIn = direct.filter(d => d.projectId === project.projectId)
    if (!inProject.length && !directIn.length) continue
    for (const link of links) {
      const open = inProject.filter(m => !have.has(`${link.memberId}:${m.id}`))
      const openDirect = directIn.filter(d => !haveLms.has(`${link.memberId}|${project.projectId}|${d.kind}:${d.ref}`))
      if (!open.length && !openDirect.length) continue
      checked++
      try {
        // Jeder Skill nur einmal abfragen, auch wenn Meilenstein und Bedingung denselben nutzen
        const items = [...new Map([...open, ...openDirect].map(i => [`${i.kind}:${i.ref}`, { kind: i.kind, ref: i.ref }])).values()]
        const got = await achievedOn(cfg, project, link.username, items, fetcher)
        for (const m of open) {
          const at = got.get(`${m.kind}:${m.ref}`)
          if (at) awards.push({ memberId: link.memberId, milestoneId: m.id, achievedOn: at, lmsName: m.name })
        }
        for (const d of openDirect) {
          const at = got.get(`${d.kind}:${d.ref}`)
          if (at) achievements.push({ memberId: link.memberId, projectId: project.projectId, kind: d.kind, ref: d.ref, achievedOn: at })
        }
      }
      catch (e) {
        errors++
        console.error(`[skilltree] Meilensteine für Mitglied ${link.memberId} in ${project.projectId}:`, e instanceof Error ? e.message : e)
      }
    }
  }
  return { awards, achievements, checked, errors }
}

/** Ein im Portal genutzter Skill/Abzeichen mit dem Stand eines Mitglieds (BUG-31: „Skills prüfen“) */
export interface LmsItemCheck {
  projectId: string
  project: string
  kind: 'badge' | 'skill'
  ref: string
  name: string
  /** Wofür das Portal ihn nutzt: „Freigabe-Regel“ und/oder „Meilenstein „…““ */
  uses: string[]
  /** Antwort des LMS; null bei Fehler */
  lms: LmsItemState | null
  error: string | null
  /** Im Portal schon gemerkt (Tag) – für Regeln bzw. abgehakter Meilenstein */
  stored: string | null
}

/**
 * Für ein Mitglied alle Skills/Abzeichen abfragen, die das Portal nutzt (Meilensteine mit Skilltree-Bezug und
 * Bedingungen bedingter Freigaben), auch schon gemerkte. Liefert dazu, was neu einzutragen ist (wie der Job).
 */
export async function checkSkilltreeItems(db: Db, env: SkilltreeEnv, memberId: number, fetcher: Fetcher = fetch) {
  const cfg = await loadSkilltree(db, env)
  if (!isReady(cfg)) throw new ServiceError('Die Skilltree-Anbindung ist nicht eingerichtet.', 400)
  const [link] = await db.select().from(s.skilltreeLink).where(eq(s.skilltreeLink.memberId, memberId))
  if (!link?.confirmedAt) throw new ServiceError('Dieses Mitglied hat kein bestätigt verknüpftes Skilltree-Konto.', 409)
  const milestones = await db.select({ id: s.milestone.id, name: s.milestone.name, projectId: s.milestone.lmsProjectId, kind: s.milestone.lmsKind, ref: s.milestone.lmsRef, lmsName: s.milestone.lmsName })
    .from(s.milestone).where(and(isNotNull(s.milestone.lmsProjectId), isNotNull(s.milestone.lmsKind), isNotNull(s.milestone.lmsRef)))
  const conds = await db.selectDistinct({ projectId: s.unlockRuleCondition.lmsProjectId, kind: s.unlockRuleCondition.lmsKind, ref: s.unlockRuleCondition.lmsRef, name: s.unlockRuleCondition.lmsName })
    .from(s.unlockRuleCondition).where(and(eq(s.unlockRuleCondition.kind, 'lms'), isNotNull(s.unlockRuleCondition.lmsProjectId), isNotNull(s.unlockRuleCondition.lmsKind), isNotNull(s.unlockRuleCondition.lmsRef)))
  const doneMs = new Map((await db.select({ id: s.memberMilestone.milestoneId, on: s.memberMilestone.achievedOn }).from(s.memberMilestone)
    .where(eq(s.memberMilestone.memberId, memberId))).map(x => [x.id, String(x.on)]))
  const doneLms = new Map((await db.select().from(s.memberLmsAchievement).where(eq(s.memberLmsAchievement.memberId, memberId)))
    .map(x => [`${x.lmsProjectId}|${x.lmsKind}:${x.lmsRef}`, String(x.achievedOn)]))

  const items = new Map<string, LmsItemCheck>()
  const item = (projectId: string, kind: 'badge' | 'skill', ref: string, name: string) => {
    const key = `${projectId}|${kind}:${ref}`
    let it = items.get(key)
    if (!it) {
      const p = cfg.projects.find(x => x.projectId === projectId)
      items.set(key, it = { projectId, project: p?.name || projectId, kind, ref, name: name || ref, uses: [], lms: null, error: null, stored: null })
    }
    return it
  }
  for (const c of conds) {
    const it = item(c.projectId!, c.kind!, c.ref!, c.name ?? '')
    if (!it.uses.includes('Freigabe-Regel')) it.uses.push('Freigabe-Regel')
    it.stored = doneLms.get(`${c.projectId}|${c.kind}:${c.ref}`) ?? null
  }
  for (const m of milestones) {
    const it = item(m.projectId!, m.kind!, m.ref!, m.lmsName ?? '')
    it.uses.push(`Meilenstein „${m.name}“`)
    // ein abgehakter Meilenstein zählt als gemerkt, wenn keine Regel denselben Skill nutzt
    if (!it.uses.includes('Freigabe-Regel')) it.stored = doneMs.get(m.id) ?? null
  }

  const awards: MilestoneAward[] = []
  const achievements: LmsAchievement[] = []
  const ready = new Set(usable(cfg).map(p => p.projectId))
  for (const projectId of new Set([...items.values()].map(i => i.projectId))) {
    const list = [...items.values()].filter(i => i.projectId === projectId)
    const project = usable(cfg).find(p => p.projectId === projectId)
    if (!project || !ready.has(projectId)) {
      const why = cfg.projects.some(p => p.projectId === projectId) ? 'Für dieses Projekt fehlt das Client-Secret.' : 'Dieses Projekt ist im Portal nicht (mehr) eingerichtet.'
      for (const i of list) i.error = why
      continue
    }
    try {
      const got = await lmsItemStates(cfg, project, link.username, list, fetcher)
      for (const i of list) {
        i.lms = got.get(`${i.kind}:${i.ref}`) ?? { at: null, points: null, totalPoints: null, known: false }
        if (!i.lms.at) continue
        if (i.uses.includes('Freigabe-Regel') && !doneLms.has(`${projectId}|${i.kind}:${i.ref}`)) {
          achievements.push({ memberId, projectId, kind: i.kind, ref: i.ref, achievedOn: i.lms.at })
        }
        for (const m of milestones.filter(x => x.projectId === projectId && x.kind === i.kind && x.ref === i.ref && !doneMs.has(x.id))) {
          awards.push({ memberId, milestoneId: m.id, achievedOn: i.lms.at, lmsName: m.lmsName ?? m.ref! })
        }
      }
    }
    catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      for (const i of list) i.error = `Skilltree nicht abrufbar: ${msg}`
    }
  }
  const milestoneRefs = new Map(milestones.map(m => [m.id, `${m.projectId}|${m.kind}:${m.ref}`]))
  return { username: link.username, items: [...items.values()], awards, achievements, milestoneRefs }
}

/** Im Portal eingetragener Skill/Abzeichen, den das LMS nicht mehr als erreicht meldet */
export interface LmsRevocation {
  memberId: number
  projectId: string
  kind: 'badge' | 'skill'
  ref: string
  name: string
  /** für Freigabe-Regeln gemerkt (member_lms_achievement) */
  rule: boolean
  /** vom Skilltree abgehakte Meilensteine mit diesem Skill */
  milestoneIds: number[]
}

/**
 * Rücknahme-Prüfung: Für alle bestätigt verknüpften Konten die schon eingetragenen Skills/Abzeichen erneut im LMS
 * abfragen. Zurückgenommen gilt nur, was das LMS sauber als offen meldet und noch kennt; ein Skill, den das LMS nicht
 * (mehr) kennt, landet unter `unknown` (Hinweis statt Rücknahme). Nur lesen; das Austragen macht `revokeLmsItems`.
 */
export async function findSkilltreeRevocations(db: Db, env: SkilltreeEnv, fetcher: Fetcher = fetch) {
  const none = { revocations: [] as LmsRevocation[], unknown: [] as { projectId: string, kind: 'badge' | 'skill', ref: string, name: string }[], checked: 0, items: 0, errors: 0 }
  const cfg = await loadSkilltree(db, env)
  if (!isReady(cfg)) return none
  const links = await db.select({ memberId: s.skilltreeLink.memberId, username: s.skilltreeLink.username }).from(s.skilltreeLink)
    .innerJoin(s.member, eq(s.member.id, s.skilltreeLink.memberId))
    .where(and(isNotNull(s.skilltreeLink.confirmedAt), isNull(s.member.dischargedOn)))
  if (!links.length) return none
  // für Regeln gemerkt – nur, was eine Regel noch nutzt
  const used = new Set((await db.selectDistinct({ p: s.unlockRuleCondition.lmsProjectId, k: s.unlockRuleCondition.lmsKind, r: s.unlockRuleCondition.lmsRef })
    .from(s.unlockRuleCondition).where(eq(s.unlockRuleCondition.kind, 'lms'))).map(c => `${c.p}|${c.k}:${c.r}`))
  const names = new Map((await db.selectDistinct({ p: s.unlockRuleCondition.lmsProjectId, k: s.unlockRuleCondition.lmsKind, r: s.unlockRuleCondition.lmsRef, n: s.unlockRuleCondition.lmsName })
    .from(s.unlockRuleCondition).where(eq(s.unlockRuleCondition.kind, 'lms'))).map(c => [`${c.p}|${c.k}:${c.r}`, c.n ?? c.r ?? '']))
  const stored = (await db.select().from(s.memberLmsAchievement))
    .filter(x => used.has(`${x.lmsProjectId}|${x.lmsKind}:${x.lmsRef}`))
  // vom Skilltree abgehakte Meilensteine (nicht von Hand: byId leer, Notiz „Skilltree: …“)
  const msDone = await db.select({ memberId: s.memberMilestone.memberId, id: s.milestone.id, projectId: s.milestone.lmsProjectId, kind: s.milestone.lmsKind, ref: s.milestone.lmsRef, name: s.milestone.lmsName })
    .from(s.memberMilestone).innerJoin(s.milestone, eq(s.milestone.id, s.memberMilestone.milestoneId))
    .where(and(isNotNull(s.milestone.lmsProjectId), isNotNull(s.milestone.lmsKind), isNotNull(s.milestone.lmsRef), isNull(s.memberMilestone.byId), like(s.memberMilestone.note, 'Skilltree:%')))

  const out = { ...none, revocations: [] as LmsRevocation[], unknown: [] as typeof none.unknown }
  const unknown = new Map<string, typeof none.unknown[number]>()
  for (const project of usable(cfg)) {
    for (const link of links) {
      const mine = new Map<string, LmsRevocation>()
      const entry = (kind: 'badge' | 'skill', ref: string, name: string) => {
        const key = `${kind}:${ref}`
        let e = mine.get(key)
        if (!e) mine.set(key, e = { memberId: link.memberId, projectId: project.projectId, kind, ref, name, rule: false, milestoneIds: [] })
        return e
      }
      for (const x of stored.filter(y => y.memberId === link.memberId && y.lmsProjectId === project.projectId)) {
        entry(x.lmsKind, x.lmsRef, names.get(`${x.lmsProjectId}|${x.lmsKind}:${x.lmsRef}`) || x.lmsRef).rule = true
      }
      for (const m of msDone.filter(y => y.memberId === link.memberId && y.projectId === project.projectId)) {
        entry(m.kind!, m.ref!, m.name || m.ref!).milestoneIds.push(m.id)
      }
      if (!mine.size) continue
      out.checked++
      out.items += mine.size
      try {
        const got = await lmsItemStates(cfg, project, link.username, [...mine.values()], fetcher)
        for (const [key, e] of mine) {
          const st = got.get(key)
          if (!st || st.at) continue
          if (!st.known) {
            unknown.set(`${project.projectId}|${key}`, { projectId: project.projectId, kind: e.kind, ref: e.ref, name: e.name })
            continue
          }
          out.revocations.push(e)
        }
      }
      catch (e) {
        out.errors++
        console.error(`[skilltree] Rücknahme-Prüfung für Mitglied ${link.memberId} in ${project.projectId}:`, e instanceof Error ? e.message : e)
      }
    }
  }
  out.unknown = [...unknown.values()]
  return out
}
