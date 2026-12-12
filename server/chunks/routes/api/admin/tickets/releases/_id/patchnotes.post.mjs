import { hb as portalRelease, F as ServiceError, hc as changelogEntry, hd as portalWish, he as TICKET_PATCHNOTES_FIELD, h1 as loadTicketConfig, hf as portalWishPull, hg as changelogPr, hh as CHANGELOG_LIMITS, bQ as createChangelogDraft, bP as saveChangelogEntry, L as auditLog, hi as wishKey, d as defineEventHandler, G as createError, u as useDb } from '../../../../../../nitro/nitro.mjs';
import { b as requireSuperuser, i as idParam, r as runService, a as actorOf } from '../../../../../../_/service.mjs';
import { eq, and, ne, inArray, isNotNull } from 'drizzle-orm';
import 'unhead/server';
import '../../../../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import 'node:fs/promises';
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const PATCHNOTE_TYPE = { bug: "fixed", wish: "new", feedback: "improved" };
const patchnotesTitle = (release) => `Patchnotes: ${release}`.slice(0, CHANGELOG_LIMITS.title);
async function createReleasePatchnotes(db, actor, releaseId, now = /* @__PURE__ */ new Date()) {
  const [rel] = await db.select().from(portalRelease).where(eq(portalRelease.id, releaseId));
  if (!rel) throw new ServiceError("Release nicht gefunden.", 404);
  const title = patchnotesTitle(rel.name);
  const [existing] = await db.select({ id: changelogEntry.id }).from(changelogEntry).where(and(eq(changelogEntry.title, title), eq(changelogEntry.status, "draft"))).limit(1);
  if (existing) return { id: existing.id, items: null, existing: true, link: `/portal/changelog/redaktion?id=${existing.id}` };
  const rows = await db.select({
    id: portalWish.id,
    kind: portalWish.kind,
    seq: portalWish.seq,
    title: portalWish.title,
    component: portalWish.component,
    fields: portalWish.fields
  }).from(portalWish).where(and(eq(portalWish.releaseId, releaseId), ne(portalWish.status, "declined")));
  const picked = rows.filter((r) => {
    var _a;
    return ((_a = r.fields) == null ? void 0 : _a[TICKET_PATCHNOTES_FIELD]) === true;
  }).sort((a, b) => a.id - b.id);
  if (!picked.length) throw new ServiceError("Kein Ticket in diesem Release ist \u201EF\xFCr Patchnotes\u201C markiert.", 400);
  const cfg = await loadTicketConfig(db);
  const pulls = await db.select().from(portalWishPull).where(inArray(portalWishPull.wishId, picked.map((r) => r.id)));
  const nums = [...new Set(pulls.map((p) => p.number))];
  const elsewhere = new Set(nums.length ? (await db.select({ n: changelogPr.number }).from(changelogPr).where(and(inArray(changelogPr.number, nums), eq(changelogPr.status, "taken"), isNotNull(changelogPr.entryId)))).map((r) => r.n) : []);
  const items = picked.map((r) => {
    var _a, _b;
    return {
      type: PATCHNOTE_TYPE[r.kind],
      area: ((_b = (_a = cfg.components.find((c) => c.id === r.component)) == null ? void 0 : _a.name) != null ? _b : "Portal").slice(0, CHANGELOG_LIMITS.area),
      text: r.title.slice(0, CHANGELOG_LIMITS.text),
      visibility: "all",
      prs: pulls.filter((p) => p.wishId === r.id && !elsewhere.has(p.number)).map((p) => p.number).sort((a, b) => a - b),
      changes: [],
      image: null
    };
  });
  const { id } = await createChangelogDraft(db, actor, now, title);
  await saveChangelogEntry(db, actor, id, { title, summary: "", coverImage: null, items }, now);
  await db.insert(auditLog).values({
    actorId: actor.id,
    action: "tickets.release.patchnotes",
    entity: "portal_release",
    entityId: String(releaseId),
    data: { entryId: id, tickets: picked.map((r) => wishKey(r.kind, r.seq)) }
  });
  return { id, items: items.length, existing: false, link: `/portal/changelog/redaktion?id=${id}` };
}

const patchnotes_post = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  if (!auth.permissions.includes("changelog.edit")) throw createError({ statusCode: 403, statusMessage: "Fehlende Berechtigung" });
  const id = idParam(event);
  return runService(() => createReleasePatchnotes(useDb(), actorOf(auth), id));
});

export { patchnotes_post as default };
//# sourceMappingURL=patchnotes.post.mjs.map
