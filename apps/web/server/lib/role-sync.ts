/**
 * Gemeinsamer Unterbau für den Rollen-Abgleich mit Discord und TeamSpeak.
 *
 * Kein Event-Hook an Beförderung, Laufbahn-, Posten- oder OE-Wechsel: Der Soll-Zustand wird bei jedem Abgleich aus der
 * Datenbank berechnet und mit dem Ist-Zustand verglichen (Reconcile). So greifen Beförderung, Degradierung, Entlassung,
 * Import und Korrekturen automatisch, ohne dass jede Schreibstelle etwas aufrufen muss.
 *
 * Quelle der Zuordnung ist `role_mapping`: Rang, Laufbahn, Dienstposten, OE oder „alle Mitglieder“ → externe Rolle
 * (Discord-Rollen-ID bzw. TeamSpeak-Servergruppen-ID). Mehrere Quellen dürfen auf dieselbe Rolle zeigen.
 */
import { and, eq, inArray, isNull, schema as s } from '@eudef/db'
import type { Db } from './people.ts'

export type SyncTarget = 'discord' | 'teamspeak'

export interface RoleMappingRow {
  id: number
  externalId: string
  rankId: number | null
  careerId: number | null
  postId: number | null
  orgUnitId: number | null
  isMemberRole: boolean
}

export interface MemberRoleSource {
  id: number
  rankId: number | null
  careerId: number | null
  orgUnitId: number | null
  postIds: readonly number[]
}

/** Externe Rollen, die einem Mitglied laut Zuordnung zustehen (rein, ohne Datenbank) */
export function rolesFor(member: MemberRoleSource, mappings: readonly RoleMappingRow[]): Set<string> {
  const out = new Set<string>()
  for (const m of mappings) {
    const hit = m.isMemberRole
      || (m.rankId != null && m.rankId === member.rankId)
      || (m.careerId != null && m.careerId === member.careerId)
      || (m.orgUnitId != null && m.orgUnitId === member.orgUnitId)
      || (m.postId != null && member.postIds.includes(m.postId))
    if (hit) out.add(m.externalId)
  }
  return out
}

export async function loadMappings(db: Db, target: SyncTarget): Promise<RoleMappingRow[]> {
  const rows = await db.select().from(s.roleMapping).where(eq(s.roleMapping.target, target))
  return rows.map(r => ({ id: r.id, externalId: r.externalId, rankId: r.rankId, careerId: r.careerId, postId: r.postId, orgUnitId: r.orgUnitId, isMemberRole: Boolean(r.isMemberRole) }))
}

/** Alle Rollen, die der Abgleich verwaltet: Nur diese setzt oder entfernt er, alle anderen bleiben unangetastet. */
export function managedExternalIds(mappings: readonly RoleMappingRow[]): Set<string> {
  return new Set(mappings.map(m => m.externalId))
}

/**
 * Soll-Rollen je aktivem Mitglied (Person, nicht entlassen). Entlassene und gelöschte Mitglieder fehlen in der Map:
 * Für sie ist das Soll leer, ihnen werden alle verwalteten Rollen entzogen.
 * `memberIds` schränkt auf bestimmte Mitglieder ein (z. B. nur verknüpfte Konten).
 */
export async function desiredExternalIds(db: Db, target: SyncTarget, memberIds?: readonly number[]): Promise<Map<number, Set<string>>> {
  const out = new Map<number, Set<string>>()
  if (memberIds && !memberIds.length) return out
  const mappings = await loadMappings(db, target)
  const where = and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn), memberIds ? inArray(s.member.id, [...memberIds]) : undefined)
  const members = await db.select({ id: s.member.id, rankId: s.member.rankId, careerId: s.member.careerId, orgUnitId: s.member.orgUnitId }).from(s.member).where(where)
  if (!members.length) return out
  const posts = await db.select({ memberId: s.memberPost.memberId, postId: s.memberPost.postId }).from(s.memberPost)
    .where(inArray(s.memberPost.memberId, members.map(m => m.id)))
  const postsOf = new Map<number, number[]>()
  for (const p of posts) postsOf.set(p.memberId, [...(postsOf.get(p.memberId) ?? []), p.postId])
  for (const m of members) out.set(m.id, rolesFor({ ...m, postIds: postsOf.get(m.id) ?? [] }, mappings))
  return out
}

export interface RoleDiff {
  add: string[]
  remove: string[]
}

/**
 * Was zu tun ist: fehlende Soll-Rollen hinzufügen, verwaltete Rollen ohne Anspruch entfernen.
 * `previouslyApplied` sind Rollen, die der Abgleich früher gesetzt hat: Sie gelten weiter als verwaltet, auch wenn ihre
 * Zuordnung inzwischen gelöscht wurde, damit beim Entfernen einer Zuordnung niemand die Rolle behält.
 */
export function diffRoles(current: Iterable<string>, desired: ReadonlySet<string>, managed: ReadonlySet<string>, previouslyApplied: Iterable<string> = []): RoleDiff {
  const have = new Set(current)
  const scope = new Set([...managed, ...previouslyApplied])
  const add = [...desired].filter(id => !have.has(id)).sort()
  const remove = [...have].filter(id => scope.has(id) && !desired.has(id)).sort()
  return { add, remove }
}

/**
 * Zuordnungen einer Quelle entfernen, bevor Rang, Laufbahn, Dienstposten oder OE gelöscht werden
 * (role_mapping hat wegen des CHECK keine ON-DELETE-Aktion). Gilt für Discord und TeamSpeak.
 */
export async function dropRoleMappingsOf(db: Db, of: { rankIds?: number[], careerIds?: number[], postIds?: number[], orgUnitIds?: number[] }) {
  if (of.rankIds?.length) await db.delete(s.roleMapping).where(inArray(s.roleMapping.rankId, of.rankIds))
  if (of.careerIds?.length) await db.delete(s.roleMapping).where(inArray(s.roleMapping.careerId, of.careerIds))
  if (of.postIds?.length) await db.delete(s.roleMapping).where(inArray(s.roleMapping.postId, of.postIds))
  if (of.orgUnitIds?.length) await db.delete(s.roleMapping).where(inArray(s.roleMapping.orgUnitId, of.orgUnitIds))
}
