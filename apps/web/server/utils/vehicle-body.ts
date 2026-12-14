import { z } from 'zod'

/** Eingabe für ein Katalog-Fahrzeug (WUN-59); Bereinigung in lib/catalog-vehicles.ts */
export const VehicleBody = {
  name: z.string().max(128),
  kind: z.string().max(16),
  seats: z.number().int().min(0).max(999).nullable(),
  armament: z.string().max(200),
  dlcId: z.number().int().positive().nullable(),
}
