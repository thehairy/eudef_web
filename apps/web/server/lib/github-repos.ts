/**
 * Entwicklerportal › GitHub › Repositories: Das Portal-Repo kommt fest aus NUXT_GITHUB_REPO (steuert den Deploy),
 * nur sein Thema ist hier änderbar. Weitere Repos (Mods, Server-Skripte …) trägt ein Superuser ein: Repo, Thema mit
 * Farbe, Quelle (gemergte PRs oder Commits auf dem Hauptzweig), Release-Zweig (live = dort angekommen; leer = live beim
 * Merge), Eingang mit Vorschlag für Bereich und Sichtbarkeit, optional ein eigenes Token (verschlüsselt gespeichert).
 * Öffentliche Repos anderer Nutzer liest jedes Token; ein eigenes braucht es nur für fremde private Repos.
 */
import { and, asc, eq, ne, schema as s } from '@eudef/db'
import {
  CHANGELOG_LIMITS, CHANGELOG_VISIBILITY, GITHUB_THEME_COLORS, type GithubThemeColor, isBranchName, isGithubThemeColor,
  parseGithubRepo, PORTAL_REPO_KEY, PORTAL_REPO_THEME,
} from '@eudef/domain'
import { z } from 'zod'
import { checkGithubRepo, clearGithubCache, type GithubConfig, GithubError, type RepoCheck } from './github.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { decryptSecret, encryptSecret, hasSecretKey } from './secret-box.ts'

const PORTAL_THEME_KEY = 'github.portalTheme'
/** Erster Eingang eines neuen Repos: Änderungen der letzten 7 Tage */
const INBOX_FIRST_DAYS = 7

type RepoRow = typeof s.githubRepo.$inferSelect

/** Ein Repo, wie es Listen, Filter und Chips brauchen; key = „portal“ oder die ID als Text */
export interface RepoView {
  key: string
  id: number | null
  repo: string
  url: string
  theme: string
  color: GithubThemeColor
  source: 'pulls' | 'commits'
  branch: string
  /** Release-Zweig; leer = live, sobald gemergt */
  releaseBranch: string
  inbox: boolean
  area: string
  visibility: 'all' | 'admin' | 'superuser'
  ownToken: boolean
  /** Portal-Repo: nur Thema und Farbe änderbar */
  fixed: boolean
}

/** Weiteres Repo samt Abfrage-Einstellungen */
export interface ExtraRepo {
  view: RepoView
  row: RepoRow
  cfg: GithubConfig
  /** Eigenes Token ließ sich nicht entschlüsseln (NUXT_SECRET_KEY geändert) */
  tokenError: string | null
}

export async function loadPortalTheme(db: Db): Promise<{ theme: string, color: GithubThemeColor }> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, PORTAL_THEME_KEY)).limit(1)
  const v = (row?.value ?? {}) as { theme?: unknown, color?: unknown }
  return {
    theme: typeof v.theme === 'string' && v.theme.trim() ? v.theme.trim().slice(0, 40) : PORTAL_REPO_THEME.theme,
    color: isGithubThemeColor(v.color) ? v.color : PORTAL_REPO_THEME.color,
  }
}

export async function portalRepoView(db: Db, base: GithubConfig): Promise<RepoView> {
  const t = await loadPortalTheme(db)
  return {
    key: PORTAL_REPO_KEY,
    id: null,
    repo: base.repo,
    url: base.repo ? `https://github.com/${base.repo}` : '',
    theme: t.theme,
    color: t.color,
    source: 'pulls',
    branch: base.branch,
    releaseBranch: base.liveBranch,
    inbox: true,
    area: '',
    visibility: 'all',
    ownToken: false,
    fixed: true,
  }
}

function rowView(r: RepoRow): RepoView {
  return {
    key: String(r.id),
    id: r.id,
    repo: r.repo,
    url: `https://github.com/${r.repo}`,
    theme: r.theme,
    color: r.color,
    source: r.source,
    branch: r.branch,
    releaseBranch: r.releaseBranch,
    inbox: r.inbox,
    area: r.area,
    visibility: r.visibility,
    ownToken: Boolean(r.token),
    fixed: false,
  }
}

/** Abfrage-Einstellungen eines weiteren Repos: eigenes Token, sonst das Portal-Token */
export function extraRepoConfig(base: GithubConfig, r: RepoRow, secretKey: string): { cfg: GithubConfig, tokenError: string | null } {
  let token = base.token
  let tokenError: string | null = null
  if (r.token) {
    try {
      token = decryptSecret(secretKey, r.token)
    }
    catch (e) {
      tokenError = (e as Error).message
    }
  }
  return { cfg: { repo: r.repo, token, branch: r.branch, liveBranch: r.releaseBranch, apiBase: base.apiBase }, tokenError }
}

export async function loadExtraRepos(db: Db, base: GithubConfig, secretKey: string): Promise<ExtraRepo[]> {
  const rows = await db.select().from(s.githubRepo).orderBy(asc(s.githubRepo.position), asc(s.githubRepo.id))
  return rows.map(r => ({ view: rowView(r), row: r, ...extraRepoConfig(base, r, secretKey) }))
}

/** Alle Repos für Listen und Chips: Portal zuerst (sofern eingerichtet), dann die weiteren */
export async function loadRepoViews(db: Db, base: GithubConfig): Promise<RepoView[]> {
  const rows = await db.select().from(s.githubRepo).orderBy(asc(s.githubRepo.position), asc(s.githubRepo.id))
  const portal = await portalRepoView(db, base)
  return [...(portal.repo ? [portal] : []), ...rows.map(rowView)]
}

/* ---------- Eingaben ---------- */

const branch = (optional: boolean) => z.string().trim().max(100).refine(v => (optional && v === '') || isBranchName(v), 'Ungültiger Zweigname')

const RepoFields = z.object({
  repo: z.string().trim().min(1, 'Repository fehlt').max(200),
  theme: z.string().trim().min(1, 'Thema fehlt').max(40),
  color: z.enum(GITHUB_THEME_COLORS),
  source: z.enum(['pulls', 'commits']),
  branch: branch(false),
  releaseBranch: branch(true),
  inbox: z.boolean(),
  area: z.string().trim().max(CHANGELOG_LIMITS.area),
  visibility: z.enum(CHANGELOG_VISIBILITY),
  /** Neues eigenes Token; leer = unverändert */
  token: z.string().trim().max(255).default(''),
  /** Eigenes Token löschen (dann gilt das Portal-Token) */
  clearToken: z.boolean().default(false),
})

export const RepoAction = z.discriminatedUnion('op', [
  z.object({ op: z.literal('create'), repo: RepoFields }),
  z.object({ op: z.literal('update'), id: z.number().int().positive(), repo: RepoFields }),
  z.object({ op: z.literal('delete'), id: z.number().int().positive() }),
  z.object({ op: z.literal('portal'), theme: z.string().trim().min(1, 'Thema fehlt').max(40), color: z.enum(GITHUB_THEME_COLORS) }),
  /** Repo und Zweige bei GitHub prüfen, ohne zu speichern (id: gespeichertes Token des Repos verwenden) */
  z.object({
    op: z.literal('check'),
    repo: z.string().trim().max(200),
    branch: branch(false),
    releaseBranch: branch(true),
    token: z.string().trim().max(255).default(''),
    id: z.number().int().positive().optional(),
  }),
])
export type RepoAction = z.infer<typeof RepoAction>

export interface RepoActionContext {
  base: GithubConfig
  secretKey: string
}

function repoName(raw: string): string {
  const name = parseGithubRepo(raw)
  if (!name) throw new ServiceError('Repository bitte als besitzer/name oder GitHub-Link angeben.', 400)
  return name
}

async function audit(db: Db, actor: Actor, action: string, id: number | string, data: Record<string, unknown> = {}) {
  await db.insert(s.auditLog).values({ actorId: actor.id, action, entity: 'github_repo', entityId: String(id), data })
}

function sealToken(ctx: RepoActionContext, token: string): string {
  if (!hasSecretKey(ctx.secretKey)) throw new ServiceError('Ein eigenes Token lässt sich nur mit NUXT_SECRET_KEY speichern.', 409)
  return encryptSecret(ctx.secretKey, token)
}

export async function githubRepoAction(db: Db, actor: Actor, raw: RepoAction, ctx: RepoActionContext, now = new Date()): Promise<{ id?: number, check?: RepoCheck, ok?: true }> {
  const a = RepoAction.parse(raw)
  if (a.op === 'portal') {
    const value = { theme: a.theme, color: a.color }
    await db.insert(s.setting).values({ key: PORTAL_THEME_KEY, value, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } })
    await audit(db, actor, 'github.portal_theme', PORTAL_REPO_KEY, value)
    return { ok: true }
  }
  if (a.op === 'check') {
    let token = a.token || ctx.base.token
    if (!a.token && a.id) {
      const [row] = await db.select().from(s.githubRepo).where(eq(s.githubRepo.id, a.id))
      if (row) token = extraRepoConfig(ctx.base, row, ctx.secretKey).cfg.token
    }
    const cfg = { ...ctx.base, repo: repoName(a.repo), branch: a.branch, liveBranch: a.releaseBranch, token }
    try {
      return { check: await checkGithubRepo(cfg) }
    }
    catch (e) {
      if (e instanceof GithubError) throw new ServiceError(e.status === 404 ? `${cfg.repo} nicht gefunden. Bei privaten Repos braucht das Token Lesezugriff.` : e.message, e.status === 404 ? 404 : 502)
      throw e
    }
  }
  if (a.op === 'delete') {
    const [row] = await db.select().from(s.githubRepo).where(eq(s.githubRepo.id, a.id))
    if (!row) throw new ServiceError('Repo nicht gefunden.', 404)
    // Verweise in Ausgaben bleiben als Zahl stehen und werden beim Anzeigen übersprungen
    await db.delete(s.githubRepo).where(eq(s.githubRepo.id, a.id))
    await audit(db, actor, 'github.repo_delete', a.id, { repo: row.repo })
    clearGithubCache()
    return { ok: true }
  }
  const f = a.repo
  const name = repoName(f.repo)
  if (name.toLowerCase() === ctx.base.repo.toLowerCase()) throw new ServiceError('Das Portal-Repo ist schon fest eingetragen.', 409)
  if (f.releaseBranch && f.releaseBranch === f.branch) throw new ServiceError('Release-Zweig und Hauptzweig müssen verschieden sein (oder Release-Zweig leer lassen).', 400)
  const dup = await db.select({ id: s.githubRepo.id }).from(s.githubRepo)
    .where(a.op === 'update' ? and(eq(s.githubRepo.repo, name), ne(s.githubRepo.id, a.id)) : eq(s.githubRepo.repo, name))
  if (dup.length) throw new ServiceError(`${name} ist schon eingetragen.`, 409)
  const values = {
    repo: name, theme: f.theme, color: f.color, source: f.source, branch: f.branch, releaseBranch: f.releaseBranch,
    inbox: f.inbox, area: f.area, visibility: f.visibility,
  }
  if (a.op === 'create') {
    const count = (await db.select({ id: s.githubRepo.id }).from(s.githubRepo)).length
    if (count >= s.GITHUB_REPO_LIMIT) throw new ServiceError(`Höchstens ${s.GITHUB_REPO_LIMIT} weitere Repos.`, 400)
    const [res] = await db.insert(s.githubRepo).values({
      ...values,
      token: f.token ? sealToken(ctx, f.token) : null,
      position: count,
      inboxSince: new Date(now.getTime() - INBOX_FIRST_DAYS * 86_400_000),
      createdById: actor.id,
    })
    await audit(db, actor, 'github.repo_create', res.insertId, { repo: name })
    return { id: res.insertId }
  }
  const [old] = await db.select().from(s.githubRepo).where(eq(s.githubRepo.id, a.id))
  if (!old) throw new ServiceError('Repo nicht gefunden.', 404)
  const token = f.clearToken ? null : f.token ? sealToken(ctx, f.token) : old.token
  // Anderes Repo oder anderer Zweig: bisherige Änderungen passen nicht mehr
  const moved = old.repo !== name || old.branch !== f.branch || old.source !== f.source
  await db.update(s.githubRepo).set({ ...values, token, ...(moved ? { inboxSince: new Date(now.getTime() - INBOX_FIRST_DAYS * 86_400_000) } : {}) })
    .where(eq(s.githubRepo.id, a.id))
  if (moved) await db.delete(s.githubChange).where(and(eq(s.githubChange.repoId, a.id), eq(s.githubChange.status, 'open')))
  await audit(db, actor, 'github.repo_update', a.id, { repo: name, moved })
  clearGithubCache()
  return { id: a.id }
}
