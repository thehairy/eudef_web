/**
 * Discord-Zuordnungen ohne Oberfläche (bis 03 Mitglieder in Phase 4 sie übernimmt).
 * Gesucht wird die Akte über das Callsign (Kollation ignoriert Groß-/Kleinschreibung),
 * verknüpft wird immer über die Discord-ID.
 */
import { and, asc, eq, isNull, schema as s, type Database } from '@eudef/db'
import { berlinDate } from '@eudef/domain'

export class AccountError extends Error {}

const DISCORD_ID = /^\d{17,20}$/

async function memberByCallsign(db: Database, callsign: string) {
  const [m] = await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member)
    .where(and(eq(s.member.callsign, callsign.trim()), eq(s.member.kind, 'person')))
    .limit(1)
  if (!m) throw new AccountError(`Keine Akte mit dem Callsign „${callsign}“.`)
  return m
}

async function assertFree(db: Database, discordId: string, memberId: number) {
  const [taken] = await db.select({ memberId: s.externalIdentity.memberId, callsign: s.member.callsign })
    .from(s.externalIdentity)
    .innerJoin(s.member, eq(s.member.id, s.externalIdentity.memberId))
    .where(and(eq(s.externalIdentity.provider, 'discord'), eq(s.externalIdentity.externalId, discordId)))
    .limit(1)
  if (taken && taken.memberId !== memberId) {
    throw new AccountError(`Die Discord-ID gehört schon zur Akte „${taken.callsign}“. Löse dort zuerst die Verbindung.`)
  }
}

export interface Pending {
  claims: { id: number, discordId: string, discordName: string, callsign: string, createdAt: Date, match: string | null }[]
  unconfirmed: { callsign: string, discordId: string, linkedAt: Date }[]
}

/** Offene Anfragen aus „Konto zuordnen“ und eingetragene, noch nicht bestätigte Discord-IDs */
export async function listPending(db: Database): Promise<Pending> {
  const claims = await db.select({
    id: s.discordClaim.id,
    discordId: s.discordClaim.discordId,
    discordName: s.discordClaim.discordName,
    callsign: s.discordClaim.requestedCallsign,
    createdAt: s.discordClaim.createdAt,
    match: s.member.callsign,
  }).from(s.discordClaim)
    .leftJoin(s.member, eq(s.member.callsign, s.discordClaim.requestedCallsign))
    .where(eq(s.discordClaim.status, 'open'))
    .orderBy(asc(s.discordClaim.createdAt))
  const unconfirmed = await db.select({ callsign: s.member.callsign, discordId: s.externalIdentity.externalId, linkedAt: s.externalIdentity.linkedAt })
    .from(s.externalIdentity)
    .innerJoin(s.member, eq(s.member.id, s.externalIdentity.memberId))
    .where(and(eq(s.externalIdentity.provider, 'discord'), isNull(s.externalIdentity.confirmedAt)))
    .orderBy(asc(s.member.callsign))
  return { claims, unconfirmed }
}

/**
 * Discord-ID einer Akte eintragen. Die Person bestätigt bei der nächsten Anmeldung („Bist du das?“).
 * Eine vorhandene Verknüpfung der Akte wird ersetzt.
 */
export async function linkDiscord(db: Database, input: { callsign: string, discordId: string, by?: string }, now = new Date()) {
  const discordId = input.discordId.trim()
  if (!DISCORD_ID.test(discordId)) throw new AccountError('Die Discord-ID hat 17 bis 20 Ziffern (Entwicklermodus › Rechtsklick › „Benutzer-ID kopieren“).')
  const member = await memberByCallsign(db, input.callsign)
  await assertFree(db, discordId, member.id)
  await db.transaction(async (tx) => {
    await tx.delete(s.externalIdentity).where(and(eq(s.externalIdentity.memberId, member.id), eq(s.externalIdentity.provider, 'discord')))
    await tx.update(s.session).set({ revokedAt: now }).where(and(eq(s.session.memberId, member.id), isNull(s.session.revokedAt)))
    await tx.insert(s.externalIdentity).values({ memberId: member.id, provider: 'discord', externalId: discordId, via: 'Zuordnung durch Verwaltung', linkedAt: now })
    await tx.insert(s.recordEntry).values({
      memberId: member.id, date: berlinDate(now), kind: 'DISCORD',
      text: `Discord-ID ${discordId} zugeordnet; Bestätigung bei der nächsten Anmeldung.`, byName: input.by ?? 'Kommandozeile',
    })
    await tx.insert(s.auditLog).values({ at: now, action: 'account.discord.link', entity: 'member', entityId: String(member.id), data: { discordId, by: input.by ?? 'cli' } })
  })
  return member
}

/**
 * Anfrage „Konto zuordnen“ annehmen. Die Person hat selbst angefragt, daher gilt die Verknüpfung sofort als bestätigt.
 * `callsign` überschreibt das angefragte Callsign (Tippfehler in der Anfrage).
 */
export async function acceptClaim(db: Database, input: { claimId: number, callsign?: string, by?: string }, now = new Date()) {
  const [claim] = await db.select().from(s.discordClaim).where(eq(s.discordClaim.id, input.claimId)).limit(1)
  if (!claim || claim.status !== 'open') throw new AccountError(`Keine offene Anfrage #${input.claimId}.`)
  const member = await memberByCallsign(db, input.callsign ?? claim.requestedCallsign)
  await assertFree(db, claim.discordId, member.id)
  await db.transaction(async (tx) => {
    await tx.delete(s.externalIdentity).where(and(eq(s.externalIdentity.memberId, member.id), eq(s.externalIdentity.provider, 'discord')))
    await tx.insert(s.externalIdentity).values({
      memberId: member.id, provider: 'discord', externalId: claim.discordId, displayName: claim.discordName,
      via: 'Anfrage bestätigt', linkedAt: now, confirmedAt: now,
    })
    await tx.update(s.discordClaim).set({ status: 'accepted', memberId: member.id, decidedAt: now }).where(eq(s.discordClaim.id, claim.id))
    await tx.update(s.session).set({ memberId: member.id }).where(eq(s.session.discordId, claim.discordId))
    await tx.insert(s.recordEntry).values({
      memberId: member.id, date: berlinDate(now), kind: 'DISCORD',
      text: `Discord-Konto „${claim.discordName}“ zugeordnet (Anfrage vom ${berlinDate(claim.createdAt)}).`, byName: input.by ?? 'Kommandozeile',
    })
    await tx.insert(s.auditLog).values({ at: now, action: 'account.discord.claim.accept', entity: 'member', entityId: String(member.id), data: { discordId: claim.discordId, claimId: claim.id } })
  })
  return { member, claim }
}

export async function rejectClaim(db: Database, claimId: number, now = new Date()) {
  const [result] = await db.update(s.discordClaim).set({ status: 'rejected', decidedAt: now })
    .where(and(eq(s.discordClaim.id, claimId), eq(s.discordClaim.status, 'open')))
  if (result.affectedRows === 0) throw new AccountError(`Keine offene Anfrage #${claimId}.`)
}

/** Verbindung lösen; alle Sitzungen dieses Discord-Kontos enden sofort */
export async function unlinkDiscord(db: Database, callsign: string, now = new Date()) {
  const member = await memberByCallsign(db, callsign)
  const [link] = await db.select().from(s.externalIdentity)
    .where(and(eq(s.externalIdentity.memberId, member.id), eq(s.externalIdentity.provider, 'discord'))).limit(1)
  if (!link) throw new AccountError(`„${member.callsign}“ hat kein Discord-Konto verbunden.`)
  await db.transaction(async (tx) => {
    await tx.delete(s.externalIdentity).where(eq(s.externalIdentity.id, link.id))
    await tx.update(s.session).set({ revokedAt: now, memberId: null }).where(and(eq(s.session.discordId, link.externalId), isNull(s.session.revokedAt)))
    await tx.insert(s.recordEntry).values({ memberId: member.id, date: berlinDate(now), kind: 'DISCORD', text: 'Discord-Verbindung gelöst.', byName: 'Kommandozeile' })
    await tx.insert(s.auditLog).values({ at: now, action: 'account.discord.unlink', entity: 'member', entityId: String(member.id), data: { discordId: link.externalId } })
  })
  return member
}
