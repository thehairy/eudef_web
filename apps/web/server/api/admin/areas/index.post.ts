import { z } from 'zod'
import { saveAreas } from '../../../lib/hours'

/* Neue Bereiche haben id null; Weitergaben auf neue Bereiche verweisen mit -(Position + 1) */
const Body = z.object({
  trainerFactor: z.number().min(0).max(2),
  areas: z.array(z.object({
    id: z.number().int().positive().nullable(),
    code: z.string().max(16),
    name: z.string().max(64),
    color: z.string().max(7),
    transfers: z.array(z.object({ toAreaId: z.number().int(), factor: z.number() })).max(50),
  })).max(50),
  /** Ausdrücklich gelöschte Bereiche; fehlende bleiben bestehen */
  removed: z.array(z.number().int().positive()).max(50).default([]),
})

/** 06.2 Bereiche & Stundenverteilung speichern (AD-11, AD-25, AD-26) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'slots.templates')
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => saveAreas(useDb(), actorOf(auth), body))
  return { ok: true }
})
