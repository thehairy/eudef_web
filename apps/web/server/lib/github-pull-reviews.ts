/**
 * Entwicklerportal › 03 GitHub: Testvermerke an PRs des Portal-Repos. Ein Superuser markiert einen PR als „getestet“
 * oder „fehlerhaft“, optional mit Kommentar, und kann aus „fehlerhaft“ gleich ein BUG-Ticket anlegen. Vermerke bleiben
 * als Verlauf; es gilt der neueste. Der Stand (Head-Commit) wird mitgeschrieben, damit neue Commits den Vermerk als
 * „älter“ zeigen.
 *
 * Das Ticket wird bewusst NICHT als PR-Verknüpfung (portal_wish_pull) an den PR gehängt: Die Regeln im Job
 * wishes:ship würden es sonst mit genau dem fehlerhaften PR auf „Im Test“ bzw. „Umgesetzt“ schieben. Der PR steht im
 * Ticket-Text; den Fix-PR verknüpft man wie gewohnt im Ticket.
 */
import { and, desc, eq, inArray, schema as s } from '@eudef/db'
import { pullBugDraft, type PullVerdict, WISH_PRIORITIES, wishKey } from '@eudef/domain'
import { z } from 'zod'
import type { GithubConfig } from './github.ts'
import { loadPullDetail } from './github-pulls.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { createTicket } from './portal-wishes.ts'

export const ReviewInput = z.object({
  verdict: z.enum(s.PULL_REVIEW_VERDICTS),
  comment: z.string().trim().max(2000, 'Kommentar höchstens 2000 Zeichen.').default(''),
  /** Stand, den die Person gesehen und getestet hat */
  sha: z.string().regex(/^[0-9a-f]{40}$/i),
  /** nur bei „fehlerhaft“: BUG-Ticket anlegen */
  ticket: z.object({
    priority: z.enum(WISH_PRIORITIES).default('high'),
    assignToMe: z.boolean().default(true),
  }).nullable().default(null),
})
export type ReviewInput = z.input<typeof ReviewInput>

export interface PullReviewView {
  id: number
  verdict: PullVerdict
  comment: string
  headSha: string
  by: string | null
  byId: number | null
  at: string
  ticket: string | null
}

/** Verlauf eines PRs, neuester zuerst */
export async function loadPullReviews(db: Db, number: number): Promise<PullReviewView[]> {
  const rows = await db.select({
    r: s.githubPullReview,
    by: s.member.callsign,
    kind: s.portalWish.kind,
    seq: s.portalWish.seq,
  }).from(s.githubPullReview)
    .leftJoin(s.member, eq(s.member.id, s.githubPullReview.memberId))
    .leftJoin(s.portalWish, eq(s.portalWish.id, s.githubPullReview.wishId))
    .where(eq(s.githubPullReview.number, number))
    .orderBy(desc(s.githubPullReview.createdAt), desc(s.githubPullReview.id))
  return rows.map(x => ({
    id: x.r.id,
    verdict: x.r.verdict,
    comment: x.r.comment,
    headSha: x.r.headSha,
    by: x.by,
    byId: x.r.memberId,
    at: x.r.createdAt.toISOString(),
    ticket: x.kind && x.seq ? wishKey(x.kind, x.seq) : null,
  }))
}

export interface LatestReview { verdict: PullVerdict, headSha: string, by: string | null, at: string, comment: string }

/** Je PR der neueste Vermerk (für Chips in der Liste und die Merge-Warnung) */
export async function latestPullReviews(db: Db, numbers: readonly number[]): Promise<Map<number, LatestReview>> {
  const out = new Map<number, LatestReview>()
  if (!numbers.length) return out
  const rows = await db.select({ r: s.githubPullReview, by: s.member.callsign }).from(s.githubPullReview)
    .leftJoin(s.member, eq(s.member.id, s.githubPullReview.memberId))
    .where(inArray(s.githubPullReview.number, [...new Set(numbers)]))
    .orderBy(desc(s.githubPullReview.createdAt), desc(s.githubPullReview.id))
  for (const { r, by } of rows) {
    if (!out.has(r.number)) out.set(r.number, { verdict: r.verdict, headSha: r.headSha, by, at: r.createdAt.toISOString(), comment: r.comment })
  }
  return out
}

/** PRs, deren neuester Vermerk „fehlerhaft“ ist */
export async function brokenPulls(db: Db, numbers: readonly number[]): Promise<Set<number>> {
  const latest = await latestPullReviews(db, numbers)
  return new Set([...latest].filter(([, r]) => r.verdict === 'broken').map(([n]) => n))
}

export async function addPullReview(db: Db, actor: Actor, cfg: GithubConfig, n: number, raw: ReviewInput, now = new Date()) {
  const i = ReviewInput.parse(raw)
  if (i.ticket && i.verdict !== 'broken') throw new ServiceError('Ein Ticket gibt es nur bei „fehlerhaft“.', 400)
  const detail = await loadPullDetail(cfg, n)
  let ticket: { id: number, key: string } | null = null
  if (i.ticket) {
    const draft = pullBugDraft({ number: n, title: detail.title, url: detail.url, sha: i.sha, comment: i.comment })
    const created = await createTicket(db, actor, {
      kind: 'bug', title: draft.title, body: draft.body, priority: i.ticket.priority,
      assigneeIds: i.ticket.assignToMe ? [actor.id] : [],
    }, now)
    ticket = { id: created.id, key: created.key }
    await db.insert(s.portalWishEntry).values({ wishId: created.id, authorId: actor.id, type: 'event', internal: true, body: `Aus dem Test von PR #${n} angelegt`, createdAt: now })
  }
  const [res] = await db.insert(s.githubPullReview).values({
    number: n, verdict: i.verdict, comment: i.comment, headSha: i.sha.toLowerCase(), memberId: actor.id, wishId: ticket?.id ?? null, createdAt: now,
  })
  await db.insert(s.auditLog).values({
    actorId: actor.id, action: 'github.review', entity: 'github_pull', entityId: String(n),
    data: { verdict: i.verdict, sha: i.sha, ticket: ticket?.key ?? null },
  })
  return { id: res.insertId, ticket: ticket?.key ?? null }
}

/** Vermerk zurücknehmen (Versehen); ein angelegtes Ticket bleibt */
export async function deletePullReview(db: Db, actor: Actor, n: number, id: number) {
  const [r] = await db.select().from(s.githubPullReview).where(and(eq(s.githubPullReview.id, id), eq(s.githubPullReview.number, n)))
  if (!r) throw new ServiceError('Vermerk nicht gefunden.', 404)
  await db.delete(s.githubPullReview).where(eq(s.githubPullReview.id, id))
  await db.insert(s.auditLog).values({
    actorId: actor.id, action: 'github.review.delete', entity: 'github_pull', entityId: String(n),
    data: { verdict: r.verdict, sha: r.headSha, by: r.memberId },
  })
  return { ok: true }
}
