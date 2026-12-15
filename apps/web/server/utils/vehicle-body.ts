import { VEHICLE_ARM_MAX_LEN, VEHICLE_ARMS_MAX } from '@eudef/domain'
import { z } from 'zod'

/** Eingabe für ein Katalog-Fahrzeug (WUN-59); Bereinigung in lib/catalog-vehicles.ts */
export const VehicleBody = {
  name: z.string().max(128),
  kind: z.string().max(16),
  crew: z.number().int().min(0).max(999).nullable(),
  passengers: z.number().int().min(0).max(999).nullable(),
  arms: z.array(z.string().max(VEHICLE_ARM_MAX_LEN)).max(VEHICLE_ARMS_MAX),
  dlcId: z.number().int().positive().nullable(),
}
