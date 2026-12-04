import { updateDetails } from '../../../lib/mission-create'

/** Event-Details bearbeiten (ME-22) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, DetailsSchema.parse)
  await runService(() => updateDetails(useDb(), viewerOf(auth), idParam(event), body))
  return { ok: true }
})
