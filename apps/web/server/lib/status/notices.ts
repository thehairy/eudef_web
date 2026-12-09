/**
 * Meldungen auf der Statusseite schreiben (Recht „Serverstatus: Meldungen schreiben“): Wartung ankündigen, Störung
 * melden, Hinweis geben, fortschreiben, beenden, löschen. Discord und Glocke erledigt der Job `status:check` im
 * nächsten Takt (Beginn, sobald die Meldung läuft; Ende, sobald sie vorbei ist).
 */
import { eq, schema as s } from '@eudef/db'
import { isGameserverKey, NOTICE_KINDS, STATUS_SERVICES } from '@eudef/domain'
import { z } from 'zod'
import { type Actor, ServiceError } from '../member-admin.ts'
import type { Db } from '../people.ts'

export const NoticeInput = z.object({
  kind: z.enum(NOTICE_KINDS),
  title: z.string().trim().min(3, 'Bitte einen Titel eingeben.').max(160),
  body: z.string().trim().max(4000),
  /** Feste Dienste oder `gs:<id>` je Gameserver */
  services: z.array(z.string().refine(k => (STATUS_SERVICES as readonly string[]).includes(k) || isGameserverKey(k), 'Unbekannter Dienst.')).min(1, 'Bitte mindestens einen Dienst auswählen.'),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().nullable(),
  discordPost: z.boolean(),
  notifyAll: z.boolean(),
})
export type NoticeInput = z.infer<typeof NoticeInput>

function check(input: NoticeInput) {
  if (input.endsAt && input.endsAt <= input.startsAt) throw new ServiceError('Das Ende muss nach dem Beginn liegen.')
  if (input.kind === 'maintenance' && !input.endsAt) throw new ServiceError('Eine Wartung braucht ein (ungefähres) Ende.')
}

async function loadNotice(db: Db, id: number) {
  const [n] = await db.select().from(s.statusNotice).where(eq(s.statusNotice.id, id))
  if (!n) throw new ServiceError('Meldung nicht gefunden.', 404)
  return n
}

export async function createNotice(db: Db, actor: Actor, raw: NoticeInput, now = new Date()) {
  const input = NoticeInput.parse(raw)
  check(input)
  const [res] = await db.insert(s.statusNotice).values({
    ...input,
    services: [...new Set(input.services)],
    createdById: actor.id,
    createdAt: now,
    updatedAt: now,
  })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'status.notice.create', entity: 'status_notice', entityId: String(res.insertId), data: { kind: input.kind, title: input.title } })
  return { id: res.insertId }
}

export async function updateNotice(db: Db, actor: Actor, id: number, raw: NoticeInput, now = new Date()) {
  const n = await loadNotice(db, id)
  const input = NoticeInput.parse(raw)
  check(input)
  await db.update(s.statusNotice).set({
    ...input,
    services: [...new Set(input.services)],
    // Schon gepostet: kein zweiter Beginn-Post; neu eingeschaltet für eine laufende Meldung: Post im nächsten Takt
    discordStartedAt: input.discordPost ? n.discordStartedAt : null,
    updatedAt: now,
  }).where(eq(s.statusNotice.id, id))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'status.notice.update', entity: 'status_notice', entityId: String(id), data: { title: input.title } })
  return { ok: true }
}

/** Fortschreibung („Server wird neu gestartet“), optional mit Beenden */
export async function addNoticeUpdate(db: Db, actor: Actor, id: number, text: string, resolve: boolean, now = new Date()) {
  const n = await loadNotice(db, id)
  const t = text.trim().slice(0, 1000)
  if (!t && !resolve) throw new ServiceError('Bitte einen Text eingeben.')
  if (t) await db.insert(s.statusNoticeUpdate).values({ noticeId: id, at: now, text: t, authorId: actor.id })
  if (resolve && !n.resolvedAt) {
    await db.update(s.statusNotice).set({ resolvedAt: now, updatedAt: now }).where(eq(s.statusNotice.id, id))
    if (!t) await db.insert(s.statusNoticeUpdate).values({ noticeId: id, at: now, text: n.kind === 'incident' ? 'Als behoben markiert.' : 'Beendet.', authorId: actor.id })
    // Die automatische Störung gehört dann nicht mehr zum Dienst; fällt er weiter aus, bleibt er „ausgefallen“ ohne neue Meldung
    await db.update(s.statusService).set({ noticeId: null }).where(eq(s.statusService.noticeId, id))
  }
  await db.insert(s.auditLog).values({ actorId: actor.id, action: resolve ? 'status.notice.resolve' : 'status.notice.note', entity: 'status_notice', entityId: String(id), data: { text: t } })
  return { ok: true }
}

export async function deleteNotice(db: Db, actor: Actor, id: number) {
  const n = await loadNotice(db, id)
  await db.update(s.statusService).set({ noticeId: null }).where(eq(s.statusService.noticeId, id))
  await db.delete(s.statusNotice).where(eq(s.statusNotice.id, id))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'status.notice.delete', entity: 'status_notice', entityId: String(id), data: { kind: n.kind, title: n.title } })
  return { ok: true }
}
