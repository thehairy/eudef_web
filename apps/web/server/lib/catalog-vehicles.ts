/**
 * Fahrzeugkatalog (WUN-59): Admins (Recht „Katalog bearbeiten“) pflegen Fahrzeuge wie Karten, mit Art, Sitzen,
 * Bewaffnung, DLC und optionalem Bild. Lesen dürfen alle Mitglieder (Briefing-Baustein „Fahrzeuge & Fuhrpark“).
 */
import { and, asc, eq, ne, schema as s, type Database } from '@eudef/db'
import { isVehicleKind, type VehicleKind } from '@eudef/domain'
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
  seats: number | null
  armament: string
  dlcId: number | null
  dlc: string | null
  /** Bild-Adresse mit Version, leer = Motiv nach Art */
  image: string | null
}

export interface VehicleInput { name: string, kind: string, seats: number | null, armament: string, dlcId: number | null }

async function audit(db: Db, actor: Actor, action: string, entityId: number, data: Record<string, unknown> = {}) {
  await db.insert(s.auditLog).values({ actorId: actor.id, action, entity: 'catalog_vehicle', entityId: String(entityId), data })
}

export async function listVehicles(db: Db, ids?: readonly number[]): Promise<CatalogVehicle[]> {
  const rows = await db.select({
    id: s.catalogVehicle.id, name: s.catalogVehicle.name, kind: s.catalogVehicle.kind, seats: s.catalogVehicle.seats, armament: s.catalogVehicle.armament,
    dlcId: s.catalogVehicle.dlcId, dlc: s.catalogDlc.name, uploadId: s.catalogVehicle.imageUploadId,
  }).from(s.catalogVehicle).leftJoin(s.catalogDlc, eq(s.catalogDlc.id, s.catalogVehicle.dlcId)).orderBy(asc(s.catalogVehicle.name))
  return rows.filter(r => !ids || ids.includes(r.id)).map(r => ({
    id: r.id,
    name: r.name,
    kind: isVehicleKind(r.kind) ? r.kind : 'rad',
    seats: r.seats,
    armament: r.armament,
    dlcId: r.dlcId,
    dlc: r.dlc ?? null,
    image: r.uploadId ? `/api/catalog/vehicles/${r.id}/image?v=${r.uploadId}` : null,
  }))
}

function clean(input: VehicleInput) {
  const name = input.name.replace(/\s+/g, ' ').trim().slice(0, 128)
  if (!name) throw new ServiceError('Bitte einen Namen angeben.', 400)
  if (!isVehicleKind(input.kind)) throw new ServiceError('Unbekannte Fahrzeugart.', 400)
  const seats = input.seats === null ? null : Math.round(input.seats)
  if (seats !== null && (seats < 0 || seats > 999)) throw new ServiceError('Sitze: 0 bis 999.', 400)
  return { name, kind: input.kind, seats, armament: input.armament.trim().slice(0, 200), dlcId: input.dlcId }
}

async function checkDlc(db: Db, dlcId: number | null) {
  if (dlcId === null) return
  const [d] = await db.select({ id: s.catalogDlc.id }).from(s.catalogDlc).where(eq(s.catalogDlc.id, dlcId))
  if (!d) throw new ServiceError('DLC nicht gefunden.', 404)
}

/** Neues Fahrzeug; gleicher Name = Fehler. Gibt die ID zurück (auch für „In den Katalog übernehmen“) */
export async function addVehicle(db: Db, actor: Actor, input: VehicleInput): Promise<{ id: number }> {
  const v = clean(input)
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
