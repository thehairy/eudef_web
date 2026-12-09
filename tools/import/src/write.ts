import { and, eq, inArray, isNotNull, isNull, like, notInArray, sql } from 'drizzle-orm'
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

/** Kennzeichen der Wochenblätter: E = entschuldigt fehlend, U = ferngeblieben */
export const absenceOfMark = (mark: string): 'excused' | 'unexcused' => (mark === 'E' ? 'excused' : 'unexcused')

const atNoonUtc = (day: string | null) => (day ? new Date(`${day}T12:00:00.000Z`) : undefined)

/** Änderungen an bedingten Freigaben im Portal (06.2), die der Import überschreiben würde */
export const RULE_ADMIN_ACTION = 'roles.rules.save'
/** Änderungen an Bereichen und Weitergaben im Portal (06.2) */
export const AREA_ADMIN_ACTION = 'areas.save'
/** Im Portal umbenannte Rolle (06.2): der Import behält den neuen Namen */
export const ROLE_RENAME_ACTION = 'roles.rename'

/** Akteneinträge, die zeigen, dass Laufbahn, Rang oder Eintritt im Portal gepflegt wurden */
const MEMBER_EDIT_KINDS = ['EINTRITT', 'BEFÖRDERUNG', 'DEGRADIERUNG', 'LAUFBAHN', 'ENTLASSUNG', 'WIEDERAUFNAHME'] as const

/**
 * @param opts.forceRules bedingte Freigaben auch dann aus der Matrix schreiben, wenn sie im Portal (06.2) geändert wurden.
 * Ohne bleiben sie in dem Fall unverändert (Zähler „Regeln (im Portal geändert, behalten)“).
 * @param opts.forceMembers Laufbahn, Rang, Eintritt und letzte Beförderung auch bei Mitgliedern schreiben, deren Akte im Portal
 * fortgeführt wurde (Akteneintrag ohne Import-Herkunft). Ohne bleiben diese Felder dort unverändert.
 * @param opts.forceAreas Weitergaben auch dann aus der Mitgliederliste schreiben, wenn sie im Portal (06.2 Bereiche) geändert wurden.
 */
export async function writePlan(db: Database, plan: ImportPlan, opts: { forceRules?: boolean, forceMembers?: boolean, forceAreas?: boolean } = {}): Promise<Record<string, number>> {
  return db.transaction(async (tx: Tx) => {
    const fromPortal = await tx.select({ n: sql<number>`count(*)` }).from(s.operation).where(isNotNull(s.operation.missionId))
    if (Number(fromPortal[0]?.n ?? 0) > 0) throw new Error('Es gibt Einsätze aus dem Portal. Der Import ersetzt die Historie und läuft deshalb nicht mehr.')
    const portalAars = await tx.select({ n: sql<number>`count(*)` }).from(s.aar).where(isNotNull(s.aar.authorId))
    if (Number(portalAars[0]?.n ?? 0) > 0) throw new Error('Es gibt AARs, die im Portal bearbeitet wurden. Der Import ersetzt die Historie und läuft deshalb nicht mehr.')

    const { master } = plan

    /* Stammdaten */
    for (const a of master.areas) {
      await tx.insert(s.area).values(a).onDuplicateKeyUpdate({ set: { name: a.name, color: a.color, sort: a.sort } })
    }
    const areaId = new Map((await tx.select().from(s.area)).map(a => [a.code, a.id]))
    // Weitergaben laut Mitgliederliste – außer sie wurden im Portal (06.2 Bereiche) gepflegt
    const areaEdits = await tx.select({ n: sql<number>`count(*)` }).from(s.auditLog)
      .where(and(eq(s.auditLog.action, AREA_ADMIN_ACTION), isNotNull(s.auditLog.actorId)))
    const keepTransfers = Number(areaEdits[0]?.n ?? 0) > 0 && !opts.forceAreas
    const importedAreaIds = master.areas.map(a => areaId.get(a.code)!)
    if (!keepTransfers && importedAreaIds.length) await tx.delete(s.areaTransfer).where(inArray(s.areaTransfer.fromAreaId, importedAreaIds))
    if (!keepTransfers) await insertMany(master.areaTransfers, part => tx.insert(s.areaTransfer).values(part.map(t => ({ fromAreaId: areaId.get(t.from)!, toAreaId: areaId.get(t.to)!, factor: t.factor }))))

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

    // Im Portal umbenannte Rollen behalten ihren Namen; der Schlüssel (slug) bleibt dabei der alte
    const renamed = new Set((await tx.select({ slug: s.role.slug }).from(s.role)
      .innerJoin(s.auditLog, and(eq(s.auditLog.entity, 'role'), eq(s.auditLog.entityId, sql`CAST(${s.role.id} AS CHAR)`)))
      .where(and(eq(s.auditLog.action, ROLE_RENAME_ACTION), isNotNull(s.auditLog.actorId)))).map(r => r.slug))
    for (const r of master.roles) {
      const values = { name: r.name, slug: r.slug, areaId: areaId.get(r.area)!, hint: r.hint, sort: r.sort }
      const { name: _n, slug: _s, ...rest } = values
      await tx.insert(s.role).values(values).onDuplicateKeyUpdate({ set: renamed.has(r.slug) ? rest : { name: values.name, ...rest } })
    }
    const roleId = new Map((await tx.select({ id: s.role.id, slug: s.role.slug }).from(s.role)).map(r => [r.slug, r.id]))

    for (const o of master.orgUnits) {
      await tx.insert(s.orgUnit).values({ name: o.name, kind: o.kind, color: o.color, sort: o.sort }).onDuplicateKeyUpdate({ set: { kind: o.kind, color: o.color, sort: o.sort } })
    }
    const orgUnitId = new Map((await tx.select().from(s.orgUnit)).map(o => [o.name, o.id]))

    /* Mitglieder: Callsign ist der Schlüssel, die ID bleibt bei jedem Lauf gleich.
       Wurde die Akte im Portal fortgeführt (Beförderung, Laufbahn … ohne Import-Herkunft), bleiben Laufbahn, Rang,
       Eintritt und letzte Beförderung so, wie das Portal sie gesetzt hat. */
    const edited = new Set((await tx.selectDistinct({ callsign: s.member.callsign }).from(s.recordEntry)
      .innerJoin(s.member, eq(s.member.id, s.recordEntry.memberId))
      .where(and(isNull(s.recordEntry.importRef), inArray(s.recordEntry.kind, [...MEMBER_EDIT_KINDS])))).map(r => r.callsign))
    let keptMembers = 0
    for (const m of plan.members) {
      const values = {
        callsign: m.callsign,
        careerId: m.career ? careerId.get(m.career) ?? null : null,
        rankId: m.rank ? rankId(m.rank.track, m.rank.name) ?? null : null,
        orgUnitId: m.orgUnit ? orgUnitId.get(m.orgUnit) ?? null : null,
        joinedOn: m.joinedOn,
        lastActiveOn: m.lastActiveOn,
        lastPromotionOn: m.lastPromotionOn,
      }
      const { callsign: _c, ...update } = values
      const keep = edited.has(m.callsign) && !opts.forceMembers
      if (keep) keptMembers++
      const { careerId: _ca, rankId: _r, joinedOn: _j, lastPromotionOn: _l, ...rest } = update
      await tx.insert(s.member).values(values).onDuplicateKeyUpdate({ set: keep ? rest : update })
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
    // Vom Ausbildungscenter vergebene Freigaben sind mit weg → beim nächsten Abgleich im Portal neu vergeben
    await tx.delete(s.unlockGrant)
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
      creditHours: p.creditHours ?? null,
    }))), part => tx.insert(s.participation).values(part))

    for (const t of plan.trainings) {
      const [res] = await tx.insert(s.trainingBooking).values({
        title: t.title,
        kind: t.kind,
        areaId: areaId.get(t.area)!,
        trainerId: idOf(t.trainer?.callsign ?? null),
        trainerName: t.trainer?.displayName ?? '',
        hours: t.hours,
        date: t.date,
        operationId: t.eventNo == null ? null : opId.get(t.eventNo) ?? null,
      })
      const bookingId = (res as { insertId: number }).insertId
      const unique = [...new Set(t.participants)]
      if (unique.length) await tx.insert(s.trainingCredit).values(unique.map(c => ({ bookingId, memberId: idOf(c)! })))
    }

    let absences = 0
    /* Wochenblätter: Uhrzeit, Missionsbauer, archivierte Besetzung (AAR), Rückmeldungen */
    for (const w of plan.weeks) {
      const operationId = opId.get(w.eventNo)
      if (!operationId) continue
      await tx.update(s.operation).set({
        startsAt: w.startsAt,
        endsAt: w.endsAt,
        builderId: idOf(w.builderCallsign),
        builderName: w.builderName,
      }).where(eq(s.operation.id, operationId))
      const [res] = await tx.insert(s.aar).values({ operationId, status: 'final', notes: w.notes.length ? w.notes : null, finalizedAt: w.endsAt ?? w.startsAt ?? undefined })
      const aarId = (res as { insertId: number }).insertId
      await insertMany(w.slots, part => tx.insert(s.aarSlot).values(part.map((x) => {
        const role = x.roleSlug ? roleId.get(x.roleSlug) ?? null : null
        const area = x.roleSlug ? master.roles.find(r => r.slug === x.roleSlug)?.area : undefined
        return {
          aarId,
          groupName: x.groupName,
          groupSort: x.groupSort,
          roleId: role,
          roleName: x.roleName,
          areaId: area ? areaId.get(area) ?? null : null,
          memberId: idOf(x.callsign),
          displayName: x.displayName,
          noShow: x.noShow,
          /* Fehlen von Mitgliedern steht nur in `absence` (unten); hier nur für Ehemalige ohne Akte */
          absence: x.noShow && !idOf(x.callsign) ? absenceOfMark(x.mark) : null,
          buddyTeam: x.buddyTeam,
          sort: x.sort,
        }
      })))
      // Fehlen aus den Kennzeichen: E entschuldigt, U unentschuldigt (je Person einmal)
      const absent = new Map<number, (typeof w.slots)[number]>()
      for (const x of w.slots) {
        const id = x.noShow ? idOf(x.callsign) : null
        if (id && !absent.has(id)) absent.set(id, x)
      }
      await insertMany([...absent], part => tx.insert(s.absence).values(part.map(([memberId, x]) => ({
        aarId,
        memberId,
        status: absenceOfMark(x.mark),
        roleId: x.roleSlug ? roleId.get(x.roleSlug) ?? null : null,
        roleLabel: x.roleName.slice(0, 128),
        kind: 'slot' as const,
      }))))
      absences += absent.size
      await insertMany(w.signups, part => tx.insert(s.operationSignup).values(part.map(x => ({ operationId, memberId: idOf(x.callsign), status: x.status, comment: x.comment }))))
    }

    /* Dienstakte: Einträge aus den Personalakten werden ersetzt, Einträge aus dem Portal bleiben.
       Importierte Einträge mit Korrektur im Portal (record_fix) bleiben ebenfalls stehen. */
    const fixed = new Set((await tx.selectDistinct({ ref: s.recordEntry.importRef }).from(s.recordFix)
      .innerJoin(s.recordEntry, eq(s.recordEntry.id, s.recordFix.recordEntryId))
      .where(isNotNull(s.recordEntry.importRef))).map(r => r.ref!))
    let keptRecords = 0
    if (plan.sources.personnelFiles) {
      const imported = await tx.select({ id: s.recordEntry.id, ref: s.recordEntry.importRef }).from(s.recordEntry).where(isNotNull(s.recordEntry.importRef))
      const drop = imported.filter(r => !fixed.has(r.ref!)).map(r => r.id)
      for (const part of chunks(drop)) await tx.delete(s.recordEntry).where(inArray(s.recordEntry.id, part))
      keptRecords = imported.length - drop.length
      await insertMany(plan.records.filter(r => !fixed.has(r.importRef)), part => tx.insert(s.recordEntry).values(part.map(r => ({
        memberId: idOf(r.callsign)!,
        date: r.date,
        kind: r.kind,
        text: r.text,
        comment: r.comment,
        byId: idOf(r.byCallsign),
        byName: r.byName,
        importRef: r.importRef,
      }))))
    }

    await insertMany(plan.legacyHours, part => tx.insert(s.legacyHours).values(part.map(h => ({ memberId: idOf(h.callsign)!, areaId: areaId.get(h.area)!, hours: h.hours }))))

    /* Für alle gesperrte Rollen (06.2): Einzelverbote sind dort überflüssig und würden nach dem Aufheben der Sperre
       wieder greifen – deshalb nur Freigaben (Ausnahmen) übernehmen */
    const lockedSlugs = new Set((await tx.select({ slug: s.role.slug }).from(s.role).where(eq(s.role.lockedAll, true))).map(r => r.slug))
    const unlocks = plan.unlocks.filter(u => !(u.level === 'N' && lockedSlugs.has(u.roleSlug)))
    await insertMany(unlocks, part => tx.insert(s.unlock).values(part.map(u => ({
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
      // Regeln aus dem Ausbildungscenter (mit Stunden-/Meilenstein-Bedingung) kennt die Mitgliederliste nicht → behalten
      const training = (await tx.selectDistinct({ id: s.unlockRuleCondition.ruleId }).from(s.unlockRuleCondition)).map(r => r.id)
      await tx.delete(s.unlockRule).where(training.length ? notInArray(s.unlockRule.id, training) : undefined)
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
      Slotfreigaben: unlocks.length,
      ...(unlocks.length < plan.unlocks.length ? { 'Einzelverbote übersprungen (Rolle für alle gesperrt)': plan.unlocks.length - unlocks.length } : {}),
      ...(plan.sources.personnelFiles ? { Akteneinträge: plan.records.length - keptRecords } : {}),
      ...(keptRecords ? { 'Akteneinträge mit Korrektur im Portal (behalten)': keptRecords } : {}),
      ...(plan.sources.weeklySheets ? { 'Wochenblätter (AAR)': plan.weeks.length, 'Fehlen (E/U)': absences } : {}),
      ...(keepTransfers ? { 'Weitergaben (im Portal geändert, behalten – mit --force-areas überschreiben)': 0 } : { Weitergaben: master.areaTransfers.length }),
      ...(keptMembers ? { 'Mitglieder mit Portal-Änderungen (Laufbahn/Rang/Eintritt behalten – mit --force-members überschreiben)': keptMembers } : {}),
      ...(keepRules ? { 'Regeln (im Portal geändert, behalten – mit --force-rules überschreiben)': 0 } : { Regeln: plan.unlockRules.length }),
    }
  })
}
