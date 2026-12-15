/**
 * Entwicklerportal › 07 Feature-Schalter: Stufe je Schalter (Aus → Superuser → Tester → Alle) und die Tester-Liste.
 * Welche Schalter es gibt, steht im Code (@eudef/domain FEATURE_FLAGS); hier liegen Stufe und Tester in der Datenbank.
 * Umstellen wirkt sofort, ohne Deploy: Der Prozess hält den Stand höchstens FEATURE_CACHE_MS im Speicher und verwirft
 * ihn bei jeder Änderung. Jede Änderung landet im Audit-Log (wer, von → nach).
 * Rückmeldungen zur Beta werden FED-Tickets im Ticket-Board mit dem Schlüssel des Schalters (portal_wish.flag).
 */
import { and, count, desc, eq, inArray, isNotNull, isNull, notInArray, schema as s } from '@eudef/db'
import {
  FEATURE_FLAGS, FEATURE_STAGE_LABEL, FEATURE_STAGES, type FeatureKey, type FeatureStage, featureCleanupDue, featureFeedbackBody,
  featureFeedbackTitle, featureFlagDef, isBetaStage, isFeatureKey, isPermanentFeature, isWishClosed, resolveFeatureStages, stageAllows, viewerFeatures,
  WISH_CLOSED, wishKey,
} from '@eudef/domain'
import { z } from 'zod'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { submitWish } from './portal-wishes.ts'

/** So lange gilt der Stand im Speicher (andere Prozesse sehen eine Änderung spätestens danach) */
export const FEATURE_CACHE_MS = 5_000

interface FeatureState {
  stages: Record<FeatureKey, FeatureStage>
  testers: Set<number>
}

let cache: { at: number, state: Promise<FeatureState> } | null = null

/** Nach jeder Änderung: der nächste Aufruf liest neu */
export function dropFeatureCache() {
  cache = null
}

async function readState(db: Db): Promise<FeatureState> {
  const [rows, testers] = await Promise.all([
    db.select({ key: s.featureFlag.key, stage: s.featureFlag.stage }).from(s.featureFlag),
    db.select({ id: s.featureTester.memberId }).from(s.featureTester),
  ])
  return { stages: resolveFeatureStages(FEATURE_FLAGS, rows), testers: new Set(testers.map(t => t.id)) }
}

export function loadFeatureState(db: Db, now = Date.now()): Promise<FeatureState> {
  if (cache && now - cache.at < FEATURE_CACHE_MS) return cache.state
  const state = readState(db)
  cache = { at: now, state }
  // Fehler nicht zwischenspeichern
  state.catch(() => {
    if (cache?.state === state) cache = null
  })
  return state
}

/** Wer schaut: freigeschaltetes Mitglied (id, Superuser); null = nicht angemeldet oder nicht freigeschaltet */
export interface FeatureViewerRef {
  id: number
  isSuperuser: boolean
}

/** Server-Prüfung: Sieht diese Person den Schalter? (Typsicher: nur Schlüssel aus FEATURE_FLAGS) */
export async function featureEnabled(db: Db, key: FeatureKey, viewer: FeatureViewerRef | null): Promise<boolean> {
  const st = await loadFeatureState(db)
  return stageAllows(st.stages[key], viewer && { isSuperuser: viewer.isSuperuser, isTester: st.testers.has(viewer.id) })
}

/** Für /api/auth/me: welche Schalter die Person sieht und welche davon BETA tragen */
export async function featuresFor(db: Db, viewer: FeatureViewerRef | null): Promise<{ on: FeatureKey[], beta: FeatureKey[] }> {
  const st = await loadFeatureState(db)
  return viewerFeatures(st.stages, viewer && { isSuperuser: viewer.isSuperuser, isTester: st.testers.has(viewer.id) })
}

/* ---------- Seite (Superuser) ---------- */

const HISTORY = 12
const AUDIT_ACTIONS = ['feature.stage', 'feature.tester.add', 'feature.tester.remove'] as const

async function feedbackCounts(db: Db) {
  const rows = await db.select({ flag: s.portalWish.flag, status: s.portalWish.status, n: count() }).from(s.portalWish)
    .where(isNotNull(s.portalWish.flag)).groupBy(s.portalWish.flag, s.portalWish.status)
  const out = new Map<string, { total: number, open: number }>()
  for (const r of rows) {
    const c = out.get(r.flag!) ?? { total: 0, open: 0 }
    c.total += r.n
    if (!isWishClosed(r.status)) c.open += r.n
    out.set(r.flag!, c)
  }
  return out
}

export async function loadFlagsPage(db: Db, now = new Date()) {
  const [rows, testers, members, history, feedback] = await Promise.all([
    db.select({ key: s.featureFlag.key, stage: s.featureFlag.stage, changedAt: s.featureFlag.changedAt, by: s.member.callsign })
      .from(s.featureFlag).leftJoin(s.member, eq(s.member.id, s.featureFlag.changedById)),
    db.select({ id: s.member.id, callsign: s.member.callsign, addedAt: s.featureTester.addedAt })
      .from(s.featureTester).innerJoin(s.member, eq(s.member.id, s.featureTester.memberId)).orderBy(s.member.callsign),
    // Auswahl „Person hinzufügen“: aktive Mitglieder ohne Superuser (die sehen Tester-Schalter ohnehin)
    db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member)
      .where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn), eq(s.member.isSuperuser, false))).orderBy(s.member.callsign),
    db.select({ at: s.auditLog.at, action: s.auditLog.action, entityId: s.auditLog.entityId, data: s.auditLog.data, by: s.member.callsign })
      .from(s.auditLog).leftJoin(s.member, eq(s.member.id, s.auditLog.actorId))
      .where(and(eq(s.auditLog.entity, 'feature'), inArray(s.auditLog.action, [...AUDIT_ACTIONS])))
      .orderBy(desc(s.auditLog.at), desc(s.auditLog.id)).limit(HISTORY),
    feedbackCounts(db),
  ])
  const stages = resolveFeatureStages(FEATURE_FLAGS, rows)
  const testerIds = new Set(testers.map(t => t.id))
  return {
    flags: FEATURE_FLAGS.map((f) => {
      const row = rows.find(r => r.key === f.key && stages[f.key] === r.stage)
      const fb = feedback.get(f.key) ?? { total: 0, open: 0 }
      return {
        key: f.key as FeatureKey,
        title: f.title,
        description: f.description,
        area: f.area,
        pr: 'pr' in f ? (f.pr as number) : null,
        stage: stages[f.key],
        defaultStage: f.defaultStage as FeatureStage,
        /** null = noch nie umgestellt (Standard aus dem Code) */
        changedAt: row?.changedAt.toISOString() ?? null,
        changedBy: row ? (row.by ?? 'Gelöschtes Mitglied') : null,
        feedback: fb,
        cleanup: !isPermanentFeature(f.key) && featureCleanupDue(stages[f.key], row?.changedAt ?? null, fb.open, now),
      }
    }),
    testers: testers.map(t => ({ id: t.id, callsign: t.callsign, addedAt: t.addedAt.toISOString() })),
    candidates: members.filter(m => !testerIds.has(m.id)),
    history: history.map(h => ({
      at: h.at.toISOString(),
      by: h.by ?? 'Gelöschtes Mitglied',
      text: historyText(h.action, h.entityId, h.data),
    })),
  }
}

function historyText(action: string, entityId: string | null, data: Record<string, unknown> | null): string {
  const d = data ?? {}
  if (action === 'feature.stage') {
    const label = (v: unknown) => (typeof v === 'string' && v in FEATURE_STAGE_LABEL ? FEATURE_STAGE_LABEL[v as FeatureStage] : String(v))
    return `${entityId} ${label(d.from)} → ${label(d.to)}`
  }
  const who = typeof d.callsign === 'string' ? d.callsign : `#${String(d.memberId ?? '?')}`
  return action === 'feature.tester.add' ? `Tester hinzugefügt: ${who}` : `Tester entfernt: ${who}`
}

/** Kachel und Hinweise der Übersicht: Schalter in Erprobung, Tester, Schalter zum Ausbauen, offene Rückmeldungen */
export async function loadFlagsSummary(db: Db, now = new Date()) {
  const page = await loadFlagsPage(db, now)
  return {
    total: page.flags.length,
    inTest: page.flags.filter(f => isBetaStage(f.stage)).length,
    testers: page.testers.length,
    cleanup: page.flags.filter(f => f.cleanup).map(f => ({ key: f.key, title: f.title })),
    openFeedback: page.flags.reduce((n, f) => n + f.feedback.open, 0),
  }
}

export const FlagAction = z.discriminatedUnion('op', [
  z.object({ op: z.literal('stage'), key: z.string().refine(isFeatureKey, 'Unbekannter Schalter'), stage: z.enum(FEATURE_STAGES) }),
  z.object({ op: z.literal('tester-add'), memberId: z.number().int().positive() }),
  z.object({ op: z.literal('tester-remove'), memberId: z.number().int().positive() }),
])
export type FlagAction = z.infer<typeof FlagAction>

export async function flagAction(db: Db, actor: Actor, input: FlagAction, now = new Date()) {
  if (input.op === 'stage') {
    const key = input.key as FeatureKey
    const from = (await readState(db)).stages[key]
    if (from === input.stage) return { changed: false }
    await db.transaction(async (tx) => {
      await tx.insert(s.featureFlag).values({ key, stage: input.stage, changedAt: now, changedById: actor.id })
        .onDuplicateKeyUpdate({ set: { stage: input.stage, changedAt: now, changedById: actor.id } })
      await tx.insert(s.auditLog).values({ actorId: actor.id, action: 'feature.stage', entity: 'feature', entityId: key, data: { from, to: input.stage } })
    })
    dropFeatureCache()
    return { changed: true }
  }
  const [m] = await db.select({ id: s.member.id, callsign: s.member.callsign, kind: s.member.kind, dischargedOn: s.member.dischargedOn })
    .from(s.member).where(eq(s.member.id, input.memberId))
  if (!m) throw new ServiceError('Mitglied nicht gefunden.', 404)
  if (input.op === 'tester-add') {
    if (m.kind !== 'person' || m.dischargedOn) throw new ServiceError('Nur aktive Mitglieder können Tester sein.', 400)
    const [had] = await db.select({ id: s.featureTester.memberId }).from(s.featureTester).where(eq(s.featureTester.memberId, m.id))
    if (!had) {
      await db.transaction(async (tx) => {
        await tx.insert(s.featureTester).values({ memberId: m.id, addedAt: now, addedById: actor.id })
        await tx.insert(s.auditLog).values({ actorId: actor.id, action: 'feature.tester.add', entity: 'feature', entityId: 'tester', data: { memberId: m.id, callsign: m.callsign } })
      })
    }
  }
  else {
    const [res] = await db.delete(s.featureTester).where(eq(s.featureTester.memberId, m.id))
    if (res.affectedRows) {
      await db.insert(s.auditLog).values({ actorId: actor.id, action: 'feature.tester.remove', entity: 'feature', entityId: 'tester', data: { memberId: m.id, callsign: m.callsign } })
    }
  }
  dropFeatureCache()
  return { changed: true }
}

/* ---------- Rückmeldung zur Beta ---------- */

/** Pfad im Portal, von dem aus zurückgemeldet wurde (wie beim Einreichen in „Feedback & Wünsche“) */
const Page = z.string().trim().max(255).transform(v => (/^\/portal(\/[\w\-/.?=&%#]*)?$/.test(v) ? v : ''))

export const FlagFeedbackInput = z.object({
  flag: z.string().refine(isFeatureKey, 'Unbekannter Schalter'),
  title: z.string().trim().min(3, 'Bitte einen kurzen Titel angeben (mind. 3 Zeichen).').max(120),
  body: z.string().trim().min(1, 'Bitte beschreiben, was dir aufgefallen ist.').max(4500),
  page: Page.default(''),
})
export type FlagFeedbackInput = z.infer<typeof FlagFeedbackInput>

/** FED-Ticket aus einer Rückmeldung; nur wer die Beta gerade sieht (Stufe Superuser oder Tester) */
export async function submitFlagFeedback(db: Db, actor: Actor & { isSuperuser: boolean }, input: FlagFeedbackInput, now = new Date()) {
  const key = input.flag as FeatureKey
  const def = featureFlagDef(key)!
  const st = await loadFeatureState(db)
  const stage = st.stages[key]
  if (!isBetaStage(stage) || !stageAllows(stage, { isSuperuser: actor.isSuperuser, isTester: st.testers.has(actor.id) })) {
    throw new ServiceError('Zu diesem Teil läuft gerade keine Beta, die du siehst.', 403)
  }
  return submitWish(db, actor, {
    kind: 'feedback',
    title: featureFeedbackTitle(def, input.title),
    body: featureFeedbackBody(def, stage, input.body),
    page: input.page,
    fileIds: [],
  }, now, { flag: key })
}

/* ---------- dashboard.tickets: „Meine Tickets“ auf dem Dashboard ---------- */

/** Eigene offene Tickets aus „Feedback & Wünsche“, neueste zuerst (höchstens `limit`), dazu die Anzahl */
export async function myOpenTickets(db: Db, memberId: number, limit = 5) {
  const where = and(eq(s.portalWish.memberId, memberId), notInArray(s.portalWish.status, [...WISH_CLOSED]))
  const [rows, [{ n } = { n: 0 }]] = await Promise.all([
    db.select({ id: s.portalWish.id, kind: s.portalWish.kind, seq: s.portalWish.seq, title: s.portalWish.title, status: s.portalWish.status })
      .from(s.portalWish).where(where).orderBy(desc(s.portalWish.createdAt), desc(s.portalWish.id)).limit(limit),
    db.select({ n: count() }).from(s.portalWish).where(where),
  ])
  return { total: n, tickets: rows.map(r => ({ id: r.id, key: wishKey(r.kind, r.seq), kind: r.kind, title: r.title, status: r.status })) }
}

/** Steht die Person auf der Tester-Liste? (z. B. für Navigationspunkte „Superuser + Tester“) */
export async function isFeatureTester(db: Db, memberId: number): Promise<boolean> {
  return (await loadFeatureState(db)).testers.has(memberId)
}
