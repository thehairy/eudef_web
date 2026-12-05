import { z } from 'zod'
import { INTERVIEW_MAX_WINDOWS } from '@eudef/domain'
import { saveAvailability } from '../../lib/interviews'

const Body = z.object({
  windows: z.array(z.object({
    weekday: z.number().int().min(1).max(7),
    startMinute: z.number().int().min(0).max(1440),
    endMinute: z.number().int().min(0).max(1440),
  })).max(INTERVIEW_MAX_WINDOWS),
  blockedDays: z.array(z.iso.date()).max(120).optional().default([]),
})

/** Eigene Anwesenheit (Wochenraster und gesperrte Tage) speichern */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'member.onboard')
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => saveAvailability(useDb(), auth.memberId, body))
  return { ok: true }
})
