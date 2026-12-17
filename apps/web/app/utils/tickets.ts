/**
 * Tickets wie Jira (Entwicklerportal › 09 Tickets): Hilfen für Board, Liste, Backlog, Schublade und Konfiguration.
 * Regeln und Standard der Konfiguration: @eudef/domain tickets.ts; Antwortformen: utils/wish-types.ts.
 */
import {
  fieldsForKind, fmtFieldValue, matchTicket, stageOf, type TicketCheckItem, type TicketConfig, type TicketField, type TicketFieldValue, type TicketFilter,
  type TicketStage, type WishKind, type WishPriority, type WishStatus,
} from '@eudef/domain'
import type { BoardData, BoardWish, TicketLink, WishPull } from './wish-types'
import type { StagedFile } from './wishes'

export {
  TICKET_FIELD_TYPE_LABEL, TICKET_FIELD_TYPES, TICKET_LINK_LABEL, TICKET_LINK_TARGETS, TICKET_PRESET_AUTO, TICKET_PRESET_AUTO_LABEL, TICKET_RULE_TEXT,
  TICKET_RULES, TICKET_SYS_FIELDS, TICKET_SYS_LABEL, TICKET_SYS_MEMBER, TICKET_VISIBILITIES, TICKET_VISIBILITY_LABEL, EPIC_COLORS,
  applyPreset, cleanLabel, defaultTicketConfig, fieldsForKind, fmtFieldValue, matchTicket, missingRequired, newCheckId, openRequiredFor, presetsFor,
  stageOf, ticketCategory, allowedTargets, checkMove, transitionsFrom, workflowFor, defaultWorkflow, TICKET_REPLY_FROM, TICKET_REPLY_FROM_LABEL,
} from '@eudef/domain'
export type {
  TicketCheckItem, TicketComponent, TicketConfig, TicketField, TicketFieldType, TicketFieldValue, TicketFilter, TicketLinkView, TicketPreset,
  TicketPresetItem, TicketRule, TicketSavedFilter, TicketStage, TicketSysField, TicketVisibility, TicketTransition, TicketWorkflow,
} from '@eudef/domain'

type ChipVariant = 'ok' | 'pending' | 'reserve' | 'muted' | 'dim' | 'danger' | 'gold' | 'rule' | 'free'

/** Chip-Farbe einer Spalte: nach Grundstand, „Im Test“ und eigene aktive Stände lila */
export function stageVariant(st: Pick<TicketStage, 'id' | 'base'> & { wait?: boolean }): ChipVariant {
  if (st.wait) return 'gold'
  if (st.base === 'progress' && st.id !== 'progress') return 'rule'
  return ({ new: 'pending', planned: 'gold', progress: 'ok', done: 'free', declined: 'dim' } as const)[st.base]
}

/** Stage eines Tickets */
export const ticketStage = (cfg: TicketConfig, w: Pick<BoardWish, 'status' | 'stage'>) => stageOf(cfg, w.status as WishStatus, w.stage)

/** Für die Filter aus @eudef/domain */
export const filterSubject = (cfg: TicketConfig, w: BoardWish) => ({
  kind: w.kind, stage: ticketStage(cfg, w).id, base: w.status, priority: w.priority, component: w.component, labels: w.labels,
  epicId: w.epicId, releaseId: w.releaseId, assigneeIds: w.assignees.map(a => a.id),
})

/** Freitextsuche über Nummer, Titel, Text, Namen, Labels, Komponente, Epic, PRs und Feldwerte */
export function ticketHaystack(d: BoardData, w: BoardWish): string {
  const cfg = d.config
  const fields = fieldsForKind(cfg, w.kind).map(f => fmtFieldValue(f, w.fields[f.id], id => ticketPerson(d, id)))
  return [
    w.key, w.formerKey ?? '', w.title, w.body, w.by ?? '', ...w.assignees.map(a => a.name), ...w.pulls.map(p => `#${p.number}`),
    ...w.labels.map(l => `#${l}`), ...w.labels, cfg.components.find(c => c.id === w.component)?.name ?? '',
    d.epics.find(e => e.id === w.epicId)?.title ?? '', d.epics.find(e => e.id === w.epicId)?.key ?? '', ...fields,
  ].join('\n').toLowerCase()
}

export function ticketMatches(d: BoardData, w: BoardWish, f: TicketFilter, q: string, myId: number | null): boolean {
  if (!matchTicket(filterSubject(d.config, w), f, myId)) return false
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const hay = ticketHaystack(d, w)
  return words.every(t => hay.includes(t))
}

export const ticketPerson = (d: Pick<BoardData, 'superusers'>, id: number) => d.superusers.find(s => s.id === id)?.name ?? '?'
export const ticketInitials = (name: string) => name.replace(/[^\p{L}\d]/gu, '').slice(0, 2).toUpperCase()

/** Feldwert anzeigen (leer = '') */
export const showField = (d: Pick<BoardData, 'superusers'>, f: TicketField, v: TicketFieldValue | null | undefined) => fmtFieldValue(f, v, id => ticketPerson(d, id))

/** Fälligkeit: überfällig? (Kalendertag in Berlin) */
export function isOverdue(dueOn: string | null, open: boolean, now = new Date()): boolean {
  if (!dueOn || !open) return false
  return dueOn < new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(now)
}
/** „12.03.“ */
export const fmtDueShort = (d: string | null) => (d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.` : '')

/** Wie lange her: „gerade“, „5 h“, „3 T“ */
export function ticketAge(iso: string): string {
  const h = (Date.now() - new Date(iso).getTime()) / 3600_000
  return h < 1 ? 'gerade' : h < 24 ? `${Math.floor(h)} h` : `${Math.floor(h / 24)} T`
}

/** Minutengenau, wie lange her: „gerade eben“, „vor 3 Min.“, „vor 5 Std.“, „vor 3 T.“ */
export function ticketAgo(iso: string, now = Date.now()): string {
  const min = Math.floor((now - new Date(iso).getTime()) / 60_000)
  if (min < 1) return 'gerade eben'
  if (min < 60) return `vor ${min} Min.`
  if (min < 24 * 60) return `vor ${Math.floor(min / 60)} Std.`
  return `vor ${Math.floor(min / (24 * 60))} T.`
}

/**
 * Letzte Änderung eines Tickets (für „Aktualisiert“): jüngster Eintrag (Antwort, Notiz, Ereignis
 * wie Stand/Feld/Zuständig), nachträgliche Bearbeitung eines Kommentars oder angehängte Datei.
 */
export function ticketUpdatedAt(w: Pick<BoardWish, 'createdAt' | 'entries' | 'files'>): string {
  let best = w.createdAt
  let bestMs = new Date(best).getTime()
  const take = (iso: string | null | undefined) => {
    if (!iso) return
    const ms = new Date(iso).getTime()
    if (ms <= bestMs) return
    best = iso
    bestMs = ms
  }
  for (const e of w.entries) {
    take(e.createdAt)
    take(e.editedAt)
  }
  for (const f of w.files) take(f.createdAt)
  return best
}

/** Neue, eindeutige Kennung für Einträge der Konfiguration (Felder, Stände, Presets …) */
export const newCfgId = (prefix: string) => `${prefix}${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`

/* ---------- Entwurf in der Schublade ---------- */

/** Alles, was die Schublade bis „Speichern“ sammelt */
export interface TicketDraft {
  kind: WishKind
  stage: string
  priority: WishPriority
  title: string
  assigneeIds: number[]
  watcherIds: number[]
  pulls: WishPull[]
  autoDone: boolean
  component: string | null
  labels: string[]
  fields: Record<string, TicketFieldValue | null>
  checklist: TicketCheckItem[]
  epicId: number | null
  releaseId: number | null
  dueOn: string | null
  points: number | null
  links: TicketLink[]
  comment: string
  internal: boolean
  files: StagedFile[]
  /** gewählter Übergang (Knopf), null = Stand frei gewählt */
  transition: string | null
}

export function ticketDraftOf(cfg: TicketConfig, w: BoardWish): TicketDraft {
  return {
    kind: w.kind, stage: ticketStage(cfg, w).id, priority: w.priority, title: w.title,
    assigneeIds: w.assignees.map(a => a.id), watcherIds: [...w.watcherIds], pulls: [...w.pulls], autoDone: w.autoDone,
    component: w.component, labels: [...w.labels], fields: { ...w.fields }, checklist: w.checklist.map(x => ({ ...x })),
    epicId: w.epicId, releaseId: w.releaseId, dueOn: w.dueOn, points: w.points, links: w.links.map(l => ({ ...l })),
    comment: '', internal: false, files: [], transition: null,
  }
}

/** Vergleich von Feldwerten (leer = null) */
export const sameFieldValue = (a: TicketFieldValue | null | undefined, b: TicketFieldValue | null | undefined) =>
  JSON.stringify(a === '' || (Array.isArray(a) && !a.length) ? null : a ?? null) === JSON.stringify(b === '' || (Array.isArray(b) && !b.length) ? null : b ?? null)
