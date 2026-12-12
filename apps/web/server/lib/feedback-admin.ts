/**
 * Erhaltenes Feedback auf dem Dashboard (einmal zeigen, bis die Person es als gelesen markiert) und Löschen von
 * Feedback durch Superuser (Pflicht-Feedback zu einem Event und Feedback an Personen).
 */
import { and, asc, eq, inArray, isNull, schema as s, type Database } from '@eudef/db'
import { hideAnonymousSender } from './event.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

type Superuser = Actor & { isSuperuser?: boolean }

function requireSuper(actor: Superuser) {
  if (!actor.isSuperuser) throw new ServiceError('Feedback löschen dürfen nur Superuser.', 403)
}

/** Neues Feedback an die Person, das sie noch nicht als gelesen markiert hat */
export async function unreadFeedback(db: Db, memberId: number) {
  const rows = await db.select({
    id: s.personFeedback.id,
    at: s.personFeedback.at,
    kind: s.personFeedback.kind,
    text: s.personFeedback.text,
    fromId: s.personFeedback.fromMemberId,
    from: s.member.callsign,
    title: s.personFeedback.missionTitle,
    operationId: s.aar.operationId,
    anonymous: s.personFeedback.anonymous,
  }).from(s.personFeedback)
    .leftJoin(s.member, eq(s.member.id, s.personFeedback.fromMemberId))
    .leftJoin(s.aar, eq(s.aar.id, s.personFeedback.aarId))
    .where(and(eq(s.personFeedback.toMemberId, memberId), isNull(s.personFeedback.readAt)))
    .orderBy(asc(s.personFeedback.at), asc(s.personFeedback.id))
  return rows.map(hideAnonymousSender).map(r => ({ ...r, from: r.anonymous ? 'Anonym' : r.fromId ? r.from ?? 'Mitglied' : 'Ehemaliges Mitglied' }))
}

/** Als gelesen markieren: ein Eintrag oder alle (ids leer); nur eigenes Feedback */
export async function markFeedbackRead(db: Db, memberId: number, ids: number[], now = new Date()) {
  const where = ids.length
    ? and(eq(s.personFeedback.toMemberId, memberId), inArray(s.personFeedback.id, ids), isNull(s.personFeedback.readAt))
    : and(eq(s.personFeedback.toMemberId, memberId), isNull(s.personFeedback.readAt))
  const [r] = await db.update(s.personFeedback).set({ readAt: now }).where(where)
  return { marked: r.affectedRows }
}

export async function deletePersonFeedback(db: Database, actor: Superuser, id: number) {
  requireSuper(actor)
  const [f] = await db.select({ id: s.personFeedback.id, toMemberId: s.personFeedback.toMemberId, kind: s.personFeedback.kind }).from(s.personFeedback).where(eq(s.personFeedback.id, id))
  if (!f) throw new ServiceError('Feedback nicht gefunden.', 404)
  await db.transaction(async (tx) => {
    await tx.delete(s.personFeedback).where(eq(s.personFeedback.id, id))
    await tx.insert(s.auditLog).values({ actorId: actor.id, action: 'feedback.person.delete', entity: 'member', entityId: String(f.toMemberId), data: { feedbackId: id, kind: f.kind } })
  })
}

/**
 * Pflicht-Feedback löschen. Hielt es Stunden zurück, sind sie wieder zurückgehalten, bis die Person erneut abgibt
 * (dieselbe Regel wie ohne Abgabe).
 */
export async function deleteMissionFeedback(db: Database, actor: Superuser, operationId: number, id: number) {
  requireSuper(actor)
  const [f] = await db.select({ id: s.missionFeedback.id, memberId: s.missionFeedback.memberId }).from(s.missionFeedback)
    .innerJoin(s.aar, eq(s.aar.id, s.missionFeedback.aarId))
    .where(and(eq(s.missionFeedback.id, id), eq(s.aar.operationId, operationId)))
  if (!f) throw new ServiceError('Feedback nicht gefunden.', 404)
  await db.transaction(async (tx) => {
    await tx.delete(s.missionFeedback).where(eq(s.missionFeedback.id, id))
    await tx.insert(s.eventEdit).values({ operationId, byId: actor.id, text: 'Ein Feedback wurde gelöscht (Superuser).' })
    await tx.insert(s.auditLog).values({ actorId: actor.id, action: 'feedback.mission.delete', entity: 'operation', entityId: String(operationId), data: { feedbackId: id, memberId: f.memberId } })
  })
}
