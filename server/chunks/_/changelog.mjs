import { z } from 'zod';
import { S as ServiceError } from './member-admin.mjs';
import { aI as changelogEntry, g as auditLog } from './db.mjs';
import { desc, eq } from 'drizzle-orm';

const ChangelogInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Datum als JJJJ-MM-TT"),
  title: z.string().trim().min(1, "Titel fehlt").max(255),
  tags: z.array(z.string().trim().min(1).max(40)).max(10),
  items: z.array(z.string().trim().min(1).max(2e3)).min(1, "Mindestens ein Punkt").max(40)
});
async function loadChangelog(db) {
  const rows = await db.select().from(changelogEntry).orderBy(desc(changelogEntry.date), desc(changelogEntry.id));
  return rows.map((r) => ({ id: r.id, date: r.date, title: r.title, tags: r.tags, items: r.items }));
}
const clean = (x) => ({ ...x, tags: [...new Set(x.tags)], items: x.items.filter(Boolean) });
async function addChangelog(db, actor, input) {
  const v = clean(input);
  const [res] = await db.insert(changelogEntry).values(v);
  await db.insert(auditLog).values({ actorId: actor.id, action: "changelog.add", entity: "changelog", entityId: String(res.insertId), data: { title: v.title } });
  return { id: res.insertId };
}
async function updateChangelog(db, actor, id, input) {
  const v = clean(input);
  const [res] = await db.update(changelogEntry).set(v).where(eq(changelogEntry.id, id));
  if (!res.affectedRows) throw new ServiceError("Eintrag nicht gefunden.", 404);
  await db.insert(auditLog).values({ actorId: actor.id, action: "changelog.update", entity: "changelog", entityId: String(id), data: { title: v.title } });
  return { id };
}
async function deleteChangelog(db, actor, id) {
  const [res] = await db.delete(changelogEntry).where(eq(changelogEntry.id, id));
  if (!res.affectedRows) throw new ServiceError("Eintrag nicht gefunden.", 404);
  await db.insert(auditLog).values({ actorId: actor.id, action: "changelog.delete", entity: "changelog", entityId: String(id), data: {} });
  return { ok: true };
}

export { ChangelogInput as C, addChangelog as a, deleteChangelog as d, loadChangelog as l, updateChangelog as u };
//# sourceMappingURL=changelog.mjs.map
