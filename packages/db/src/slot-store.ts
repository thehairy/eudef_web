/**
 * Slotlisten lesen und speichern (Team-Vorlagen, eigene Vorlagen, Presets, Missionen).
 * Gemeinsam für Website und Import. Die Form entspricht `GroupDef` aus @eudef/domain.
 */
import { and, asc, eq, inArray, isNull, notInArray } from 'drizzle-orm'
import type { Database } from './client.ts'
import * as s from './schema/index.ts'

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]
type Db = Database | Tx

export interface StoredSlot {
  id?: number
  roleId: number
  areaId: number
  condition: s.SlotCondition | null
  squadKey: string
  fixedMemberId: number | null
  buddyTeam: number | null
  note: string
  dlcIds: number[]
}

export interface StoredGroup {
  id?: number
  key: string
  name: string
  kind: (typeof s.GROUP_KINDS)[number]
  side: string
  mode: 'on' | 'on_demand' | 'off'
  isOpen: boolean
  note: string
  /** Funk des Teams; fehlt das Feld beim Speichern, bleibt der gespeicherte Wert (ältere Clients) */
  radio?: s.GroupRadio | null
  /** `radio` des Trupps: wie beim Team, fehlt es, bleibt der gespeicherte Wert */
  squads: { key: string, name: string, note: string, radio?: s.RadioSetting | null }[]
  slots: StoredSlot[]
  /** Nur Presets, nur lesend: deaktiviert (nicht beim Missionsbau angeboten). Ändern nur über setPresetDisabled. */
  disabled?: boolean
}

export type SlotListOwner = { teamSetId: number } | { missionId: number }

function ownerWhere(o: SlotListOwner) {
  return 'teamSetId' in o ? eq(s.slotGroup.teamSetId, o.teamSetId) : eq(s.slotGroup.missionId, o.missionId)
}

/** Gruppen mit Trupps, Slots und Slot-DLCs laden, sortiert */
export async function loadGroups(db: Db, where: { groupIds: number[] }): Promise<StoredGroup[]> {
  if (!where.groupIds.length) return []
  const groups = await db.select().from(s.slotGroup).where(inArray(s.slotGroup.id, where.groupIds)).orderBy(asc(s.slotGroup.sort), asc(s.slotGroup.id))
  const [squads, slots] = await Promise.all([
    db.select().from(s.slotSquad).where(inArray(s.slotSquad.groupId, where.groupIds)).orderBy(asc(s.slotSquad.sort), asc(s.slotSquad.id)),
    db.select().from(s.slot).where(inArray(s.slot.groupId, where.groupIds)).orderBy(asc(s.slot.sort), asc(s.slot.id)),
  ])
  const dlcs = slots.length ? await db.select().from(s.slotDlc).where(inArray(s.slotDlc.slotId, slots.map(x => x.id))) : []
  return groups.map(g => ({
    id: g.id,
    key: g.key,
    name: g.name,
    kind: g.kind,
    side: g.side,
    mode: g.mode,
    isOpen: g.isOpen,
    note: g.note,
    radio: g.radio ?? null,
    squads: squads.filter(q => q.groupId === g.id).map(q => ({ key: q.key, name: q.name, note: q.note, radio: q.radio ?? null })),
    slots: slots.filter(x => x.groupId === g.id).map(x => ({
      id: x.id,
      roleId: x.roleId,
      areaId: x.areaId,
      condition: x.condition ?? null,
      squadKey: x.squadKey,
      fixedMemberId: x.fixedMemberId,
      buddyTeam: x.buddyTeam,
      note: x.note,
      dlcIds: dlcs.filter(d => d.slotId === x.id).map(d => d.dlcId),
    })),
  }))
}

/** Slotliste eines Besitzers (Team-Vorlage oder Mission) */
export async function loadSlotList(db: Db, owner: SlotListOwner): Promise<StoredGroup[]> {
  const ids = await db.select({ id: s.slotGroup.id }).from(s.slotGroup).where(ownerWhere(owner))
  return loadGroups(db, { groupIds: ids.map(x => x.id) })
}

/** Presets (Gruppen ohne Vorlage und Mission): Standard-Presets (ohne Besitzer) oder eigene */
export async function loadPresets(db: Db, ownerMemberId: number | null): Promise<StoredGroup[]> {
  const ids = await db.select({ id: s.slotGroup.id, disabled: s.slotGroup.disabled }).from(s.slotGroup).where(and(
    isNull(s.slotGroup.teamSetId),
    isNull(s.slotGroup.missionId),
    ownerMemberId === null ? isNull(s.slotGroup.ownerMemberId) : eq(s.slotGroup.ownerMemberId, ownerMemberId),
  ))
  const off = new Set(ids.filter(x => x.disabled).map(x => x.id))
  return (await loadGroups(db, { groupIds: ids.map(x => x.id) })).map(g => ({ ...g, disabled: off.has(g.id!) }))
}

async function saveGroupContent(db: Db, groupId: number, g: StoredGroup) {
  const before = new Map((await db.select({ key: s.slotSquad.key, radio: s.slotSquad.radio }).from(s.slotSquad).where(eq(s.slotSquad.groupId, groupId))).map(q => [q.key, q.radio]))
  await db.delete(s.slotSquad).where(eq(s.slotSquad.groupId, groupId))
  if (g.squads.length) {
    await db.insert(s.slotSquad).values(g.squads.map((q, i) => ({
      groupId,
      key: q.key.slice(0, 8),
      name: q.name.slice(0, 128) || 'Trupp',
      note: q.note.slice(0, 512),
      radio: q.radio === undefined ? (before.get(q.key.slice(0, 8)) ?? null) : q.radio,
      sort: i,
    })))
  }
  const keep = g.slots.map(x => x.id).filter((x): x is number => !!x)
  // Slots, die nicht mehr in dieser Gruppe stehen, entfallen (Belegungen fallen per Cascade mit weg)
  await db.delete(s.slot).where(keep.length ? and(eq(s.slot.groupId, groupId), notInArray(s.slot.id, keep)) : eq(s.slot.groupId, groupId))
  for (const [i, x] of g.slots.entries()) {
    const values = {
      groupId,
      squadKey: x.squadKey.slice(0, 8),
      roleId: x.roleId,
      areaId: x.areaId,
      condition: x.condition,
      fixedMemberId: x.fixedMemberId,
      buddyTeam: x.buddyTeam && x.buddyTeam >= 1 && x.buddyTeam <= 5 ? x.buddyTeam : null,
      note: x.note.slice(0, 512),
      sort: i,
    }
    let id = x.id
    if (id) await db.update(s.slot).set(values).where(eq(s.slot.id, id))
    else id = (await db.insert(s.slot).values(values))[0].insertId
    await db.delete(s.slotDlc).where(eq(s.slotDlc.slotId, id))
    const dlcIds = [...new Set(x.dlcIds)]
    if (dlcIds.length) await db.insert(s.slotDlc).values(dlcIds.map(dlcId => ({ slotId: id, dlcId })))
  }
}

function groupValues(g: StoredGroup, sort: number) {
  return {
    key: g.key.slice(0, 32),
    name: g.name.slice(0, 128) || 'Team',
    kind: g.kind,
    side: g.side.slice(0, 16),
    mode: g.mode,
    isOpen: g.isOpen,
    note: g.note.slice(0, 512),
    ...(g.radio === undefined ? {} : { radio: g.radio }),
    sort,
  }
}

/**
 * Slotliste speichern: Gruppen und Slots mit ID werden aktualisiert, neue angelegt, fehlende gelöscht.
 * Slot-IDs, die zu einem anderen Besitzer gehören, werden als neue Slots behandelt.
 */
export async function saveSlotList(db: Db, owner: SlotListOwner, groups: StoredGroup[]): Promise<void> {
  const existing = await db.select({ id: s.slotGroup.id }).from(s.slotGroup).where(ownerWhere(owner))
  const ownGroupIds = new Set(existing.map(x => x.id))
  const ownSlots = ownGroupIds.size ? await db.select({ id: s.slot.id }).from(s.slot).where(inArray(s.slot.groupId, [...ownGroupIds])) : []
  const ownSlotIds = new Set(ownSlots.map(x => x.id))
  const keepGroups = groups.map(g => g.id).filter((id): id is number => !!id && ownGroupIds.has(id))
  const drop = [...ownGroupIds].filter(id => !keepGroups.includes(id))
  if (drop.length) await db.delete(s.slotGroup).where(inArray(s.slotGroup.id, drop))
  // Slots, die in eine andere Gruppe derselben Liste wandern, zuerst umhängen, damit sie nicht gelöscht werden
  for (const [i, g] of groups.entries()) {
    const ownerCols = 'teamSetId' in owner ? { teamSetId: owner.teamSetId } : { missionId: owner.missionId }
    let gid = g.id && ownGroupIds.has(g.id) ? g.id : undefined
    if (gid) await db.update(s.slotGroup).set(groupValues(g, i)).where(eq(s.slotGroup.id, gid))
    else gid = (await db.insert(s.slotGroup).values({ ...groupValues(g, i), ...ownerCols }))[0].insertId
    const moved = g.slots.map(x => x.id).filter((id): id is number => !!id && ownSlotIds.has(id))
    if (moved.length) await db.update(s.slot).set({ groupId: gid }).where(inArray(s.slot.id, moved))
    g.id = gid
  }
  for (const g of groups) {
    await saveGroupContent(db, g.id!, { ...g, slots: g.slots.map(x => (x.id && ownSlotIds.has(x.id) ? x : { ...x, id: undefined })) })
  }
}

/** Ein Preset speichern (Standard-Preset ohne Besitzer oder eigenes) */
export async function savePreset(db: Db, ownerMemberId: number | null, g: StoredGroup): Promise<number> {
  let gid = g.id
  if (gid) {
    const [row] = await db.select({ id: s.slotGroup.id }).from(s.slotGroup).where(and(
      eq(s.slotGroup.id, gid),
      isNull(s.slotGroup.teamSetId),
      isNull(s.slotGroup.missionId),
      ownerMemberId === null ? isNull(s.slotGroup.ownerMemberId) : eq(s.slotGroup.ownerMemberId, ownerMemberId),
    ))
    if (!row) gid = undefined
  }
  if (gid) await db.update(s.slotGroup).set(groupValues(g, 0)).where(eq(s.slotGroup.id, gid))
  else gid = (await db.insert(s.slotGroup).values({ ...groupValues(g, 0), ownerMemberId }))[0].insertId
  await saveGroupContent(db, gid, { ...g, slots: g.slots.map(x => ({ ...x, id: undefined })) })
  return gid
}
