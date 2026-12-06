import { z } from 'zod'
import { scheduleInterview } from '../../../lib/interviews'

const Body = z.object({ at: z.iso.datetime() })

/** Einen Wunschtermin bestätigen und das Gespräch übernehmen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'member.onboard')
  const id = idParam(event)
  const { at } = await readValidatedBody(event, Body.parse)
  await runService(() => scheduleInterview(useDb(), actorOf(auth), id, at))
  return { ok: true }
})
