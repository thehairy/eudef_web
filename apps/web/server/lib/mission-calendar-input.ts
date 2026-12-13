/** Eingabeprüfung für den Kalender zur Missionsvorplanung (gemeinsam für Anlegen und Bearbeiten) */
import { PLAN_LIMITS, PLAN_TYPE_KEYS } from '@eudef/domain'
import { z } from 'zod'

export const PlanFieldsSchema = z.object({
  type: z.enum(PLAN_TYPE_KEYS),
  title: z.string().max(PLAN_LIMITS.title + 20),
  mainZeusId: z.number().int().positive().nullable(),
  builderId: z.number().int().positive().nullable().default(null),
  mapId: z.number().int().positive().nullable().default(null),
  mapName: z.string().max(PLAN_LIMITS.mapName).default(''),
  loadoutId: z.number().int().positive().nullable().default(null),
  comment: z.string().max(PLAN_LIMITS.comment + 20).default(''),
})

export const PlanTime = z.string().regex(/^\d{1,2}:\d{2}$/).transform(t => t.padStart(5, '0'))
export const PlanSlotSchema = z.object({ day: z.string().max(10), start: PlanTime, end: PlanTime })
