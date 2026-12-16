/**
 * 06.2 Rollen & Bereiche, Reiter „Rollen“: Rollenkatalog mit Grundfreigabe, Bereich, Hinweis und Lebenszyklus.
 * Wie in der Demo: in einer gemeinsamen Vorlage → gesperrt; schon in Missionen, Einsätzen oder eigenen Vorlagen
 * genutzt → nur deaktivierbar; nie genutzt → löschbar. Änderungen landen im audit_log (`roles.*`), damit
 * `data:import --missions` sie nicht still überschreibt.
 */
import { createHash } from 'node:crypto'
import { and, asc, count, eq, inArray, isNotNull, isNull, schema as s, type Database } from '@eudef/db'
import { formatLevels, type LeadLevel, type RankMode, roleKey, type RuleCondition, type UnlockCode } from '@eudef/domain'
import { type Actor, ServiceError } from './member-admin.ts'
import { toUnlockRules } from './mission-data.ts'
import { loadStoredSkilltree } from './skilltree.ts'
import { dropRulesUsing } from './milestones.ts'
import { type Db, loadRanks } from './people.ts'

export type RoleUsage = 'template' | 'used' | 'free'

async function audit(db: Db, actor: Actor, action: string, entityId: number | null, data: Record<string, unknown> = {}) {
  await db.insert(s.auditLog).values({ actorId: actor.id, action, entity: 'role', entityId: entityId === null ? null : String(entityId), data })
}

/** Nutzung je Rolle: gemeinsame Vorlage > sonst irgendwo genutzt > nie genutzt */
export async function roleUsage(db: Db): Promise<Map<number, RoleUsage>> {
  const [inTemplate, inSlots, inAar, inOps, inAbsence] = await Promise.all([
    db.selectDistinct({ id: s.slot.roleId }).from(s.slot)
      .innerJoin(s.slotGroup, eq(s.slotGroup.id, s.slot.groupId))
      .innerJoin(s.teamSet, eq(s.teamSet.id, s.slotGroup.teamSetId))
      .where(isNull(s.teamSet.ownerMemberId)),
    db.selectDistinct({ id: s.slot.roleId }).from(s.slot),
    db.selectDistinct({ id: s.aarSlot.roleId }).from(s.aarSlot).where(isNotNull(s.aarSlot.roleId)),
    db.selectDistinct({ id: s.participation.roleId }).from(s.participation).where(isNotNull(s.participation.roleId)),
    db.selectDistinct({ id: s.absence.roleId }).from(s.absence).where(isNotNull(s.absence.roleId)),
  ])
  const usage = new Map<number, RoleUsage>()
  for (const list of [inSlots, inAar, inOps, inAbsence]) for (const r of list) if (r.id) usage.set(r.id, 'used')
  for (const r of inTemplate) usage.set(r.id, 'template')
  return usage
}

/** Regeln für 06.2: Rang-Felder immer gesetzt */
function toRuleList(...args: Parameters<typeof toUnlockRules>) {
  return toUnlockRules(...args).map(r => ({ ...r, rankIds: [...(r.rankIds ?? [])], rankMode: r.rankMode ?? 'and' as RankMode, conditions: [...(r.conditions ?? [])] }))
}

async function loadRuleRows(db: Db, lock = false) {
  const q = db.select().from(s.unlockRule).orderBy(asc(s.unlockRule.sort), asc(s.unlockRule.id))
  const rules = lock ? await q.for('update') : await q
  const [targets, ranks, conds] = await Promise.all([
    db.select().from(s.unlockRuleTarget),
    db.select().from(s.unlockRuleRank),
    db.select().from(s.unlockRuleCondition).orderBy(asc(s.unlockRuleCondition.sort), asc(s.unlockRuleCondition.id)),
  ])
  return toRuleList(rules, targets, ranks, conds)
}

/** Stand der Regeln (ohne IDs) – damit zwei gleichzeitige Bearbeitungen sich nicht still überschreiben */
export function rulesVersion(list: { ifRoleId: number | null, ifLevels: readonly UnlockCode[], rankIds: readonly number[], rankMode: RankMode, thenLevel: UnlockCode, thenRoleIds: number[], conditions?: readonly RuleCondition[], live?: boolean }[]) {
  const norm = list.map((r) => {
    const base: unknown[] = [r.ifRoleId, formatLevels(r.ifLevels), r.thenLevel, [...r.thenRoleIds].sort((a, b) => a - b)]
    // Regeln ohne Rang ergeben denselben Stand wie vor der Rang-Bedingung
    if (r.rankIds.length) base.push([...r.rankIds].sort((a, b) => a - b), r.rankMode)
    if (r.conditions?.length) base.push(r.conditions)
    if (r.live && r.conditions?.length) base.push('live')
    return base
  })
  return createHash('sha1').update(JSON.stringify(norm)).digest('hex').slice(0, 16)
}

/**
 * Wie viele aktive Mitglieder (nicht entlassen) eine Rolle einzeln verboten bzw. selbst freigegeben haben.
 * Grundlage für den Hinweis „Einzelverbote erkannt“: Rollen, die bei vielen einzeln verboten sind, lassen sich in eine
 * Sperre für alle umwandeln.
 */
export async function unlockStats(db: Db) {
  const [rows, active] = await Promise.all([
    db.select({ roleId: s.unlock.roleId, level: s.unlock.level, n: count() }).from(s.unlock)
      .innerJoin(s.member, eq(s.member.id, s.unlock.memberId))
      .where(isNull(s.member.dischargedOn))
      .groupBy(s.unlock.roleId, s.unlock.level),
    db.select({ n: count() }).from(s.member).where(isNull(s.member.dischargedOn)),
  ])
  const byRole = new Map<number, { banned: number, granted: number }>()
  for (const r of rows) {
    const e = byRole.get(r.roleId) ?? { banned: 0, granted: 0 }
    if (r.level === 'N') e.banned += Number(r.n)
    else e.granted += Number(r.n)
    byRole.set(r.roleId, e)
  }
  return { active: Number(active[0]?.n ?? 0), byRole }
}

export async function roleData(db: Db) {
  const [roles, areas, usage, list, stats, ranks] = await Promise.all([
    db.select().from(s.role).orderBy(asc(s.role.sort), asc(s.role.name)),
    db.select({ id: s.area.id, code: s.area.code, name: s.area.name, color: s.area.color }).from(s.area).orderBy(asc(s.area.sort)),
    roleUsage(db),
    loadRuleRows(db),
    unlockStats(db),
    loadRanks(db),
  ])
  return {
    activeMembers: stats.active,
    rulesVersion: rulesVersion(list),
    rules: list,
    roles: roles.map(r => ({
      id: r.id,
      name: r.name,
      areaId: r.areaId,
      hint: r.hint,
      baseUnlock: r.baseUnlock,
      lockedAll: r.lockedAll,
      leadLevel: r.leadLevel,
      leadAreaId: r.leadAreaId,
      disabled: r.disabled,
      usage: usage.get(r.id) ?? 'free' as RoleUsage,
      /** Aktive Mitglieder mit Einzelverbot bzw. eigener Freigabe (bei Sperre: die Ausnahmen) */
      banned: stats.byRole.get(r.id)?.banned ?? 0,
      granted: stats.byRole.get(r.id)?.granted ?? 0,
    })),
    areas,
    /**
     * Ränge für die Rang-Bedingung, nach Rangtabelle und Rangfolge. `key` = Rangfolge über alle Laufbahnen
     * (wie beim Mindestrang eines Dienstpostens): „ab Rang …“ nimmt alle Ränge mit gleichem oder höherem Schlüssel.
     */
    ranks: ranks.list
      .map(r => ({ id: r.id, name: r.name, key: r.key, trackId: r.trackId, track: r.trackName, trackSort: r.trackSort, sort: r.sort }))
      .sort((a, b) => a.trackSort - b.trackSort || a.trackId - b.trackId || a.sort - b.sort || a.id - b.id)
      .map(({ trackSort: _t, sort: _s, ...r }) => r),
  }
}

async function roleById(db: Db, id: number) {
  const [r] = await db.select().from(s.role).where(eq(s.role.id, id))
  if (!r) throw new ServiceError('Rolle nicht gefunden.', 404)
  return r
}

/** Name säubern: Leerraum zusammenziehen, höchstens 64 Zeichen */
function cleanName(name: string) {
  const nm = name.trim().replace(/\s+/g, ' ').slice(0, 64)
  if (!nm) throw new ServiceError('Bitte einen Namen angeben.', 400)
  const key = roleKey(nm)
  if (!key) throw new ServiceError('Der Name braucht mindestens einen Buchstaben oder eine Ziffer.', 400)
  return { nm, key }
}

/**
 * Gibt es schon eine andere Rolle, deren Schlüssel oder heutiger Name auf denselben Schlüssel hinausläuft?
 * Der Schlüssel (slug) bleibt beim Umbenennen gleich, damit der Import die Rolle wiederfindet – deshalb zählen beide.
 */
async function nameClash(db: Db, key: string, exceptId?: number) {
  const all = await db.select({ id: s.role.id, name: s.role.name, slug: s.role.slug }).from(s.role)
  return all.find(r => r.id !== exceptId && (r.slug === key || roleKey(r.name) === key))
}

export async function addRole(db: Database, actor: Actor, name: string, areaId?: number | null) {
  const { nm, key } = cleanName(name)
  const dupe = await nameClash(db, key)
  if (dupe) throw new ServiceError(`Die Rolle „${dupe.name}“ gibt es schon.`, 409)
  const [area] = areaId
    ? await db.select({ id: s.area.id }).from(s.area).where(eq(s.area.id, areaId))
    : await db.select({ id: s.area.id }).from(s.area).orderBy(asc(s.area.sort)).limit(1)
  if (!area) throw new ServiceError('Bitte zuerst einen Bereich anlegen.', 409)
  const n = Number((await db.select({ n: count() }).from(s.role))[0]?.n ?? 0)
  const id = (await db.insert(s.role).values({ name: nm, slug: key, areaId: area.id, sort: n }))[0].insertId
  await audit(db, actor, 'roles.add', id, { name: nm })
  return { id }
}

/**
 * Rolle umbenennen. Der Schlüssel bleibt, damit Import und alte Einsätze sie weiter finden; Slots, Freigaben und
 * Regeln hängen an der ID und zeigen sofort den neuen Namen. Archivierte AARs und Teilnahmen behalten den Namen
 * von damals. `roles.rename` im audit_log schützt den Namen davor, dass `data:import` ihn zurücksetzt.
 */
export async function renameRole(db: Database, actor: Actor, id: number, name: string) {
  const r = await roleById(db, id)
  const { nm, key } = cleanName(name)
  if (nm === r.name) return
  const dupe = await nameClash(db, key, id)
  if (dupe) throw new ServiceError(`Die Rolle „${dupe.name}“ gibt es schon.`, 409)
  await db.update(s.role).set({ name: nm }).where(eq(s.role.id, id))
  await audit(db, actor, 'roles.rename', id, { from: r.name, name: nm })
}

export interface RolePatch {
  areaId?: number
  hint?: string
  baseUnlock?: boolean
  lockedAll?: boolean
  /** Führungsebene für die Führungsbewertung im AAR (null = keine) */
  leadLevel?: LeadLevel | null
  /** Fachführung für diesen Bereich (null = keine) */
  leadAreaId?: number | null
}

export async function updateRole(db: Database, actor: Actor, id: number, patch: RolePatch) {
  const r = await roleById(db, id)
  const set: RolePatch = {}
  if (patch.areaId !== undefined && patch.areaId !== r.areaId) {
    const [a] = await db.select({ id: s.area.id }).from(s.area).where(eq(s.area.id, patch.areaId))
    if (!a) throw new ServiceError('Bereich nicht gefunden.', 404)
    set.areaId = a.id
  }
  if (patch.hint !== undefined && patch.hint.trim() !== r.hint) set.hint = patch.hint.trim().slice(0, 255)
  if (patch.baseUnlock !== undefined && patch.baseUnlock !== r.baseUnlock) set.baseUnlock = patch.baseUnlock
  if (patch.lockedAll !== undefined && patch.lockedAll !== r.lockedAll) set.lockedAll = patch.lockedAll
  if (patch.leadLevel !== undefined && patch.leadLevel !== r.leadLevel) set.leadLevel = patch.leadLevel
  if (patch.leadAreaId !== undefined && patch.leadAreaId !== r.leadAreaId) {
    if (patch.leadAreaId != null) {
      const [a] = await db.select({ id: s.area.id }).from(s.area).where(eq(s.area.id, patch.leadAreaId))
      if (!a) throw new ServiceError('Bereich nicht gefunden.', 404)
    }
    set.leadAreaId = patch.leadAreaId
  }
  // Grundfreigabe und Sperre für alle schließen sich aus: wer das eine einschaltet, schaltet das andere ab
  if (set.lockedAll && r.baseUnlock) set.baseUnlock = false
  if (set.baseUnlock && r.lockedAll) set.lockedAll = false
  if (!Object.keys(set).length) return
  await db.update(s.role).set(set).where(eq(s.role.id, id))
  await audit(db, actor, 'roles.update', id, { name: r.name, ...set })
}

/**
 * Einzelverbote in eine Sperre für alle umwandeln: Rolle sperren (Grundfreigabe aus) und alle Einzelverbote („✕“)
 * dieser Rolle löschen – auch die entlassener Mitglieder, damit beim Aufheben der Sperre niemand mehr verboten bleibt.
 * Eigene Freigaben (X/1st/2nd) bleiben und sind die Ausnahmen. Ist die Rolle schon gesperrt, räumt das nur die
 * überflüssigen Einzelverbote weg. Die gelöschten Verbote stehen mit Mitglieds-IDs im audit_log (`roles.lockAll`).
 */
export async function lockRoleForAll(db: Database, actor: Actor, id: number) {
  const r = await roleById(db, id)
  return db.transaction(async (tx) => {
    const bans = await tx.select({ memberId: s.unlock.memberId, source: s.unlock.source }).from(s.unlock)
      .where(and(eq(s.unlock.roleId, id), eq(s.unlock.level, 'N')))
    if (!r.lockedAll || r.baseUnlock) await tx.update(s.role).set({ lockedAll: true, baseUnlock: false }).where(eq(s.role.id, id))
    if (bans.length) await tx.delete(s.unlock).where(and(eq(s.unlock.roleId, id), eq(s.unlock.level, 'N')))
    await audit(tx, actor, 'roles.lockAll', id, { name: r.name, wasLocked: r.lockedAll, removed: bans.length, bans: bans.map(b => [b.memberId, b.source]) })
    return { removed: bans.length }
  })
}

/** Nur Rollen, die schon genutzt wurden (aber in keiner gemeinsamen Vorlage stehen), lassen sich (de)aktivieren */
export async function setRoleDisabled(db: Database, actor: Actor, id: number, disabled: boolean) {
  const r = await roleById(db, id)
  if (r.disabled === disabled) return
  const usage = (await roleUsage(db)).get(id) ?? 'free'
  if (disabled && usage === 'template') throw new ServiceError(`„${r.name}“ steht in einer Slotvorlage und lässt sich nicht deaktivieren. Erst aus den Vorlagen entfernen.`, 409)
  if (disabled && usage === 'free') throw new ServiceError(`„${r.name}“ wurde nie genutzt – bitte löschen statt deaktivieren.`, 409)
  await db.update(s.role).set({ disabled }).where(eq(s.role.id, id))
  await audit(db, actor, disabled ? 'roles.disable' : 'roles.enable', id, { name: r.name })
}

/** Löschen nur, wenn nie genutzt; Freigaben, Regeln und Begrenzungen der Rolle fallen mit weg */
export async function deleteRole(db: Database, actor: Actor, id: number) {
  const r = await roleById(db, id)
  const usage = (await roleUsage(db)).get(id) ?? 'free'
  if (usage === 'template') throw new ServiceError(`„${r.name}“ steht in einer Slotvorlage und lässt sich nicht löschen.`, 409)
  if (usage === 'used') throw new ServiceError(`„${r.name}“ wurde schon genutzt und lässt sich nur deaktivieren.`, 409)
  await db.transaction(async (tx) => {
    // Regeln, die nur noch auf diese Rolle zielten, wären leer → mit entfernen
    const targets = await tx.select({ ruleId: s.unlockRuleTarget.ruleId }).from(s.unlockRuleTarget).where(eq(s.unlockRuleTarget.roleId, id))
    // Regeln mit Stunden-Bedingung auf diese Rolle ganz entfernen (wie bei der Bedingungsrolle)
    await dropRulesUsing(tx, { roleIds: [id] })
    await tx.delete(s.role).where(eq(s.role.id, id))
    if (targets.length) {
      const left = await tx.select({ ruleId: s.unlockRuleTarget.ruleId }).from(s.unlockRuleTarget)
        .where(inArray(s.unlockRuleTarget.ruleId, targets.map(t => t.ruleId)))
      const empty = targets.map(t => t.ruleId).filter(rid => !left.some(l => l.ruleId === rid))
      if (empty.length) await tx.delete(s.unlockRule).where(inArray(s.unlockRule.id, empty))
    }
    await audit(tx, actor, 'roles.delete', id, { name: r.name })
  })
}

/* ------------------------------------------------------------------ Bedingte Freigaben (06.2, AD-10) */

function conditionRow(ruleId: number, c: RuleCondition, sort: number): typeof s.unlockRuleCondition.$inferInsert {
  // Die erste Bedingung hat keine Vorgängerin: ihr ODER zählt nicht
  const orBefore = sort > 0 && !!c.or
  if (c.kind === 'milestone') return { ruleId, kind: 'milestone', milestoneId: c.milestoneId, orBefore, sort }
  if (c.kind === 'lms') return { ruleId, kind: 'lms', lmsProjectId: c.projectId, lmsKind: c.item, lmsRef: c.ref, lmsName: c.name, orBefore, sort }
  if (c.kind === 'roleUnlock') return { ruleId, kind: 'role_unlock', roleId: c.roleId, levels: formatLevels(c.levels), orBefore, sort }
  if (c.kind === 'roleHours') return { ruleId, kind: 'role_hours', roleId: c.roleId, hours: c.hours, orBefore, sort }
  if (c.kind === 'roleEvents') return { ruleId, kind: 'role_events', roleId: c.roleId, hours: c.count, orBefore, sort }
  if (c.kind === 'areaEvents') return { ruleId, kind: 'area_events', areaId: c.areaId, hours: c.count, orBefore, sort }
  return { ruleId, kind: c.type === 'training' ? 'area_training' : 'area_operation', areaId: c.areaId, hours: c.hours, orBefore, sort }
}

export interface RuleInput {
  /** null = nur Rang-Bedingung */
  ifRoleId: number | null
  ifLevels: UnlockCode[]
  /** Mitglied braucht einen dieser Ränge (leer = keine Rang-Bedingung) */
  rankIds?: number[]
  /** Verknüpfung Rolle/Rang, wenn beides gesetzt ist (Standard UND) */
  rankMode?: RankMode
  thenRoleIds: number[]
  thenLevel: UnlockCode
  /** Ausbildungscenter: Stunden- und Meilenstein-Bedingungen (alle UND) */
  conditions?: RuleCondition[]
  /** Nur mit `conditions`: „Regel“ (live) statt „Fest“ (einmalig vergeben), BUG-27 */
  live?: boolean
}

const MAX_HOURS = 99999

const GRANT_LEVELS: readonly UnlockCode[] = ['X', '1', '2']

/** Stufen der Bedingung „Rolle hat Freigabe“: dazu „Ohne“ (`-`) */
const ROLE_UNLOCK_CODES: readonly UnlockCode[] = ['X', '1', '2', '-']

/**
 * Alle Regeln auf einmal ersetzen (Reihenfolge = Liste). Regeln heben nur an; „verboten“ gewinnt immer
 * (siehe deriveUnlock). Der Mitglieder-Import überschreibt sie danach nur noch mit --force-rules.
 */
export async function saveRules(db: Database, actor: Actor, rules: RuleInput[], version?: string) {
  const [roleRows, rankRows, areaRows, msRows, skilltree, lmsRows] = await Promise.all([
    db.select({ id: s.role.id }).from(s.role),
    db.select({ id: s.rank.id }).from(s.rank),
    db.select({ id: s.area.id }).from(s.area),
    db.select({ id: s.milestone.id }).from(s.milestone),
    loadStoredSkilltree(db),
    db.select({ p: s.unlockRuleCondition.lmsProjectId }).from(s.unlockRuleCondition).where(eq(s.unlockRuleCondition.kind, 'lms')),
  ])
  const lmsProjects = new Set([...skilltree.projects.map(p => p.projectId), ...lmsRows.map(r => r.p ?? '')].filter(Boolean))
  const roleIds = new Set(roleRows.map(r => r.id))
  const rankIdSet = new Set(rankRows.map(r => r.id))
  const areaIds = new Set(areaRows.map(r => r.id))
  const msIds = new Set(msRows.map(r => r.id))
  const clean = rules.map((r, i) => {
    const n = i + 1
    const rankIds = [...new Set(r.rankIds ?? [])]
    if (rankIds.some(id => !rankIdSet.has(id))) throw new ServiceError(`Regel #${n}: Unbekannter Rang.`, 400)
    const conditions = (r.conditions ?? []).map(({ or, ...rest }, ci) => (ci > 0 && or ? { ...rest, or: true } : rest) as RuleCondition).map((c) => {
      if (c.kind === 'milestone') {
        if (!msIds.has(c.milestoneId)) throw new ServiceError(`Regel #${n}: Unbekannter Meilenstein.`, 400)
        return c
      }
      if (c.kind === 'lms') {
        const ref = c.ref.trim()
        if (!ref) throw new ServiceError(`Regel #${n}: Bitte einen Skill oder ein Abzeichen aus dem Skilltree wählen.`, 400)
        // Eingerichtete Projekte; dazu solche, die schon in Regeln stehen (Projekt inzwischen entfernt → Regel bleibt speicherbar)
        if (!lmsProjects.has(c.projectId)) throw new ServiceError(`Regel #${n}: Dieses Skilltree-Projekt ist im Portal nicht eingerichtet.`, 400)
        return { ...c, ref, name: (c.name.trim() || ref).slice(0, 256) }
      }
      if (c.kind === 'roleUnlock') {
        if (!roleIds.has(c.roleId)) throw new ServiceError(`Regel #${n}: Unbekannte Rolle bei „Rolle hat Freigabe“.`, 400)
        const levels = [...new Set(c.levels)].filter(l => ROLE_UNLOCK_CODES.includes(l))
        if (!levels.length) throw new ServiceError(`Regel #${n}: Bitte bei „Rolle hat Freigabe“ mindestens eine Stufe wählen.`, 400)
        if (r.thenRoleIds.includes(c.roleId)) throw new ServiceError(`Regel #${n}: „Rolle hat Freigabe“ kann nicht die Rolle abfragen, die die Regel freischaltet.`, 400)
        return { ...c, levels }
      }
      if (c.kind === 'roleEvents') {
        if (!roleIds.has(c.roleId)) throw new ServiceError(`Regel #${n}: Unbekannte Rolle bei den Einsätzen.`, 400)
        if (!(Number.isInteger(c.count) && c.count > 0 && c.count <= 9999)) throw new ServiceError(`Regel #${n}: Bitte eine Anzahl Einsätze über 0 angeben.`, 400)
        return c
      }
      if (c.kind === 'areaEvents') {
        if (!areaIds.has(c.areaId)) throw new ServiceError(`Regel #${n}: Unbekannter Bereich bei den Einsätzen.`, 400)
        if (!(Number.isInteger(c.count) && c.count > 0 && c.count <= 9999)) throw new ServiceError(`Regel #${n}: Bitte eine Anzahl Einsätze über 0 angeben.`, 400)
        return c
      }
      if (!(c.hours > 0 && c.hours <= MAX_HOURS)) throw new ServiceError(`Regel #${n}: Bitte eine Stundenzahl über 0 angeben.`, 400)
      const hours = Math.round(c.hours * 100) / 100
      if (c.kind === 'roleHours') {
        if (!roleIds.has(c.roleId)) throw new ServiceError(`Regel #${n}: Unbekannte Rolle bei den Stunden.`, 400)
        return { ...c, hours }
      }
      if (!areaIds.has(c.areaId)) throw new ServiceError(`Regel #${n}: Unbekannter Bereich bei den Stunden.`, 400)
      return { ...c, hours }
    })
    if (r.ifRoleId === null && !rankIds.length && !conditions.length) throw new ServiceError(`Regel #${n}: Bitte eine Bedingungsrolle, einen Rang oder eine Ausbildungsbedingung wählen.`, 400)
    if (r.ifRoleId !== null && !roleIds.has(r.ifRoleId)) throw new ServiceError(`Regel #${n}: Bedingungsrolle fehlt.`, 400)
    const levels = r.ifRoleId === null ? [] : r.ifLevels.filter(l => GRANT_LEVELS.includes(l))
    if (r.ifRoleId !== null && !levels.length) throw new ServiceError(`Regel #${n}: Bitte mindestens eine Stufe der Bedingung wählen.`, 400)
    const targets = [...new Set(r.thenRoleIds)].filter(id => roleIds.has(id) && id !== r.ifRoleId)
    if (!targets.length) throw new ServiceError(`Regel #${n}: Bitte mindestens eine Folge-Rolle wählen.`, 400)
    const thenLevel = r.thenLevel
    if (thenLevel !== 'X' && thenLevel !== '1' && thenLevel !== '2') throw new ServiceError(`Regel #${n}: Unbekannte Zielstufe.`, 400)
    const rankMode: RankMode = r.rankMode === 'or' && r.ifRoleId !== null && rankIds.length ? 'or' : 'and'
    return { ifRoleId: r.ifRoleId, ifLevels: formatLevels(levels), rankIds, rankMode, thenLevel, targets, conditions, live: !!r.live && conditions.length > 0 }
  })
  // Neu greifende bedingte Freigaben auf Discord ankündigen (WUN-56)
  const { withRuleAnnouncements } = await import('./rule-unlocks.ts')
  await withRuleAnnouncements(db, undefined, actor.callsign, () => db.transaction(async (tx) => {
    if (version !== undefined && rulesVersion(await loadRuleRows(tx, true)) !== version) {
      throw new ServiceError('Die Regeln wurden inzwischen von jemand anderem geändert. Bitte neu laden.', 409)
    }
    await tx.delete(s.unlockRule)
    for (const [i, r] of clean.entries()) {
      const res = await tx.insert(s.unlockRule).values({ ifRoleId: r.ifRoleId, ifLevels: r.ifLevels, rankMode: r.rankMode, thenLevel: r.thenLevel, live: r.live, sort: i })
      const ruleId = res[0].insertId
      await tx.insert(s.unlockRuleTarget).values(r.targets.map(roleId => ({ ruleId, roleId })))
      if (r.rankIds.length) await tx.insert(s.unlockRuleRank).values(r.rankIds.map(rankId => ({ ruleId, rankId })))
      if (r.conditions.length) await tx.insert(s.unlockRuleCondition).values(r.conditions.map((c, sort) => conditionRow(ruleId, c, sort)))
    }
    await tx.insert(s.auditLog).values({ actorId: actor.id, action: 'roles.rules.save', entity: 'unlock_rule', entityId: null, data: { count: clean.length } })
  }))
}
