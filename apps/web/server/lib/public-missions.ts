/**
 * „Nächste Einsätze – live aus dem Einsatzportal“ auf der Landingpage.
 * Öffentlich: nur veröffentlichte Missionen, nur Eckdaten (Titel, Art, Termin, Karte, Zeus, Belegung, DLCs).
 */
import { and, asc, eq, gt, inArray, isNull, or, schema as s, sql, type Database } from '@eudef/db'

export interface PublicMission {
  id: number
  eventNo: number | null
  type: (typeof s.EVENT_TYPES)[number]
  title: string
  startsAt: Date
  endsAt: Date
  map: string
  zeus: string | null
  builder: string | null
  /** Freigegebene Slots (Gruppen „an“ oder vom Zeus geöffnet) und davon belegte */
  slots: { taken: number, total: number }
  dlcs: string[]
}

export async function upcomingMissions(db: Database, opts: { limit?: number, now?: Date } = {}): Promise<PublicMission[]> {
  const now = opts.now ?? new Date()
  const rows = await db.select({
    id: s.mission.id,
    eventNo: s.mission.eventNo,
    type: s.mission.type,
    title: s.mission.title,
    startsAt: s.mission.startsAt,
    endsAt: s.mission.endsAt,
    map: sql<string>`COALESCE(${s.catalogMap.name}, ${s.mission.mapName})`,
    builder: s.member.callsign,
  }).from(s.mission)
    .leftJoin(s.catalogMap, eq(s.catalogMap.id, s.mission.mapId))
    .leftJoin(s.member, eq(s.member.id, s.mission.builderId))
    // Laufende Missionen bleiben sichtbar, bis sie beendet sind (auch in der Überziehung)
    .where(and(eq(s.mission.status, 'published'), or(isNull(s.mission.closedAt), gt(s.mission.closedAt, now))))
    .orderBy(asc(s.mission.startsAt))
    .limit(opts.limit ?? 3)
  if (rows.length === 0) return []
  const ids = rows.map(r => r.id)

  const [zeus, slots, taken, guests, dlcs] = await Promise.all([
    db.select({ missionId: s.missionZeus.missionId, callsign: s.member.callsign, position: s.missionZeus.position })
      .from(s.missionZeus)
      .innerJoin(s.member, eq(s.member.id, s.missionZeus.memberId))
      .where(inArray(s.missionZeus.missionId, ids))
      .orderBy(asc(s.missionZeus.position)),
    db.select({ missionId: s.slotGroup.missionId, n: sql<number>`COUNT(*)` })
      .from(s.slot)
      .innerJoin(s.slotGroup, eq(s.slotGroup.id, s.slot.groupId))
      .where(and(inArray(s.slotGroup.missionId, ids), or(eq(s.slotGroup.mode, 'on'), eq(s.slotGroup.isOpen, true))))
      .groupBy(s.slotGroup.missionId),
    db.select({ missionId: s.slotAssignment.missionId, n: sql<number>`COUNT(*)` })
      .from(s.slotAssignment)
      .innerJoin(s.slot, eq(s.slot.id, s.slotAssignment.slotId))
      .innerJoin(s.slotGroup, eq(s.slotGroup.id, s.slot.groupId))
      .where(and(inArray(s.slotAssignment.missionId, ids), or(eq(s.slotGroup.mode, 'on'), eq(s.slotGroup.isOpen, true))))
      .groupBy(s.slotAssignment.missionId),
    // Gäste belegen Slots wie Mitglieder
    db.select({ missionId: s.slotGuest.missionId, n: sql<number>`COUNT(*)` })
      .from(s.slotGuest)
      .innerJoin(s.slot, eq(s.slot.id, s.slotGuest.slotId))
      .innerJoin(s.slotGroup, eq(s.slotGroup.id, s.slot.groupId))
      .where(and(inArray(s.slotGuest.missionId, ids), or(eq(s.slotGroup.mode, 'on'), eq(s.slotGroup.isOpen, true))))
      .groupBy(s.slotGuest.missionId),
    db.select({ missionId: s.missionDlc.missionId, name: s.catalogDlc.name })
      .from(s.missionDlc)
      .innerJoin(s.catalogDlc, eq(s.catalogDlc.id, s.missionDlc.dlcId))
      .where(inArray(s.missionDlc.missionId, ids))
      .orderBy(asc(s.catalogDlc.sort)),
  ])

  const count = (list: { missionId: number | null, n: number }[], id: number) => Number(list.find(r => r.missionId === id)?.n ?? 0)
  return rows.map(r => ({
    ...r,
    map: r.map ?? '',
    zeus: zeus.find(z => z.missionId === r.id)?.callsign ?? null,
    slots: { taken: count(taken, r.id) + count(guests, r.id), total: count(slots, r.id) },
    dlcs: dlcs.filter(d => d.missionId === r.id).map(d => d.name),
  }))
}
