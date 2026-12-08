/**
 * Event löschen (nur Superuser): Mission und Einsatz mit allem, was daran hängt.
 *
 * Entfernt werden Slotliste, Anmeldungen, AAR, Teilnahmen (damit die Stunden), Fehlen, Pflicht- und Personen-Feedback
 * zu diesem Event, Ausbildungszeit-Buchungen, Akteneinträge aus der Nachbearbeitung, automatische Sanktionen aus dem
 * Fehlen (samt Stundenabzug und Sperren) und offene Beförderungsvorschläge. Mit der Mission fallen per Cascade auch
 * Galerie-Bilder (samt Papierkorb, Stimmen, Gefällt mir, Markierungen, Meldungen) und die Bingo-Runde (Karten,
 * Meldungen, Einsprüche) weg; die Rückfrage zählt sie mit auf.
 * Bleiben (Verweis wird geleert): bereits entschiedene Beförderungen (der Rang ist gesetzt) und von Hand verhängte
 * Sanktionen, die nur auf das Event verweisen.
 */
import { and, count, eq, inArray, ne, or, schema as s, type Database } from '@eudef/db'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { revokeOffense } from './sanctions.ts'
import { deleteUploads, missionUploadIds } from './uploads.ts'

/** byName automatischer Sanktionen (wie in sanctions.ts) */
const SYSTEM = 'System (Matrix)'

export type EventRef = { operationId: number } | { missionId: number }

interface Resolved {
  missionId: number | null
  operationId: number | null
  aarId: number | null
  title: string
  eventNo: number | null
  type: string
  date: string
}

async function resolve(db: Db, ref: EventRef): Promise<Resolved> {
  if ('operationId' in ref) {
    const [op] = await db.select().from(s.operation).where(eq(s.operation.id, ref.operationId))
    if (!op) throw new ServiceError('Event nicht gefunden.', 404)
    const [aar] = await db.select({ id: s.aar.id }).from(s.aar).where(eq(s.aar.operationId, op.id))
    return { missionId: op.missionId, operationId: op.id, aarId: aar?.id ?? null, title: op.title, eventNo: op.eventNo, type: op.type, date: op.date }
  }
  const [m] = await db.select().from(s.mission).where(eq(s.mission.id, ref.missionId))
  if (!m) throw new ServiceError('Mission nicht gefunden.', 404)
  const [op] = await db.select({ id: s.operation.id }).from(s.operation).where(eq(s.operation.missionId, m.id))
  const [aar] = op ? await db.select({ id: s.aar.id }).from(s.aar).where(eq(s.aar.operationId, op.id)) : []
  return { missionId: m.id, operationId: op?.id ?? null, aarId: aar?.id ?? null, title: m.title, eventNo: m.eventNo, type: m.type, date: m.startsAt.toISOString().slice(0, 10) }
}

const n = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0

/** Was beim Löschen wegfällt bzw. bleibt (für die Rückfrage) */
export async function eventDeletionImpact(db: Db, ref: EventRef) {
  const r = await resolve(db, ref)
  const op = r.operationId
  const aar = r.aarId
  const mid = r.missionId
  const [participants, absences, missionFeedback, personFeedback, records, autoSanctions, trainings, openPromotions, keptPromotions, keptSanctions, signups, galleryImages, bingoCards, bingoReports] = await Promise.all([
    op ? n(db.select({ n: count() }).from(s.participation).where(eq(s.participation.operationId, op))) : 0,
    aar ? n(db.select({ n: count() }).from(s.absence).where(eq(s.absence.aarId, aar))) : 0,
    aar ? n(db.select({ n: count() }).from(s.missionFeedback).where(eq(s.missionFeedback.aarId, aar))) : 0,
    aar ? n(db.select({ n: count() }).from(s.personFeedback).where(eq(s.personFeedback.aarId, aar))) : 0,
    op ? n(db.select({ n: count() }).from(s.recordEntry).where(eq(s.recordEntry.operationId, op))) : 0,
    op ? n(db.select({ n: count() }).from(s.offenseRecord).where(and(eq(s.offenseRecord.operationId, op), eq(s.offenseRecord.byName, SYSTEM)))) : 0,
    op ? n(db.select({ n: count() }).from(s.trainingBooking).where(eq(s.trainingBooking.operationId, op))) : 0,
    op ? n(db.select({ n: count() }).from(s.promotionRequest).where(and(eq(s.promotionRequest.operationId, op), eq(s.promotionRequest.status, 'pending')))) : 0,
    op ? n(db.select({ n: count() }).from(s.promotionRequest).where(and(eq(s.promotionRequest.operationId, op), inArray(s.promotionRequest.status, ['approved', 'rejected'])))) : 0,
    op || r.missionId ? n(db.select({ n: count() }).from(s.offenseRecord).where(manualRefOf(op, r.missionId))) : 0,
    mid ? n(db.select({ n: count() }).from(s.signup).where(eq(s.signup.missionId, mid))) : 0,
    mid ? n(db.select({ n: count() }).from(s.galleryImage).where(eq(s.galleryImage.missionId, mid))) : 0,
    mid ? n(db.select({ n: count() }).from(s.bingoCard).where(eq(s.bingoCard.missionId, mid))) : 0,
    mid ? n(db.select({ n: count() }).from(s.bingoReport).where(eq(s.bingoReport.missionId, mid))) : 0,
  ])
  return {
    title: r.title,
    eventNo: r.eventNo,
    date: r.date,
    remove: { participants, absences, feedback: missionFeedback + personFeedback, records, autoSanctions, trainings, openPromotions, signups, galleryImages, bingoCards, bingoReports },
    keep: { promotions: keptPromotions, sanctions: keptSanctions },
  }
}

/** Von Hand verhängte Sanktionen, die auf das Event verweisen */
function manualRefOf(operationId: number | null, missionId: number | null) {
  const ref = or(
    operationId ? eq(s.offenseRecord.operationId, operationId) : undefined,
    missionId ? eq(s.offenseRecord.missionId, missionId) : undefined,
  )
  return and(ref, ne(s.offenseRecord.byName, SYSTEM))
}

export async function deleteEvent(db: Database, actor: Actor & { isSuperuser?: boolean }, ref: EventRef) {
  if (!actor.isSuperuser) throw new ServiceError('Events löschen dürfen nur Superuser.', 403)
  return db.transaction(async (tx) => {
    const r = await resolve(tx, ref)
    const op = r.operationId

    if (op) {
      /* Automatische Sanktionen aus dem Fehlen: Wirkungen zurücknehmen, dann mit Stundenabzug entfernen */
      const autos = await tx.select({ id: s.offenseRecord.id, memberId: s.offenseRecord.memberId, revokedAt: s.offenseRecord.revokedAt }).from(s.offenseRecord)
        .where(and(eq(s.offenseRecord.operationId, op), eq(s.offenseRecord.byName, SYSTEM)))
      const autoIds = autos.map(a => a.id)
      if (autoIds.length) {
        const pens = await tx.select({ recordId: s.offenseRecordPenalty.recordId, effects: s.offenseRecordPenalty.effects }).from(s.offenseRecordPenalty)
          .where(inArray(s.offenseRecordPenalty.recordId, autoIds))
        for (const a of autos) {
          const lasting = pens.some((p) => {
            const fx = (p.effects ?? {}) as { expel?: boolean, degrade?: unknown }
            return p.recordId === a.id && (!!fx.expel || !!fx.degrade)
          })
          // Degradierung oder Entlassung lässt sich nur über die Rücknahme sauber umkehren
          if (!a.revokedAt && lasting) await revokeOffense(tx, null, a.memberId, a.id, { system: true })
        }
        await tx.delete(s.specialTime).where(inArray(s.specialTime.offenseRecordId, autoIds))
        await tx.delete(s.offenseRecord).where(inArray(s.offenseRecord.id, autoIds))
      }
      /* Feedback an Personen, das zu diesem Event gegeben wurde */
      if (r.aarId) await tx.delete(s.personFeedback).where(eq(s.personFeedback.aarId, r.aarId))
      /* Ausbildungszeit aus dem Event (Gutschriften hängen per Cascade daran) */
      await tx.delete(s.trainingBooking).where(eq(s.trainingBooking.operationId, op))
      /* Offene Beförderungsvorschläge aus dem AAR; entschiedene bleiben ohne Event-Verweis */
      await tx.delete(s.promotionRequest).where(and(eq(s.promotionRequest.operationId, op), eq(s.promotionRequest.status, 'pending')))
      /* Einsatz: AAR, Teilnahmen, Zeus, Rückmeldungen, Zusatzstunden, Fehlen, Pflicht-Feedback, Änderungsprotokoll
       * und die daran gebundenen Akteneinträge fallen per Cascade weg */
      await tx.delete(s.operation).where(eq(s.operation.id, op))
    }
    /* Mission: Slotliste, Anmeldungen, Briefing, Anlagen, Protokolle, Galerie-Bilder und Bingo-Runde (Cascade) */
    if (r.missionId) {
      const files = await missionUploadIds(tx, r.missionId)
      await tx.delete(s.mission).where(eq(s.mission.id, r.missionId))
      await deleteUploads(tx, files)
    }

    await tx.insert(s.auditLog).values({
      actorId: actor.id,
      action: 'event.delete',
      entity: op ? 'operation' : 'mission',
      entityId: String(op ?? r.missionId),
      data: { eventNo: r.eventNo, title: r.title, type: r.type, date: r.date, missionId: r.missionId, operationId: op },
    })
    return { title: r.title }
  })
}
