/**
 * 09 Tickets › Backlog: Patchnotes-Entwurf für ein Release. Legt in 07.2 Redaktion eine Ausgabe als Entwurf an, mit
 * einem Punkt je Ticket des Releases, das „Für Patchnotes“ (TICKET_PATCHNOTES_FIELD) = Ja hat. Der Ticket-Titel ist nur
 * der Vorschlag; die Redaktion formuliert für Mitglieder um und veröffentlicht wie gewohnt. Kein eigenes Datenmodell:
 * es sind die üblichen Funktionen der Redaktion (Entwurf anlegen, speichern), damit PRs im Eingang als übernommen gelten.
 */
import { and, eq, inArray, isNotNull, ne, schema as s } from '@eudef/db'
import { CHANGELOG_LIMITS, type ChangelogType, TICKET_PATCHNOTES_FIELD, type WishKind, wishKey } from '@eudef/domain'
import { createChangelogDraft, saveChangelogEntry } from './changelog.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { loadTicketConfig } from './tickets.ts'

/** Art des Punkts je Ticket-Art: Fehler → Behoben, Wunsch → Neu, Feedback → Verbessert */
export const PATCHNOTE_TYPE: Record<WishKind, ChangelogType> = { bug: 'fixed', wish: 'new', feedback: 'improved' }

export const patchnotesTitle = (release: string) => `Patchnotes: ${release}`.slice(0, CHANGELOG_LIMITS.title)

/**
 * Entwurf anlegen. Gibt es schon einen Entwurf mit demselben Titel (zweiter Klick), kommt dieser zurück, statt einen
 * zweiten anzulegen. Abgelehnte Tickets fehlen. PRs, die schon in einer anderen Ausgabe stehen, werden nicht umgehängt.
 */
export async function createReleasePatchnotes(db: Db, actor: Actor, releaseId: number, now = new Date()) {
  const [rel] = await db.select().from(s.portalRelease).where(eq(s.portalRelease.id, releaseId))
  if (!rel) throw new ServiceError('Release nicht gefunden.', 404)
  const title = patchnotesTitle(rel.name)
  const [existing] = await db.select({ id: s.changelogEntry.id }).from(s.changelogEntry)
    .where(and(eq(s.changelogEntry.title, title), eq(s.changelogEntry.status, 'draft'))).limit(1)
  if (existing) return { id: existing.id, items: null, existing: true, link: `/portal/changelog/redaktion?id=${existing.id}` }

  const rows = await db.select({
    id: s.portalWish.id, kind: s.portalWish.kind, seq: s.portalWish.seq, title: s.portalWish.title, component: s.portalWish.component, fields: s.portalWish.fields,
  }).from(s.portalWish).where(and(eq(s.portalWish.releaseId, releaseId), ne(s.portalWish.status, 'declined')))
  const picked = rows.filter(r => r.fields?.[TICKET_PATCHNOTES_FIELD] === true).sort((a, b) => a.id - b.id)
  if (!picked.length) throw new ServiceError('Kein Ticket in diesem Release ist „Für Patchnotes“ markiert.', 400)

  const cfg = await loadTicketConfig(db)
  const pulls = await db.select().from(s.portalWishPull).where(inArray(s.portalWishPull.wishId, picked.map(r => r.id)))
  const nums = [...new Set(pulls.map(p => p.number))]
  // PRs, die schon in einer anderen Ausgabe stehen, bleiben dort (sonst würde der Entwurf sie wegnehmen)
  const elsewhere = new Set(nums.length
    ? (await db.select({ n: s.changelogPr.number }).from(s.changelogPr)
        .where(and(inArray(s.changelogPr.number, nums), eq(s.changelogPr.status, 'taken'), isNotNull(s.changelogPr.entryId)))).map(r => r.n)
    : [])
  const items = picked.map(r => ({
    type: PATCHNOTE_TYPE[r.kind],
    area: (cfg.components.find(c => c.id === r.component)?.name ?? 'Portal').slice(0, CHANGELOG_LIMITS.area),
    text: r.title.slice(0, CHANGELOG_LIMITS.text),
    visibility: 'all' as const,
    prs: pulls.filter(p => p.wishId === r.id && !elsewhere.has(p.number)).map(p => p.number).sort((a, b) => a - b),
    changes: [],
    image: null,
  }))

  const { id } = await createChangelogDraft(db, actor, now, title)
  await saveChangelogEntry(db, actor, id, { title, summary: '', coverImage: null, items }, now)
  await db.insert(s.auditLog).values({
    actorId: actor.id, action: 'tickets.release.patchnotes', entity: 'portal_release', entityId: String(releaseId),
    data: { entryId: id, tickets: picked.map(r => wishKey(r.kind, r.seq)) },
  })
  return { id, items: items.length, existing: false, link: `/portal/changelog/redaktion?id=${id}` }
}
