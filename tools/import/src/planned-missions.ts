/**
 * Geplante Missionen aus der Missionsanmeldung schreiben (veröffentlicht, mit Slotliste, Belegung und Rückmeldungen).
 *
 * Wiederholbar: Jede importierte Mission bekommt einen Eintrag im Audit-Log (action „mission.import“, data.key =
 * „Missionsanmeldung:<Datum>“). Beim nächsten Import wird sie ersetzt (gleiche Event-Nummer) – außer sie wurde
 * im Portal bearbeitet (Missions- oder Slot-Protokoll mit Person, Rückmeldung nach dem Import); dann bleibt sie
 * und der Import nennt sie (mit --force-planned trotzdem ersetzen).
 */
import { and, desc, eq, gt, inArray, isNotNull, max, sql } from 'drizzle-orm'
import { type Database, loadSlotList, saveSlotList, schema as s, type StoredGroup } from '@eudef/db'
import { approvalIssues, type GroupDef, missionDates, nextEventNo } from '@eudef/domain'
import { approvalContextOf, roleSlug } from './missions.ts'
import { slug } from './parse.ts'
import type { PlannedMission, PlannedMissionsPlan } from './resolve-planned.ts'

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]

export const PLANNED_IMPORT_ACTION = 'mission.import'

export interface PlannedImportResult {
  counts: Record<string, number>
  warnings: string[]
  /** Kennungen (key) der Missionen, die wegen Bearbeitung im Portal unverändert blieben */
  kept: string[]
}

const firstWord = (name: string) => slug(name.split(/[\s·&/]+/)[0] ?? '')

/** Ist die Mission seit dem Import im Portal angefasst worden? */
async function editedSince(tx: Tx, missionId: number, at: Date): Promise<string | null> {
  const after = new Date(at.getTime() + 5000)
  const [log] = await tx.select({ n: sql<number>`count(*)` }).from(s.missionLog).where(and(eq(s.missionLog.missionId, missionId), isNotNull(s.missionLog.actorId)))
  if (Number(log?.n ?? 0) > 0) return 'Missionsprotokoll'
  const [slots] = await tx.select({ n: sql<number>`count(*)` }).from(s.slotLog).where(and(eq(s.slotLog.missionId, missionId), isNotNull(s.slotLog.actorId)))
  if (Number(slots?.n ?? 0) > 0) return 'Slotbelegung'
  const [sign] = await tx.select({ n: sql<number>`count(*)` }).from(s.signup).where(and(eq(s.signup.missionId, missionId), gt(s.signup.updatedAt, after)))
  if (Number(sign?.n ?? 0) > 0) return 'Rückmeldungen'
  const [m] = await tx.select({ updatedAt: s.mission.updatedAt }).from(s.mission).where(eq(s.mission.id, missionId))
  if (m?.updatedAt && m.updatedAt > after) return 'Eckdaten'
  return null
}

export async function writePlannedMissions(db: Database, plan: PlannedMissionsPlan, opts: { force?: boolean, now?: Date } = {}): Promise<PlannedImportResult> {
  const now = opts.now ?? new Date()
  return db.transaction(async (tx: Tx) => {
    const warnings: string[] = []
    const kept: string[] = []
    const counts: Record<string, number> = { 'Geplante Missionen': 0, 'ersetzt': 0, 'behalten (im Portal bearbeitet)': 0, 'Slots': 0, 'Belegungen': 0, 'Rückmeldungen': 0, 'neue Rollen': 0 }

    /* Fehlende Rollen anlegen */
    const areas = await tx.select({ id: s.area.id, code: s.area.code }).from(s.area)
    for (const r of plan.newRoles) {
      const sl = roleSlug(r.name)
      const [row] = await tx.select({ id: s.role.id }).from(s.role).where(eq(s.role.slug, sl))
      if (row) continue
      const areaId = areas.find(a => a.code === r.area)?.id ?? areas.find(a => a.code === 'MSupp')?.id
      if (!areaId) {
        warnings.push(`Rolle „${r.name}“: Bereich ${r.area} fehlt – Slots dieser Rolle entfallen.`)
        continue
      }
      await tx.insert(s.role).values({ name: r.name, slug: sl, areaId, baseUnlock: false, disabled: false, hint: 'aus der Missionsanmeldung angelegt' })
      await tx.insert(s.auditLog).values({ actorId: null, action: 'roles.import', entity: 'role', entityId: sl, data: { name: r.name, area: r.area, source: 'Missionsanmeldung' } })
      counts['neue Rollen']!++
    }

    const roles = await tx.select({ id: s.role.id, slug: s.role.slug, areaId: s.role.areaId }).from(s.role)
    const roleBySlug = new Map(roles.map(r => [r.slug, r]))
    const roleOf = (x: { roleSlug: string | null, roleName: string }) => (x.roleSlug ? roleBySlug.get(x.roleSlug) : undefined) ?? roleBySlug.get(roleSlug(x.roleName)) ?? roleBySlug.get(slug(x.roleName))
    const members = await tx.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member)
    const memberId = new Map(members.map(m => [m.callsign, m.id]))
    const maps = await tx.select({ id: s.catalogMap.id, name: s.catalogMap.name }).from(s.catalogMap)
    const [std] = await tx.select({ id: s.teamSet.id }).from(s.teamSet).where(and(eq(s.teamSet.isStandard, true), sql`${s.teamSet.ownerMemberId} IS NULL`))
    const stdGroups = std ? await loadSlotList(tx, { teamSetId: std.id }) : []
    const ctxA = await approvalContextOf(tx)

    /* Bisher importierte Missionen */
    const marks = await tx.select().from(s.auditLog).where(eq(s.auditLog.action, PLANNED_IMPORT_ACTION)).orderBy(desc(s.auditLog.at), desc(s.auditLog.id))
    const markOf = new Map<string, { missionId: number, at: Date }>()
    for (const m of marks) {
      const key = String((m.data as Record<string, unknown> | null)?.key ?? '')
      if (key && !markOf.has(key) && m.entityId) markOf.set(key, { missionId: Number(m.entityId), at: m.at })
    }

    for (const p of plan.missions) {
      let eventNo: number | null = null
      const prev = markOf.get(p.key)
      if (prev) {
        const [old] = await tx.select({ id: s.mission.id, eventNo: s.mission.eventNo }).from(s.mission).where(eq(s.mission.id, prev.missionId))
        if (old) {
          const edited = await editedSince(tx, old.id, prev.at)
          if (edited && !opts.force) {
            warnings.push(`${p.sheet} „${p.title}“ (${p.date}): im Portal bearbeitet (${edited}) – bleibt unverändert (mit --force-planned ersetzen).`)
            counts['behalten (im Portal bearbeitet)']!++
            kept.push(p.key)
            continue
          }
          eventNo = old.eventNo
          await tx.delete(s.mission).where(eq(s.mission.id, old.id))
          counts.ersetzt!++
        }
      }
      const id = await insertMission(tx, p, { eventNo, now, roleOf, memberId, maps, std: std?.id ?? null, stdGroups, ctxA, warnings, counts })
      await tx.insert(s.auditLog).values({ actorId: null, action: PLANNED_IMPORT_ACTION, entity: 'mission', entityId: String(id), data: { key: p.key, sheet: p.sheet, title: p.title } })
      counts['Geplante Missionen']!++
    }
    return { counts, warnings, kept }
  })
}

interface InsertContext {
  eventNo: number | null
  now: Date
  roleOf: (x: { roleSlug: string | null, roleName: string }) => { id: number, areaId: number } | undefined
  memberId: Map<string, number>
  maps: { id: number, name: string }[]
  std: number | null
  stdGroups: StoredGroup[]
  ctxA: Awaited<ReturnType<typeof approvalContextOf>>
  warnings: string[]
  counts: Record<string, number>
}

async function insertMission(tx: Tx, p: PlannedMission, c: InsertContext): Promise<number> {
  const d = missionDates({ date: p.date, start: p.start, end: p.end })
  if (!d) throw new Error(`${p.sheet}: Datum oder Uhrzeit ungültig (${p.date} ${p.start}–${p.end})`)
  let eventNo = c.eventNo
  if (eventNo == null) {
    const [a] = await tx.select({ n: max(s.mission.eventNo) }).from(s.mission)
    const [b] = await tx.select({ n: max(s.operation.eventNo) }).from(s.operation)
    eventNo = nextEventNo([a?.n ?? null, b?.n ?? null])
  }
  const map = c.maps.find(m => slug(m.name) === slug(p.mapName))
  const zeus = p.zeus.map(z => c.memberId.get(z)).filter((z): z is number => !!z)
  const builderId = p.builderCallsign ? c.memberId.get(p.builderCallsign) ?? null : null

  /* Slotliste: Gruppen über das erste Wort auf die Standard-Vorlage abgebildet (Kennung, Name, Art) */
  const usedKeys = new Set<string>()
  const assign: { group: number, slot: number, memberId: number }[] = []
  const groups: StoredGroup[] = []
  for (const g of p.groups) {
    const std = c.stdGroups.find(x => firstWord(x.name) === firstWord(g.name) || x.key === firstWord(g.name))
    let key = (std?.key ?? (firstWord(g.name) || 'team')).slice(0, 32)
    for (let n = 2; usedKeys.has(key); n++) key = `${(std?.key ?? firstWord(g.name)).slice(0, 29)}${n}`
    usedKeys.add(key)
    const slots: StoredGroup['slots'] = []
    for (const x of g.slots) {
      const role = c.roleOf(x)
      if (!role) {
        c.warnings.push(`${p.sheet}: Rolle „${x.roleName}“ unbekannt – Slot übersprungen.`)
        continue
      }
      const mid = x.callsign ? c.memberId.get(x.callsign) : undefined
      if (mid) assign.push({ group: groups.length, slot: slots.length, memberId: mid })
      slots.push({ roleId: role.id, areaId: role.areaId, condition: x.closed ? { k: 'wb' } : null, squadKey: '', fixedMemberId: null, buddyTeam: x.buddyTeam, note: x.note, dlcIds: [] })
    }
    if (!slots.length) continue
    const allClosed = g.slots.every(x => x.closed)
    groups.push({ key, name: (std?.name ?? g.name).slice(0, 128), kind: std?.kind ?? 'gruppe', side: '', mode: allClosed ? 'off' : 'on', isOpen: false, note: '', squads: [], slots })
  }

  const res = await tx.insert(s.mission).values({
    eventNo,
    type: p.type,
    status: 'published',
    title: p.title,
    startsAt: d.startsAt,
    endsAt: d.endsAt,
    mapId: map?.id ?? null,
    mapName: map ? '' : p.mapName,
    builderId,
    createdById: zeus[0] ?? builderId,
    publishedAt: c.now,
    sourceTeamSetId: c.std,
  })
  const missionId = res[0].insertId
  if (zeus.length) await tx.insert(s.missionZeus).values(zeus.map((memberId, i) => ({ missionId, memberId, position: i + 1 })))
  await tx.insert(s.missionUptier).values([{ missionId, stage: 1, at: d.up1 }, { missionId, stage: 2, at: d.up2 }])
  await saveSlotList(tx, { missionId }, groups)
  // Wie die Demo-Missionen: der importierte Stand gilt als genehmigt
  const keys = approvalIssues(groups as GroupDef[], false, c.stdGroups.length ? c.stdGroups as GroupDef[] : null, c.ctxA).map(i => i.key)
  await tx.insert(s.missionApproval).values({ missionId, snapshot: groups, approvedKeys: keys, approvedAt: c.now })

  /* Belegung und Rückmeldungen */
  const saved = await loadSlotList(tx, { missionId })
  const signups = new Map(p.signups.map(x => [x.callsign, x]))
  const assigned = new Set<number>()
  for (const a of assign) {
    const slotId = saved[a.group]?.slots[a.slot]?.id
    if (!slotId || assigned.has(a.memberId)) continue
    assigned.add(a.memberId)
    await tx.insert(s.slotAssignment).values({ missionId, slotId, memberId: a.memberId, assignedAt: c.now })
  }
  let n = 0
  for (const [callsign, x] of signups) {
    const mid = c.memberId.get(callsign)
    if (!mid) continue
    await tx.insert(s.signup).values({ missionId, memberId: mid, status: x.status, comment: x.comment })
    n++
  }
  // Eingeteilte ohne Rückmeldung gelten als „Ja“ (wie beim Einteilen im Portal)
  const answered = new Set([...signups.keys()].map(k => c.memberId.get(k)).filter(Boolean))
  for (const mid of assigned) {
    if (answered.has(mid)) continue
    await tx.insert(s.signup).values({ missionId, memberId: mid, status: 'yes', comment: '' })
    n++
  }
  await tx.insert(s.missionLog).values({ missionId, kind: 'published', text: `Aus der Missionsanmeldung importiert (Blatt ${p.sheet}).`, actorId: null, at: c.now })

  c.counts.Slots! += groups.reduce((x, g) => x + g.slots.length, 0)
  c.counts.Belegungen! += assigned.size
  c.counts.Rückmeldungen! += n
  return missionId
}

/** Für Tests: importierte Missionen und ihre Kennungen */
export async function plannedMarks(db: Database) {
  const rows = await db.select({ entityId: s.auditLog.entityId, data: s.auditLog.data }).from(s.auditLog).where(eq(s.auditLog.action, PLANNED_IMPORT_ACTION))
  const ids = rows.map(r => Number(r.entityId)).filter(Boolean)
  const live = ids.length ? await db.select({ id: s.mission.id }).from(s.mission).where(inArray(s.mission.id, ids)) : []
  return rows.filter(r => live.some(m => m.id === Number(r.entityId))).map(r => ({ missionId: Number(r.entityId), key: String((r.data as Record<string, unknown> | null)?.key ?? '') }))
}
