import { z } from 'zod'
import { contactInactive } from '../../../lib/member-activity'

const Body = z.object({
  memberIds: z.array(z.number().int().positive()).min(1).max(500),
  zusatz: z.string().max(1500).default(''),
})

/** Inaktiven eine Discord-Nachricht nach Vorlage „Inaktive anschreiben“ schicken (einzeln oder an mehrere) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'person.activity')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => contactInactive(useDb(), actorOf(auth), body.memberIds, body.zusatz))
})
