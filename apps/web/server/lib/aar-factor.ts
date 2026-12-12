/**
 * WUN-47: Faktor auf die Missionszeit genehmigen. Den Faktor frei setzen darf nur „Alle Missionen verwalten“. Trägt
 * jemand ohne das Recht im AAR einen Faktor ≠ 1 ein, wird der AAR trotzdem veröffentlicht, gutgeschrieben wird aber
 * Faktor 1, bis jemand mit „Alle Missionen verwalten“ den beantragten Faktor genehmigt (dann wird nachgebucht wie in
 * der Nachbearbeitung) oder mit Begründung ablehnt (dann bleibt Faktor 1).
 */
import { and, asc, eq, inArray, schema as s, type Database } from '@eudef/db'
import { fmtHours } from '@eudef/domain'
import { editEvent, type EventEditInput, type Viewer } from './event.ts'
import { ServiceError } from './member-admin.ts'
import { notifyMembers, resolveAudience } from './notifications.ts'
import type { Db } from './people.ts'

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]

const fac = (f: number) => String(f).replace('.', ',')
const hm = (d: Date | null) => d ? new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d) : ''

/** Vermerk im AAR, solange der Faktor auf Genehmigung wartet (wird bei der Entscheidung ersetzt) */
export function factorPendingNote(f: number): string {
  return `Faktor ${fac(f)} beantragt – wartet auf Genehmigung durch „Alle Missionen verwalten“, bis dahin zählt Faktor 1`
}

const isPendingNote = (n: string) => /^Faktor [\d,]+ beantragt – wartet auf Genehmigung/.test(n)

/** Wer genehmigen darf: alle mit „Alle Missionen verwalten“ (Superuser eingeschlossen) */
export async function factorApprovers(db: Db): Promise<number[]> {
  return resolveAudience(db, { careerIds: [], postIds: [], memberIds: [], permissions: ['mission.manage'] })
}

/** Glocke an alle, die genehmigen dürfen (ohne die Person, die den AAR geschrieben hat) */
export async function notifyFactorRequest(db: Db, operationId: number, v: Viewer, now = new Date()) {
  const [r] = await db.select({ title: s.operation.title, factor: s.aar.factorRequest })
    .from(s.aar).innerJoin(s.operation, eq(s.operation.id, s.aar.operationId))
    .where(and(eq(s.aar.operationId, operationId), eq(s.aar.factorStatus, 'pending')))
  if (!r || r.factor == null) return
  const to = (await factorApprovers(db)).filter(id => id !== v.id)
  if (!to.length) return
  await notifyMembers(db, to, {
    title: 'AAR: Faktor wartet auf Genehmigung',
    body: `${v.callsign} hat im AAR zu „${r.title}“ Faktor ${fac(Number(r.factor))} auf die Missionszeit eingetragen. Bis zur Genehmigung zählt Faktor 1.`,
    link: `/portal/einsaetze/${operationId}`,
    dedupeKey: `aar-factor:${operationId}`,
  }, now)
}

/** Offene Anträge für das Dashboard (nur mit „Alle Missionen verwalten“) */
export async function pendingFactorRequests(db: Db) {
  const rows = await db.select({
    operationId: s.operation.id,
    title: s.operation.title,
    date: s.operation.date,
    factor: s.aar.factorRequest,
    by: s.member.callsign,
  }).from(s.aar).innerJoin(s.operation, eq(s.operation.id, s.aar.operationId))
    .leftJoin(s.member, eq(s.member.id, s.aar.authorId))
    .where(eq(s.aar.factorStatus, 'pending'))
    .orderBy(asc(s.operation.date), asc(s.operation.id))
  return rows.map(r => ({ operationId: r.operationId, title: r.title, date: r.date, factor: Number(r.factor ?? 1), by: r.by ?? '—' }))
}

/**
 * Beantragten Faktor genehmigen (nachbuchen wie in der Nachbearbeitung: Einsatzzeit, anteilige Zeiten, Ausbildungszeit,
 * Akteneinträge) oder mit Begründung ablehnen (Faktor 1 bleibt).
 */
export async function decideAarFactor(db: Database, v: Viewer, operationId: number, input: { approve: boolean, reason: string }, now = new Date()) {
  if (!v.permissions.includes('mission.manage')) throw new ServiceError('Den Faktor genehmigt „Alle Missionen verwalten“.', 403)
  const reason = input.reason.trim().slice(0, 512)
  if (!input.approve && !reason) throw new ServiceError('Bitte begründe die Ablehnung.', 400)
  const res = await db.transaction(async (tx: Tx) => {
    const [op] = await tx.select().from(s.operation).where(eq(s.operation.id, operationId)).for('update')
    if (!op) throw new ServiceError('Event nicht gefunden.', 404)
    const [aar] = await tx.select().from(s.aar).where(eq(s.aar.operationId, operationId))
    if (!aar || aar.factorStatus !== 'pending' || aar.factorRequest == null) throw new ServiceError('Hier wartet kein Faktor auf Genehmigung.', 409)
    const requested = Number(aar.factorRequest)
    const notes = (aar.notes ?? []).filter(n => !isPendingNote(n))
    notes.push(input.approve
      ? `Faktor ${fac(requested)} genehmigt von ${v.callsign}`
      : `Faktor ${fac(requested)} abgelehnt von ${v.callsign}: ${reason} – es zählt Faktor 1`)
    if (input.approve) {
      const parts = await tx.select().from(s.participation).where(eq(s.participation.operationId, operationId))
      const edit: EventEditInput = {
        start: hm(op.startsAt ?? aar.creditStart),
        end: hm(op.endsAt ?? aar.creditEnd),
        factor: String(requested),
        offDutyCounted: op.offDutyCounted,
        extraTraining: (aar.extraTraining ?? []).map(q => ({ areaId: q.areaId, hours: q.hours })),
        notes: notes.join('\n'),
        rows: parts.filter(p => p.memberId).map(p => ({ memberId: p.memberId!, roleId: p.roleId, role: p.roleName, areaId: p.areaId, from: hm(p.arrivedAt), to: hm(p.leftAt) })),
      }
      /* Genehmigen heißt nachbuchen wie in der Nachbearbeitung; das Recht dazu gibt die Genehmigung selbst */
      await editEvent(tx as unknown as Database, { ...v, permissions: [...v.permissions, 'event.edit'] }, operationId, edit, now)
    }
    else {
      await tx.update(s.aar).set({ notes }).where(eq(s.aar.id, aar.id))
    }
    /* Die Sperre auf dem Einsatz (for update) verhindert, dass zwei gleichzeitig entscheiden */
    await tx.update(s.aar).set({ factorStatus: input.approve ? 'approved' : 'rejected', factorDecidedById: v.id, factorDecidedAt: now, factorDecisionReason: reason }).where(eq(s.aar.id, aar.id))
    const [after] = await tx.select({ credit: s.operation.creditHours }).from(s.operation).where(eq(s.operation.id, operationId))
    await tx.insert(s.eventEdit).values({
      operationId,
      byId: v.id,
      text: input.approve ? `Faktor ${fac(requested)} genehmigt (${fmtHours(after?.credit ?? 0)} pro Teilnehmer)` : `Faktor ${fac(requested)} abgelehnt: ${reason}`,
      at: now,
    })
    await tx.insert(s.auditLog).values({ actorId: v.id, action: input.approve ? 'aar.factor.approve' : 'aar.factor.reject', entity: 'operation', entityId: String(operationId), data: { factor: requested, reason } })
    return { title: op.title, authorId: aar.authorId, requested }
  })
  /* Wer den AAR geschrieben hat, erfährt die Entscheidung */
  if (res.authorId && res.authorId !== v.id) {
    try {
      await notifyMembers(db, [res.authorId], {
        title: input.approve ? 'AAR: Faktor genehmigt' : 'AAR: Faktor abgelehnt',
        body: input.approve
          ? `${v.callsign} hat Faktor ${fac(res.requested)} für „${res.title}“ genehmigt. Die Stunden sind nachgebucht.`
          : `${v.callsign} hat Faktor ${fac(res.requested)} für „${res.title}“ abgelehnt: ${reason}. Es bleibt bei Faktor 1.`,
        link: `/portal/einsaetze/${operationId}`,
      }, now)
    }
    catch (e) {
      console.error('[aar] Benachrichtigung zur Faktor-Entscheidung fehlgeschlagen', e)
    }
  }
  return { approved: input.approve }
}

/** Stand für die Einsatzseite; null = keine Genehmigung nötig gewesen */
export async function factorRequestView(db: Db, aar: { factorStatus: 'pending' | 'approved' | 'rejected' | null, factorRequest: number | null, factorDecidedById: number | null, factorDecidedAt: Date | null, factorDecisionReason: string, authorId: number | null }, v: Viewer) {
  if (!aar.factorStatus || aar.factorRequest == null) return null
  const ids = [aar.factorDecidedById, aar.authorId].filter((x): x is number => x != null)
  const names = new Map(ids.length ? (await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, ids))).map(m => [m.id, m.callsign]) : [])
  return {
    factor: Number(aar.factorRequest),
    status: aar.factorStatus,
    by: aar.authorId ? names.get(aar.authorId) ?? '' : '',
    decidedBy: aar.factorDecidedById ? names.get(aar.factorDecidedById) ?? '' : '',
    decidedAt: aar.factorDecidedAt ? aar.factorDecidedAt.toISOString() : null,
    reason: aar.factorDecisionReason,
    canDecide: aar.factorStatus === 'pending' && v.permissions.includes('mission.manage'),
  }
}
