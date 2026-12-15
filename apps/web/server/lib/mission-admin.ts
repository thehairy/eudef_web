/**
 * Verwaltung für Missionen: 06.1 Slotvorlagen (Team-Vorlagen, Presets, Begrenzungen), 02.1 eigene Vorlagen
 * und 06.3 Karten, Loadouts, DLCs & Funkgeräte. Änderungen landen im audit_log (`slots.*`, `limits.*`, `catalog.*`),
 * damit der Import sie nicht still überschreibt.
 */
import { and, asc, count, eq, isNull, loadPresets, loadSlotList, ne, saveSlotList, savePreset, schema as s, type Database, type StoredGroup } from '@eudef/db'
import { acreRadioDefaults, BIOMES, guessBiome, type LimitScope, type ListRadio, normalizeListRadio } from '@eudef/domain'
import { type Actor, ServiceError } from './member-admin.ts'
import { sniffImage } from './briefing-attachments.ts'
import { deleteUploads, storeUpload } from './uploads.ts'
import { sanitizeGroups } from './mission-actions.ts'
import { loadMaster } from './mission-data.ts'
import type { Db } from './people.ts'
import { loadRadioDevices, radioUsage } from './radio.ts'

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]

async function audit(db: Db, actor: Actor, action: string, entity: string, entityId: number | string | null, data: Record<string, unknown> = {}) {
  await db.insert(s.auditLog).values({ actorId: actor.id, action, entity, entityId: entityId === null ? null : String(entityId), data })
}

/* ------------------------------------------------------------------ Slotvorlagen */

/** Team-Vorlagen und Presets: ohne Besitzer = für alle (06.1), mit Besitzer = eigene (02.1) */
export async function templateData(db: Db, ownerMemberId: number | null) {
  const master = await loadMaster(db)
  const sets = await db.select().from(s.teamSet)
    .where(ownerMemberId === null ? isNull(s.teamSet.ownerMemberId) : eq(s.teamSet.ownerMemberId, ownerMemberId))
    .orderBy(asc(s.teamSet.sort), asc(s.teamSet.id))
  const teamSets = await Promise.all(sets.map(async t => ({ id: t.id, name: t.name, isStandard: t.isStandard, disabled: t.disabled, radio: t.radio ?? null, groups: await loadSlotList(db, { teamSetId: t.id }) })))
  const presets = await loadPresets(db, ownerMemberId)
  const members = await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member)
    .where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn))).orderBy(asc(s.member.callsign))
  // Standardvorlage zum Kopieren in eigene Vorlagen
  const standard = ownerMemberId === null
    ? null
    : await (async () => {
        const [t] = await db.select().from(s.teamSet).where(and(isNull(s.teamSet.ownerMemberId), eq(s.teamSet.isStandard, true)))
        return t ? { id: t.id, name: t.name, radio: t.radio ?? null, groups: await loadSlotList(db, { teamSetId: t.id }) } : null
      })()
  const presetIds = presets.map(p => p.id!).filter(Boolean)
  const sharedPresets = ownerMemberId === null ? [] : await loadPresets(db, null)
  return {
    teamSets,
    presets,
    sharedPresets,
    standard,
    limits: master.limits,
    roles: master.roleList,
    areas: master.areas.map(a => ({ id: a.id, code: a.code, name: a.name, color: a.color })),
    dlcs: [...master.dlcs].map(([id, name]) => ({ id, name })),
    members,
    presetIds,
    radios: await loadRadioDevices(db),
  }
}

async function ownedSet(tx: Tx, id: number, ownerMemberId: number | null) {
  const [t] = await tx.select().from(s.teamSet).where(eq(s.teamSet.id, id))
  if (!t || (t.ownerMemberId ?? null) !== ownerMemberId) throw new ServiceError('Vorlage nicht gefunden.', 404)
  return t
}

export async function saveTeamSet(db: Database, actor: Actor, ownerMemberId: number | null, input: { id?: number | null, name: string, groups: StoredGroup[], radio?: ListRadio | null }) {
  const name = input.name.trim().slice(0, 128)
  if (!name) throw new ServiceError('Bitte einen Namen angeben.', 400)
  return db.transaction(async (tx: Tx) => {
    const master = await loadMaster(tx)
    const groups = sanitizeGroups(input.groups, master)
    let id = input.id ?? null
    // Fehlt `radio` (ältere Clients), bleiben die Longrange-Netze, wie sie sind
    const radio = input.radio === undefined ? {} : { radio: input.radio ? normalizeListRadio(input.radio) : null }
    if (id) {
      await ownedSet(tx, id, ownerMemberId)
      await tx.update(s.teamSet).set({ name, ...radio }).where(eq(s.teamSet.id, id))
    }
    else {
      const n = (await tx.select({ n: count() }).from(s.teamSet))[0]?.n ?? 0
      id = (await tx.insert(s.teamSet).values({ name, ownerMemberId, isStandard: false, sort: Number(n), ...radio }))[0].insertId
    }
    await saveSlotList(tx, { teamSetId: id }, groups)
    await audit(tx, actor, ownerMemberId ? 'slots.own.save' : 'slots.teamset.save', 'team_set', id, { name, groups: groups.length })
    return { id }
  })
}

export async function deleteTeamSet(db: Database, actor: Actor, ownerMemberId: number | null, id: number) {
  return db.transaction(async (tx: Tx) => {
    const t = await ownedSet(tx, id, ownerMemberId)
    if (t.isStandard) throw new ServiceError('Die Standard-Vorlage lässt sich nicht löschen. Mach erst eine andere zum Standard.', 409)
    // Missionen behalten ihre Slots; „Bereich geändert“ prüft dort künftig gegen „Standard“ (eigene Vorlage: Standardbereich der Rolle)
    if (ownerMemberId === null) {
      const [std] = await tx.select({ id: s.teamSet.id }).from(s.teamSet).where(and(isNull(s.teamSet.ownerMemberId), eq(s.teamSet.isStandard, true)))
      if (std) await tx.update(s.mission).set({ sourceTeamSetId: std.id }).where(eq(s.mission.sourceTeamSetId, id))
    }
    await tx.delete(s.teamSet).where(eq(s.teamSet.id, id))
    await audit(tx, actor, ownerMemberId ? 'slots.own.delete' : 'slots.teamset.delete', 'team_set', id, { name: t.name })
  })
}

export async function setStandardTeamSet(db: Database, actor: Actor, id: number) {
  return db.transaction(async (tx: Tx) => {
    const t = await ownedSet(tx, id, null)
    await tx.update(s.teamSet).set({ isStandard: false }).where(and(isNull(s.teamSet.ownerMemberId), ne(s.teamSet.id, id)))
    // Der Vorschlag muss angeboten werden: eine deaktivierte Vorlage wird dabei wieder aktiv
    await tx.update(s.teamSet).set({ isStandard: true, disabled: false }).where(eq(s.teamSet.id, id))
    await audit(tx, actor, 'slots.teamset.standard', 'team_set', id, { name: t.name })
  })
}

/** Team-Vorlage (de)aktivieren: deaktivierte bleiben gespeichert, werden beim Missionsbau aber nicht angeboten. Der Vorschlag bleibt immer aktiv. */
export async function setTeamSetDisabled(db: Database, actor: Actor, ownerMemberId: number | null, id: number, disabled: boolean) {
  return db.transaction(async (tx: Tx) => {
    const t = await ownedSet(tx, id, ownerMemberId)
    if (disabled && t.isStandard) throw new ServiceError('Die vorgeschlagene Vorlage lässt sich nicht deaktivieren. Mach erst eine andere zum Vorschlag.', 409)
    if (t.disabled === disabled) return
    await tx.update(s.teamSet).set({ disabled }).where(eq(s.teamSet.id, id))
    await audit(tx, actor, `${ownerMemberId ? 'slots.own' : 'slots.teamset'}.${disabled ? 'disable' : 'enable'}`, 'team_set', id, { name: t.name })
  })
}

export async function savePresetGroup(db: Database, actor: Actor, ownerMemberId: number | null, group: StoredGroup) {
  return db.transaction(async (tx: Tx) => {
    const master = await loadMaster(tx)
    const [g] = sanitizeGroups([group], master)
    const id = await savePreset(tx, ownerMemberId, g!)
    await audit(tx, actor, ownerMemberId ? 'slots.own.preset' : 'slots.preset.save', 'slot_group', id, { name: g!.name })
    return { id }
  })
}

export async function deletePreset(db: Database, actor: Actor, ownerMemberId: number | null, id: number) {
  const [g] = await db.select().from(s.slotGroup).where(and(eq(s.slotGroup.id, id), isNull(s.slotGroup.teamSetId), isNull(s.slotGroup.missionId),
    ownerMemberId === null ? isNull(s.slotGroup.ownerMemberId) : eq(s.slotGroup.ownerMemberId, ownerMemberId)))
  if (!g) throw new ServiceError('Preset nicht gefunden.', 404)
  await db.delete(s.slotGroup).where(eq(s.slotGroup.id, id))
  await audit(db, actor, ownerMemberId ? 'slots.own.preset.delete' : 'slots.preset.delete', 'slot_group', id, { name: g.name })
}

/** Preset (de)aktivieren: deaktivierte bleiben gespeichert, werden beim Missionsbau und im Zeus-Modus aber nicht angeboten */
export async function setPresetDisabled(db: Database, actor: Actor, ownerMemberId: number | null, id: number, disabled: boolean) {
  const [g] = await db.select().from(s.slotGroup).where(and(eq(s.slotGroup.id, id), isNull(s.slotGroup.teamSetId), isNull(s.slotGroup.missionId),
    ownerMemberId === null ? isNull(s.slotGroup.ownerMemberId) : eq(s.slotGroup.ownerMemberId, ownerMemberId)))
  if (!g) throw new ServiceError('Preset nicht gefunden.', 404)
  if (g.disabled === disabled) return
  await db.update(s.slotGroup).set({ disabled }).where(eq(s.slotGroup.id, id))
  await audit(db, actor, `${ownerMemberId ? 'slots.own.preset' : 'slots.preset'}.${disabled ? 'disable' : 'enable'}`, 'slot_group', id, { name: g.name })
}

export interface LimitInput {
  roleIds: number[]
  perRole: boolean
  scope: LimitScope
  min: number | null
  max: number | null
  note: string
}

/** Begrenzungen komplett ersetzen (06.1 › Begrenzungen) */
export async function saveLimits(db: Database, actor: Actor, limits: LimitInput[]) {
  return db.transaction(async (tx: Tx) => {
    const roles = new Set((await tx.select({ id: s.role.id }).from(s.role)).map(r => r.id))
    for (const l of limits) {
      if (!l.roleIds.length) throw new ServiceError('Jede Begrenzung braucht mindestens eine Rolle.', 400)
      if (l.min === null && l.max === null) throw new ServiceError('Jede Begrenzung braucht ein Minimum oder Maximum.', 400)
      if (l.min !== null && l.max !== null && l.min > l.max) throw new ServiceError('Minimum größer als Maximum.', 400)
      if (l.roleIds.some(r => !roles.has(r))) throw new ServiceError('Unbekannte Rolle in einer Begrenzung.', 400)
    }
    await tx.delete(s.slotLimit)
    for (const [i, l] of limits.entries()) {
      const id = (await tx.insert(s.slotLimit).values({ scope: l.scope, perRole: l.perRole, min: l.min, max: l.max, note: l.note.slice(0, 255), sort: i }))[0].insertId
      await tx.insert(s.slotLimitRole).values([...new Set(l.roleIds)].map(roleId => ({ limitId: id, roleId })))
    }
    await audit(tx, actor, 'limits.save', 'slot_limit', null, { count: limits.length })
  })
}

/* ------------------------------------------------------------------ Katalog */

const byName = new Intl.Collator('de', { numeric: true, sensitivity: 'base' })
/** Karten alphabetisch (Katalog und Kartenauswahl), Zahlen natürlich sortiert */
export const sortByName = <T extends { name: string }>(list: T[]) => [...list].sort((a, b) => byName.compare(a.name, b.name))

export const MAP_IMAGE_MAX_BYTES = 3 * 1024 * 1024

export type CatalogKind = 'map' | 'loadout' | 'dlc' | 'radio'

export async function catalogData(db: Db) {
  const [maps, loadouts, dlcs, radios, radioUse, mapUse, loadoutUse, dlcUse, slotDlcUse] = await Promise.all([
    db.select().from(s.catalogMap).orderBy(asc(s.catalogMap.sort), asc(s.catalogMap.name)),
    db.select().from(s.catalogLoadout).orderBy(asc(s.catalogLoadout.sort)),
    db.select().from(s.catalogDlc).orderBy(asc(s.catalogDlc.sort)),
    loadRadioDevices(db),
    radioUsage(db),
    db.select({ id: s.mission.mapId, n: count() }).from(s.mission).groupBy(s.mission.mapId),
    db.select({ id: s.mission.loadoutId, n: count() }).from(s.mission).groupBy(s.mission.loadoutId),
    db.select({ id: s.missionDlc.dlcId, n: count() }).from(s.missionDlc).groupBy(s.missionDlc.dlcId),
    db.select({ id: s.slotDlc.dlcId, n: count() }).from(s.slotDlc).groupBy(s.slotDlc.dlcId),
  ])
  const used = (list: { id: number | null, n: number }[], id: number) => Number(list.find(x => x.id === id)?.n ?? 0)
  return {
    maps: sortByName(maps).map(m => ({ id: m.id, name: m.name, biome: m.biome, image: m.image, used: used(mapUse, m.id) })),
    // Loadouts und DLCs alphabetisch wie Karten: stabile Reihenfolge für die Seiten im Katalog
    loadouts: sortByName(loadouts).map(l => ({ id: l.id, name: l.name, used: used(loadoutUse, l.id) })),
    dlcs: sortByName(dlcs).map(d => ({ id: d.id, name: d.name, used: used(dlcUse, d.id) + used(slotDlcUse, d.id) })),
    radios: radios.map(r => ({ ...r, used: radioUse.get(r.id) ?? 0 })),
    biomes: BIOMES,
  }
}

const TABLE = { map: s.catalogMap, loadout: s.catalogLoadout, dlc: s.catalogDlc, radio: s.catalogRadio } as const

export async function addCatalogEntry(db: Database, actor: Actor, kind: CatalogKind, name: string, biome?: string | null) {
  const nm = name.trim().slice(0, kind === 'loadout' ? 128 : 64)
  if (!nm) throw new ServiceError('Bitte einen Namen angeben.', 400)
  const t = TABLE[kind]
  const [dupe] = await db.select({ id: t.id }).from(t).where(eq(t.name, nm))
  if (dupe) throw new ServiceError(`„${nm}“ gibt es schon.`, 409)
  const n = (await db.select({ n: count() }).from(t))[0]?.n ?? 0
  let id: number
  if (kind === 'map') {
    const b = biome && BIOMES.some(x => x.key === biome) ? biome : guessBiome(nm)
    id = (await db.insert(s.catalogMap).values({ name: nm, biome: b, sort: Number(n) }))[0].insertId
  }
  else if (kind === 'radio') {
    // Bekannte ACRE-Geräte kommen gleich mit Einstellart, Raster und Band
    id = (await db.insert(s.catalogRadio).values({ name: nm, sort: Number(n), ...acreRadioDefaults(nm) }))[0].insertId
  }
  else {
    id = (await db.insert(t).values({ name: nm, sort: Number(n) }))[0].insertId
  }
  await audit(db, actor, `catalog.${kind}.add`, `catalog_${kind}`, id, { name: nm })
  return { id }
}

/** Namen ändern (06.3); Missionen verweisen per ID und zeigen danach den neuen Namen */
export async function renameCatalogEntry(db: Database, actor: Actor, kind: CatalogKind, id: number, name: string) {
  const nm = name.trim().slice(0, kind === 'loadout' ? 128 : 64)
  if (!nm) throw new ServiceError('Bitte einen Namen angeben.', 400)
  const t = TABLE[kind]
  const [cur] = await db.select({ id: t.id, name: t.name }).from(t).where(eq(t.id, id))
  if (!cur) throw new ServiceError('Eintrag nicht gefunden.', 404)
  if (cur.name === nm) return
  const [dupe] = await db.select({ id: t.id }).from(t).where(and(eq(t.name, nm), ne(t.id, id)))
  if (dupe) throw new ServiceError(`„${nm}“ gibt es schon.`, 409)
  await db.update(t).set({ name: nm }).where(eq(t.id, id))
  await audit(db, actor, `catalog.${kind}.rename`, `catalog_${kind}`, id, { from: cur.name, to: nm })
}

/** Kartenbild hochladen (PNG, JPG, WebP bis 3 MB); ersetzt das erzeugte Motiv überall, wo die Karte erscheint */
export async function setMapImage(db: Database, actor: Actor, id: number, base64: string) {
  const buf = Buffer.from(base64, 'base64')
  if (!buf.length) throw new ServiceError('Bitte ein Bild wählen.', 400)
  if (buf.length > MAP_IMAGE_MAX_BYTES) throw new ServiceError('Das Bild ist größer als 3 MB.', 400)
  const mime = sniffImage(buf)
  if (!mime) throw new ServiceError('Bitte ein Bild wählen (PNG, JPG oder WebP).', 400)
  const [m] = await db.select({ id: s.catalogMap.id, old: s.catalogMap.imageUploadId }).from(s.catalogMap).where(eq(s.catalogMap.id, id))
  if (!m) throw new ServiceError('Karte nicht gefunden.', 404)
  const uploadId = await storeUpload(db, { kind: 'map_image', mime, data: buf, uploadedById: actor.id })
  await db.update(s.catalogMap).set({ image: `/api/maps/${id}/image?v=${Date.now().toString(36)}`, imageUploadId: uploadId }).where(eq(s.catalogMap.id, id))
  await deleteUploads(db, [m.old])
  await audit(db, actor, 'catalog.map.image', 'catalog_map', id, { mime, bytes: buf.length })
}

export async function removeMapImage(db: Database, actor: Actor, id: number) {
  const [m] = await db.select({ old: s.catalogMap.imageUploadId }).from(s.catalogMap).where(eq(s.catalogMap.id, id))
  const res = await db.update(s.catalogMap).set({ image: null, imageUploadId: null }).where(eq(s.catalogMap.id, id))
  if (!res[0].affectedRows) throw new ServiceError('Karte nicht gefunden.', 404)
  await deleteUploads(db, [m?.old])
  await audit(db, actor, 'catalog.map.image.remove', 'catalog_map', id, {})
}

export async function updateMapBiome(db: Database, actor: Actor, id: number, biome: string) {
  if (!BIOMES.some(x => x.key === biome)) throw new ServiceError('Unbekanntes Gelände.', 400)
  const res = await db.update(s.catalogMap).set({ biome }).where(eq(s.catalogMap.id, id))
  if (!res[0].affectedRows) throw new ServiceError('Karte nicht gefunden.', 404)
  await audit(db, actor, 'catalog.map.biome', 'catalog_map', id, { biome })
}

export async function setDefaultRadio(db: Database, actor: Actor, id: number) {
  await db.transaction(async (tx: Tx) => {
    const [r] = await tx.select().from(s.catalogRadio).where(eq(s.catalogRadio.id, id))
    if (!r) throw new ServiceError('Funkgerät nicht gefunden.', 404)
    // Standard gilt je Reichweite: ein Kurzstrecken- und ein Langstrecken-Gerät
    await tx.update(s.catalogRadio).set({ isDefault: false }).where(eq(s.catalogRadio.reach, r.reach))
    await tx.update(s.catalogRadio).set({ isDefault: true }).where(eq(s.catalogRadio.id, id))
    await audit(tx, actor, 'catalog.radio.default', 'catalog_radio', id, { name: r.name })
  })
}

/** Eintrag entfernen; was in Missionen genutzt wird, bleibt gesperrt (06.3) */
export async function removeCatalogEntry(db: Database, actor: Actor, kind: CatalogKind, id: number) {
  const data = await catalogData(db)
  const list = { map: data.maps, loadout: data.loadouts, dlc: data.dlcs, radio: data.radios }[kind]
  const e = list.find(x => x.id === id)
  if (!e) throw new ServiceError('Eintrag nicht gefunden.', 404)
  if (e.used) throw new ServiceError(kind === 'radio' ? `„${e.name}“ ist ${e.used}× im Funk von Vorlagen oder Missionen eingetragen und lässt sich nicht entfernen.` : `„${e.name}“ wird in ${e.used} Mission${e.used === 1 ? '' : 'en'} bzw. Slots genutzt und lässt sich nicht entfernen.`, 409)
  if (kind === 'radio' && (e as { isDefault?: boolean }).isDefault) throw new ServiceError('Das Standard-Funkgerät lässt sich nicht entfernen.', 409)
  const t = TABLE[kind]
  await db.delete(t).where(eq(t.id, id))
  await audit(db, actor, `catalog.${kind}.remove`, `catalog_${kind}`, id, { name: e.name })
}
