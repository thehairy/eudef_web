/**
 * Tickets wie Jira (Entwicklerportal › 09 Tickets): Konfiguration (setting 'tickets'), Epics (EPC-n) und Releases.
 * Regeln und Standard in @eudef/domain/tickets.ts; das Speichern der Tickets selbst steckt in portal-wishes.ts.
 */
import { and, asc, desc, eq, inArray, isNull, ne, schema as s, sql } from '@eudef/db'
import { EPIC_COLORS, epicKey, normalizeTicketConfig, TICKET_SETTING, ticketConfigErrors, type TicketConfig } from '@eudef/domain'
import { z } from 'zod'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

/* ---------- Konfiguration ---------- */

export async function loadTicketConfig(db: Db): Promise<TicketConfig> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, TICKET_SETTING)).limit(1)
  return normalizeTicketConfig(row?.value)
}

/**
 * Konfiguration speichern (nur Superuser). Normalisiert (kaputte Einträge fallen weg, Grundstände bleiben), prüft und
 * protokolliert. Standard-Zuständige müssen Superuser sein. Persönliche Filter anderer bleiben erhalten.
 */
export async function saveTicketConfig(db: Db, actor: Actor, raw: unknown): Promise<TicketConfig> {
  const before = await loadTicketConfig(db)
  const cfg = normalizeTicketConfig(raw)
  const errors = ticketConfigErrors(cfg)
  if (errors.length) throw new ServiceError(errors.join(' '), 400)
  const leads = [...new Set(cfg.components.flatMap(c => c.leads))]
  if (leads.length) {
    const rows = await db.select({ id: s.member.id }).from(s.member).where(and(inArray(s.member.id, leads), eq(s.member.isSuperuser, true)))
    const ok = new Set(rows.map(r => r.id))
    for (const c of cfg.components) c.leads = c.leads.filter(id => ok.has(id))
  }
  // Filter: eigene und geteilte aus der Eingabe, persönliche Filter anderer aus dem bisherigen Stand
  cfg.filters = [
    ...cfg.filters.filter(f => f.ownerId === null || f.ownerId === actor.id),
    ...before.filters.filter(f => f.ownerId !== null && f.ownerId !== actor.id),
  ]
  await db.insert(s.setting).values({ key: TICKET_SETTING, value: cfg, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value: cfg, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'tickets.config', entity: 'setting', entityId: TICKET_SETTING, data: { fields: cfg.fields.length, stages: cfg.stages.length, presets: cfg.presets.length } })
  return cfg
}

/* ---------- Epics ---------- */

export const EpicInput = z.object({
  title: z.string().trim().min(2, 'Bitte einen Titel angeben.').max(120),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  body: z.string().trim().max(5000).optional(),
  closed: z.boolean().optional(),
})
export type EpicInput = z.infer<typeof EpicInput>

export async function loadEpics(db: Db) {
  const rows = await db.select().from(s.portalEpic).orderBy(asc(s.portalEpic.seq))
  return rows.map(r => ({ id: r.id, key: epicKey(r.seq), title: r.title, color: r.color, body: r.body ?? '', closed: !!r.closedAt }))
}

export async function createEpic(db: Db, actor: Actor, input: EpicInput) {
  for (let attempt = 0; ; attempt++) {
    try {
      const [r] = await db.select({ n: sql<number>`COALESCE(MAX(${s.portalEpic.seq}), 0)` }).from(s.portalEpic)
      const seq = Number(r?.n ?? 0) + 1
      const color = input.color ?? EPIC_COLORS[(seq - 1) % EPIC_COLORS.length]!
      const [res] = await db.insert(s.portalEpic).values({ seq, title: input.title, color, body: input.body || null })
      await db.insert(s.auditLog).values({ actorId: actor.id, action: 'tickets.epic.create', entity: 'portal_epic', entityId: String(res.insertId), data: { key: epicKey(seq) } })
      return { id: res.insertId, key: epicKey(seq) }
    }
    catch (e) {
      if (attempt < 3 && /Duplicate entry|ER_DUP_ENTRY/i.test(String((e as { cause?: { message?: string } })?.cause?.message ?? (e as Error).message))) continue
      throw e
    }
  }
}

export async function updateEpic(db: Db, actor: Actor, id: number, input: Partial<EpicInput>) {
  const [e] = await db.select().from(s.portalEpic).where(eq(s.portalEpic.id, id))
  if (!e) throw new ServiceError('Epic nicht gefunden.', 404)
  const set: Partial<typeof s.portalEpic.$inferInsert> = {}
  if (input.title) set.title = input.title
  if (input.color) set.color = input.color
  if (input.body !== undefined) set.body = input.body || null
  if (input.closed !== undefined) set.closedAt = input.closed ? (e.closedAt ?? new Date()) : null
  if (Object.keys(set).length) await db.update(s.portalEpic).set(set).where(eq(s.portalEpic.id, id))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'tickets.epic.update', entity: 'portal_epic', entityId: String(id), data: { ...set } })
  return { ok: true }
}

/** Epic löschen: Tickets bleiben, verlieren nur die Zuordnung */
export async function deleteEpic(db: Db, actor: Actor, id: number) {
  await db.delete(s.portalEpic).where(eq(s.portalEpic.id, id))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'tickets.epic.delete', entity: 'portal_epic', entityId: String(id), data: {} })
  return { ok: true }
}

/* ---------- Releases ---------- */

export const ReleaseInput = z.object({
  name: z.string().trim().min(2, 'Bitte einen Namen angeben.').max(80),
  note: z.string().trim().max(200).optional(),
  plannedFor: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
})
export type ReleaseInput = z.infer<typeof ReleaseInput>

/** „Nächster Deploy“ (gibt es immer genau einmal; fehlt er, wird er angelegt) */
export async function nextRelease(db: Db): Promise<number> {
  const [r] = await db.select({ id: s.portalRelease.id }).from(s.portalRelease).where(eq(s.portalRelease.state, 'next')).orderBy(asc(s.portalRelease.id)).limit(1)
  if (r) return r.id
  const [res] = await db.insert(s.portalRelease).values({ name: 'Nächster Deploy', note: 'alles, was mit dem nächsten Deploy-PR live gehen soll', state: 'next' })
  return res.insertId
}

/** Releases fürs Backlog: Nächster Deploy, geplante (nach Datum), die letzten 10 live gegangenen */
export async function loadReleases(db: Db) {
  await nextRelease(db)
  const [open, live] = await Promise.all([
    db.select().from(s.portalRelease).where(ne(s.portalRelease.state, 'live')).orderBy(asc(s.portalRelease.state), asc(s.portalRelease.plannedFor), asc(s.portalRelease.id)),
    db.select().from(s.portalRelease).where(eq(s.portalRelease.state, 'live')).orderBy(desc(s.portalRelease.liveAt), desc(s.portalRelease.id)).limit(10),
  ])
  return [...open, ...live].map(r => ({ id: r.id, name: r.name, note: r.note ?? '', state: r.state, plannedFor: r.plannedFor, liveAt: r.liveAt }))
}

export async function createRelease(db: Db, actor: Actor, input: ReleaseInput) {
  const [res] = await db.insert(s.portalRelease).values({ name: input.name, note: input.note || null, state: 'planned', plannedFor: input.plannedFor ?? null })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'tickets.release.create', entity: 'portal_release', entityId: String(res.insertId), data: { name: input.name } })
  return { id: res.insertId }
}

export async function updateRelease(db: Db, actor: Actor, id: number, input: Partial<ReleaseInput>) {
  const [r] = await db.select().from(s.portalRelease).where(eq(s.portalRelease.id, id))
  if (!r) throw new ServiceError('Release nicht gefunden.', 404)
  const set: Partial<typeof s.portalRelease.$inferInsert> = {}
  if (input.name) set.name = input.name
  if (input.note !== undefined) set.note = input.note || null
  if (input.plannedFor !== undefined) set.plannedFor = input.plannedFor
  if (Object.keys(set).length) await db.update(s.portalRelease).set(set).where(eq(s.portalRelease.id, id))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'tickets.release.update', entity: 'portal_release', entityId: String(id), data: { ...set } })
  return { ok: true }
}

/** Geplantes Release löschen (Nächster Deploy und live gegangene bleiben): Tickets gehen ins Backlog */
export async function deleteRelease(db: Db, actor: Actor, id: number) {
  const [r] = await db.select({ state: s.portalRelease.state }).from(s.portalRelease).where(eq(s.portalRelease.id, id))
  if (!r) throw new ServiceError('Release nicht gefunden.', 404)
  if (r.state !== 'planned') throw new ServiceError('Nur geplante Releases lassen sich löschen.', 400)
  await db.delete(s.portalRelease).where(eq(s.portalRelease.id, id))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'tickets.release.delete', entity: 'portal_release', entityId: String(id), data: {} })
  return { ok: true }
}

/**
 * Release für einen ausgerollten Stand (deploy_run.sha): je Deploy ein live gegangenes Release „Deploy TT.MM.“.
 * Ohne bekannten Stand: Release des Tages.
 */
export async function liveReleaseFor(db: Db, sha: string | null, now = new Date()): Promise<number> {
  if (sha) {
    const [r] = await db.select({ id: s.portalRelease.id }).from(s.portalRelease).where(eq(s.portalRelease.sha, sha))
    if (r) return r.id
  }
  const label = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit' }).format(now)
  const time = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(now)
  if (!sha) {
    const [r] = await db.select({ id: s.portalRelease.id }).from(s.portalRelease)
      .where(and(eq(s.portalRelease.state, 'live'), isNull(s.portalRelease.sha), eq(s.portalRelease.name, `Deploy ${label}.`)))
    if (r) return r.id
  }
  try {
    const [res] = await db.insert(s.portalRelease).values({ name: `Deploy ${label}.`, note: `live seit ${time} Uhr`, state: 'live', liveAt: now, sha })
    return res.insertId
  }
  catch {
    const [r] = await db.select({ id: s.portalRelease.id }).from(s.portalRelease).where(eq(s.portalRelease.sha, sha!))
    if (!r) throw new ServiceError('Release konnte nicht angelegt werden.', 500)
    return r.id
  }
}

/** Neuester ausgerollter Stand (02 Deploy schreibt deploy_run beim ersten Start) */
export async function currentDeploySha(db: Db): Promise<string | null> {
  const [r] = await db.select({ sha: s.deployRun.sha }).from(s.deployRun).orderBy(desc(s.deployRun.startedAt)).limit(1)
  return r?.sha ?? null
}
