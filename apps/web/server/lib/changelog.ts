/**
 * 07 Changelog: Einträge mit Datum, Titel, Tags und Punkten, neueste oben (CL-01).
 * Lesen dürfen alle Mitglieder; anlegen, ändern und löschen mit „Changelog pflegen“ (changelog.edit; in der Demo nur Superuser).
 */
import { desc, eq, schema as s } from '@eudef/db'
import { z } from 'zod'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

export const ChangelogInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Datum als JJJJ-MM-TT'),
  title: z.string().trim().min(1, 'Titel fehlt').max(255),
  tags: z.array(z.string().trim().min(1).max(40)).max(10),
  items: z.array(z.string().trim().min(1).max(2000)).min(1, 'Mindestens ein Punkt').max(40),
})
export type ChangelogInput = z.infer<typeof ChangelogInput>

/** Neueste zuerst: nach Datum, bei gleichem Datum der zuletzt angelegte oben */
export async function loadChangelog(db: Db) {
  const rows = await db.select().from(s.changelogEntry).orderBy(desc(s.changelogEntry.date), desc(s.changelogEntry.id))
  return rows.map(r => ({ id: r.id, date: r.date, title: r.title, tags: r.tags, items: r.items, discordPostedAt: r.discordPostedAt?.toISOString() ?? null }))
}

const clean = (x: ChangelogInput): ChangelogInput => ({ ...x, tags: [...new Set(x.tags)], items: x.items.filter(Boolean) })

export async function addChangelog(db: Db, actor: Actor, input: ChangelogInput) {
  const v = clean(input)
  const [res] = await db.insert(s.changelogEntry).values(v)
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'changelog.add', entity: 'changelog', entityId: String(res.insertId), data: { title: v.title } })
  return { id: res.insertId }
}

export async function updateChangelog(db: Db, actor: Actor, id: number, input: ChangelogInput) {
  const v = clean(input)
  const [res] = await db.update(s.changelogEntry).set(v).where(eq(s.changelogEntry.id, id))
  if (!res.affectedRows) throw new ServiceError('Eintrag nicht gefunden.', 404)
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'changelog.update', entity: 'changelog', entityId: String(id), data: { title: v.title } })
  return { id }
}

export async function deleteChangelog(db: Db, actor: Actor, id: number) {
  const [res] = await db.delete(s.changelogEntry).where(eq(s.changelogEntry.id, id))
  if (!res.affectedRows) throw new ServiceError('Eintrag nicht gefunden.', 404)
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'changelog.delete', entity: 'changelog', entityId: String(id), data: {} })
  return { ok: true }
}
