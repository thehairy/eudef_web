/**
 * Ausbildungscenter (06.2): Meilensteine je Bereich pflegen. Pflege mit „Slotvorlagen, Rollen & Bereiche bearbeiten“
 * (slots.templates), wie der Rest von 06.2. Änderungen landen im audit_log (`milestones.*`).
 */
import { and, asc, count, eq, inArray, or, schema as s, type Database } from '@eudef/db'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

async function audit(db: Db, actor: Actor, action: string, entityId: number | null, data: Record<string, unknown> = {}) {
  await db.insert(s.auditLog).values({ actorId: actor.id, action, entity: 'milestone', entityId: entityId === null ? null : String(entityId), data })
}

const clean = (v: string) => v.trim().replace(/\s+/g, ' ')

/** Alle Meilensteine nach Bereich und Reihenfolge, mit Zahl der Mitglieder, die ihn erreicht haben */
export async function milestoneList(db: Db) {
  const [rows, achieved] = await Promise.all([
    db.select().from(s.milestone).orderBy(asc(s.milestone.sort), asc(s.milestone.id)),
    db.select({ id: s.memberMilestone.milestoneId, n: count() }).from(s.memberMilestone).groupBy(s.memberMilestone.milestoneId),
  ])
  const n = new Map(achieved.map(a => [a.id, Number(a.n)]))
  const used = await db.select({ id: s.unlockRuleCondition.milestoneId, n: count() }).from(s.unlockRuleCondition).groupBy(s.unlockRuleCondition.milestoneId)
  const u = new Map(used.map(x => [x.id, Number(x.n)]))
  return rows.map(m => ({
    id: m.id,
    areaId: m.areaId,
    name: m.name,
    description: m.description ?? '',
    sort: m.sort,
    achieved: n.get(m.id) ?? 0,
    rules: u.get(m.id) ?? 0,
    lms: m.lmsProjectId && m.lmsKind && m.lmsRef ? { projectId: m.lmsProjectId, kind: m.lmsKind, ref: m.lmsRef, name: m.lmsName ?? m.lmsRef } : null,
  }))
}

async function milestoneById(db: Db, id: number) {
  const [m] = await db.select().from(s.milestone).where(eq(s.milestone.id, id))
  if (!m) throw new ServiceError('Meilenstein nicht gefunden.', 404)
  return m
}

async function nameClash(db: Db, areaId: number, nm: string, exceptId?: number) {
  const list = await db.select({ id: s.milestone.id, name: s.milestone.name }).from(s.milestone).where(eq(s.milestone.areaId, areaId))
  return list.find(m => m.id !== exceptId && m.name.toLocaleLowerCase('de') === nm.toLocaleLowerCase('de'))
}

export async function addMilestone(db: Database, actor: Actor, areaId: number, name: string, description = '') {
  const nm = clean(name)
  if (!nm) throw new ServiceError('Bitte einen Namen angeben.')
  if (nm.length > 128) throw new ServiceError('Der Name ist zu lang (höchstens 128 Zeichen).')
  const [a] = await db.select({ id: s.area.id }).from(s.area).where(eq(s.area.id, areaId))
  if (!a) throw new ServiceError('Bereich nicht gefunden.', 404)
  if (await nameClash(db, areaId, nm)) throw new ServiceError(`„${nm}“ gibt es in diesem Bereich schon.`, 409)
  return db.transaction(async (tx) => {
    const list = await tx.select({ sort: s.milestone.sort }).from(s.milestone).where(eq(s.milestone.areaId, areaId))
    const sort = list.reduce((m, x) => Math.max(m, x.sort + 1), 0)
    const [res] = await tx.insert(s.milestone).values({ areaId, name: nm, description: description.trim() || null, sort })
    await audit(tx, actor, 'milestones.add', res.insertId, { areaId, name: nm })
    return { id: res.insertId }
  })
}

export async function updateMilestone(db: Database, actor: Actor, id: number, patch: { name?: string, description?: string }) {
  const m = await milestoneById(db, id)
  const set: { name?: string, description?: string | null } = {}
  if (patch.name !== undefined) {
    const nm = clean(patch.name)
    if (!nm) throw new ServiceError('Bitte einen Namen angeben.')
    if (nm.length > 128) throw new ServiceError('Der Name ist zu lang (höchstens 128 Zeichen).')
    if (nm !== m.name) {
      if (await nameClash(db, m.areaId, nm, id)) throw new ServiceError(`„${nm}“ gibt es in diesem Bereich schon.`, 409)
      set.name = nm
    }
  }
  if (patch.description !== undefined && patch.description.trim() !== (m.description ?? '')) set.description = patch.description.trim() || null
  if (!Object.keys(set).length) return
  await db.update(s.milestone).set(set).where(eq(s.milestone.id, id))
  await audit(db, actor, 'milestones.update', id, { ...set })
}

/** Innerhalb des Bereichs eine Stelle nach oben (-1) oder unten (+1) */
export async function moveMilestone(db: Database, actor: Actor, id: number, dir: -1 | 1) {
  const m = await milestoneById(db, id)
  await db.transaction(async (tx) => {
    const list = await tx.select({ id: s.milestone.id }).from(s.milestone).where(eq(s.milestone.areaId, m.areaId))
      .orderBy(asc(s.milestone.sort), asc(s.milestone.id)).for('update')
    const i = list.findIndex(x => x.id === id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j]!, list[i]!]
    for (const [sort, x] of list.entries()) await tx.update(s.milestone).set({ sort }).where(eq(s.milestone.id, x.id))
    await audit(tx, actor, 'milestones.move', id, { dir })
  })
}

/**
 * Löschen nimmt den Meilenstein auch allen Mitgliedern weg, die ihn erreicht haben. Dann muss `confirm` gesetzt sein,
 * sonst kommt eine Rückfrage mit der Zahl.
 */
export async function deleteMilestone(db: Database, actor: Actor, id: number, confirm = false) {
  const m = await milestoneById(db, id)
  const [n] = await db.select({ n: count() }).from(s.memberMilestone).where(and(eq(s.memberMilestone.milestoneId, id)))
  const achieved = Number(n?.n ?? 0)
  const rules = await rulesUsingMilestone(db, id)
  if ((achieved || rules) && !confirm) {
    const issues = []
    if (achieved) issues.push(`Der Meilenstein verschwindet aus ${achieved} Profil(en).`)
    if (rules) issues.push(`${rules} bedingte Freigabe(n) mit diesem Meilenstein werden mit gelöscht. Schon vergebene Freigaben bleiben.`)
    throw new ServiceError(`„${m.name}“ ist in Benutzung.`, 409, issues)
  }
  await db.transaction(async (tx) => {
    const dropped = await dropRulesUsing(tx, { milestoneIds: [id] })
    await tx.delete(s.milestone).where(eq(s.milestone.id, id))
    await audit(tx, actor, 'milestones.delete', id, { name: m.name, areaId: m.areaId, achieved, rules: dropped })
  })
}

/**
 * Regeln entfernen, deren Ausbildungscenter-Bedingung auf eine Rolle, einen Bereich oder Meilenstein zeigt, die gleich
 * gelöscht werden – wie bei der Bedingungsrolle (Cascade). Fiele nur die Bedingung weg, würde die Regel still lockerer.
 * Ein Bereich nimmt seine Meilensteine mit. Gibt die Zahl der entfernten Regeln zurück.
 */
export async function dropRulesUsing(db: Db, what: { roleIds?: number[], areaIds?: number[], milestoneIds?: number[] }) {
  const roleIds = what.roleIds ?? []
  const areaIds = what.areaIds ?? []
  const milestoneIds = [...(what.milestoneIds ?? [])]
  if (areaIds.length) {
    const ms = await db.select({ id: s.milestone.id }).from(s.milestone).where(inArray(s.milestone.areaId, areaIds))
    milestoneIds.push(...ms.map(m => m.id))
  }
  const ors = [
    roleIds.length ? inArray(s.unlockRuleCondition.roleId, roleIds) : undefined,
    areaIds.length ? inArray(s.unlockRuleCondition.areaId, areaIds) : undefined,
    milestoneIds.length ? inArray(s.unlockRuleCondition.milestoneId, milestoneIds) : undefined,
  ].filter(x => x !== undefined)
  if (!ors.length) return 0
  // Skilltree-Meldungen mit solchen Bedingungen ebenso (sonst würde die Meldung still lockerer)
  const reportOrs = [
    roleIds.length ? inArray(s.skilltreeReportCondition.roleId, roleIds) : undefined,
    areaIds.length ? inArray(s.skilltreeReportCondition.areaId, areaIds) : undefined,
    milestoneIds.length ? inArray(s.skilltreeReportCondition.milestoneId, milestoneIds) : undefined,
  ].filter(x => x !== undefined)
  const reports = await db.selectDistinct({ id: s.skilltreeReportCondition.reportId }).from(s.skilltreeReportCondition).where(or(...reportOrs))
  if (reports.length) await db.delete(s.skilltreeReport).where(inArray(s.skilltreeReport.id, reports.map(r => r.id)))
  const rows = await db.selectDistinct({ ruleId: s.unlockRuleCondition.ruleId }).from(s.unlockRuleCondition).where(or(...ors))
  if (!rows.length) return 0
  await db.delete(s.unlockRule).where(inArray(s.unlockRule.id, rows.map(r => r.ruleId)))
  return rows.length
}

/** Wie viele Regeln eine Bedingung auf diesen Meilenstein haben */
export async function rulesUsingMilestone(db: Db, id: number) {
  const rows = await db.selectDistinct({ ruleId: s.unlockRuleCondition.ruleId }).from(s.unlockRuleCondition).where(eq(s.unlockRuleCondition.milestoneId, id))
  return rows.length
}
