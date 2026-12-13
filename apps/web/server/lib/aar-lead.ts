/*
 * AAR Schritt 4: Führungsbewertung. Liest die archivierte Slotliste eines AAR mit der Führungsebene der Rollen; wer
 * wen bewertet, rechnet `leadRelations` in @eudef/domain.
 */
import { eq, schema as s } from '@eudef/db'
import { type LeadSlot, leadRelations } from '@eudef/domain'
import type { Db } from './people.ts'

export interface LeadSlotRow {
  memberId: number | null
  groupName: string
  groupSort: number
  squadKey: string
  roleName: string
  roleId?: number | null
  noShow: boolean
  leadLevel: LeadSlot['leadLevel']
  name: string | null
  areaId?: number | null
  leadAreaId?: number | null
}

/**
 * Besetzte Slots der Truppe: nur wer teilgenommen hat, ohne Zeus (eingetragene Zeus und Rollen mit „Zeus“ im Namen).
 * Gruppen sind über Reihenfolge und Name eindeutig.
 */
export function leadSlotsOf(rows: readonly LeadSlotRow[], opts: { zeus: readonly number[], present: ReadonlySet<number> }): LeadSlot[] {
  const out: LeadSlot[] = []
  for (const r of rows) {
    if (!r.memberId || r.noShow || !opts.present.has(r.memberId) || opts.zeus.includes(r.memberId) || /zeus/i.test(r.roleName)) continue
    if (out.some(x => x.memberId === r.memberId)) continue
    out.push({
      memberId: r.memberId,
      name: r.name ?? '',
      group: `${r.groupSort}|${r.groupName}`,
      groupName: r.groupName,
      squad: r.squadKey,
      roleName: r.roleName,
      roleId: r.roleId ?? null,
      leadLevel: r.leadLevel,
      areaId: r.areaId ?? null,
      leadAreaId: r.leadAreaId ?? null,
    })
  }
  return out
}

/** Besetzte Slots eines AAR mit Führungsebene (ohne Zeus, nur Anwesende) */
export async function leadSlotsFor(db: Db, aarId: number, zeus: readonly number[], present: ReadonlySet<number>): Promise<LeadSlot[]> {
  const rows = await db.select({
    memberId: s.aarSlot.memberId,
    groupName: s.aarSlot.groupName,
    groupSort: s.aarSlot.groupSort,
    squadKey: s.aarSlot.squadKey,
    roleName: s.aarSlot.roleName,
    roleId: s.aarSlot.roleId,
    noShow: s.aarSlot.noShow,
    leadLevel: s.role.leadLevel,
    leadAreaId: s.role.leadAreaId,
    areaId: s.aarSlot.areaId,
    name: s.member.callsign,
  }).from(s.aarSlot)
    .leftJoin(s.role, eq(s.role.id, s.aarSlot.roleId))
    .leftJoin(s.member, eq(s.member.id, s.aarSlot.memberId))
    .where(eq(s.aarSlot.aarId, aarId))
  rows.sort((a, b) => a.groupSort - b.groupSort)
  return leadSlotsOf(rows, { zeus, present })
}

/** Führungsbeziehungen einer Person in einem AAR; `zeus` in Reihenfolge, der erste ist der Hauptzeus */
export async function leadOf(db: Db, aarId: number, me: number, zeus: readonly { id: number, name: string }[], present: ReadonlySet<number>) {
  return leadRelations(await leadSlotsFor(db, aarId, zeus.map(z => z.id), present), zeus, me)
}
