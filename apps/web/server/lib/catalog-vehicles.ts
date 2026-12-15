/**
 * Fahrzeugkatalog (WUN-59): Admins (Recht „Katalog bearbeiten“) pflegen Fahrzeuge wie Karten, mit Art, Besatzung,
 * Passagieren, Bewaffnung (Liste), DLC und optionalem Bild. Lesen dürfen alle Mitglieder (Briefing-Baustein „Fahrzeuge & Fuhrpark“).
 */
import { and, asc, eq, ne, schema as s, type Database } from '@eudef/db'
import { cleanVehicleArms, isVehicleKind, type VehicleKind, vehicleKindKey, type VehicleKindView } from '@eudef/domain'
import { sniffImage } from './briefing-attachments.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { deleteUploads, loadUpload, storeUpload } from './uploads.ts'

export const VEHICLE_IMAGE_MAX_BYTES = 3 * 1024 * 1024
export const VEHICLE_MAX = 300

export interface CatalogVehicle {
  id: number
  name: string
  kind: VehicleKind
  /** Besatzung; leer = unbekannt */
  crew: number | null
  /** Passagierplätze; leer = unbekannt */
  passengers: number | null
  /** Bewaffnung, je Eintrag Freitext (z. B. „2× MG3“) */
  arms: string[]
  dlcId: number | null
  dlc: string | null
  /** Bild-Adresse mit Version, leer = Motiv nach Art */
  image: string | null
}

export interface VehicleInput { name: string, kind: string, crew: number | null, passengers: number | null, arms: string[], dlcId: number | null }

async function audit(db: Db, actor: Actor, action: string, entityId: number, data: Record<string, unknown> = {}) {
  await db.insert(s.auditLog).values({ actorId: actor.id, action, entity: 'catalog_vehicle', entityId: String(entityId), data })
}

export async function listVehicles(db: Db, ids?: readonly number[]): Promise<CatalogVehicle[]> {
  const rows = await db.select({
    id: s.catalogVehicle.id, name: s.catalogVehicle.name, kind: s.catalogVehicle.kind, crew: s.catalogVehicle.crew, passengers: s.catalogVehicle.passengers, arms: s.catalogVehicle.arms,
    dlcId: s.catalogVehicle.dlcId, dlc: s.catalogDlc.name, uploadId: s.catalogVehicle.imageUploadId,
  }).from(s.catalogVehicle).leftJoin(s.catalogDlc, eq(s.catalogDlc.id, s.catalogVehicle.dlcId)).orderBy(asc(s.catalogVehicle.name))
  return rows.filter(r => !ids || ids.includes(r.id)).map(r => ({
    id: r.id,
    name: r.name,
    kind: r.kind,
    crew: r.crew,
    passengers: r.passengers,
    arms: cleanVehicleArms(parseArms(r.arms)),
    dlcId: r.dlcId,
    dlc: r.dlc ?? null,
    image: r.uploadId ? `/api/catalog/vehicles/${r.id}/image?v=${r.uploadId}` : null,
  }))
}

/** JSON-Spalte: mysql2 liefert je nach Server (MySQL/MariaDB) schon ein Array oder noch den Text */
function parseArms(v: unknown): unknown {
  if (typeof v !== 'string') return v
  try {
    return JSON.parse(v)
  }
  catch {
    return []
  }
}

function clean(input: VehicleInput) {
  const name = input.name.replace(/\s+/g, ' ').trim().slice(0, 128)
  if (!name) throw new ServiceError('Bitte einen Namen angeben.', 400)
  if (!isVehicleKind(input.kind)) throw new ServiceError('Unbekannte Fahrzeugart.', 400)
  const crew = seatCount(input.crew, 'Besatzung')
  const passengers = seatCount(input.passengers, 'Passagiere')
  return { name, kind: input.kind, crew, passengers, arms: cleanVehicleArms(input.arms), dlcId: input.dlcId }
}

function seatCount(n: number | null, label: string) {
  if (n === null) return null
  const v = Math.round(n)
  if (v < 0 || v > 999) throw new ServiceError(`${label}: 0 bis 999.`, 400)
  return v
}

async function checkKind(db: Db, kind: string) {
  const [k] = await db.select({ id: s.catalogVehicleKind.id }).from(s.catalogVehicleKind).where(eq(s.catalogVehicleKind.key, kind))
  if (!k) throw new ServiceError('Unbekannte Fahrzeugart.', 400)
}

async function checkDlc(db: Db, dlcId: number | null) {
  if (dlcId === null) return
  const [d] = await db.select({ id: s.catalogDlc.id }).from(s.catalogDlc).where(eq(s.catalogDlc.id, dlcId))
  if (!d) throw new ServiceError('DLC nicht gefunden.', 404)
}

/** Neues Fahrzeug; gleicher Name = Fehler. Gibt die ID zurück (auch für „In den Katalog übernehmen“) */
export async function addVehicle(db: Db, actor: Actor, input: VehicleInput): Promise<{ id: number }> {
  const v = clean(input)
  await checkKind(db, v.kind)
  await checkDlc(db, v.dlcId)
  const [dupe] = await db.select({ id: s.catalogVehicle.id }).from(s.catalogVehicle).where(eq(s.catalogVehicle.name, v.name))
  if (dupe) throw new ServiceError(`„${v.name}“ gibt es schon im Katalog.`, 409)
  const all = await db.select({ id: s.catalogVehicle.id }).from(s.catalogVehicle)
  if (all.length >= VEHICLE_MAX) throw new ServiceError(`Höchstens ${VEHICLE_MAX} Fahrzeuge.`, 409)
  const [r] = await db.insert(s.catalogVehicle).values(v)
  await audit(db, actor, 'catalog.vehicle.add', r.insertId, { name: v.name })
  return { id: r.insertId }
}

export async function updateVehicle(db: Db, actor: Actor, id: number, input: VehicleInput) {
  const v = clean(input)
  await checkKind(db, v.kind)
  await checkDlc(db, v.dlcId)
  const [dupe] = await db.select({ id: s.catalogVehicle.id }).from(s.catalogVehicle).where(and(eq(s.catalogVehicle.name, v.name), ne(s.catalogVehicle.id, id)))
  if (dupe) throw new ServiceError(`„${v.name}“ gibt es schon im Katalog.`, 409)
  const res = await db.update(s.catalogVehicle).set(v).where(eq(s.catalogVehicle.id, id))
  if (!res[0].affectedRows) throw new ServiceError('Fahrzeug nicht gefunden.', 404)
  await audit(db, actor, 'catalog.vehicle.update', id, { name: v.name })
}

/** Entfernen: Briefings, die es nutzen, zeigen es danach nicht mehr (Prüfliste weist darauf hin) */
export async function removeVehicle(db: Db, actor: Actor, id: number) {
  const [cur] = await db.select({ name: s.catalogVehicle.name, old: s.catalogVehicle.imageUploadId }).from(s.catalogVehicle).where(eq(s.catalogVehicle.id, id))
  if (!cur) throw new ServiceError('Fahrzeug nicht gefunden.', 404)
  await db.delete(s.catalogVehicle).where(eq(s.catalogVehicle.id, id))
  await deleteUploads(db, [cur.old])
  await audit(db, actor, 'catalog.vehicle.remove', id, { name: cur.name })
}

export async function setVehicleImage(db: Database, actor: Actor, id: number, base64: string) {
  const buf = Buffer.from(base64, 'base64')
  if (!buf.length) throw new ServiceError('Bitte ein Bild wählen.', 400)
  if (buf.length > VEHICLE_IMAGE_MAX_BYTES) throw new ServiceError('Das Bild ist größer als 3 MB.', 400)
  const mime = sniffImage(buf)
  if (!mime) throw new ServiceError('Bitte ein Bild wählen (PNG, JPG oder WebP).', 400)
  const [cur] = await db.select({ old: s.catalogVehicle.imageUploadId }).from(s.catalogVehicle).where(eq(s.catalogVehicle.id, id))
  if (!cur) throw new ServiceError('Fahrzeug nicht gefunden.', 404)
  const uploadId = await storeUpload(db, { kind: 'vehicle_image', mime, data: buf, uploadedById: actor.id })
  await db.update(s.catalogVehicle).set({ imageUploadId: uploadId }).where(eq(s.catalogVehicle.id, id))
  await deleteUploads(db, [cur.old])
  await audit(db, actor, 'catalog.vehicle.image', id, { mime, bytes: buf.length })
}

export async function removeVehicleImage(db: Db, actor: Actor, id: number) {
  const [cur] = await db.select({ old: s.catalogVehicle.imageUploadId }).from(s.catalogVehicle).where(eq(s.catalogVehicle.id, id))
  if (!cur) throw new ServiceError('Fahrzeug nicht gefunden.', 404)
  await db.update(s.catalogVehicle).set({ imageUploadId: null }).where(eq(s.catalogVehicle.id, id))
  await deleteUploads(db, [cur.old])
  await audit(db, actor, 'catalog.vehicle.image.remove', id, {})
}

export async function loadVehicleImage(db: Db, id: number) {
  const [v] = await db.select({ uploadId: s.catalogVehicle.imageUploadId }).from(s.catalogVehicle).where(eq(s.catalogVehicle.id, id))
  return loadUpload(db, v?.uploadId, 'vehicle_image')
}

/* ------------------------------------------------------------------ Fahrzeugarten */

export const VEHICLE_KIND_MAX = 40

async function auditKind(db: Db, actor: Actor, action: string, entityId: number, data: Record<string, unknown> = {}) {
  await db.insert(s.auditLog).values({ actorId: actor.id, action, entity: 'catalog_vehicle_kind', entityId: String(entityId), data })
}

/** Alle Arten in Reihenfolge; `used` = Fahrzeuge im Katalog mit dieser Art (nur für die Verwaltung) */
export async function listVehicleKinds(db: Db, withUse = false): Promise<VehicleKindView[]> {
  const rows = await db.select({ id: s.catalogVehicleKind.id, key: s.catalogVehicleKind.key, name: s.catalogVehicleKind.name, uploadId: s.catalogVehicleKind.imageUploadId })
    .from(s.catalogVehicleKind).orderBy(asc(s.catalogVehicleKind.sort), asc(s.catalogVehicleKind.id))
  const use = new Map<string, number>()
  if (withUse) for (const v of await db.select({ kind: s.catalogVehicle.kind }).from(s.catalogVehicle)) use.set(v.kind, (use.get(v.kind) ?? 0) + 1)
  return rows.map(r => ({
    key: r.key,
    name: r.name,
    image: r.uploadId ? `/api/catalog/vehicle-kinds/${r.key}/image?v=${r.uploadId}` : null,
    ...(withUse ? { used: use.get(r.key) ?? 0 } : {}),
  }))
}

async function kindRow(db: Db, key: string) {
  const [k] = await db.select({ id: s.catalogVehicleKind.id, name: s.catalogVehicleKind.name, old: s.catalogVehicleKind.imageUploadId }).from(s.catalogVehicleKind).where(eq(s.catalogVehicleKind.key, key))
  if (!k) throw new ServiceError('Fahrzeugart nicht gefunden.', 404)
  return k
}

function kindName(name: string) {
  const n = name.replace(/\s+/g, ' ').trim().slice(0, 64)
  if (!n) throw new ServiceError('Bitte einen Namen angeben.', 400)
  return n
}

/** Neue Art; Schlüssel aus dem Namen, bei Gleichstand mit Ziffer */
export async function addVehicleKind(db: Db, actor: Actor, name: string): Promise<{ key: string }> {
  const n = kindName(name)
  const all = await db.select({ key: s.catalogVehicleKind.key, name: s.catalogVehicleKind.name, sort: s.catalogVehicleKind.sort }).from(s.catalogVehicleKind)
  if (all.length >= VEHICLE_KIND_MAX) throw new ServiceError(`Höchstens ${VEHICLE_KIND_MAX} Fahrzeugarten.`, 409)
  if (all.some(k => k.name.toLowerCase() === n.toLowerCase())) throw new ServiceError(`„${n}“ gibt es schon.`, 409)
  const base = vehicleKindKey(n)
  let key = base
  for (let i = 2; all.some(k => k.key === key); i++) key = `${base.slice(0, 16 - String(i).length - 1)}-${i}`
  const [r] = await db.insert(s.catalogVehicleKind).values({ key, name: n, sort: Math.max(0, ...all.map(k => k.sort)) + 1 })
  await auditKind(db, actor, 'catalog.vehicle_kind.add', r.insertId, { key, name: n })
  return { key }
}

/** Umbenennen: Schlüssel bleibt, Fahrzeuge und Briefings zeigen sofort den neuen Namen */
export async function renameVehicleKind(db: Db, actor: Actor, key: string, name: string) {
  const n = kindName(name)
  const k = await kindRow(db, key)
  const [dupe] = await db.select({ id: s.catalogVehicleKind.id }).from(s.catalogVehicleKind).where(and(eq(s.catalogVehicleKind.name, n), ne(s.catalogVehicleKind.id, k.id)))
  if (dupe) throw new ServiceError(`„${n}“ gibt es schon.`, 409)
  await db.update(s.catalogVehicleKind).set({ name: n }).where(eq(s.catalogVehicleKind.id, k.id))
  await auditKind(db, actor, 'catalog.vehicle_kind.rename', k.id, { key, from: k.name, to: n })
}

/** Reihenfolge wie übergeben; unbekannte Schlüssel fallen weg, fehlende hängen hinten an */
export async function orderVehicleKinds(db: Database, actor: Actor, keys: readonly string[]) {
  const all = await db.select({ id: s.catalogVehicleKind.id, key: s.catalogVehicleKind.key }).from(s.catalogVehicleKind).orderBy(asc(s.catalogVehicleKind.sort), asc(s.catalogVehicleKind.id))
  const order = [...keys.filter(k => all.some(x => x.key === k)), ...all.map(x => x.key).filter(k => !keys.includes(k))]
  await db.transaction(async (tx) => {
    for (const [i, k] of order.entries()) await tx.update(s.catalogVehicleKind).set({ sort: i + 1 }).where(eq(s.catalogVehicleKind.key, k))
  })
  await auditKind(db, actor, 'catalog.vehicle_kind.order', 0, { order })
}

/** Löschen nur, wenn kein Katalog-Fahrzeug die Art nutzt; Freitext-Fahrzeuge in Briefings zeigen dann den Schlüssel */
export async function removeVehicleKind(db: Db, actor: Actor, key: string) {
  const k = await kindRow(db, key)
  const used = await db.select({ id: s.catalogVehicle.id }).from(s.catalogVehicle).where(eq(s.catalogVehicle.kind, key))
  if (used.length) throw new ServiceError(`„${k.name}“ nutzen noch ${used.length} Fahrzeuge im Katalog. Erst dort eine andere Art wählen.`, 409)
  const left = await db.select({ id: s.catalogVehicleKind.id }).from(s.catalogVehicleKind)
  if (left.length <= 1) throw new ServiceError('Mindestens eine Fahrzeugart muss bleiben.', 409)
  await db.delete(s.catalogVehicleKind).where(eq(s.catalogVehicleKind.id, k.id))
  await deleteUploads(db, [k.old])
  await auditKind(db, actor, 'catalog.vehicle_kind.remove', k.id, { key, name: k.name })
}

export async function setVehicleKindImage(db: Database, actor: Actor, key: string, base64: string) {
  const buf = Buffer.from(base64, 'base64')
  if (!buf.length) throw new ServiceError('Bitte ein Bild wählen.', 400)
  if (buf.length > VEHICLE_IMAGE_MAX_BYTES) throw new ServiceError('Das Bild ist größer als 3 MB.', 400)
  const mime = sniffImage(buf)
  if (!mime) throw new ServiceError('Bitte ein Bild wählen (PNG, JPG oder WebP).', 400)
  const k = await kindRow(db, key)
  const uploadId = await storeUpload(db, { kind: 'vehicle_image', mime, data: buf, uploadedById: actor.id })
  await db.update(s.catalogVehicleKind).set({ imageUploadId: uploadId }).where(eq(s.catalogVehicleKind.id, k.id))
  await deleteUploads(db, [k.old])
  await auditKind(db, actor, 'catalog.vehicle_kind.image', k.id, { key, mime, bytes: buf.length })
}

export async function removeVehicleKindImage(db: Db, actor: Actor, key: string) {
  const k = await kindRow(db, key)
  await db.update(s.catalogVehicleKind).set({ imageUploadId: null }).where(eq(s.catalogVehicleKind.id, k.id))
  await deleteUploads(db, [k.old])
  await auditKind(db, actor, 'catalog.vehicle_kind.image.remove', k.id, { key })
}

export async function loadVehicleKindImage(db: Db, key: string) {
  const [k] = await db.select({ uploadId: s.catalogVehicleKind.imageUploadId }).from(s.catalogVehicleKind).where(eq(s.catalogVehicleKind.key, key))
  return loadUpload(db, k?.uploadId, 'vehicle_image')
}
