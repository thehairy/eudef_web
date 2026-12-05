import { and, eq, inArray, isNotNull, like, sql } from 'drizzle-orm'
import type { Database } from '@eudef/db'
import { schema as s } from '@eudef/db'
import type { ImportPlan } from './resolve.ts'

/**
 * Schreibt einen Importplan in einer Transaktion. Wiederholbar bis zum Go-live:
 * - Stammdaten und Mitglieder werden über ihren natürlichen Schlüssel aktualisiert (IDs bleiben stabil).
 * - Historie (Einsätze, Teilnahmen, Ausbildungen, Altstunden, Slotfreigaben, Freigabe-Protokoll) wird ersetzt.
 * Bricht ab, sobald es Einsätze aus dem Portal gibt: dann sind die Sheets nur noch Archiv.
 */

export const REMARK_PREFIX = 'Bemerkung aus der Mitgliederliste: '
export const UNLOCK_LOG_ACTION = 'unlock.import'

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]

const chunks = <T>(list: T[], size = 500): T[][] => {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

async function insertMany<T>(list: T[], fn: (part: T[]) => Promise<unknown>) {
  for (const part of chunks(list)) if (part.length) await fn(part)
}

const atNoonUtc = (day: string | null) => (day ? new Date(`${day}T12:00:00.000Z`) : undefined)

/** Änderungen an bedingten Freigaben im Portal (06.2), die der Import überschreiben würde */
export const RULE_ADMIN_ACTION = 'roles.rules.save'

/**
 * @param opts.forceRules bedingte Freigaben auch dann aus der Matrix schreiben, wenn sie im Portal (06.2) geändert wurden.
 * Ohne bleiben sie in dem Fall unverändert (Zähler „Regeln (im Portal geändert, behalten)“).
 */
export async function writePlan(db: Database, plan: ImportPlan, opts: { forceRules?: boolean } = {}): Promise<Record<string, number>> {
  return db.transaction(async (tx: Tx) => {
    const fromPortal = await tx.select({ n: sql<number>`count(*)` }).from(s.operation).where(isNotNull(s.operation.missionId))
    if (Number(fromPortal[0]?.n ?? 0) > 0) throw new Error('Es gibt Einsätze aus dem Portal. Der Import ersetzt die Historie und läuft deshalb nicht mehr.')

    const { master } = plan

    /* Stammdaten */
    for (const a of master.areas) {
      await tx.insert(s.area).values(a).onDuplicateKeyUpdate({ set: { name: a.name, color: a.color, sort: a.sort } })
    }
    const areaId = new Map((await tx.select().from(s.area)).map(a => [a.code, a.id]))
    const importedAreaIds = master.areas.map(a => areaId.get(a.code)!)
    if (importedAreaIds.length) await tx.delete(s.areaTransfer).where(inArray(s.areaTransfer.fromAreaId, importedAreaIds))
    await insertMany(master.areaTransfers, part => tx.insert(s.areaTransfer).values(part.map(t => ({ fromAreaId: areaId.get(t.from)!, toAreaId: areaId.get(t.to)!, factor: t.factor }))))

    for (const c of master.careers) {
      await tx.insert(s.career).values(c).onDuplicateKeyUpdate({ set: { exemptFromDrills: c.exemptFromDrills, sort: c.sort } })
    }
    const careerId = new Map((await tx.select().from(s.career)).map(c => [c.name, c.id]))

    for (const g of master.rankGroups) {
      await tx.insert(s.rankGroup).values(g).onDuplicateKeyUpdate({ set: { name: g.name, color: g.color, sort: g.sort } })
    }
    const groupId = new Map((await tx.select().from(s.rankGroup)).map(g => [g.key, g.id]))

    for (const t of master.rankTracks) {
      const values = { code: t.code, name: t.name, careerId: careerId.get(t.career)!, sort: t.sort }
      if (!values.careerId) throw new Error(`Rangtabelle ${t.code}: Laufbahn „${t.career}“ fehlt`)
      await tx.insert(s.rankTrack).values(values).onDuplicateKeyUpdate({ set: { name: values.name, careerId: values.careerId, sort: values.sort } })
    }
    const trackId = new Map((await tx.select().from(s.rankTrack)).map(t => [t.code, t.id]))

    for (const r of master.ranks) {
      const { track, group, ...rest } = r
      const values = { ...rest, trackId: trackId.get(track)!, groupId: groupId.get(group)! }
      if (!values.groupId) throw new Error(`Rang ${r.name}: Ranggruppe „${group}“ fehlt`)
      const { trackId: _t, name: _n, ...update } = values
      await tx.insert(s.rank).values(values).onDuplicateKeyUpdate({ set: update })
    }
    const rankRows = await tx.select({ id: s.rank.id, name: s.rank.name, trackId: s.rank.trackId }).from(s.rank)
    const rankId = (track: string, name: string) => rankRows.find(r => r.name === name && r.trackId === trackId.get(track))?.id

    for (const r of master.roles) {
      const values = { name: r.name, slug: r.slug, areaId: areaId.get(r.area)!, hint: r.hint, sort: r.sort }
      await tx.insert(s.role).values(values).onDuplicateKeyUpdate({ set: { name: values.name, areaId: values.areaId, hint: values.hint, sort: values.sort } })
    }
    const roleId = new Map((await tx.select({ id: s.role.id, slug: s.role.slug }).from(s.role)).map(r => [r.slug, r.id]))

    for (const o of master.orgUnits) {
      await tx.insert(s.orgUnit).values({ name: o.name, kind: o.kind, color: o.color, sort: o.sort }).onDuplicateKeyUpdate({ set: { kind: o.kind, color: o.color, sort: o.sort } })
    }
    const orgUnitId = new Map((await tx.select().from(s.orgUnit)).map(o => [o.name, o.id]))

    /* Mitglieder: Callsign ist der Schlüssel, die ID bleibt bei jedem Lauf gleich */
    for (const m of plan.members) {
      const values = {
        callsign: m.callsign,
        careerId: m.career ? careerId.get(m.career) ?? null : null,
        rankId: m.rank ? rankId(m.rank.track, m.rank.name) ?? null : null,
        orgUnitId: m.orgUnit ? orgUnitId.get(m.orgUnit) ?? null : null,
        lastActiveOn: m.lastActiveOn,
        lastPromotionOn: m.lastPromotionOn,
      }
      const { callsign: _c, ...update } = values
      await tx.insert(s.member).values(values).onDuplicateKeyUpdate({ set: update })
    }
    const callsigns = plan.members.map(m => m.callsign)
    const memberRows = callsigns.length ? await tx.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.callsign, callsigns)) : []
    const memberId = new Map(memberRows.map(m => [m.callsign, m.id]))
    const idOf = (callsign: string | null) => (callsign ? memberId.get(callsign) ?? null : null)

    /* Bemerkungen: die importierte Notiz wird bei jedem Lauf ersetzt */
    const memberIds = [...memberId.values()]
    if (memberIds.length) await tx.delete(s.note).where(and(inArray(s.note.memberId, memberIds), like(s.note.text, `${REMARK_PREFIX}%`)))
    await insertMany(plan.members.filter(m => m.remark), part => tx.insert(s.note).values(part.map(m => ({ memberId: idOf(m.callsign)!, text: REMARK_PREFIX + m.remark }))))

    /* Historie ersetzen */
    await tx.delete(s.trainingBooking)
    await tx.delete(s.operation)
    await tx.delete(s.legacyHours)
    await tx.delete(s.unlock)
    await tx.delete(s.auditLog).where(eq(s.auditLog.action, UNLOCK_LOG_ACTION))

    await insertMany(plan.operations, part => tx.insert(s.operation).values(part.map(o => ({
      eventNo: o.eventNo,
      type: o.type,
      title: o.title,
      date: o.date,
      mapName: o.mapName,
      creditHours: o.creditHours,
      durationHours: o.durationHours,
    }))))
    const opId = new Map((await tx.select({ id: s.operation.id, eventNo: s.operation.eventNo }).from(s.operation)).map(o => [o.eventNo, o.id]))

    await insertMany(plan.operations.flatMap(o => o.zeus.map((z, i) => ({
      operationId: opId.get(o.eventNo)!,
      position: i + 1,
      memberId: idOf(z.callsign),
      displayName: z.displayName,
    }))), part => tx.insert(s.operationZeus).values(part))

    await insertMany(plan.operations.flatMap(o => o.participations.map(p => ({
      operationId: opId.get(o.eventNo)!,
      memberId: idOf(p.callsign),
      displayName: p.displayName,
      roleId: p.roleSlug ? roleId.get(p.roleSlug) ?? null : null,
      roleName: p.roleName,
      areaId: areaId.get(p.area)!,
    }))), part => tx.insert(s.participation).values(part))

    for (const t of plan.trainings) {
      const [res] = await tx.insert(s.trainingBooking).values({
        title: t.title,
        areaId: areaId.get(t.area)!,
        trainerId: idOf(t.trainer?.callsign ?? null),
        trainerName: t.trainer?.displayName ?? '',
        hours: t.hours,
      })
      const bookingId = (res as { insertId: number }).insertId
      const unique = [...new Set(t.participants)]
      if (unique.length) await tx.insert(s.trainingCredit).values(unique.map(c => ({ bookingId, memberId: idOf(c)! })))
    }

    await insertMany(plan.legacyHours, part => tx.insert(s.legacyHours).values(part.map(h => ({ memberId: idOf(h.callsign)!, areaId: areaId.get(h.area)!, hours: h.hours }))))

    await insertMany(plan.unlocks, part => tx.insert(s.unlock).values(part.map(u => ({
      memberId: idOf(u.callsign)!,
      roleId: roleId.get(u.roleSlug)!,
      level: u.level,
      source: u.source,
    }))))

    /* Bedingte Freigaben: kommen vollständig aus den Spaltenformeln der Rollen-Matrix – außer sie wurden im Portal gepflegt */
    const ruleEdits = await tx.select({ n: sql<number>`count(*)` }).from(s.auditLog)
      .where(and(eq(s.auditLog.action, RULE_ADMIN_ACTION), isNotNull(s.auditLog.actorId)))
    const keepRules = Number(ruleEdits[0]?.n ?? 0) > 0 && !opts.forceRules
    if (!keepRules) {
      await tx.delete(s.unlockRule)
      for (const [i, r] of plan.unlockRules.entries()) {
        const res = await tx.insert(s.unlockRule).values({ ifRoleId: roleId.get(r.ifRoleSlug)!, ifLevels: r.ifLevels, thenLevel: r.thenLevel, sort: i })
        await tx.insert(s.unlockRuleTarget).values(r.thenRoleSlugs.map(sl => ({ ruleId: res[0].insertId, roleId: roleId.get(sl)! })))
      }
    }

    await insertMany(plan.unlockLog, part => tx.insert(s.auditLog).values(part.map(l => ({
      ...(l.at ? { at: atNoonUtc(l.at) } : {}),
      action: UNLOCK_LOG_ACTION,
      entity: 'member',
      entityId: String(idOf(l.callsign)),
      data: l.data,
    }))))

    /* Alias-Tabelle */
    await tx.delete(s.importAlias)
    await insertMany(plan.aliases, part => tx.insert(s.importAlias).values(part.map(a => ({ alias: a.alias, memberId: idOf(a.callsign), note: a.note }))))

    return {
      Mitglieder: plan.members.length,
      Einsätze: plan.operations.length,
      Teilnahmen: plan.operations.reduce((n, o) => n + o.participations.length, 0),
      Ausbildungen: plan.trainings.length,
      Slotfreigaben: plan.unlocks.length,
      ...(keepRules ? { 'Regeln (im Portal geändert, behalten – mit --force-rules überschreiben)': 0 } : { Regeln: plan.unlockRules.length }),
    }
  })
}
