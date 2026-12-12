import { z } from 'zod';
import { gB as STATUS_SERVICES, gQ as isGameserverKey, gR as NOTICE_KINDS, dq as statusService, gL as statusNotice, L as auditLog, F as ServiceError, gO as statusNoticeUpdate } from '../nitro/nitro.mjs';
import { eq } from 'drizzle-orm';

const NoticeInput = z.object({
  kind: z.enum(NOTICE_KINDS),
  title: z.string().trim().min(3, "Bitte einen Titel eingeben.").max(160),
  body: z.string().trim().max(4e3),
  /** Feste Dienste oder `gs:<id>` je Gameserver */
  services: z.array(z.string().refine((k) => STATUS_SERVICES.includes(k) || isGameserverKey(k), "Unbekannter Dienst.")).min(1, "Bitte mindestens einen Dienst ausw\xE4hlen."),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().nullable(),
  discordPost: z.boolean(),
  notifyAll: z.boolean()
});
function check(input) {
  if (input.endsAt && input.endsAt <= input.startsAt) throw new ServiceError("Das Ende muss nach dem Beginn liegen.");
  if (input.kind === "maintenance" && !input.endsAt) throw new ServiceError("Eine Wartung braucht ein (ungef\xE4hres) Ende.");
}
async function loadNotice(db, id) {
  const [n] = await db.select().from(statusNotice).where(eq(statusNotice.id, id));
  if (!n) throw new ServiceError("Meldung nicht gefunden.", 404);
  return n;
}
async function createNotice(db, actor, raw, now = /* @__PURE__ */ new Date()) {
  const input = NoticeInput.parse(raw);
  check(input);
  const [res] = await db.insert(statusNotice).values({
    ...input,
    services: [...new Set(input.services)],
    createdById: actor.id,
    createdAt: now,
    updatedAt: now
  });
  await db.insert(auditLog).values({ actorId: actor.id, action: "status.notice.create", entity: "status_notice", entityId: String(res.insertId), data: { kind: input.kind, title: input.title } });
  return { id: res.insertId };
}
async function updateNotice(db, actor, id, raw, now = /* @__PURE__ */ new Date()) {
  const n = await loadNotice(db, id);
  const input = NoticeInput.parse(raw);
  check(input);
  await db.update(statusNotice).set({
    ...input,
    services: [...new Set(input.services)],
    // Schon gepostet: kein zweiter Beginn-Post; neu eingeschaltet für eine laufende Meldung: Post im nächsten Takt
    discordStartedAt: input.discordPost ? n.discordStartedAt : null,
    updatedAt: now
  }).where(eq(statusNotice.id, id));
  await db.insert(auditLog).values({ actorId: actor.id, action: "status.notice.update", entity: "status_notice", entityId: String(id), data: { title: input.title } });
  return { ok: true };
}
async function addNoticeUpdate(db, actor, id, text, resolve, now = /* @__PURE__ */ new Date()) {
  const n = await loadNotice(db, id);
  const t = text.trim().slice(0, 1e3);
  if (!t && !resolve) throw new ServiceError("Bitte einen Text eingeben.");
  if (t) await db.insert(statusNoticeUpdate).values({ noticeId: id, at: now, text: t, authorId: actor.id });
  if (resolve && !n.resolvedAt) {
    await db.update(statusNotice).set({ resolvedAt: now, updatedAt: now }).where(eq(statusNotice.id, id));
    if (!t) await db.insert(statusNoticeUpdate).values({ noticeId: id, at: now, text: n.kind === "incident" ? "Als behoben markiert." : "Beendet.", authorId: actor.id });
    await db.update(statusService).set({ noticeId: null }).where(eq(statusService.noticeId, id));
  }
  await db.insert(auditLog).values({ actorId: actor.id, action: resolve ? "status.notice.resolve" : "status.notice.note", entity: "status_notice", entityId: String(id), data: { text: t } });
  return { ok: true };
}
async function deleteNotice(db, actor, id) {
  const n = await loadNotice(db, id);
  await db.update(statusService).set({ noticeId: null }).where(eq(statusService.noticeId, id));
  await db.delete(statusNotice).where(eq(statusNotice.id, id));
  await db.insert(auditLog).values({ actorId: actor.id, action: "status.notice.delete", entity: "status_notice", entityId: String(id), data: { kind: n.kind, title: n.title } });
  return { ok: true };
}

export { NoticeInput as N, addNoticeUpdate as a, createNotice as c, deleteNotice as d, updateNotice as u };
//# sourceMappingURL=notices.mjs.map
