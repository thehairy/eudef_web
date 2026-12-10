import { z } from 'zod'
import { setDonationNamed } from '../../lib/donations'

const Body = z.object({ named: z.boolean() })

/** Eigene Spende: Zustimmung zur Nennung ändern */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const id = idParam(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => setDonationNamed(useDb(), auth.memberId, id, body.named))
})
