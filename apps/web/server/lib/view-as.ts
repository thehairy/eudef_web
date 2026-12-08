/*
 * Entwicklerportal › 08 Als Mitglied ansehen: Ansicht starten, auflösen, beenden und protokollieren.
 * Die Ansicht ist eine Auflage auf der eigenen Sitzung des Superusers (session.view_as_id → dev_view_as), keine
 * Anmeldung als die Person: Deren Sitzungen, „zuletzt gesehen“ und Online-Status bleiben unberührt. getAuth
 * (server/utils/auth.ts) löst bei jeder Anfrage auf, ob die Ansicht noch gilt, und liefert dann den Zugang des
 * Mitglieds. Nur lesen erzwingt die Middleware server/middleware/view-as.ts; Regeln in @eudef/domain view-as.ts.
 * Bewusst ohne Nitro-Abhängigkeiten (Datenbank als Parameter).
 */
import { and, count, desc, eq, gte, inArray, isNotNull, isNull, like, lte, ne, schema as s, type Database } from '@eudef/db'
import {
  ADMIN_GROUPS, adminAreas, PERMISSIONS, type PermissionKey, VIEW_AS_RECENT, VIEW_AS_REFUSAL_TEXT, VIEW_AS_SEARCH_LIMIT,
  viewAsActive, viewAsDurationMin, type ViewAsEndReason, viewAsRefusal, viewAsUntil,
} from '@eudef/domain'
import type { AccessContext, SessionRow } from './accounts.ts'
import { loadMemberCard, loadPermissions } from './accounts.ts'
import { type Actor, ServiceError } from './member-admin.ts'

/** Laufende Ansicht, wie getAuth sie an die Anfrage hängt */
export interface ViewAsInfo {
  id: number
  /** Der Superuser, der schaut */
  viewerId: number
  viewerCallsign: string
  /** Das Mitglied, als das er schaut */
  memberId: number
  callsign: string
  startedAt: Date
  until: Date
}

interface TargetRow {
  id: number
  callsign: string
  kind: 'person' | 'placeholder'
  isSuperuser: boolean
  dischargedOn: string | null
}

async function loadTarget(db: Database, id: number): Promise<TargetRow | null> {
  const [row] = await db.select({
    id: s.member.id,
    callsign: s.member.callsign,
    kind: s.member.kind,
    isSuperuser: s.member.isSuperuser,
    dischargedOn: s.member.dischargedOn,
  }).from(s.member).where(eq(s.member.id, id)).limit(1)
  return row ?? null
}

/** Ansicht schließen (Protokoll) und von der Sitzung lösen; schreibt das Ende ins Audit-Log */
async function closeView(db: Database, row: { id: number, viewerId: number, memberId: number, startedAt: Date, expiresAt: Date }, reason: ViewAsEndReason, now: Date) {
  const endedAt = reason === 'abgelaufen' ? row.expiresAt : now
  const [res] = await db.update(s.devViewAs).set({ endedAt, endReason: reason }).where(and(eq(s.devViewAs.id, row.id), isNull(s.devViewAs.endedAt)))
  await db.update(s.session).set({ viewAsId: null }).where(eq(s.session.viewAsId, row.id))
  // Nur wer das Ende tatsächlich vermerkt hat, protokolliert (parallele Anfragen schließen nicht doppelt)
  if (res.affectedRows) {
    await db.insert(s.auditLog).values({
      at: now,
      actorId: row.viewerId,
      action: 'dev.viewAs.end',
      entity: 'member',
      entityId: String(row.memberId),
      data: { viewId: row.id, reason, minutes: viewAsDurationMin({ ...row, endedAt }, now) },
    })
  }
}

/**
 * Hängt an der Sitzung eine Ansicht, die noch gilt? Dann Zugang und Angaben des Mitglieds, sonst null. Prüft bei jeder
 * Anfrage: Ablauf, Sitzung gehört dem Superuser der Ansicht, er ist weiter freigeschalteter Superuser, das Mitglied
 * ist weiter ansehbar. Alles andere beendet die Ansicht sofort (abgelaufen bzw. ungueltig).
 */
export async function resolveViewAs(db: Database, session: SessionRow, own: AccessContext, now = new Date()): Promise<{ access: AccessContext, info: ViewAsInfo } | null> {
  if (session.viewAsId === null) return null
  const [row] = await db.select().from(s.devViewAs).where(eq(s.devViewAs.id, session.viewAsId)).limit(1)
  if (!row) {
    await db.update(s.session).set({ viewAsId: null }).where(eq(s.session.idHash, session.idHash))
    return null
  }
  if (!viewAsActive(row, now)) {
    if (row.endedAt) await db.update(s.session).set({ viewAsId: null }).where(eq(s.session.idHash, session.idHash))
    else await closeView(db, row, 'abgelaufen', now)
    return null
  }
  const [viewer, target] = await Promise.all([
    own.memberId === row.viewerId ? loadTarget(db, row.viewerId) : Promise.resolve(null),
    loadTarget(db, row.memberId),
  ])
  const refusal = viewer && own.memberId === row.viewerId
    ? viewAsRefusal({ memberId: own.memberId, state: own.state, isSuperuser: viewer.isSuperuser }, target)
    : 'no-superuser'
  if (refusal || !viewer || !target) {
    await closeView(db, row, 'ungueltig', now)
    return null
  }
  const [discord] = await db.select({ discordId: s.externalIdentity.externalId }).from(s.externalIdentity)
    .where(and(eq(s.externalIdentity.memberId, target.id), eq(s.externalIdentity.provider, 'discord'), isNotNull(s.externalIdentity.confirmedAt)))
    .limit(1)
  const account = discord
    ? (await db.select().from(s.discordAccount).where(eq(s.discordAccount.discordId, discord.discordId)).limit(1))[0] ?? null
    : null
  return {
    // Zugang des Mitglieds, wie er für eine freigeschaltete Akte gilt; die Discord-Rollenprüfung wird nicht nachgestellt
    access: { state: 'member', discordId: discord?.discordId ?? '', discord: account, identity: null, memberId: target.id, claim: null },
    info: { id: row.id, viewerId: viewer.id, viewerCallsign: viewer.callsign, memberId: target.id, callsign: target.callsign, startedAt: row.startedAt, until: row.expiresAt },
  }
}

/** Ansicht starten: prüft die Regeln, ersetzt eine laufende Ansicht dieser Sitzung, protokolliert */
export async function startViewAs(db: Database, viewer: Actor & { isSuperuser: boolean }, session: SessionRow, memberId: number, now = new Date()): Promise<ViewAsInfo> {
  const target = await loadTarget(db, memberId)
  const refusal = viewAsRefusal({ memberId: viewer.id, state: 'member', isSuperuser: viewer.isSuperuser }, target)
  if (refusal || !target) throw new ServiceError(VIEW_AS_REFUSAL_TEXT[refusal ?? 'missing'], refusal === 'missing' ? 404 : 403)
  if (session.viewAsId !== null) {
    const [old] = await db.select().from(s.devViewAs).where(eq(s.devViewAs.id, session.viewAsId)).limit(1)
    if (old && !old.endedAt) await closeView(db, old, viewAsActive(old, now) ? 'ersetzt' : 'abgelaufen', now)
  }
  const until = viewAsUntil(now)
  const id = await db.transaction(async (tx) => {
    const [res] = await tx.insert(s.devViewAs).values({ viewerId: viewer.id, memberId: target.id, startedAt: now, expiresAt: until })
    await tx.update(s.session).set({ viewAsId: res.insertId }).where(and(eq(s.session.idHash, session.idHash), isNull(s.session.revokedAt)))
    await tx.insert(s.auditLog).values({
      at: now,
      actorId: viewer.id,
      action: 'dev.viewAs.start',
      entity: 'member',
      entityId: String(target.id),
      data: { viewId: res.insertId, callsign: target.callsign, until: until.toISOString() },
    })
    return res.insertId
  })
  return { id, viewerId: viewer.id, viewerCallsign: viewer.callsign, memberId: target.id, callsign: target.callsign, startedAt: now, until }
}

/** „Ansicht beenden“: schließt die Ansicht dieser Sitzung; ohne laufende Ansicht passiert nichts */
export async function endViewAs(db: Database, session: SessionRow, now = new Date()): Promise<{ ended: boolean }> {
  if (session.viewAsId === null) return { ended: false }
  const [row] = await db.select().from(s.devViewAs).where(eq(s.devViewAs.id, session.viewAsId)).limit(1)
  if (!row || row.endedAt) {
    await db.update(s.session).set({ viewAsId: null }).where(eq(s.session.idHash, session.idHash))
    return { ended: false }
  }
  await closeView(db, row, viewAsActive(row, now) ? 'beendet' : 'abgelaufen', now)
  return { ended: true }
}

/** Job dev:view-as: abgelaufene Ansichten schließen, auch wenn der Browser nicht mehr fragt (Protokoll vollständig) */
export async function closeExpiredViews(db: Database, now = new Date()): Promise<number> {
  const rows = await db.select().from(s.devViewAs).where(and(isNull(s.devViewAs.endedAt), lte(s.devViewAs.expiresAt, now))).limit(200)
  for (const row of rows) await closeView(db, row, 'abgelaufen', now)
  return rows.length
}

/* ------------------------------------------------------------------ Seite 08 */

/** Personensuche nach Rufname: nur, wen man ansehen darf (keine Superuser, keine Entlassenen, nicht sich selbst) */
export async function searchViewable(db: Database, viewerId: number, q: string) {
  const term = q.trim().replace(/[\\%_]/g, m => `\\${m}`)
  return db.select({
    id: s.member.id,
    callsign: s.member.callsign,
    rank: s.rank.name,
    orgUnit: s.orgUnit.name,
  }).from(s.member)
    .leftJoin(s.rank, eq(s.rank.id, s.member.rankId))
    .leftJoin(s.orgUnit, eq(s.orgUnit.id, s.member.orgUnitId))
    .where(and(
      eq(s.member.kind, 'person'),
      eq(s.member.isSuperuser, false),
      isNull(s.member.dischargedOn),
      ne(s.member.id, viewerId),
      term ? like(s.member.callsign, `%${term}%`) : undefined,
    ))
    .orderBy(s.member.callsign)
    .limit(VIEW_AS_SEARCH_LIMIT)
}

/** „Was <Rufname> sieht“: Rang, Posten, Rechte und Bereiche des Adminpanels, bevor man die Ansicht öffnet */
export async function viewAsPreview(db: Database, viewer: Actor & { isSuperuser: boolean }, memberId: number) {
  const target = await loadTarget(db, memberId)
  const refusal = viewAsRefusal({ memberId: viewer.id, state: 'member', isSuperuser: viewer.isSuperuser }, target)
  if (refusal) throw new ServiceError(VIEW_AS_REFUSAL_TEXT[refusal], refusal === 'missing' ? 404 : 403)
  const card = await loadMemberCard(db, memberId)
  if (!card) throw new ServiceError(VIEW_AS_REFUSAL_TEXT.missing, 404)
  const perms: PermissionKey[] = await loadPermissions(db, card)
  const names = new Map<string, string>(PERMISSIONS.map(p => [p.key, p.name]))
  const areas = adminAreas(perms, false)
  return {
    id: card.id,
    callsign: card.callsign,
    rank: card.rank,
    career: card.career,
    posts: card.posts,
    orgUnit: card.orgUnit,
    permissions: perms.map(k => names.get(k) ?? k),
    adminGroups: ADMIN_GROUPS.filter(g => areas.some(a => a.group === g.key)).map(g => g.label),
  }
}

/** Zuletzt angesehen (alle Superuser): wer, wen, wann, wie lange, wie geendet */
export async function recentViews(db: Database, now = new Date(), limit = VIEW_AS_RECENT) {
  const rows = await db.select({
    id: s.devViewAs.id,
    viewerId: s.devViewAs.viewerId,
    callsign: s.member.callsign,
    startedAt: s.devViewAs.startedAt,
    expiresAt: s.devViewAs.expiresAt,
    endedAt: s.devViewAs.endedAt,
    endReason: s.devViewAs.endReason,
  }).from(s.devViewAs)
    .innerJoin(s.member, eq(s.member.id, s.devViewAs.memberId))
    .orderBy(desc(s.devViewAs.startedAt), desc(s.devViewAs.id))
    .limit(limit)
  const ids = [...new Set(rows.map(r => r.viewerId))]
  const viewers = ids.length ? await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, ids)) : []
  const nameOf = new Map(viewers.map(v => [v.id, v.callsign]))
  return rows.map(r => ({
    id: r.id,
    viewer: nameOf.get(r.viewerId) ?? '?',
    callsign: r.callsign,
    startedAt: r.startedAt.toISOString(),
    minutes: viewAsDurationMin(r, now),
    running: viewAsActive(r, now),
    endReason: r.endReason ?? (viewAsActive(r, now) ? null : 'abgelaufen'),
  }))
}

/** Kachel der Übersicht: Ansichten der letzten sieben Tage */
export async function viewAsCount(db: Database, now = new Date(), days = 7): Promise<number> {
  const [row] = await db.select({ n: count() }).from(s.devViewAs).where(gte(s.devViewAs.startedAt, new Date(now.getTime() - days * 864e5)))
  return row?.n ?? 0
}
