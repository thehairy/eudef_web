import { z } from 'zod'
import { requestLeave } from '../../lib/member-admin'

const Body = z.object({
  fromOn: z.iso.date().nullable(),
  toOn: z.iso.date().nullish(),
  reason: z.string().max(255).optional().default(''),
})

/** Urlaub im eigenen Profil beantragen (MG-06); ohne Ende „bis auf Weiteres“ */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  const id = await runService(() => requestLeave(useDb(), auth.memberId, { fromOn: body.fromOn, toOn: body.toOn ?? null, reason: body.reason }))
  return { id }
})
