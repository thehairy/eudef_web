/**
 * Konten, Sitzungen und Zugang: alles, was der Login mit der Datenbank macht.
 * Bewusst ohne Nitro-Abhängigkeiten (Datenbank als Parameter), damit Vitest es gegen MySQL prüfen kann.
 */
import { createHash, randomBytes } from 'node:crypto'
import { and, desc, eq, gt, isNotNull, isNull, ne, schema as s, type Database } from '@eudef/db'
import { type AccessState, berlinDate, effectivePermissions, type PermissionKey, resolveAccess } from '@eudef/domain'

export const SESSION_TTL_MS = {
  /** „Angemeldet bleiben“: 30 Tage, verlängert sich bei Nutzung */
  persistent: 30 * 24 * 3600_000,
  /** Ohne: 12 Stunden ohne Aktivität; das Cookie endet zusätzlich mit dem Browser */
  short: 12 * 3600_000,
} as const

/** Wie oft „zuletzt gesehen“ höchstens geschrieben wird */
const TOUCH_INTERVAL_MS = 5 * 60_000

export function newSessionToken(): string {
  return randomBytes(32).toString('base64url')
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/* ------------------------------------------------------------------ Discord-Konto */

export interface DiscordSnapshot {
  discordId: string
  name: string
  username: string
  onServer: boolean
  hasMemberRole: boolean
}

/** Stand nach dem Login oder „Freischaltung erneut prüfen“ speichern */
export async function saveDiscordAccount(db: Database, snap: DiscordSnapshot, now = new Date()): Promise<void> {
  await db.insert(s.discordAccount).values({ ...snap, checkedAt: now }).onDuplicateKeyUpdate({
    set: { name: snap.name, username: snap.username, onServer: snap.onServer, hasMemberRole: snap.hasMemberRole, checkedAt: now },
  })
}

export async function updateGuildStatus(db: Database, discordId: string, status: { onServer: boolean, hasMemberRole: boolean }, now = new Date()): Promise<void> {
  await db.update(s.discordAccount).set({ ...status, checkedAt: now }).where(eq(s.discordAccount.discordId, discordId))
}

/* ------------------------------------------------------------------ Sitzungen */

export interface NewSession {
  discordId: string
  memberId: number | null
  persistent: boolean
  device: string
  ip: string
}

export async function createSession(db: Database, input: NewSession, now = new Date()): Promise<{ token: string, idHash: string, expiresAt: Date }> {
  const token = newSessionToken()
  const idHash = hashToken(token)
  const expiresAt = new Date(now.getTime() + (input.persistent ? SESSION_TTL_MS.persistent : SESSION_TTL_MS.short))
  await db.insert(s.session).values({
    idHash,
    discordId: input.discordId,
    memberId: input.memberId,
    persistent: input.persistent,
    device: input.device.slice(0, 255),
    ip: input.ip.slice(0, 45),
    createdAt: now,
    lastSeenAt: now,
    expiresAt,
  })
  return { token, idHash, expiresAt }
}

export type SessionRow = typeof s.session.$inferSelect

/** Gültige Sitzung zum Cookie-Wert, sonst null (unbekannt, widerrufen, abgelaufen) */
export async function findSession(db: Database, token: string, now = new Date()): Promise<SessionRow | null> {
  if (!token || token.length > 128) return null
  const [row] = await db.select().from(s.session).where(and(
    eq(s.session.idHash, hashToken(token)),
    isNull(s.session.revokedAt),
    gt(s.session.expiresAt, now),
  )).limit(1)
  return row ?? null
}

/** Verlängert die Sitzung bei Nutzung; liefert das neue Ablaufdatum, wenn geschrieben wurde */
export async function touchSession(db: Database, row: SessionRow, now = new Date()): Promise<Date | null> {
  if (now.getTime() - row.lastSeenAt.getTime() < TOUCH_INTERVAL_MS) return null
  const expiresAt = new Date(now.getTime() + (row.persistent ? SESSION_TTL_MS.persistent : SESSION_TTL_MS.short))
  await db.update(s.session).set({ lastSeenAt: now, expiresAt }).where(eq(s.session.idHash, row.idHash))
  return expiresAt
}

export async function revokeSession(db: Database, idHash: string, now = new Date()): Promise<void> {
  await db.update(s.session).set({ revokedAt: now }).where(and(eq(s.session.idHash, idHash), isNull(s.session.revokedAt)))
}

/** „Auf allen anderen Geräten abmelden“: alle Sitzungen dieses Discord-Kontos außer der aktuellen */
export async function revokeOtherSessions(db: Database, discordId: string, keepIdHash: string, now = new Date()): Promise<number> {
  const [result] = await db.update(s.session).set({ revokedAt: now }).where(and(
    eq(s.session.discordId, discordId),
    ne(s.session.idHash, keepIdHash),
    isNull(s.session.revokedAt),
  ))
  return result.affectedRows
}

export async function activeSessions(db: Database, discordId: string, now = new Date()) {
  return db.select({
    idHash: s.session.idHash,
    device: s.session.device,
    ip: s.session.ip,
    persistent: s.session.persistent,
    createdAt: s.session.createdAt,
    lastSeenAt: s.session.lastSeenAt,
  }).from(s.session).where(and(
    eq(s.session.discordId, discordId),
    isNull(s.session.revokedAt),
    gt(s.session.expiresAt, now),
  )).orderBy(desc(s.session.lastSeenAt))
}

/* ------------------------------------------------------------------ Akte und Zugang */

export interface LinkedIdentity {
  identityId: number
  memberId: number
  confirmed: boolean
  linkedAt: Date
  confirmedAt: Date | null
}

/**
 * Akte zum Discord-Konto. Gesucht wird ausschließlich über die Discord-ID (ZK-03),
 * nie über Discord- oder Callsign-Namen, die sich jeder ähnlich geben kann.
 */
export async function findIdentity(db: Database, discordId: string): Promise<LinkedIdentity | null> {
  const [row] = await db.select({
    identityId: s.externalIdentity.id,
    memberId: s.externalIdentity.memberId,
    linkedAt: s.externalIdentity.linkedAt,
    confirmedAt: s.externalIdentity.confirmedAt,
  }).from(s.externalIdentity)
    .innerJoin(s.member, eq(s.member.id, s.externalIdentity.memberId))
    .where(and(
      eq(s.externalIdentity.provider, 'discord'),
      eq(s.externalIdentity.externalId, discordId),
      eq(s.member.kind, 'person'),
    ))
    .limit(1)
  if (!row) return null
  return { ...row, confirmed: row.confirmedAt !== null }
}

export interface MemberCard {
  id: number
  callsign: string
  rank: string | null
  rankInsignia: string | null
  career: string | null
  posts: string[]
  orgUnit: string | null
  isSuperuser: boolean
  dischargedOn: string | null
  dischargeReason: string | null
}

export async function loadMemberCard(db: Database, memberId: number): Promise<MemberCard | null> {
  const [row] = await db.select({
    id: s.member.id,
    callsign: s.member.callsign,
    rank: s.rank.name,
    rankInsignia: s.rank.insignia,
    career: s.career.name,
    orgUnit: s.orgUnit.name,
    isSuperuser: s.member.isSuperuser,
    dischargedOn: s.member.dischargedOn,
    dischargeReason: s.member.dischargeReason,
  }).from(s.member)
    .leftJoin(s.rank, eq(s.rank.id, s.member.rankId))
    .leftJoin(s.career, eq(s.career.id, s.member.careerId))
    .leftJoin(s.orgUnit, eq(s.orgUnit.id, s.member.orgUnitId))
    .where(eq(s.member.id, memberId))
    .limit(1)
  if (!row) return null
  const posts = await db.select({ name: s.post.name }).from(s.memberPost)
    .innerJoin(s.post, eq(s.post.id, s.memberPost.postId))
    .where(eq(s.memberPost.memberId, memberId))
    .orderBy(s.post.sort)
  return { ...row, posts: posts.map(p => p.name) }
}

/** Wirksame Rechte: Superuser ∪ Laufbahn ∪ Dienstposten ∪ direkte Vergabe */
export async function loadPermissions(db: Database, card: MemberCard): Promise<PermissionKey[]> {
  const rows = await db.select({
    key: s.permission.key,
    career: s.career.name,
    post: s.post.name,
    memberId: s.permissionGrant.memberId,
  }).from(s.permissionGrant)
    .innerJoin(s.permission, eq(s.permission.id, s.permissionGrant.permissionId))
    .leftJoin(s.career, eq(s.career.id, s.permissionGrant.careerId))
    .leftJoin(s.post, eq(s.post.id, s.permissionGrant.postId))
  const byCareer: Record<string, string[]> = {}
  const byPost: Record<string, string[]> = {}
  const direct: string[] = []
  for (const r of rows) {
    if (r.career) (byCareer[r.career] ??= []).push(r.key)
    else if (r.post) (byPost[r.post] ??= []).push(r.key)
    else if (r.memberId === card.id) direct.push(r.key)
  }
  const effective = effectivePermissions({ isSuperuser: card.isSuperuser, career: card.career, posts: card.posts }, { byCareer, byPost, direct })
  return [...effective.keys()]
}

export interface OpenClaim {
  id: number
  callsign: string
  createdAt: Date
}

export async function findOpenClaim(db: Database, discordId: string): Promise<OpenClaim | null> {
  const [row] = await db.select({ id: s.discordClaim.id, callsign: s.discordClaim.requestedCallsign, createdAt: s.discordClaim.createdAt })
    .from(s.discordClaim)
    .where(and(eq(s.discordClaim.discordId, discordId), eq(s.discordClaim.status, 'open')))
    .orderBy(desc(s.discordClaim.createdAt))
    .limit(1)
  return row ?? null
}

export interface AccessContext {
  state: AccessState
  discordId: string
  discord: typeof s.discordAccount.$inferSelect | null
  identity: LinkedIdentity | null
  /** Bestätigte Akte (member, locked, discharged) */
  memberId: number | null
  claim: OpenClaim | null
}

/** Sammelt die Fakten zum Discord-Konto und entscheidet den Zugang (Regel in @eudef/domain) */
export async function loadAccess(db: Database, discordId: string, opts: { roleCheck: boolean }): Promise<AccessContext> {
  const [discordRows, identity] = await Promise.all([
    db.select().from(s.discordAccount).where(eq(s.discordAccount.discordId, discordId)).limit(1),
    findIdentity(db, discordId),
  ])
  const discord = discordRows[0] ?? null
  let member: { dischargedOn: string | null } | null = null
  if (identity?.confirmed) {
    const [m] = await db.select({ dischargedOn: s.member.dischargedOn }).from(s.member).where(eq(s.member.id, identity.memberId)).limit(1)
    member = m ?? null
  }
  const claim = member ? null : await findOpenClaim(db, discordId)
  const state = resolveAccess({
    member,
    pendingMatch: identity !== null && !identity.confirmed,
    openClaim: claim !== null,
    profileCreated: discord?.profileCreatedAt != null,
    unlocked: !opts.roleCheck || discord?.hasMemberRole === true,
  })
  return { state, discordId, discord, identity, memberId: member && identity ? identity.memberId : null, claim }
}

/* ------------------------------------------------------------------ Erstanmeldung */

export async function writeLoginLog(db: Database, memberId: number, entry: { device: string, ip: string }, now = new Date()): Promise<void> {
  await db.insert(s.loginLog).values({ memberId, at: now, device: entry.device.slice(0, 255), ip: entry.ip.slice(0, 45) || null })
}

/** „Bist du das?“ → „Ja“: verbindet das Discord-Konto einmalig fest mit der Akte (ZK-02) */
export async function confirmIdentity(db: Database, ctx: { discordId: string, discordName: string, identity: LinkedIdentity }, now = new Date()): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.update(s.externalIdentity)
      .set({ confirmedAt: now, displayName: ctx.discordName.slice(0, 128) })
      .where(and(eq(s.externalIdentity.id, ctx.identity.identityId), isNull(s.externalIdentity.confirmedAt)))
    await tx.update(s.session).set({ memberId: ctx.identity.memberId }).where(eq(s.session.discordId, ctx.discordId))
    await tx.insert(s.recordEntry).values({
      memberId: ctx.identity.memberId,
      date: berlinDate(now),
      kind: 'DISCORD',
      text: `Discord-Konto „${ctx.discordName}“ bei der ersten Anmeldung bestätigt.`,
      byId: ctx.identity.memberId,
    })
    await tx.insert(s.auditLog).values({
      at: now,
      actorId: ctx.identity.memberId,
      action: 'account.discord.confirm',
      entity: 'member',
      entityId: String(ctx.identity.memberId),
      data: { discordId: ctx.discordId },
    })
  })
}

/**
 * „Nein, das bin ich nicht“: Die eingetragene Discord-ID war falsch. Die unbestätigte Verknüpfung wird entfernt
 * und protokolliert, damit die Verwaltung den Fehler sieht; die Person landet bei „Keine Akte“.
 */
export async function denyIdentity(db: Database, ctx: { discordId: string, identity: LinkedIdentity }, now = new Date()): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(s.externalIdentity).where(and(eq(s.externalIdentity.id, ctx.identity.identityId), isNull(s.externalIdentity.confirmedAt)))
    await tx.insert(s.auditLog).values({
      at: now,
      actorId: null,
      action: 'account.discord.deny',
      entity: 'member',
      entityId: String(ctx.identity.memberId),
      data: { discordId: ctx.discordId },
    })
  })
}

/** „Ich bin neu – Profil anlegen“ */
export async function createProfile(db: Database, discordId: string, now = new Date()): Promise<void> {
  await db.update(s.discordAccount).set({ profileCreatedAt: now })
    .where(and(eq(s.discordAccount.discordId, discordId), isNull(s.discordAccount.profileCreatedAt)))
}

/**
 * „Konto zuordnen“: Zuordnung zu einem Callsign anfragen (ZK-05). Eine offene Anfrage je Discord-Konto;
 * eine neue ersetzt das Callsign der alten. Das Profil entsteht dabei mit.
 */
export async function requestClaim(db: Database, input: { discordId: string, discordName: string, callsign: string }, now = new Date()): Promise<void> {
  await db.transaction(async (tx) => {
    const [open] = await tx.select({ id: s.discordClaim.id }).from(s.discordClaim)
      .where(and(eq(s.discordClaim.discordId, input.discordId), eq(s.discordClaim.status, 'open')))
      .limit(1)
    if (open) {
      await tx.update(s.discordClaim).set({ requestedCallsign: input.callsign, discordName: input.discordName, createdAt: now }).where(eq(s.discordClaim.id, open.id))
    }
    else {
      await tx.insert(s.discordClaim).values({ discordId: input.discordId, discordName: input.discordName.slice(0, 128), requestedCallsign: input.callsign, createdAt: now })
    }
    await tx.update(s.discordAccount).set({ profileCreatedAt: now })
      .where(and(eq(s.discordAccount.discordId, input.discordId), isNull(s.discordAccount.profileCreatedAt)))
  })
}

/* ------------------------------------------------------------------ Kontoseite */

export const ACCENTS = ['blue', 'olive', 'amber', 'red', 'neon-green', 'neon-pink', 'neon-cyan'] as const
export const SLOT_VIEWS = ['tiles', 'list'] as const

export interface AccountSettings {
  notifyMissions: boolean
  notifySlot: boolean
  notifyFeedback: boolean
  notifyPromotion: boolean
  accent: (typeof ACCENTS)[number]
  slotView: (typeof SLOT_VIEWS)[number]
  slotHelpHidden: boolean
}

export const DEFAULT_SETTINGS: AccountSettings = {
  notifyMissions: true,
  notifySlot: true,
  notifyFeedback: true,
  notifyPromotion: true,
  accent: 'blue',
  slotView: 'tiles',
  slotHelpHidden: false,
}

export async function loadSettings(db: Database, memberId: number): Promise<AccountSettings> {
  const [row] = await db.select().from(s.accountSetting).where(eq(s.accountSetting.memberId, memberId)).limit(1)
  if (!row) return { ...DEFAULT_SETTINGS }
  const { memberId: _, ...settings } = row
  return settings
}

export async function saveSettings(db: Database, memberId: number, patch: Partial<AccountSettings>): Promise<AccountSettings> {
  const next = { ...(await loadSettings(db, memberId)), ...patch }
  await db.insert(s.accountSetting).values({ memberId, ...next }).onDuplicateKeyUpdate({ set: next })
  return next
}

export async function loginHistory(db: Database, memberId: number, limit = 20) {
  return db.select({ at: s.loginLog.at, device: s.loginLog.device, ip: s.loginLog.ip })
    .from(s.loginLog)
    .where(eq(s.loginLog.memberId, memberId))
    .orderBy(desc(s.loginLog.at))
    .limit(limit)
}

export async function confirmedDiscordLink(db: Database, memberId: number) {
  const [row] = await db.select({
    discordId: s.externalIdentity.externalId,
    name: s.externalIdentity.displayName,
    since: s.externalIdentity.confirmedAt,
  }).from(s.externalIdentity)
    .where(and(eq(s.externalIdentity.memberId, memberId), eq(s.externalIdentity.provider, 'discord'), isNotNull(s.externalIdentity.confirmedAt)))
    .limit(1)
  return row ?? null
}
